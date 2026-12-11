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
