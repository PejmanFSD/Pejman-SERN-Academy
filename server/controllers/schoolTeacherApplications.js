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

  const result = await SchoolTeacherApplications.getAllApprovedClasses(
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
