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
      -- Result set 1: Classes belonging to this teacher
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
        s.school_name,

        quiz.final_quiz_date AS quiz_date

      FROM dbo.Classes AS cl

      INNER JOIN dbo.Subjects AS sub
        ON sub.subject_id = cl.subject_id

      INNER JOIN dbo.SubjectCategories AS sc
        ON sc.category_id = sub.category_id

      INNER JOIN dbo.Schools AS s
        ON s.id = cl.school_id

      OUTER APPLY (
        SELECT TOP 1
          cs.final_quiz_date
        FROM dbo.ClassSessions AS cs
        WHERE cs.class_id = cl.class_id
          AND cs.final_quiz_date IS NOT NULL
        ORDER BY
          cs.session_number DESC,
          cs.session_id DESC
      ) AS quiz

      WHERE cl.teacher_id = @teacherId

      ORDER BY cl.created_at DESC, cl.class_id DESC

      OFFSET @offset ROWS
      FETCH NEXT @pageSize ROWS ONLY;


      -- Result set 2: Sessions belonging to the classes on this page
      SELECT
        cs.session_id,
        cs.class_id,
        cs.session_number,
        cs.zoom_url

      FROM dbo.ClassSessions AS cs

      INNER JOIN (
        SELECT cl.class_id

        FROM dbo.Classes AS cl

        WHERE cl.teacher_id = @teacherId

        ORDER BY cl.created_at DESC, cl.class_id DESC

        OFFSET @offset ROWS
        FETCH NEXT @pageSize ROWS ONLY
      ) AS pageClasses
        ON pageClasses.class_id = cs.class_id

      ORDER BY
        cs.class_id,
        cs.session_number;


      -- Result set 3: Total number of classes belonging to this teacher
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

module.exports.assignClassSessions = async (
  classId,
  teacherId,
  sessions,
  finalQuiz,
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;
  let transactionCommitted = false;

  // Validate YYYY-MM-DD calendar dates.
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

    // Lock the class row and verify ownership.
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
        WHERE class_id = @classId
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

    // Validate regular sessions.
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

    // Validate final quiz fields.
    if (
      !finalQuiz ||
      !isValidDate(finalQuiz.finalQuizDate) ||
      typeof finalQuiz.finalQuizStartTime !== "string" ||
      typeof finalQuiz.finalQuizEndTime !== "string" ||
      !timeRegex.test(finalQuiz.finalQuizStartTime) ||
      !timeRegex.test(finalQuiz.finalQuizEndTime)
    ) {
      throw new Error("INVALID_FINAL_QUIZ_DETAILS");
    }

    // Calculate the difference in calendar days.
    const lastSessionDate = new Date(
      `${sessions[sessions.length - 1].sessionDate}T00:00:00Z`,
    );

    const quizDate = new Date(`${finalQuiz.finalQuizDate}T00:00:00Z`);

    const daysAfterLastSession =
      (quizDate.getTime() - lastSessionDate.getTime()) / (1000 * 60 * 60 * 24);

    if (daysAfterLastSession < 1 || daysAfterLastSession > 7) {
      throw new Error("INVALID_FINAL_QUIZ_DATE");
    }

    if (
      toMinutes(finalQuiz.finalQuizEndTime) <=
      toMinutes(finalQuiz.finalQuizStartTime)
    ) {
      throw new Error("INVALID_FINAL_QUIZ_TIME");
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

    // Insert all sessions.
    for (const session of sessions) {
      const isLastSession = session.sessionNumber === sessions.length;

      const request = new sql.Request(transaction)
        .input("sessionNumber", sql.Int, session.sessionNumber)
        .input("sessionDate", sql.Date, session.sessionDate)
        .input("startTime", sql.VarChar(5), session.startTime)
        .input("endTime", sql.VarChar(5), session.endTime)
        .input("classId", sql.Int, classId)
        .input(
          "finalQuizDate",
          sql.Date,
          isLastSession ? finalQuiz.finalQuizDate : null,
        )
        .input(
          "finalQuizStartTime",
          sql.VarChar(5),
          isLastSession ? finalQuiz.finalQuizStartTime : null,
        )
        .input(
          "finalQuizEndTime",
          sql.VarChar(5),
          isLastSession ? finalQuiz.finalQuizEndTime : null,
        );

      await request.query(`
        UPDATE dbo.ClassSessions
        SET
            session_date = @sessionDate,
            start_time = @startTime,
            end_time = @endTime
        WHERE
            class_id = @classId
            AND session_number = @sessionNumber;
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
        // Preserve the original error.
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
          cs.end_time,
          cs.final_quiz_date,
          cs.final_quiz_start_time,
          cs.final_quiz_end_time
      FROM dbo.ClassSessions AS cs
      INNER JOIN dbo.Classes AS cl
        ON cl.class_id = cs.class_id
      WHERE
        cs.class_id = @classId
        AND cl.teacher_id = @teacherId
      ORDER BY cs.session_number ASC;
    `);
};
// UPDATE ONE ASSIGNED SESSION
module.exports.updateClassSession = async (
  classId,
  sessionId,
  teacherId,
  { sessionDate, startTime, endTime },
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;

  const toDateString = (value) => {
    if (value instanceof Date) {
      return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);
  };

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    transactionStarted = true;

    // Lock the class row and verify ownership.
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
        WHERE class_id = @classId
          AND teacher_id = @teacherId;
      `);

    if (classResult.recordset.length !== 1) {
      throw new Error("CLASS_NOT_FOUND");
    }

    const classInfo = classResult.recordset[0];

    if (classInfo.status !== "Approved") {
      throw new Error("CLASS_NOT_APPROVED");
    }

    const classStart = toDateString(classInfo.start_date);
    const classEnd = toDateString(classInfo.end_date);

    if (sessionDate < classStart || sessionDate > classEnd) {
      throw new Error("INVALID_SESSION_DATE");
    }

    // Lock all sessions for this class.
    const sessionsResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        SELECT
          session_id,
          session_number,
          session_date
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
        ORDER BY session_number;
      `);

    const existingSessions = sessionsResult.recordset;

    if (existingSessions.length !== classInfo.number_of_sessions) {
      throw new Error("SESSIONS_NOT_ASSIGNED");
    }

    const currentIndex = existingSessions.findIndex(
      (session) => session.session_id === sessionId,
    );

    if (currentIndex === -1) {
      throw new Error("SESSION_NOT_FOUND");
    }

    const previousSession =
      currentIndex > 0 ? existingSessions[currentIndex - 1] : null;

    const nextSession =
      currentIndex < existingSessions.length - 1
        ? existingSessions[currentIndex + 1]
        : null;

    if (
      previousSession &&
      sessionDate <= toDateString(previousSession.session_date)
    ) {
      throw new Error("INVALID_SESSION_ORDER");
    }

    if (nextSession && sessionDate >= toDateString(nextSession.session_date)) {
      throw new Error("INVALID_SESSION_ORDER");
    }

    // Update only the selected session belonging to this class.
    await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("sessionId", sql.Int, sessionId)
      .input("sessionDate", sql.Date, sessionDate)
      .input("startTime", sql.VarChar(5), startTime)
      .input("endTime", sql.VarChar(5), endTime).query(`
        UPDATE dbo.ClassSessions
        SET
          session_date = @sessionDate,
          start_time = CONVERT(TIME(0), @startTime),
          end_time = CONVERT(TIME(0), @endTime)
        WHERE
          class_id = @classId
          AND session_id = @sessionId;
      `);

    await transaction.commit();

    return { success: true };
  } catch (error) {
    if (transactionStarted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        // Preserve the original error.
      }
    }

    throw error;
  }
};
// DELETE ONE PLANNED OR ASSIGNED SESSION
module.exports.deleteClassSession = async (
  classId,
  sessionNumber,
  teacherId,
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    transactionStarted = true;

    // Lock and verify the class.
    const classResult = await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("teacherId", sql.Int, teacherId).query(`
        SELECT
          class_id,
          number_of_sessions,
          status
        FROM dbo.Classes WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
          AND teacher_id = @teacherId;
      `);

    if (classResult.recordset.length !== 1) {
      throw new Error("CLASS_NOT_FOUND");
    }

    const classInfo = classResult.recordset[0];
    if (classInfo.status !== "Approved") {
      throw new Error("CLASS_NOT_APPROVED");
    }
    const currentCount = classInfo.number_of_sessions;

    if (currentCount <= 1) {
      throw new Error("LAST_SESSION");
    }

    // Lock all persisted sessions for this class.
    const sessionsResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        SELECT
          session_id,
          session_number
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
        ORDER BY session_number;
      `);

    const existingSessions = sessionsResult.recordset;

    // No database session rows means scheduling has not been submitted.
    // In that case, the session exists only as a planned React row.
    if (existingSessions.length === 0) {
      await new sql.Request(transaction)
        .input("classId", sql.Int, classId)
        .input("sessionNumber", sql.Int, sessionNumber)
        .input("currentCount", sql.Int, currentCount).query(`
          IF @sessionNumber < 1 OR @sessionNumber > @currentCount
            THROW 50002, 'SESSION_NOT_FOUND', 1;

          UPDATE dbo.Classes
          SET number_of_sessions = number_of_sessions - 1
          WHERE class_id = @classId
            AND number_of_sessions = @currentCount;
        `);
    } else {
      // If sessions are persisted, all of them must exist.
      if (existingSessions.length !== currentCount) {
        throw new Error("INVALID_SESSION_STATE");
      }

      const selectedSession = existingSessions.find(
        (session) => session.session_number === sessionNumber,
      );

      if (!selectedSession) {
        throw new Error("SESSION_NOT_FOUND");
      }

      // Delete the selected session.
      await new sql.Request(transaction)
        .input("classId", sql.Int, classId)
        .input("sessionId", sql.Int, selectedSession.session_id).query(`
          DELETE FROM dbo.ClassSessions
          WHERE class_id = @classId
            AND session_id = @sessionId;
        `);

      // Move remaining numbers temporarily to a higher positive range.
      // This avoids unique-key conflicts during renumbering.
      const offset = currentCount * 2 + 10;

      await new sql.Request(transaction)
        .input("classId", sql.Int, classId)
        .input("offset", sql.Int, offset).query(`
          UPDATE dbo.ClassSessions
          SET session_number = session_number + @offset
          WHERE class_id = @classId;
        `);

      // Assign consecutive numbers: 1, 2, 3, ...
      const remainingSessions = await new sql.Request(transaction).input(
        "classId",
        sql.Int,
        classId,
      ).query(`
          SELECT session_id
          FROM dbo.ClassSessions
          WHERE class_id = @classId
          ORDER BY session_number;
        `);

      for (let index = 0; index < remainingSessions.recordset.length; index++) {
        await new sql.Request(transaction)
          .input(
            "sessionId",
            sql.Int,
            remainingSessions.recordset[index].session_id,
          )
          .input("sessionNumber", sql.Int, index + 1).query(`
            UPDATE dbo.ClassSessions
            SET session_number = @sessionNumber
            WHERE session_id = @sessionId;
          `);
      }

      // Decrease the class session count.
      await new sql.Request(transaction)
        .input("classId", sql.Int, classId)
        .input("currentCount", sql.Int, currentCount).query(`
          UPDATE dbo.Classes
          SET number_of_sessions = number_of_sessions - 1
          WHERE class_id = @classId
            AND number_of_sessions = @currentCount;
        `);
    }

    await transaction.commit();

    return { success: true };
  } catch (error) {
    if (transactionStarted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        // Preserve the original error.
      }
    }

    throw error;
  }
};

module.exports.updateFinalQuiz = async (
  classId,
  teacherId,
  { finalQuizDate, finalQuizStartTime, finalQuizEndTime },
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;
  let transactionCommitted = false;

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    transactionStarted = true;

    // Verify ownership and class approval.
    const classResult = await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("teacherId", sql.Int, teacherId).query(`
        SELECT class_id, status
        FROM dbo.Classes WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
          AND teacher_id = @teacherId;
      `);

    if (classResult.recordset.length !== 1) {
      throw new Error("CLASS_NOT_FOUND");
    }

    if (classResult.recordset[0].status !== "Approved") {
      throw new Error("CLASS_NOT_APPROVED");
    }

    // Lock and retrieve the last session.
    const sessionResult = await new sql.Request(transaction).input(
      "classId",
      sql.Int,
      classId,
    ).query(`
        SELECT TOP (1)
          session_id,
          session_date
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
        ORDER BY session_number DESC;
      `);

    if (sessionResult.recordset.length === 0) {
      throw new Error("SESSIONS_NOT_ASSIGNED");
    }

    const lastSession = sessionResult.recordset[0];

    const lastDate = new Date(
      `${lastSession.session_date.toISOString().slice(0, 10)}T00:00:00Z`,
    );

    const quizDate = new Date(`${finalQuizDate}T00:00:00Z`);

    const daysDifference =
      (quizDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24);

    if (daysDifference < 1 || daysDifference > 7) {
      throw new Error("INVALID_FINAL_QUIZ_DATE");
    }

    const toMinutes = (time) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };

    if (toMinutes(finalQuizEndTime) <= toMinutes(finalQuizStartTime)) {
      throw new Error("INVALID_FINAL_QUIZ_TIME");
    }

    // Update the quiz information in the last session row.
    await new sql.Request(transaction)
      .input("sessionId", sql.Int, lastSession.session_id)
      .input("finalQuizDate", sql.Date, finalQuizDate)
      .input("finalQuizStartTime", sql.VarChar(5), finalQuizStartTime)
      .input("finalQuizEndTime", sql.VarChar(5), finalQuizEndTime).query(`
        UPDATE dbo.ClassSessions
        SET
          final_quiz_date = @finalQuizDate,
          final_quiz_start_time =
            CONVERT(TIME(0), @finalQuizStartTime),
          final_quiz_end_time =
            CONVERT(TIME(0), @finalQuizEndTime)
        WHERE session_id = @sessionId;
      `);

    await transaction.commit();
    transactionCommitted = true;

    return { success: true };
  } catch (error) {
    if (transactionStarted && !transactionCommitted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        // Preserve the original error.
      }
    }

    throw error;
  }
};

module.exports.saveClassZoomUrls = async (
  classId,
  teacherId,
  sessions,
) => {
  const pool = await connectDB();
  const transaction = new sql.Transaction(pool);

  let transactionStarted = false;

  try {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    transactionStarted = true;

    // Lock the class and verify that it belongs to this teacher.
    const classResult = await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .input("teacherId", sql.Int, teacherId)
      .query(`
        SELECT
          cl.class_id,
          cl.number_of_sessions,
          cl.status,
          quiz.final_quiz_date,

          CASE
            WHEN CAST(
              SYSDATETIMEOFFSET()
              AT TIME ZONE 'Eastern Standard Time'
              AS DATE
            ) > quiz.final_quiz_date
            THEN 1
            ELSE 0
          END AS isFinished

        FROM dbo.Classes AS cl WITH (UPDLOCK, HOLDLOCK)

        OUTER APPLY (
          SELECT TOP 1
            cs.final_quiz_date
          FROM dbo.ClassSessions AS cs
          WHERE cs.class_id = cl.class_id
            AND cs.final_quiz_date IS NOT NULL
          ORDER BY cs.session_number DESC
        ) AS quiz

        WHERE
          cl.class_id = @classId
          AND cl.teacher_id = @teacherId;
      `);

    if (classResult.recordset.length !== 1) {
      throw new Error("CLASS_NOT_FOUND");
    }

    const classInfo = classResult.recordset[0];

    if (classInfo.status !== "Approved") {
      throw new Error("CLASS_NOT_APPROVED");
    }

    if (!classInfo.final_quiz_date) {
      throw new Error("QUIZ_DATE_NOT_ASSIGNED");
    }

    if (classInfo.isFinished) {
      throw new Error("CLASS_ALREADY_FINISHED");
    }

    if (
      !Array.isArray(sessions) ||
      sessions.length !== classInfo.number_of_sessions
    ) {
      throw new Error("INVALID_SESSION_COUNT");
    }

    // Lock and retrieve the actual sessions belonging to this class.
    const sessionsResult = await new sql.Request(transaction)
      .input("classId", sql.Int, classId)
      .query(`
        SELECT session_id
        FROM dbo.ClassSessions WITH (UPDLOCK, HOLDLOCK)
        WHERE class_id = @classId
        ORDER BY session_number;
      `);

    const existingSessions = sessionsResult.recordset;

    if (existingSessions.length !== classInfo.number_of_sessions) {
      throw new Error("INVALID_SESSION_COUNT");
    }

    // Verify that every submitted session ID belongs to this class.
    const submittedIds = sessions.map((session) => session.sessionId);

    if (
      new Set(submittedIds).size !== submittedIds.length ||
      existingSessions.some(
        (session) => !submittedIds.includes(session.session_id),
      )
    ) {
      throw new Error("INVALID_SESSION_IDS");
    }

    // Update the Zoom URL of every session.
    for (const session of sessions) {
      await new sql.Request(transaction)
        .input("classId", sql.Int, classId)
        .input("sessionId", sql.Int, session.sessionId)
        .input("zoomUrl", sql.NVarChar(2048), session.zoomUrl)
        .query(`
          UPDATE dbo.ClassSessions
          SET zoom_url = @zoomUrl
          WHERE
            class_id = @classId
            AND session_id = @sessionId;
        `);
    }

    await transaction.commit();

    return { success: true };
  } catch (error) {
    if (transactionStarted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        // Preserve the original error.
      }
    }

    throw error;
  }
};
