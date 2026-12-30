const { sql, connectDB } = require("../config/db");
// 1. GET ALL APPROVED SCHOOLS FOR A TEACHER
module.exports.getApprovedSchools = async (teacherId, page, pageSize = 6) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("teacherId", sql.Int, teacherId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize).query(`
      SELECT
        s.id,
        s.school_name,
        s.country_code,
        c.country_name,
        s.city,
        s.address,
        s.zip_code,
        p.username AS principal_username,

        sta.id AS application_id,
        sta.status AS application_status,
        sta.denial_message,
        sta.reconsideration_message,
        sta.applied_at,
        sta.reviewed_at,
        sta.approved_at,
        sta.resigned_at,

        (
          SELECT STRING_AGG(
            CONVERT(NVARCHAR(20), ss.subject_id),
            ','
          )
          FROM dbo.SchoolSubjects AS ss
          WHERE ss.school_id = s.id
        ) AS school_subject_ids

      FROM dbo.Schools AS s

      INNER JOIN dbo.Countries AS c
        ON c.country_code = s.country_code

      INNER JOIN dbo.Users AS p
        ON p.user_id = s.principal_id

      LEFT JOIN dbo.SchoolTeacherApplications AS sta
        ON sta.school_id = s.id
        AND sta.teacher_id = @teacherId

      ORDER BY s.school_name ASC, s.id ASC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      -- Teacher's expertise subjects
      SELECT subject_id
      FROM dbo.TeacherExpertise
      WHERE teacher_id = @teacherId;

      -- Total number of schools
      SELECT COUNT(*) AS totalSchools
      FROM dbo.Schools;
    `);
};
// 2. APPLY TO A SCHOOL
module.exports.applyToSchool = async (schoolId, teacherId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("schoolId", sql.Int, schoolId)
    .input("teacherId", sql.Int, teacherId).query(`
      IF NOT EXISTS (
        SELECT 1
        FROM dbo.Schools
        WHERE id = @schoolId
      )
      BEGIN
        THROW 50002, 'School not found', 1;
      END;

      IF EXISTS (
        SELECT 1
        FROM dbo.SchoolTeacherApplications
        WHERE school_id = @schoolId
          AND teacher_id = @teacherId
          AND status = 'Approved'
      )
      BEGIN
        THROW 50003, 'You are already accepted in this school', 1;
      END;

      IF EXISTS (
        SELECT 1
        FROM dbo.SchoolTeacherApplications
        WHERE school_id = @schoolId
          AND teacher_id = @teacherId
          AND status = 'Pending'
      )
      BEGIN
        THROW 50004, 'Your application is already pending', 1;
      END;

      MERGE dbo.SchoolTeacherApplications AS target

      USING (
        SELECT
          @schoolId AS school_id,
          @teacherId AS teacher_id
      ) AS source

      ON target.school_id = source.school_id
      AND target.teacher_id = source.teacher_id

      WHEN MATCHED AND target.status IN ('Denied', 'Resigned')
      THEN UPDATE SET
        status = 'Pending',
        denial_message = NULL,
        reconsideration_message = NULL,
        applied_at = SYSUTCDATETIME(),
        reviewed_at = NULL,
        reconsidered_at = NULL,
        approved_at = NULL,
        resigned_at = NULL

      WHEN NOT MATCHED
      THEN INSERT (
        school_id,
        teacher_id,
        status,
        applied_at
      )
      VALUES (
        @schoolId,
        @teacherId,
        'Pending',
        SYSUTCDATETIME()
      );

      SELECT 'Application submitted successfully.' AS message;
    `);
};
// 3. REQUEST RECONSIDERATION
module.exports.requestReconsideration = async (
  schoolId,
  teacherId,
  reconsiderationMessage,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("schoolId", sql.Int, schoolId)
    .input("teacherId", sql.Int, teacherId)
    .input("message", sql.NVarChar(1000), reconsiderationMessage).query(`
      UPDATE dbo.SchoolTeacherApplications

      SET
        status = 'Pending',
        reconsideration_message = @message,
        reconsidered_at = SYSUTCDATETIME(),
        reviewed_at = NULL

      WHERE school_id = @schoolId
        AND teacher_id = @teacherId
        AND status = 'Denied';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// 4. RESIGN FROM A SCHOOL
module.exports.resignFromSchool = async (schoolId, teacherId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("schoolId", sql.Int, schoolId)
    .input("teacherId", sql.Int, teacherId).query(`
      UPDATE dbo.SchoolTeacherApplications

      SET
        status = 'Resigned',
        resigned_at = SYSUTCDATETIME()

      WHERE school_id = @schoolId
        AND teacher_id = @teacherId
        AND status = 'Approved';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// 5. GET PENDING TEACHER APPLICATIONS
//    FOR A PRINCIPAL'S SCHOOL
module.exports.getPendingTeacherApplications = async (
  schoolId,
  principalId,
  page,
  pageSize = 3,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("schoolId", sql.Int, schoolId)
    .input("principalId", sql.Int, principalId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize).query(`
      SELECT
        sta.id AS application_id,
        sta.school_id,
        sta.teacher_id,
        u.username AS teacher_username,
        sta.status,
        sta.denial_message,
        sta.reconsideration_message,
        sta.applied_at,
        sta.reconsidered_at

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      INNER JOIN dbo.Users AS u
        ON u.user_id = sta.teacher_id

      WHERE s.id = @schoolId
        AND s.principal_id = @principalId
        AND sta.status = 'Pending'

      ORDER BY
        CASE
          WHEN sta.reconsideration_message IS NOT NULL THEN 0
          ELSE 1
        END,
        sta.applied_at ASC,
        sta.id ASC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      SELECT COUNT(*) AS totalApplications

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      WHERE s.id = @schoolId
        AND s.principal_id = @principalId
        AND sta.status = 'Pending';
    `);
};
// 6. GET RESIGNED TEACHERS
module.exports.getResignedTeachers = async (
  schoolId,
  principalId,
  page,
  pageSize = 3,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("schoolId", sql.Int, schoolId)
    .input("principalId", sql.Int, principalId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize).query(`
      SELECT
        sta.id AS application_id,
        sta.teacher_id,
        u.username AS teacher_username,
        sta.applied_at,
        sta.approved_at,
        sta.resigned_at

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      INNER JOIN dbo.Users AS u
        ON u.user_id = sta.teacher_id

      WHERE s.id = @schoolId
        AND s.principal_id = @principalId
        AND sta.status = 'Resigned'

      ORDER BY sta.resigned_at DESC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      SELECT COUNT(*) AS totalResigned

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      WHERE s.id = @schoolId
        AND s.principal_id = @principalId
        AND sta.status = 'Resigned';
    `);
};
// 7. APPROVE A TEACHER
module.exports.approveTeacher = async (applicationId, principalId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("applicationId", sql.Int, applicationId)
    .input("principalId", sql.Int, principalId).query(`
      UPDATE sta

      SET
        status = 'Approved',
        approved_at = SYSUTCDATETIME(),
        reviewed_at = SYSUTCDATETIME(),
        denial_message = NULL

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      WHERE sta.id = @applicationId
        AND s.principal_id = @principalId
        AND sta.status = 'Pending';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// 8. DENY A TEACHER
module.exports.denyTeacher = async (
  applicationId,
  principalId,
  denialMessage,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("applicationId", sql.Int, applicationId)
    .input("principalId", sql.Int, principalId)
    .input("denialMessage", sql.NVarChar(1000), denialMessage).query(`
      UPDATE sta

      SET
        status = 'Denied',
        denial_message = @denialMessage,
        reviewed_at = SYSUTCDATETIME()

      FROM dbo.SchoolTeacherApplications AS sta

      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id

      WHERE sta.id = @applicationId
        AND s.principal_id = @principalId
        AND sta.status = 'Pending';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// 9. GET PENDING NEW CLASSES FOR A PRINCIPAL
module.exports.getPendingNewClasses = async (
  principalId,
  page,
  pageSize = 3,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("principalId", sql.Int, principalId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize).query(`
      SELECT
        cl.class_id,
        cl.class_name,
        cl.capacity,
        cl.number_of_sessions,
        cl.start_date,
        cl.end_date,
        cl.status,
        cl.request_type,
        cl.created_at,
        cl.teacher_id,
        u.username AS teacher_username,
        cl.school_id,
        s.school_name,
        cl.subject_id,
        sub.subject_name,
        sc.category_name
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      INNER JOIN dbo.Users AS u
        ON u.user_id = cl.teacher_id
      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id
      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = sub.category_id
      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'New'
      ORDER BY cl.created_at ASC, cl.class_id ASC
      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      SELECT COUNT(*) AS totalClasses
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'New';
    `);
};
// 10. APPROVE A NEW CLASS
module.exports.approveClass = async (classId, principalId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("principalId", sql.Int, principalId).query(`
      UPDATE cl
      SET
        status = 'Approved',
        reviewed_by = @principalId,
        reviewed_at = SYSUTCDATETIME(),
        denial_reason = NULL
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'New';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// 11. DENY A NEW CLASS
module.exports.denyClass = async (classId, principalId, denialReason) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("principalId", sql.Int, principalId)
    .input("denialReason", sql.NVarChar(1000), denialReason).query(`
      UPDATE cl
      SET
        status = 'Denied',
        denial_reason = @denialReason,
        reviewed_by = @principalId,
        reviewed_at = SYSUTCDATETIME()
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'New';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
module.exports.getPendingClassReconsiderations = async (
  principalId,
  page,
  pageSize = 3,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("principalId", sql.Int, principalId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize).query(`
      SELECT
        cl.class_id,
        cl.class_name,
        cl.capacity,
        cl.number_of_sessions,
        cl.start_date,
        cl.end_date,

        cl.status,
        cl.request_type,
        cl.denial_reason,
        cl.reconsideration_message,
        cl.reconsidered_at,

        cl.teacher_id,
        u.username AS teacher_username,

        cl.school_id,
        s.school_name,

        cl.subject_id,
        sub.subject_name,
        sc.category_name

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      INNER JOIN dbo.Users AS u
        ON u.user_id = cl.teacher_id

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = sub.category_id

      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'Reconsideration'

      ORDER BY
        cl.reconsidered_at ASC,
        cl.class_id ASC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      SELECT COUNT(*) AS totalClasses
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'Reconsideration';
    `);
};

module.exports.approveClassReconsideration = async (classId, principalId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("principalId", sql.Int, principalId).query(`
      UPDATE cl
      SET
        status = 'Approved',
        reviewed_by = @principalId,
        reviewed_at = SYSUTCDATETIME()
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'Reconsideration';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};

module.exports.denyClassReconsideration = async (
  classId,
  principalId,
  denialReason,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("principalId", sql.Int, principalId)
    .input("denialReason", sql.NVarChar(1000), denialReason).query(`
      UPDATE cl
      SET
        status = 'Denied',
        denial_reason = @denialReason,
        reviewed_by = @principalId,
        reviewed_at = SYSUTCDATETIME()
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Pending'
        AND cl.request_type = 'Reconsideration';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};
// GET ALL APPROVED CLASSES FOR A PRINCIPAL

module.exports.getAllApprovedClasses = async (
  principalId,
  page,
  pageSize = 8,
  options = {},
) => {
  const pool = await connectDB();

  const {
    search = "",
    sortBy = "className",
    filterBy = "",
    filterValue = "",
    today,
  } = options;

  // Class status calculation.
  const statusExpression = `
    CASE
      WHEN @today < CAST(cl.start_date AS DATE)
        THEN 'Not Started'

      WHEN @today > CAST(cl.end_date AS DATE)
        THEN 'Finished'

      ELSE 'In Progress'
    END
  `;

  // Build the filtering conditions.
  let filterCondition = "";

  if (filterBy === "subject" && filterValue) {
    filterCondition = "AND sub.subject_name = @filterValue";
  }

  if (filterBy === "status" && filterValue) {
    filterCondition = `AND ${statusExpression} = @filterValue`;
  }

  // Whitelist of SQL sorting expressions.
  // Never insert a user-provided column name directly into SQL.
  const sortColumns = {
    className: "cl.class_name",
    subject: "sub.subject_name",
    teacher: "u.username",
    startDate: "cl.start_date",
    endDate: "cl.end_date",
    quizDate: "quiz.final_quiz_date",
    capacity: "cl.capacity",
    sessions: "cl.number_of_sessions",
    status: `
      CASE
        WHEN @today < CAST(cl.start_date AS DATE) THEN 1
        WHEN @today > CAST(cl.end_date AS DATE) THEN 3
        ELSE 2
      END
    `,
  };

  const orderBy = sortColumns[sortBy] || "cl.class_name";

  return pool
    .request()
    .input("principalId", sql.Int, principalId)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("pageSize", sql.Int, pageSize)
    .input("search", sql.NVarChar(200), search)
    .input("filterValue", sql.NVarChar(200), filterValue)
    .input("today", sql.Date, today).query(`
      -- 1. Retrieve the requested page of classes.
      SELECT
        cl.class_id,
        cl.class_name,
        sub.subject_name,
        u.username AS teacher_name,
        cl.start_date,
        cl.end_date,
        quiz.final_quiz_date AS quiz_date,
        cl.capacity,
        cl.number_of_sessions,
        quiz.final_quiz_start_time,
        quiz.final_quiz_end_time,

        ${statusExpression} AS class_status

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      INNER JOIN dbo.Users AS u
        ON u.user_id = cl.teacher_id

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      OUTER APPLY (
        SELECT TOP 1
          cs.final_quiz_date,
          cs.final_quiz_start_time,
          cs.final_quiz_end_time
        FROM dbo.ClassSessions AS cs
        WHERE cs.class_id = cl.class_id
          AND cs.final_quiz_date IS NOT NULL
        ORDER BY
          cs.session_number DESC,
          cs.session_id DESC
      ) AS quiz

      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Approved'
        AND cl.class_name LIKE '%' + @search + '%'
        ${filterCondition}

      ORDER BY
        ${orderBy} ASC,
        cl.class_id ASC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;


      -- 2. Count all matching classes.
      SELECT
        COUNT(*) AS totalClasses

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Approved'
        AND cl.class_name LIKE '%' + @search + '%'
        ${filterCondition};


      -- 3. Retrieve all available subjects for this principal.
      SELECT DISTINCT
        sub.subject_name

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      WHERE
        s.principal_id = @principalId
        AND cl.status = 'Approved'

      ORDER BY sub.subject_name ASC;
    `);
};

module.exports.deleteClass = async (principalId, classId) => {
  const pool = await connectDB();

  const transaction = new sql.Transaction(pool);

  try {
    // 1. Begin transaction.
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    // 2. Verify that this class belongs to a school
    //    owned by the logged-in principal.
    const classResult = await new sql.Request(transaction)
      .input("principalId", sql.Int, principalId)
      .input("classId", sql.Int, classId).query(`
        SELECT
          cl.class_id,
          cl.class_name
        FROM dbo.Classes AS cl

        INNER JOIN dbo.Schools AS s
          ON s.id = cl.school_id

        WHERE
          cl.class_id = @classId
          AND s.principal_id = @principalId
          AND cl.status = 'Approved';

      `);

    // 3. Stop if the class does not exist
    //    or does not belong to this principal.
    if (classResult.recordset.length === 0) {
      await transaction.rollback();
      return null;
    }

    const classToDelete = classResult.recordset[0];

    // 4. Delete all sessions belonging to the class.
    await new sql.Request(transaction).input("classId", sql.Int, classId)
      .query(`
        DELETE FROM dbo.ClassSessions
        WHERE class_id = @classId;
      `);

    // 5. Delete the class.
    const deleteResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        DELETE FROM dbo.Classes
        OUTPUT
          DELETED.class_id,
          DELETED.class_name
        WHERE class_id = @classId;
      `);

    if (deleteResult.recordset.length === 0) {
      throw new Error("The class could not be deleted.");
    }

    // 6. Commit the transaction.
    await transaction.commit();

    return classToDelete;
  } catch (error) {
    // 7. Roll back everything if something fails.
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error("Delete class rollback error:", rollbackError);
    }

    throw error;
  }
};

module.exports.getClassForEdit = async (principalId, classId) => {
  const pool = await connectDB();

  const result = await pool
    .request()
    .input("principalId", sql.Int, principalId)
    .input("classId", sql.Int, classId).query(`
      -- Retrieve the class information.
      SELECT
        cl.class_id,
        cl.school_id,
        cl.class_name,
        cl.teacher_id,
        cl.subject_id,
        cl.capacity,
        cl.number_of_sessions,
        CONVERT(VARCHAR(10), cl.start_date, 23) AS start_date,
        CONVERT(VARCHAR(10), cl.end_date, 23) AS end_date

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Approved';


      -- Retrieve all sessions, including final quiz information.
      SELECT
        cs.session_id,
        cs.session_number,
        CONVERT(VARCHAR(10), cs.session_date, 23) AS session_date,
        CONVERT(VARCHAR(5), cs.start_time, 108) AS start_time,
        CONVERT(VARCHAR(5), cs.end_time, 108) AS end_time,
        CONVERT(VARCHAR(10), cs.final_quiz_date, 23) AS final_quiz_date,
        CONVERT(VARCHAR(5), cs.final_quiz_start_time, 108)
          AS final_quiz_start_time,
        CONVERT(VARCHAR(5), cs.final_quiz_end_time, 108)
          AS final_quiz_end_time

      FROM dbo.ClassSessions AS cs

      INNER JOIN dbo.Classes AS cl
        ON cl.class_id = cs.class_id

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      WHERE
        cl.class_id = @classId
        AND s.principal_id = @principalId
        AND cl.status = 'Approved'

      ORDER BY cs.session_number, cs.session_id;
    `);

  if (result.recordsets[0].length === 0) {
    return null;
  }

  return {
    ...result.recordsets[0][0],
    sessions: result.recordsets[1],
  };
};

module.exports.updateClass = async (
  principalId,
  classId,
  {
    className,
    teacherId,
    subjectId,
    capacity,
    numberOfSessions,
    startDate,
    endDate,
    finalQuizDate,
    sessions,
    finalQuizTimes,
  },
  todayString,
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    // 1. Retrieve and lock the class.
    // Verify that it belongs to this Principal.

    const classResult = await new sql.Request(transaction)
      .input("principalId", sql.Int, principalId)
      .input("classId", sql.Int, classId).query(`
        SELECT
          cl.class_id,
          cl.school_id,
          CONVERT(VARCHAR(10), cl.start_date, 23) AS start_date
        FROM dbo.Classes cl WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Schools s
          ON s.id = cl.school_id
        WHERE
          cl.class_id = @classId
          AND s.principal_id = @principalId
          AND cl.status = 'Approved';
      `);

    if (classResult.recordset.length === 0) {
      await transaction.rollback();
      return null;
    }

    const existingClass = classResult.recordset[0];

    // 2. Prevent editing a class that has already started.
    if (existingClass.start_date <= todayString) {
      const error = new Error("CLASS_ALREADY_STARTED");
      error.code = "CLASS_ALREADY_STARTED";
      throw error;
    }

    // 3. Verify the selected teacher and subject.

    const eligibility = await new sql.Request(transaction)
      .input("principalId", sql.Int, principalId)
      .input("schoolId", sql.Int, existingClass.school_id)
      .input("teacherId", sql.Int, teacherId)
      .input("subjectId", sql.Int, subjectId).query(`
        SELECT s.id AS school_id
        FROM dbo.Schools s

        INNER JOIN dbo.SchoolTeacherApplications sta
          ON sta.school_id = s.id
          AND sta.teacher_id = @teacherId
          AND sta.status = 'Approved'

        INNER JOIN dbo.SchoolSubjects ss
          ON ss.school_id = s.id
          AND ss.subject_id = @subjectId

        INNER JOIN dbo.TeacherExpertise te
          ON te.teacher_id = @teacherId
          AND te.subject_id = @subjectId

        WHERE
          s.id = @schoolId
          AND s.principal_id = @principalId;
      `);

    if (eligibility.recordset.length === 0) {
      const error = new Error(
        "The selected teacher or subject is not eligible for this school.",
      );
      error.code = "INELIGIBLE_TEACHER_OR_SUBJECT";
      throw error;
    }

    // 4. Update the class information.

    await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("className", sql.NVarChar(200), className)
      .input("capacity", sql.Int, capacity)
      .input("teacherId", sql.Int, teacherId)
      .input("subjectId", sql.Int, subjectId)
      .input("numberOfSessions", sql.Int, numberOfSessions)
      .input("startDate", sql.Date, startDate)
      .input("endDate", sql.Date, endDate).query(`
        UPDATE dbo.Classes
        SET
          class_name = @className,
          capacity = @capacity,
          teacher_id = @teacherId,
          subject_id = @subjectId,
          number_of_sessions = @numberOfSessions,
          start_date = @startDate,
          end_date = @endDate
        WHERE class_id = @classId;
      `);

    // 5. Retrieve existing sessions.

    const existingSessionsResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        SELECT session_id, session_number
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId;
      `);

    const existingSessions = existingSessionsResult.recordset;

    // 6. Delete sessions that are no longer needed.

    await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("numberOfSessions", sql.Int, numberOfSessions).query(`
        DELETE FROM dbo.ClassSessions
        WHERE
          class_id = @classId
          AND session_number > @numberOfSessions;
      `);

    // 7. Update existing sessions or insert new sessions.

    for (const session of sessions) {
      const isLastSession = session.sessionNumber === numberOfSessions;

      const existingSession = existingSessions.find(
        (item) => item.session_number === session.sessionNumber,
      );

      const request = new sql.Request(transaction);

      request
        .input("classId", sql.Int, classId)
        .input("sessionNumber", sql.Int, session.sessionNumber)
        .input("sessionDate", sql.Date, session.sessionDate)
        .input("startTime", sql.VarChar(5), session.startTime)
        .input("endTime", sql.VarChar(5), session.endTime)
        .input("finalQuizDate", sql.Date, isLastSession ? finalQuizDate : null)
        .input(
          "finalQuizStartTime",
          sql.VarChar(5),
          isLastSession ? finalQuizTimes.startTime : null,
        )
        .input(
          "finalQuizEndTime",
          sql.VarChar(5),
          isLastSession ? finalQuizTimes.endTime : null,
        );

      if (existingSession) {
        // Update an existing session without changing its session_id.

        await request.input("sessionId", sql.Int, existingSession.session_id)
          .query(`
            UPDATE dbo.ClassSessions
            SET
              session_number = @sessionNumber,
              session_date = @sessionDate,
              start_time = CONVERT(TIME(0), @startTime),
              end_time = CONVERT(TIME(0), @endTime),
              final_quiz_date = @finalQuizDate,
              final_quiz_start_time =
                CASE
                  WHEN @finalQuizDate IS NOT NULL
                  THEN CONVERT(TIME(0), @finalQuizStartTime)
                  ELSE NULL
                END,
              final_quiz_end_time =
                CASE
                  WHEN @finalQuizDate IS NOT NULL
                  THEN CONVERT(TIME(0), @finalQuizEndTime)
                  ELSE NULL
                END
            WHERE
              class_id = @classId
              AND session_id = @sessionId;
          `);
      } else {
        // Insert a new session.

        await request.query(`
          INSERT INTO dbo.ClassSessions (
            class_id,
            session_number,
            session_date,
            start_time,
            end_time,
            final_quiz_date,
            final_quiz_start_time,
            final_quiz_end_time
          )
          VALUES (
            @classId,
            @sessionNumber,
            @sessionDate,
            CONVERT(TIME(0), @startTime),
            CONVERT(TIME(0), @endTime),
            @finalQuizDate,
            CASE
              WHEN @finalQuizDate IS NOT NULL
              THEN CONVERT(TIME(0), @finalQuizStartTime)
              ELSE NULL
            END,
            CASE
              WHEN @finalQuizDate IS NOT NULL
              THEN CONVERT(TIME(0), @finalQuizEndTime)
              ELSE NULL
            END
          );
        `);
      }
    }

    // 8. Commit the transaction.

    await transaction.commit();

    return {
      classId,
      className,
    };
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error("Transaction rollback error:", rollbackError);
    }

    throw error;
  }
};
