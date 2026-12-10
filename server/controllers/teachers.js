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

  const { className, schoolId, subjectId, capacity } = req.body;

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

  const result = await Teachers.createClass({
    teacherId,
    className: className.trim(),
    schoolId: Number(schoolId),
    subjectId: Number(subjectId),
    capacity: Number(capacity),
  });

  return res.status(201).json({
    success: true,
    message: "Your class has been submitted for principal approval.",
    classId: result.recordset[0].class_id,
  });
});
