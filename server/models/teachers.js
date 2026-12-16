const { sql, connectDB } = require("../config/db");

module.exports.getMyApprovedSchools = async (teacherId) => {
  const pool = await connectDB();

  return pool.request().input("teacherId", sql.Int, teacherId).query(`
      SELECT
        s.id AS school_id,
        s.school_name,
        s.city,
        s.address,
        s.zip_code,
        s.country_code,
        c.country_name,
        sta.approved_at
      FROM dbo.SchoolTeacherApplications AS sta
      INNER JOIN dbo.Schools AS s
        ON s.id = sta.school_id
      LEFT JOIN dbo.Countries AS c
        ON c.country_code = s.country_code
      WHERE
        sta.teacher_id = @teacherId
        AND sta.status = 'Approved'
      ORDER BY sta.approved_at DESC;
    `);
};

module.exports.getEligibleSubjects = async (teacherId, schoolId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("teacherId", sql.Int, teacherId)
    .input("schoolId", sql.Int, schoolId).query(`
      SELECT DISTINCT
        s.subject_id,
        s.subject_name,
        sc.category_name
      FROM dbo.TeacherExpertise AS te

      INNER JOIN dbo.Subjects AS s
        ON s.subject_id = te.subject_id

      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = s.category_id

      INNER JOIN dbo.SchoolSubjects AS ss
        ON ss.subject_id = s.subject_id

      INNER JOIN dbo.SchoolTeacherApplications AS sta
        ON sta.school_id = ss.school_id

      WHERE
        te.teacher_id = @teacherId
        AND ss.school_id = @schoolId
        AND sta.teacher_id = @teacherId
        AND sta.status = 'Approved'

      ORDER BY s.subject_name;
    `);
};

module.exports.createClass = async ({
  teacherId,
  className,
  schoolId,
  subjectId,
  capacity,
  numberOfSessions,
  startDate,
  endDate,
}) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("teacherId", sql.Int, teacherId)
    .input("className", sql.NVarChar(200), className)
    .input("schoolId", sql.Int, schoolId)
    .input("subjectId", sql.Int, subjectId)
    .input("capacity", sql.Int, capacity)
    .input("numberOfSessions", sql.Int, numberOfSessions)
    .input("startDate", sql.Date, startDate)
    .input("endDate", sql.Date, endDate).query(`
      -- Verify that the teacher has an approved relationship
      -- with the selected school and is qualified for its subject.
      IF NOT EXISTS (
        SELECT 1
        FROM dbo.SchoolTeacherApplications AS sta
        INNER JOIN dbo.TeacherExpertise AS te
          ON te.teacher_id = sta.teacher_id
        INNER JOIN dbo.SchoolSubjects AS ss
          ON ss.school_id = sta.school_id
          AND ss.subject_id = te.subject_id
        WHERE
          sta.teacher_id = @teacherId
          AND sta.school_id = @schoolId
          AND sta.status = 'Approved'
          AND te.subject_id = @subjectId
      )
      BEGIN
        THROW 50001,
          'You are not authorized to create a class with this school and subject.',
          1;
      END;

      -- Insert the new class.
      INSERT INTO dbo.Classes (
          class_name,
          capacity,
          subject_id,
          teacher_id,
          school_id,
          number_of_sessions,
          start_date,
          end_date,
          status,
          request_type
      )
      OUTPUT INSERTED.class_id
      VALUES (
          @className,
          @capacity,
          @subjectId,
          @teacherId,
          @schoolId,
          @numberOfSessions,
          @startDate,
          @endDate,
          'Pending',
          'New'
      );
    `);
};
// GET ALL CLASSES BELONGING TO A TEACHER (PAGINATED)
module.exports.getMyClasses = async (teacherId, page, pageSize = 6) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("teacherId", sql.Int, teacherId)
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
        cl.created_at,

        cl.subject_id,
        sub.subject_name,
        sc.category_name,

        cl.school_id,
        s.school_name

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = sub.category_id

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      WHERE cl.teacher_id = @teacherId

      ORDER BY cl.created_at DESC, cl.class_id DESC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;

      SELECT COUNT(*) AS totalClasses
      FROM dbo.Classes
      WHERE teacher_id = @teacherId;
    `);
};

module.exports.requestClassReconsideration = async (
  classId,
  teacherId,
  reconsiderationMessage,
) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("teacherId", sql.Int, teacherId)
    .input("reconsiderationMessage", sql.NVarChar(1000), reconsiderationMessage)
    .query(`
      UPDATE dbo.Classes
      SET
        status = 'Pending',
        request_type = 'Reconsideration',
        reconsideration_message = @reconsiderationMessage,
        reconsidered_at = SYSUTCDATETIME()
      WHERE
        class_id = @classId
        AND teacher_id = @teacherId
        AND status = 'Denied';

      SELECT @@ROWCOUNT AS affectedRows;
    `);
};

module.exports.assignClassSessions = async (classId, teacherId, sessions) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;
  let transactionCommitted = false;
  // Validate dates as real YYYY-MM-DD calendar dates.
  const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };

  const toDateString = (value) => {
    if (value instanceof Date) {
      return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);
  };

  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    transactionStarted = true;
    // Lock the class row while checking and inserting its sessions.
    const classResult = await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("teacherId", sql.Int, teacherId).query(`
        SELECT
          class_id,
          number_of_sessions,
          start_date,
          end_date,
          status
        FROM dbo.Classes WITH (UPDLOCK, HOLDLOCK)
        WHERE
          class_id = @classId
          AND teacher_id = @teacherId;
      `);

    if (classResult.recordset.length !== 1) {
      throw new Error("CLASS_NOT_FOUND");
    }

    const classInfo = classResult.recordset[0];

    if (classInfo.status !== "Approved") {
      throw new Error("CLASS_NOT_APPROVED");
    }

    if (
      !Array.isArray(sessions) ||
      sessions.length !== classInfo.number_of_sessions
    ) {
      throw new Error("INVALID_SESSION_COUNT");
    }

    const classStart = toDateString(classInfo.start_date);
    const classEnd = toDateString(classInfo.end_date);

    let previousDate = null;

    // Validate the complete schedule again on the server.
    for (let i = 0; i < sessions.length; i++) {
      const session = sessions[i];

      if (
        session.sessionNumber !== i + 1 ||
        !Number.isSafeInteger(session.sessionNumber)
      ) {
        throw new Error("INVALID_SESSION_NUMBER");
      }

      if (
        !isValidDate(session.sessionDate) ||
        session.sessionDate < classStart ||
        session.sessionDate > classEnd
      ) {
        throw new Error("INVALID_SESSION_DATE");
      }

      if (previousDate !== null && session.sessionDate <= previousDate) {
        throw new Error("INVALID_SESSION_ORDER");
      }

      if (
        typeof session.startTime !== "string" ||
        typeof session.endTime !== "string" ||
        !timeRegex.test(session.startTime) ||
        !timeRegex.test(session.endTime)
      ) {
        throw new Error("INVALID_SESSION_TIME");
      }

      const duration =
        toMinutes(session.endTime) - toMinutes(session.startTime);

      if (duration < 60) {
        throw new Error("INVALID_SESSION_DURATION");
      }

      previousDate = session.sessionDate;
    }
    // Prevent assigning sessions more than once.
    const existingResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        SELECT COUNT(*) AS totalSessions
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId;
      `);

    if (existingResult.recordset[0].totalSessions > 0) {
      throw new Error("SESSIONS_ALREADY_ASSIGNED");
    }
    // Insert every session inside the same transaction.
    for (const session of sessions) {
      await new sql.Request(transaction)
        .input("sessionNumber", sql.Int, session.sessionNumber)
        .input("sessionDate", sql.Date, session.sessionDate)
        .input("startTime", sql.VarChar(5), session.startTime)
        .input("endTime", sql.VarChar(5), session.endTime)
        .input("classId", sql.Int, classId).query(`
          INSERT INTO dbo.ClassSessions (
            session_number,
            session_date,
            start_time,
            end_time,
            class_id
          )
          VALUES (
            @sessionNumber,
            @sessionDate,
            CONVERT(TIME(0), @startTime),
            CONVERT(TIME(0), @endTime),
            @classId
          );
        `);
    }

    await transaction.commit();
    transactionCommitted = true;

    return { success: true };
  } catch (error) {
    if (transactionStarted && !transactionCommitted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        if (
          [
            "INVALID_SESSION_NUMBER",
            "INVALID_SESSION_DATE",
            "INVALID_SESSION_ORDER",
            "INVALID_SESSION_TIME",
            "INVALID_SESSION_DURATION",
          ].includes(error.message)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "One or more session details are invalid. Please review the schedule.",
          });
        }
      }
    }
    throw error;
  }
};

module.exports.getClassDetails = async (classId, teacherId) => {
  const pool = await connectDB();

  return pool
    .request()
    .input("classId", sql.Int, classId)
    .input("teacherId", sql.Int, teacherId).query(`
      SELECT
        cl.class_id,
        cl.class_name,
        cl.capacity,
        cl.number_of_sessions,
        cl.start_date,
        cl.end_date,
        cl.status,
        cl.denial_reason,
        sub.subject_name,
        sc.category_name,
        s.school_name
      FROM dbo.Classes AS cl
      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id
      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = sub.category_id
      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id
      WHERE
        cl.class_id = @classId
        AND cl.teacher_id = @teacherId;

      SELECT
        cs.session_id,
        cs.session_number,
        cs.session_date,
        cs.start_time,
        cs.end_time
      FROM dbo.ClassSessions AS cs
      INNER JOIN dbo.Classes AS cl
        ON cl.class_id = cs.class_id
      WHERE
        cs.class_id = @classId
        AND cl.teacher_id = @teacherId
      ORDER BY cs.session_number ASC;
    `);
};
