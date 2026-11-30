const { sql, connectDB } = require("../config/db");
// inserting a pending application, not creating an approved school yet!
module.exports.createApplication = async ({
  schoolName,
  principalId,
  countryCode,
  city,
  address,
  zipCode,
  subjects,
}) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  await transaction.begin();

  try {
    // Validate subject IDs against the database.
    const subjectCheck = await new sql.Request(transaction).query(`
      SELECT subject_id
      FROM dbo.Subjects
    `);

    const availableSubjectIds = new Set(
      subjectCheck.recordset.map((s) => s.subject_id),
    );

    for (const subjectId of subjects) {
      if (!availableSubjectIds.has(subjectId)) {
        throw new Error(`Invalid subject ID: ${subjectId}`);
      }
    }

    // Insert the school application.
    const applicationResult = await new sql.Request(transaction)
      .input("schoolName", sql.NVarChar(200), schoolName)
      .input("principalId", sql.Int, principalId)
      .input("countryCode", sql.Char(2), countryCode)
      .input("city", sql.NVarChar(100), city)
      .input("address", sql.NVarChar(255), address)
      .input("zipCode", sql.NVarChar(20), zipCode).query(`
        INSERT INTO dbo.SchoolApplications
        (
          school_name,
          principal_id,
          country_code,
          city,
          address,
          zip_code,
          status
        )
        OUTPUT INSERTED.id
        VALUES
        (
          @schoolName,
          @principalId,
          @countryCode,
          @city,
          @address,
          @zipCode,
          'Pending'
        );
      `);
    const applicationId = applicationResult.recordset[0].id;
    // Insert selected subjects into SchoolApplicationSubjects.
    for (const subjectId of subjects) {
      await new sql.Request(transaction)
        .input("applicationId", sql.Int, applicationId)
        .input("subjectId", sql.Int, subjectId).query(`
          INSERT INTO dbo.SchoolApplicationSubjects
          (
            application_id,
            subject_id
          )
          VALUES
          (
            @applicationId,
            @subjectId
          );
        `);
    }

    await transaction.commit();

    return applicationId;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};
// Fetching all the pending schools for admins:
module.exports.getPendingApplications = async () => {
  const pool = await connectDB();

  return pool.request().query(`
    SELECT
      a.id,
      a.school_name,
      a.principal_id,
      u.username AS principal_username,
      a.country_code,
      c.country_name,
      a.city,
      a.address,
      a.zip_code,
      a.reconsideration_message,
      a.created_at
    FROM dbo.SchoolApplications AS a
    INNER JOIN dbo.Users AS u
      ON u.user_id = a.principal_id
    INNER JOIN dbo.Countries AS c
      ON c.country_code = a.country_code
    WHERE a.status = 'Pending'
    ORDER BY a.created_at ASC;
  `);
};
// Approving a school by an admin:
module.exports.approveApplication = async (applicationId, adminId) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  await transaction.begin();

  try {
    // 1. Get the pending application
    const applicationResult = await transaction
      .request()
      .input("id", sql.Int, applicationId).query(`
        SELECT *
        FROM dbo.SchoolApplications WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @id AND status = 'Pending';
      `);

    const application = applicationResult.recordset[0];

    if (!application) {
      const error = new Error("Application not found or already reviewed.");
      error.statusCode = 409;
      throw error;
    }

    // 2. Create the school
    const schoolResult = await transaction
      .request()
      .input("applicationId", sql.Int, application.id)
      .input("schoolName", sql.NVarChar(200), application.school_name)
      .input("principalId", sql.Int, application.principal_id)
      .input("countryCode", sql.Char(2), application.country_code)
      .input("city", sql.NVarChar(100), application.city)
      .input("address", sql.NVarChar(255), application.address)
      .input("zipCode", sql.NVarChar(20), application.zip_code).query(`
        INSERT INTO dbo.Schools (
          application_id,
          school_name,
          principal_id,
          country_code,
          city,
          address,
          zip_code
        )
        OUTPUT INSERTED.id
        VALUES (
          @applicationId,
          @schoolName,
          @principalId,
          @countryCode,
          @city,
          @address,
          @zipCode
        );
      `);
    // 3. Get the ID of the newly created school
    const schoolId = schoolResult.recordset[0].id;
    // 4. Transfer the selected subjects to the new school
    await transaction
      .request()
      .input("schoolId", sql.Int, schoolId)
      .input("applicationId", sql.Int, application.id).query(`
        INSERT INTO dbo.SchoolSubjects (
          school_id,
          subject_id
        )
        SELECT
          @schoolId,
          subject_id
        FROM dbo.SchoolApplicationSubjects
        WHERE application_id = @applicationId;
      `);

    // 5. Mark the application as approved
    const updateResult = await transaction
      .request()
      .input("id", sql.Int, application.id)
      .input("adminId", sql.Int, adminId).query(`
        UPDATE dbo.SchoolApplications
        SET status = 'Approved',
            reviewed_by = @adminId,
            reviewed_at = SYSUTCDATETIME()
        WHERE id = @id AND status = 'Pending';

        SELECT @@ROWCOUNT AS affectedRows;
      `);

    if (updateResult.recordset[0].affectedRows !== 1) {
      const error = new Error(
        "The application could not be marked as approved.",
      );
      error.statusCode = 409;
      throw error;
    }

    // 6. Commit everything
    await transaction.commit();

    return {
      schoolId,
    };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

// Rejecting a school by an admin:
module.exports.rejectApplication = async (
  applicationId,
  adminId,
  rejectionReason,
) => {
  const pool = await connectDB();

  const reason = rejectionReason?.trim();

  if (!reason) {
    const error = new Error(
      "Please provide a reason for rejecting the school application.",
    );
    error.statusCode = 400;
    throw error;
  }

  if (reason.length > 1000) {
    const error = new Error(
      "The rejection reason cannot exceed 1000 characters.",
    );
    error.statusCode = 400;
    throw error;
  }
  const result = await pool
    .request()
    .input("id", sql.Int, applicationId)
    .input("adminId", sql.Int, adminId)
    .input("rejectionReason", sql.NVarChar(1000), reason).query(`
      UPDATE dbo.SchoolApplications
      SET status = 'Rejected',
          reviewed_by = @adminId,
          reviewed_at = SYSUTCDATETIME(),
          rejection_reason = @rejectionReason
      WHERE id = @id
        AND status = 'Pending';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
  if (result.recordset[0].affectedRows !== 1) {
    const error = new Error("Application not found or already reviewed.");
    error.statusCode = 409;
    throw error;
  }

  return {
    message: "School application rejected successfully.",
  };
};

module.exports.getMySchools = async (principalId) => {
  const pool = await connectDB();

  return pool.request().input("principalId", sql.Int, principalId).query(`
      SELECT
        s.id,
        s.school_name,
        s.principal_id,
        s.country_code,
        c.country_name,
        s.city,
        s.address,
        s.zip_code,
        a.reviewed_at AS approved_at,
        admin.username AS approved_by
      FROM dbo.Schools AS s
      INNER JOIN dbo.Countries AS c
        ON c.country_code = s.country_code
      LEFT JOIN dbo.SchoolApplications AS a
        ON a.id = s.application_id
       AND a.status = 'Approved'
      LEFT JOIN dbo.Users AS admin
        ON admin.user_id = a.reviewed_by
      WHERE s.principal_id = @principalId
      ORDER BY s.id DESC;
    `);
};

module.exports.updateMySchool = async (
  schoolId,
  principalId,
  { schoolName, countryCode, city, address, zipCode },
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("id", sql.Int, schoolId)
    .input("principalId", sql.Int, principalId)
    .input("schoolName", sql.NVarChar(200), schoolName)
    .input("countryCode", sql.Char(2), countryCode)
    .input("city", sql.NVarChar(100), city)
    .input("address", sql.NVarChar(255), address)
    .input("zipCode", sql.NVarChar(20), zipCode || null).query(`
      UPDATE dbo.Schools
      SET school_name = @schoolName,
          country_code = @countryCode,
          city = @city,
          address = @address,
          zip_code = @zipCode
      WHERE id = @id
        AND principal_id = @principalId;

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};

module.exports.deleteMySchool = async (schoolId, principalId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("id", sql.Int, schoolId)
    .input("principalId", sql.Int, principalId).query(`
      DELETE FROM dbo.Schools
      WHERE id = @id
        AND principal_id = @principalId;

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};

module.exports.getMyRejectedApplications = async (principalId) => {
  const pool = await connectDB();

  return pool.request().input("principalId", sql.Int, principalId).query(`
      SELECT
        a.id,
        a.school_name,
        a.country_code,
        c.country_name,
        a.city,
        a.address,
        a.zip_code,
        a.status,
        a.rejection_reason,
        a.reviewed_at,
        u.username AS rejected_by
      FROM dbo.SchoolApplications AS a
      LEFT JOIN dbo.Users AS u
        ON u.user_id = a.reviewed_by
      LEFT JOIN dbo.Countries AS c
        ON c.country_code = a.country_code
      WHERE a.principal_id = @principalId
        AND a.status = 'Rejected'
      ORDER BY a.reviewed_at DESC;
    `);
};
// Sending the request to reconsider the rejected schools
module.exports.reconsiderApplication = async (
  applicationId,
  principalId,
  reconsiderationMessage,
) => {
  const pool = await connectDB();

  const message = reconsiderationMessage?.trim();

  if (!message) {
    const error = new Error("Please provide a reconsideration message.");
    error.statusCode = 400;
    throw error;
  }

  if (message.length > 1000) {
    const error = new Error(
      "The reconsideration message cannot exceed 1000 characters.",
    );
    error.statusCode = 400;
    throw error;
  }

  const result = await pool
    .request()
    .input("id", sql.Int, applicationId)
    .input("principalId", sql.Int, principalId)
    .input("message", sql.NVarChar(1000), message).query(`
      UPDATE dbo.SchoolApplications
      SET status = 'Pending',
          reconsideration_message = @message
      WHERE id = @id
        AND principal_id = @principalId
        AND status = 'Rejected';

      SELECT @@ROWCOUNT AS affectedRows;
    `);

  if (result.recordset[0].affectedRows !== 1) {
    const error = new Error(
      "Application not found, not owned by you, or not rejected.",
    );
    error.statusCode = 409;
    throw error;
  }

  return {
    message: "School application resubmitted for reconsideration.",
  };
};

module.exports.getApplicationDetails = async (applicationId) => {
  const pool = await connectDB();

  return pool.request().input("applicationId", sql.Int, applicationId).query(`
      -- Get the school application details
      SELECT
        sa.id,
        sa.school_name,
        u.username AS principal_username,
        c.country_name,
        sa.city,
        sa.address,
        sa.zip_code
      FROM dbo.SchoolApplications AS sa

      INNER JOIN dbo.Users AS u
        ON u.user_id = sa.principal_id

      INNER JOIN dbo.Countries AS c
        ON c.country_code = sa.country_code

      WHERE sa.id = @applicationId;

      -- Get the subjects selected for this application
      SELECT
        s.subject_id,
        s.subject_name,
        sc.category_name
      FROM dbo.SchoolApplicationSubjects AS sas

      INNER JOIN dbo.Subjects AS s
        ON s.subject_id = sas.subject_id

      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = s.category_id

      WHERE sas.application_id = @applicationId

      ORDER BY sc.category_name, s.subject_name;
    `);
};
