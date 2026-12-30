const SchoolTeacherApplications = require("../models/schoolTeacherApplications");
// 1. TEACHER: GET APPROVED SCHOOLS
module.exports.getApprovedSchools = async (req, res) => {
  const page = Number(req.query.page) || 1;

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({
      error: "Invalid page number.",
    });
  }

  const result = await SchoolTeacherApplications.getApprovedSchools(
    req.session.user_id,
    page,
    6,
  );

  // Convert each school's subject IDs into an array of numbers
  const schools = result.recordsets[0].map((school) => ({
    ...school,
    subjects: school.school_subject_ids
      ? school.school_subject_ids.split(",").map(Number)
      : [],
  }));

  // Get the teacher's expertise subject IDs
  const teacherExpertise = result.recordsets[1].map(
    (subject) => subject.subject_id,
  );

  const totalSchools = result.recordsets[2][0].totalSchools;

  return res.status(200).json({
    schools,
    teacherExpertise,
    totalSchools,
    currentPage: page,
    totalPages: Math.ceil(totalSchools / 6),
  });
};
// 2. TEACHER: APPLY TO SCHOOL
module.exports.applyToSchool = async (req, res) => {
  const schoolId = Number(req.params.schoolId);

  if (!Number.isSafeInteger(schoolId) || schoolId < 1) {
    return res.status(400).json({
      error: "Invalid school ID.",
    });
  }

  try {
    await SchoolTeacherApplications.applyToSchool(
      schoolId,
      req.session.user_id,
    );

    return res.status(200).json({
      message: "Your application has been submitted.",
    });
  } catch (error) {
    if (error.number === 50002) {
      return res.status(404).json({
        error: "School not found.",
      });
    }

    if (error.number === 50003 || error.number === 50004) {
      return res.status(409).json({
        error: error.message,
      });
    }

    throw error;
  }
};
// 3. TEACHER: REQUEST RECONSIDERATION
module.exports.requestReconsideration = async (req, res) => {
  const schoolId = Number(req.params.schoolId);

  const { reconsiderationMessage } = req.body || {};

  if (!Number.isSafeInteger(schoolId) || schoolId < 1) {
    return res.status(400).json({
      error: "Invalid school ID.",
    });
  }

  if (
    typeof reconsiderationMessage !== "string" ||
    !reconsiderationMessage.trim() ||
    reconsiderationMessage.trim().length > 1000
  ) {
    return res.status(400).json({
      error:
        "Please provide a reconsideration message (maximum 1000 characters).",
    });
  }

  const result = await SchoolTeacherApplications.requestReconsideration(
    schoolId,
    req.session.user_id,
    reconsiderationMessage.trim(),
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "Your application cannot be reconsidered.",
    });
  }

  return res.status(200).json({
    message: "Your reconsideration request has been submitted.",
  });
};
// 4. TEACHER: RESIGN
module.exports.resignFromSchool = async (req, res) => {
  const schoolId = Number(req.params.schoolId);

  if (!Number.isSafeInteger(schoolId) || schoolId < 1) {
    return res.status(400).json({
      error: "Invalid school ID.",
    });
  }

  const result = await SchoolTeacherApplications.resignFromSchool(
    schoolId,
    req.session.user_id,
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "You are not currently accepted in this school.",
    });
  }

  return res.status(200).json({
    message: "You have successfully resigned from this school.",
  });
};
// 5. PRINCIPAL: GET PENDING APPLICATIONS
module.exports.getPendingTeacherApplications = async (req, res) => {
  const schoolId = Number(req.params.schoolId);
  const page = Number(req.query.page) || 1;

  if (
    !Number.isSafeInteger(schoolId) ||
    schoolId < 1 ||
    !Number.isSafeInteger(page) ||
    page < 1
  ) {
    return res.status(400).json({
      error: "Invalid school ID or page number.",
    });
  }

  const result = await SchoolTeacherApplications.getPendingTeacherApplications(
    schoolId,
    req.session.user_id,
    page,
    3,
  );

  const total = result.recordsets[1][0].totalApplications;

  return res.status(200).json({
    applications: result.recordsets[0],
    totalApplications: total,
    currentPage: page,
    totalPages: Math.ceil(total / 3),
  });
};
// 6. PRINCIPAL: GET RESIGNED TEACHERS
module.exports.getResignedTeachers = async (req, res) => {
  const schoolId = Number(req.params.schoolId);
  const page = Number(req.query.page) || 1;

  if (
    !Number.isSafeInteger(schoolId) ||
    schoolId < 1 ||
    !Number.isSafeInteger(page) ||
    page < 1
  ) {
    return res.status(400).json({
      error: "Invalid school ID or page number.",
    });
  }

  const result = await SchoolTeacherApplications.getResignedTeachers(
    schoolId,
    req.session.user_id,
    page,
    3,
  );

  const total = result.recordsets[1][0].totalResigned;

  return res.status(200).json({
    teachers: result.recordsets[0],
    totalTeachers: total,
    currentPage: page,
    totalPages: Math.ceil(total / 3),
  });
};
// 7. PRINCIPAL: APPROVE TEACHER
module.exports.approveTeacher = async (req, res) => {
  const applicationId = Number(req.params.applicationId);

  if (!Number.isSafeInteger(applicationId) || applicationId < 1) {
    return res.status(400).json({
      error: "Invalid application ID.",
    });
  }

  const result = await SchoolTeacherApplications.approveTeacher(
    applicationId,
    req.session.user_id,
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "Application not found, not owned by you, or already reviewed.",
    });
  }

  return res.status(200).json({
    message: "Teacher approved successfully.",
  });
};
// 8. PRINCIPAL: DENY TEACHER
module.exports.denyTeacher = async (req, res) => {
  const applicationId = Number(req.params.applicationId);

  const { denialMessage } = req.body || {};

  if (!Number.isSafeInteger(applicationId) || applicationId < 1) {
    return res.status(400).json({
      error: "Invalid application ID.",
    });
  }

  if (
    typeof denialMessage !== "string" ||
    !denialMessage.trim() ||
    denialMessage.trim().length > 1000
  ) {
    return res.status(400).json({
      error: "Please provide a denial message (maximum 1000 characters).",
    });
  }

  const result = await SchoolTeacherApplications.denyTeacher(
    applicationId,
    req.session.user_id,
    denialMessage.trim(),
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "Application not found, not owned by you, or already reviewed.",
    });
  }

  return res.status(200).json({
    message: "Teacher application denied successfully.",
  });
};
// 9. PRINCIPAL: GET PENDING NEW CLASSES
module.exports.getPendingNewClasses = async (req, res) => {
  const page = Number(req.query.page) || 1;

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({
      error: "Invalid page number.",
    });
  }

  const result = await SchoolTeacherApplications.getPendingNewClasses(
    req.session.user_id,
    page,
    3,
  );

  const total = result.recordsets[1][0].totalClasses;

  return res.status(200).json({
    classes: result.recordsets[0],
    totalClasses: total,
    currentPage: page,
    totalPages: Math.ceil(total / 3),
  });
};
// 10. PRINCIPAL: APPROVE A NEW CLASS
module.exports.approveClass = async (req, res) => {
  const classId = Number(req.params.classId);

  if (!Number.isSafeInteger(classId) || classId < 1) {
    return res.status(400).json({
      error: "Invalid class ID.",
    });
  }

  const result = await SchoolTeacherApplications.approveClass(
    classId,
    req.session.user_id,
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "Class not found, not owned by you, or already reviewed.",
    });
  }

  return res.status(200).json({
    message: "Class approved successfully.",
  });
};
// 11. PRINCIPAL: DENY A NEW CLASS
module.exports.denyClass = async (req, res) => {
  const classId = Number(req.params.classId);
  const { denialReason } = req.body || {};

  if (!Number.isSafeInteger(classId) || classId < 1) {
    return res.status(400).json({
      error: "Invalid class ID.",
    });
  }

  if (
    typeof denialReason !== "string" ||
    !denialReason.trim() ||
    denialReason.trim().length > 1000
  ) {
    return res.status(400).json({
      error: "Please provide a denial reason (maximum 1000 characters).",
    });
  }

  const result = await SchoolTeacherApplications.denyClass(
    classId,
    req.session.user_id,
    denialReason.trim(),
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      error: "Class not found, not owned by you, or already reviewed.",
    });
  }

  return res.status(200).json({
    message: "Class denied successfully.",
  });
};

module.exports.getPendingClassReconsiderations = async (req, res) => {
  const page = Number(req.query.page) || 1;

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid page number.",
    });
  }

  const pageSize = 3;

  const result =
    await SchoolTeacherApplications.getPendingClassReconsiderations(
      req.session.user_id,
      page,
      pageSize,
    );

  const classes = result.recordsets[0];
  const totalClasses = result.recordsets[1][0].totalClasses;

  return res.status(200).json({
    success: true,
    classes,
    totalClasses,
    currentPage: page,
    totalPages: Math.ceil(totalClasses / pageSize),
  });
};

module.exports.approveClassReconsideration = async (req, res) => {
  const classId = Number(req.params.classId);

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  const result = await SchoolTeacherApplications.approveClassReconsideration(
    classId,
    req.session.user_id,
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      success: false,
      message:
        "The reconsideration request was not found, does not belong to your school, or has already been reviewed.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Class reconsideration approved successfully.",
  });
};

module.exports.denyClassReconsideration = async (req, res) => {
  const classId = Number(req.params.classId);
  const { denialReason } = req.body || {};

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  if (
    typeof denialReason !== "string" ||
    !denialReason.trim() ||
    denialReason.trim().length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide a denial reason (maximum 1000 characters).",
    });
  }

  const result = await SchoolTeacherApplications.denyClassReconsideration(
    classId,
    req.session.user_id,
    denialReason.trim(),
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      success: false,
      message:
        "The reconsideration request was not found, does not belong to your school, or has already been reviewed.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Class reconsideration denied successfully.",
  });
};
// PRINCIPAL: GET ALL APPROVED CLASSES

module.exports.getAllApprovedClasses = async (req, res) => {
  const page = Number(req.query.page ?? 1);

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid page number.",
    });
  }

  const pageSize = 8;

  // Search
  const search = String(req.query.search ?? "").trim();

  if (search.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Search text is too long.",
    });
  }

  // Sorting
  const allowedSortValues = [
    "className",
    "subject",
    "teacher",
    "startDate",
    "endDate",
    "quizDate",
    "capacity",
    "sessions",
    "status",
  ];

  const sortBy = req.query.sortBy || "className";

  if (!allowedSortValues.includes(sortBy)) {
    return res.status(400).json({
      success: false,
      message: "Invalid sorting option.",
    });
  }

  // Filtering
  const filterBy = req.query.filterBy || "";
  const filterValue = String(req.query.filterValue ?? "").trim();

  if (!["", "subject", "status"].includes(filterBy)) {
    return res.status(400).json({
      success: false,
      message: "Invalid filtering option.",
    });
  }

  const allowedStatuses = ["Not Started", "In Progress", "Finished"];

  if (
    filterBy === "status" &&
    filterValue &&
    !allowedStatuses.includes(filterValue)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid class status.",
    });
  }

  if (filterValue.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Filter value is too long.",
    });
  }

  // Get today's date in Montreal.
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const today = `${dateParts.find((p) => p.type === "year").value}-${
    dateParts.find((p) => p.type === "month").value
  }-${dateParts.find((p) => p.type === "day").value}`;

  const result = await SchoolTeacherApplications.getAllApprovedClasses(
    req.session.user_id,
    page,
    pageSize,
    {
      search,
      sortBy,
      filterBy,
      filterValue,
      today,
    },
  );

  const classes = result.recordsets[0];
  const totalClasses = result.recordsets[1][0].totalClasses;
  const subjects = result.recordsets[2].map((item) => item.subject_name);

  return res.status(200).json({
    success: true,
    classes,
    subjects,
    totalClasses,
    currentPage: page,
    totalPages: Math.ceil(totalClasses / pageSize),
  });
};

module.exports.deleteClass = async (req, res) => {
  try {
    const principalId = req.session.user_id;
    const classId = Number(req.params.classId);

    if (!Number.isSafeInteger(classId) || classId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid class ID.",
      });
    }

    const deletedClass = await SchoolTeacherApplications.deleteClass(
      principalId,
      classId,
    );

    if (!deletedClass) {
      return res.status(404).json({
        success: false,
        message: "Class not found or you do not have permission to delete it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Class "${deletedClass.class_name}" has been deleted successfully.`,
      classId: deletedClass.class_id,
    });
  } catch (error) {
    console.error("deleteClass:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete the class.",
    });
  }
};

module.exports.getClassForEdit = async (req, res) => {
  const principalId = req.session.user_id;
  const classId = Number(req.params.classId);

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  const classData = await SchoolTeacherApplications.getClassForEdit(
    principalId,
    classId,
  );

  if (!classData) {
    return res.status(404).json({
      success: false,
      message: "Class not found or you do not have permission to edit it.",
    });
  }

  return res.status(200).json({
    success: true,
    class: classData,
  });
};

module.exports.updateClass = async (req, res) => {
  try {
    const principalId = req.session.user_id;
    const classId = Number(req.params.classId);

    if (!isPositiveInteger(classId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class ID.",
      });
    }

    const {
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
    } = req.body;

    // 1. Validate class name.

    if (
      typeof className !== "string" ||
      !className.trim() ||
      className.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid class name (maximum 200 characters).",
      });
    }

    if (!isPositiveInteger(capacity)) {
      return res.status(400).json({
        error: "Capacity must be a positive integer.",
      });
    }

    // 2. Validate teacher, subject, and session count.

    const selectedTeacherId = Number(teacherId);
    const selectedSubjectId = Number(subjectId);
    const sessionCount = Number(numberOfSessions);

    if (
      !isPositiveInteger(selectedTeacherId) ||
      !isPositiveInteger(selectedSubjectId) ||
      !isPositiveInteger(sessionCount)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Teacher, subject, and number of sessions must be valid positive integers.",
      });
    }

    // 3. Validate date formats.

    if (
      !isValidDate(startDate) ||
      !isValidDate(endDate) ||
      !isValidDate(finalQuizDate)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid class dates.",
      });
    }

    const todayString = getTodayInMontreal();

    // 4. The new class start date must be after today.

    if (startDate <= todayString) {
      return res.status(400).json({
        success: false,
        message: "The class start date must be after today.",
      });
    }

    // 5. Validate the class end date.

    const minimumEndDate = addDays(startDate, sessionCount);

    if (endDate < minimumEndDate) {
      return res.status(400).json({
        success: false,
        message:
          "The class end date must be at least the start date plus the number of sessions.",
      });
    }

    // 6. Validate the final quiz date.

    const minimumQuizDate = addDays(endDate, 1);

    if (finalQuizDate < minimumQuizDate) {
      return res.status(400).json({
        success: false,
        message:
          "The final quiz date must be at least one day after the class end date.",
      });
    }

    // 7. Validate the sessions array.

    if (!Array.isArray(sessions) || sessions.length !== sessionCount) {
      return res.status(400).json({
        success: false,
        message:
          "The number of submitted sessions must match the number of class sessions.",
      });
    }

    let previousSessionDate = "";

    for (let index = 0; index < sessions.length; index++) {
      const session = sessions[index];

      if (!session || Number(session.sessionNumber) !== index + 1) {
        return res.status(400).json({
          success: false,
          message: `Invalid session number at row ${index + 1}.`,
        });
      }

      if (!isValidDate(session.sessionDate)) {
        return res.status(400).json({
          success: false,
          message: `Please provide a valid date for Session ${index + 1}.`,
        });
      }

      if (session.sessionDate < startDate || session.sessionDate > endDate) {
        return res.status(400).json({
          success: false,
          message: `Session ${index + 1} must be between the class start and end dates.`,
        });
      }

      if (previousSessionDate && session.sessionDate <= previousSessionDate) {
        return res.status(400).json({
          success: false,
          message: `Session ${index + 1} must be at least one day after the previous session.`,
        });
      }

      if (!hasMinimumDuration(session.startTime, session.endTime)) {
        return res.status(400).json({
          success: false,
          message: `Session ${index + 1} must have an end time at least one hour after its start time.`,
        });
      }

      previousSessionDate = session.sessionDate;
    }

    // 8. Validate final quiz times.

    if (
      !finalQuizTimes ||
      !hasMinimumDuration(finalQuizTimes.startTime, finalQuizTimes.endTime)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "The final quiz must have an end time at least one hour after its start time.",
      });
    }

    // 9. Update the class and its sessions.

    const updatedClass = await SchoolTeacherApplications.updateClass(
      principalId,
      classId,
      {
        className: className.trim(),
        teacherId: selectedTeacherId,
        subjectId: selectedSubjectId,
        capacity,
        numberOfSessions: sessionCount,
        startDate,
        endDate,
        finalQuizDate,
        sessions,
        finalQuizTimes,
      },
      todayString,
    );

    if (!updatedClass) {
      return res.status(404).json({
        success: false,
        message: "Class not found or you do not have permission to edit it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Class updated successfully.",
      class: updatedClass,
    });
  } catch (error) {
    console.error("updateClass:", error);

    if (error.code === "CLASS_ALREADY_STARTED") {
      return res.status(409).json({
        success: false,
        message: "This class has already started and can no longer be edited.",
      });
    }

    if (error.code === "INELIGIBLE_TEACHER_OR_SUBJECT") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({
        success: false,
        message: "A class with this name already exists in this school.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not update the class.",
    });
  }
};

const isPositiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

const addDays = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
};

const isValidTime = (time) =>
  typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

const hasMinimumDuration = (startTime, endTime) => {
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    return false;
  }

  const [startHours, startMinutes] = startTime.split(":").map(Number);
  const [endHours, endMinutes] = endTime.split(":").map(Number);

  const start = startHours * 60 + startMinutes;
  const end = endHours * 60 + endMinutes;

  return end - start >= 60;
};

const getTodayInMontreal = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
};
