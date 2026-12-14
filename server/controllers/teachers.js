const Teachers = require("../models/teachers");
const catchAsync = require("../utils/catchAsync");

module.exports.getMyApprovedSchools = catchAsync(async (req, res) => {
  const teacherId = req.session.user_id;

  const result = await Teachers.getMyApprovedSchools(teacherId);

  return res.status(200).json({
    success: true,
    schools: result.recordset,
  });
});

module.exports.getEligibleSubjects = catchAsync(async (req, res) => {
  const teacherId = req.session.user_id;
  const schoolId = Number(req.params.schoolId);

  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid school ID.",
    });
  }

  const result = await Teachers.getEligibleSubjects(teacherId, schoolId);

  return res.status(200).json({
    success: true,
    subjects: result.recordset,
  });
});

module.exports.createClass = catchAsync(async (req, res) => {
  const teacherId = req.session.user_id;

  const {
    className,
    schoolId,
    subjectId,
    capacity,
    numberOfSessions,
    startDate,
    endDate,
  } = req.body || {};

  if (!className || !className.trim()) {
    return res.status(400).json({
      success: false,
      message: "Class name is required.",
    });
  }

  if (!Number.isInteger(Number(schoolId)) || Number(schoolId) <= 0) {
    return res.status(400).json({
      success: false,
      message: "Please select a valid school.",
    });
  }

  if (!Number.isInteger(Number(subjectId)) || Number(subjectId) <= 0) {
    return res.status(400).json({
      success: false,
      message: "Please select a valid subject.",
    });
  }

  if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
    return res.status(400).json({
      success: false,
      message: "Capacity must be a positive integer.",
    });
  }
  // Validate the number of sessions.
  if (
    !Number.isSafeInteger(Number(numberOfSessions)) ||
    Number(numberOfSessions) <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: "The number of sessions must be a positive integer.",
    });
  }
  // Validate the date format (YYYY-MM-DD).
  const isValidDateFormat = (value) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

  if (!isValidDateFormat(startDate) || !isValidDateFormat(endDate)) {
    return res.status(400).json({
      success: false,
      message: "Please provide valid start and end dates.",
    });
  }
  // Calculate the number of days between the dates.
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  const daysBetween = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);

  if (daysBetween <= 0) {
    return res.status(400).json({
      success: false,
      message: "The end date must be after the start date.",
    });
  }
  if (Number(numberOfSessions) >= daysBetween) {
    return res.status(400).json({
      success: false,
      message: `The number of sessions must be less than the ${daysBetween} days between the start and end dates.`,
    });
  }
  const result = await Teachers.createClass({
    teacherId: req.session.user_id,
    className: className.trim(),
    schoolId,
    subjectId,
    capacity,
    numberOfSessions: Number(numberOfSessions),
    startDate,
    endDate,
  });

  return res.status(201).json({
    success: true,
    message: "Your class has been submitted for principal approval.",
    classId: result.recordset[0].class_id,
  });
});
// GET ALL CLASSES BELONGING TO THE LOGGED-IN TEACHER
module.exports.getMyClasses = catchAsync(async (req, res) => {
  const page = Number(req.query.page) || 1;

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid page number.",
    });
  }

  const pageSize = 6;
  const result = await Teachers.getMyClasses(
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
});
// TEACHER: REQUEST RECONSIDERATION OF A DENIED CLASS
module.exports.requestClassReconsideration = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);
  const { reconsiderationMessage } = req.body || {};

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  if (
    typeof reconsiderationMessage !== "string" ||
    !reconsiderationMessage.trim() ||
    reconsiderationMessage.trim().length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Please provide a reconsideration message (maximum 1000 characters).",
    });
  }

  const result = await Teachers.requestClassReconsideration(
    classId,
    req.session.user_id,
    reconsiderationMessage.trim(),
  );

  if (result.recordset[0].affectedRows !== 1) {
    return res.status(409).json({
      success: false,
      message:
        "This class cannot be reconsidered. It may not belong to you or may no longer be denied.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Your reconsideration request has been submitted successfully.",
  });
});
