
const { connectDB, sql } = require("../config/db");

const Principals = {
  // 1. Get schools belonging to the logged-in principal.
  getMySchools: async (principalId) => {
    const pool = await connectDB();

    const result = await pool
      .request()
      .input("principalId", sql.Int, principalId)
      .query(`
        SELECT
          id AS school_id,
          school_name
        FROM dbo.Schools
        WHERE principal_id = @principalId
        ORDER BY school_name;
      `);

    return result.recordset;
  },

  // 2. Get teachers approved for a particular school.
  getApprovedTeachers: async (principalId, schoolId) => {
    const pool = await connectDB();

    const result = await pool
      .request()
      .input("principalId", sql.Int, principalId)
      .input("schoolId", sql.Int, schoolId)
      .query(`
        SELECT DISTINCT
          u.user_id AS teacher_id,
          u.username
        FROM dbo.Schools s
        INNER JOIN dbo.SchoolTeacherApplications sta
          ON sta.school_id = s.id
        INNER JOIN dbo.Users u
          ON u.user_id = sta.teacher_id
        WHERE
          s.id = @schoolId
          AND s.principal_id = @principalId
          AND sta.status = 'Approved'
        ORDER BY u.username;
      `);

    return result.recordset;
  },

  // 3. Get subjects supported by both the school and teacher.
  getEligibleSubjects: async (principalId, schoolId, teacherId) => {
    const pool = await connectDB();

    const result = await pool
      .request()
      .input("principalId", sql.Int, principalId)
      .input("schoolId", sql.Int, schoolId)
      .input("teacherId", sql.Int, teacherId)
      .query(`
        SELECT DISTINCT
          sub.subject_id,
          sub.subject_name,
          cat.category_name
        FROM dbo.Schools s
        INNER JOIN dbo.SchoolTeacherApplications sta
          ON sta.school_id = s.id
        INNER JOIN dbo.SchoolSubjects ss
          ON ss.school_id = s.id
        INNER JOIN dbo.TeacherExpertise te
          ON te.teacher_id = sta.teacher_id
          AND te.subject_id = ss.subject_id
        INNER JOIN dbo.Subjects sub
          ON sub.subject_id = ss.subject_id
        INNER JOIN dbo.SubjectCategories cat
          ON cat.category_id = sub.category_id
        WHERE
          s.id = @schoolId
          AND s.principal_id = @principalId
          AND sta.teacher_id = @teacherId
          AND sta.status = 'Approved'
        ORDER BY cat.category_name, sub.subject_name;
      `);

    return result.recordset;
  },

  // 4. Create a class and all its planned session rows.
  createClass: async ({
    principalId,
    schoolId,
    teacherId,
    subjectId,
    className,
    capacity,
    numberOfSessions,
    startDate,
    endDate,
    finalQuizDate,
  }) => {
    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    try {
      await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

      // Verify that the principal owns the school and that
      // the teacher is approved for that school.
      const eligibility = await new sql.Request(transaction)
        .input("principalId", sql.Int, principalId)
        .input("schoolId", sql.Int, schoolId)
        .input("teacherId", sql.Int, teacherId)
        .input("subjectId", sql.Int, subjectId)
        .query(`
          SELECT
            s.id AS school_id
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
        throw new Error(
          "The selected school, teacher, or subject is not eligible."
        );
      }

      // Insert the class. It is immediately Approved because
      // principal-created classes do not require Admin approval.
      const insertedClass = await new sql.Request(transaction)
        .input("className", sql.NVarChar(200), className.trim())
        .input("capacity", sql.Int, capacity)
        .input("subjectId", sql.Int, subjectId)
        .input("teacherId", sql.Int, teacherId)
        .input("schoolId", sql.Int, schoolId)
        .input("numberOfSessions", sql.Int, numberOfSessions)
        .input("startDate", sql.Date, startDate)
        .input("endDate", sql.Date, endDate)
        .query(`
          INSERT INTO dbo.Classes (
            class_name,
            capacity,
            subject_id,
            teacher_id,
            school_id,
            status,
            request_type,
            created_at,
            number_of_sessions,
            start_date,
            end_date
          )
          OUTPUT INSERTED.class_id
          VALUES (
            @className,
            @capacity,
            @subjectId,
            @teacherId,
            @schoolId,
            'Approved',
            'New',
            SYSUTCDATETIME(),
            @numberOfSessions,
            @startDate,
            @endDate
          );
        `);

      const classId = insertedClass.recordset[0].class_id;

      // Create exactly the requested number of session rows.
      // The quiz date is stored only on the final session row.
      for (let sessionNumber = 1;
        sessionNumber <= numberOfSessions;
        sessionNumber++
      ) {
        await new sql.Request(transaction)
          .input("classId", sql.Int, classId)
          .input("sessionNumber", sql.Int, sessionNumber)
          .input(
            "finalQuizDate",
            sql.Date,
            sessionNumber === numberOfSessions ? finalQuizDate : null
          )
          .query(`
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
              NULL,
              NULL,
              NULL,
              @finalQuizDate,
              NULL,
              NULL
            );
          `);
      }

      await transaction.commit();

      return { classId };
    } catch (error) {
      if (transaction._aborted !== true) {
        try {
          await transaction.rollback();
        } catch (rollbackError) {
          // Preserve the original error.
        }
      }

      throw error;
    }
  },
};

module.exports = Principals;
