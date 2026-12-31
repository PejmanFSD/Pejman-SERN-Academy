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
  const sessions = result.recordsets[1];
  const totalClasses = result.recordsets[2][0].totalClasses;

  // Group sessions by their class_id.
  const sessionsByClass = {};

  sessions.forEach((session) => {
    if (!sessionsByClass[session.class_id]) {
      sessionsByClass[session.class_id] = [];
    }

    sessionsByClass[session.class_id].push({
      session_id: session.session_id,
      session_number: session.session_number,
      zoom_url: session.zoom_url,
    });
  });

  // Attach the sessions array to each class.
  const classesWithSessions = classes.map((classItem) => ({
    ...classItem,
    sessions: sessionsByClass[classItem.class_id] || [],
  }));

  return res.status(200).json({
    success: true,
    classes: classesWithSessions,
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

module.exports.getClassDetails = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  const result = await Teachers.getClassDetails(classId, req.session.user_id);

  if (result.recordsets[0].length === 0) {
    return res.status(404).json({
      success: false,
      message: "Class not found.",
    });
  }

  return res.status(200).json({
    success: true,
    class: result.recordsets[0][0],
    sessions: result.recordsets[1],
  });
});

module.exports.assignClassSessions = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);
  const { sessions, finalQuiz } = req.body || {};

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  if (!Array.isArray(sessions) || sessions.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Please provide all class sessions.",
    });
  }
  // Validate session numbers, dates and times.
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

  const isValidDate = (value) => {
    if (typeof value !== "string" || !dateRegex.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };
  if (
    !finalQuiz ||
    !isValidDate(finalQuiz.finalQuizDate) ||
    typeof finalQuiz.finalQuizStartTime !== "string" ||
    typeof finalQuiz.finalQuizEndTime !== "string" ||
    !timeRegex.test(finalQuiz.finalQuizStartTime) ||
    !timeRegex.test(finalQuiz.finalQuizEndTime)
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide valid final quiz details.",
    });
  }
  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  if (
    toMinutes(finalQuiz.finalQuizEndTime) <=
    toMinutes(finalQuiz.finalQuizStartTime)
  ) {
    return res.status(400).json({
      success: false,
      message: "The final quiz end time must be later than its start time.",
    });
  }

  // Sort a copy by session number.
  const orderedSessions = [...sessions].sort(
    (a, b) => Number(a.sessionNumber) - Number(b.sessionNumber),
  );

  const lastSessionDate =
    orderedSessions[orderedSessions.length - 1].sessionDate;

  const daysAfterLastSession =
    (new Date(`${finalQuiz.finalQuizDate}T00:00:00Z`) -
      new Date(`${lastSessionDate}T00:00:00Z`)) /
    (1000 * 60 * 60 * 24);

  if (daysAfterLastSession < 1 || daysAfterLastSession > 7) {
    return res.status(400).json({
      success: false,
      message:
        "The final quiz must take place between 1 and 7 days after the last session.",
    });
  }

  let previousDate = null;

  for (let i = 0; i < orderedSessions.length; i++) {
    const session = orderedSessions[i];

    if (
      !Number.isSafeInteger(Number(session.sessionNumber)) ||
      Number(session.sessionNumber) !== i + 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Session numbers must be consecutive, starting from 1.",
      });
    }

    if (!isValidDate(session.sessionDate)) {
      return res.status(400).json({
        success: false,
        message: `Please provide a valid date for Session ${i + 1}.`,
      });
    }

    if (
      typeof session.startTime !== "string" ||
      typeof session.endTime !== "string" ||
      !timeRegex.test(session.startTime) ||
      !timeRegex.test(session.endTime)
    ) {
      return res.status(400).json({
        success: false,
        message: `Please provide valid start and end times for Session ${i + 1}.`,
      });
    }

    if (previousDate && session.sessionDate <= previousDate) {
      return res.status(400).json({
        success: false,
        message: `Session ${i + 1} must take place after Session ${i}.`,
      });
    }

    const duration = toMinutes(session.endTime) - toMinutes(session.startTime);

    if (duration < 60) {
      return res.status(400).json({
        success: false,
        message: `Session ${i + 1} must last at least one hour, and its end time must be later than its start time.`,
      });
    }

    previousDate = session.sessionDate;
  }

  const result = await Teachers.getClassDetails(classId, req.session.user_id);

  if (result.recordsets[0].length === 0) {
    return res.status(404).json({
      success: false,
      message: "Class not found.",
    });
  }

  const classInfo = result.recordsets[0][0];

  if (classInfo.status !== "Approved") {
    return res.status(400).json({
      success: false,
      message: "Only approved classes can have sessions assigned.",
    });
  }

  if (sessions.length !== classInfo.number_of_sessions) {
    return res.status(400).json({
      success: false,
      message: `This class requires exactly ${classInfo.number_of_sessions} sessions.`,
    });
  }

  const classStart = new Date(classInfo.start_date).toISOString().slice(0, 10);
  const classEnd = new Date(classInfo.end_date).toISOString().slice(0, 10);

  if (
    orderedSessions.some(
      (session) =>
        session.sessionDate < classStart || session.sessionDate > classEnd,
    )
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Every session date must be within the class start and end dates.",
    });
  }

  try {
    await Teachers.assignClassSessions(
      classId,
      req.session.user_id,
      orderedSessions,
      finalQuiz,
    );

    return res.status(201).json({
      success: true,
      message:
        "All class sessions and the final quiz have been assigned successfully.",
    });
  } catch (error) {
    if (error.message === "CLASS_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Class not found.",
      });
    }

    if (error.message === "CLASS_NOT_APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved classes can have sessions assigned.",
      });
    }

    if (error.message === "INVALID_SESSION_COUNT") {
      return res.status(400).json({
        success: false,
        message: "The number of sessions does not match the class requirement.",
      });
    }

    if (error.message === "SESSIONS_ALREADY_ASSIGNED") {
      return res.status(409).json({
        success: false,
        message: "Sessions have already been assigned to this class.",
      });
    }

    if (error.message === "INVALID_FINAL_QUIZ_DETAILS") {
      return res.status(400).json({
        success: false,
        message: "Please provide valid final quiz details.",
      });
    }

    if (error.message === "INVALID_FINAL_QUIZ_DATE") {
      return res.status(400).json({
        success: false,
        message:
          "The final quiz must take place between 1 and 7 days after the last session.",
      });
    }

    if (error.message === "INVALID_FINAL_QUIZ_TIME") {
      return res.status(400).json({
        success: false,
        message: "The final quiz end time must be later than its start time.",
      });
    }

    if (
      error.message === "INVALID_SESSION_NUMBER" ||
      error.message === "INVALID_SESSION_DATE" ||
      error.message === "INVALID_SESSION_ORDER" ||
      error.message === "INVALID_SESSION_TIME" ||
      error.message === "INVALID_SESSION_DURATION"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "One or more session details are invalid. Please review the schedule.",
      });
    }
    throw error;
  }
});
// EDIT ONE ASSIGNED SESSION
module.exports.updateClassSession = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);
  const sessionId = Number(req.params.sessionId);
  const { sessionDate, startTime, endTime } = req.body || {};

  if (
    !Number.isSafeInteger(classId) ||
    classId <= 0 ||
    !Number.isSafeInteger(sessionId) ||
    sessionId <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid class or session ID.",
    });
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

  const isValidDate = (value) => {
    if (typeof value !== "string" || !dateRegex.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };

  if (
    !isValidDate(sessionDate) ||
    typeof startTime !== "string" ||
    typeof endTime !== "string" ||
    !timeRegex.test(startTime) ||
    !timeRegex.test(endTime)
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid date, start time, and end time.",
    });
  }

  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };

  if (toMinutes(endTime) - toMinutes(startTime) < 60) {
    return res.status(400).json({
      success: false,
      message: "A session must last at least one hour.",
    });
  }

  try {
    await Teachers.updateClassSession(classId, sessionId, req.session.user_id, {
      sessionDate,
      startTime,
      endTime,
    });

    const result = await Teachers.getClassDetails(classId, req.session.user_id);

    return res.status(200).json({
      success: true,
      message: "The session has been updated successfully.",
      class: result.recordsets[0][0],
      sessions: result.recordsets[1],
    });
  } catch (error) {
    if (error.message === "CLASS_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Class not found.",
      });
    }

    if (error.message === "SESSION_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Session not found.",
      });
    }

    if (error.message === "CLASS_NOT_APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved classes can be edited.",
      });
    }

    if (error.message === "SESSIONS_NOT_ASSIGNED") {
      return res.status(409).json({
        success: false,
        message: "The sessions have not been assigned yet.",
      });
    }

    if (error.message === "INVALID_SESSION_DATE") {
      return res.status(400).json({
        success: false,
        message: "The session date must be within the class date range.",
      });
    }

    if (error.message === "INVALID_SESSION_ORDER") {
      return res.status(400).json({
        success: false,
        message:
          "The session date must be later than the previous session and earlier than the next session.",
      });
    }

    throw error;
  }
});
// DELETE ONE PLANNED OR ASSIGNED SESSION
module.exports.deleteClassSession = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);
  const sessionNumber = Number(req.params.sessionNumber);

  if (
    !Number.isSafeInteger(classId) ||
    classId <= 0 ||
    !Number.isSafeInteger(sessionNumber) ||
    sessionNumber <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID or session number.",
    });
  }

  try {
    await Teachers.deleteClassSession(
      classId,
      sessionNumber,
      req.session.user_id,
    );

    const result = await Teachers.getClassDetails(classId, req.session.user_id);

    return res.status(200).json({
      success: true,
      message: "The session has been deleted successfully.",
      class: result.recordsets[0][0],
      sessions: result.recordsets[1],
    });
  } catch (error) {
    if (error.message === "CLASS_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Class not found.",
      });
    }

    if (error.message === "SESSION_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Session not found.",
      });
    }

    if (error.message === "LAST_SESSION") {
      return res.status(409).json({
        success: false,
        message: "A class must have at least one session.",
      });
    }

    if (error.message === "INVALID_SESSION_STATE") {
      return res.status(409).json({
        success: false,
        message:
          "The session data is inconsistent. Please reload the class details.",
      });
    }

    if (error.message === "CLASS_NOT_APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved classes can have sessions deleted.",
      });
    }

    throw error;
  }
});

module.exports.updateFinalQuiz = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);

  const { finalQuizDate, finalQuizStartTime, finalQuizEndTime } =
    req.body || {};

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

  const isValidDate = (value) => {
    if (typeof value !== "string" || !dateRegex.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };

  if (
    !isValidDate(finalQuizDate) ||
    typeof finalQuizStartTime !== "string" ||
    typeof finalQuizEndTime !== "string" ||
    !timeRegex.test(finalQuizStartTime) ||
    !timeRegex.test(finalQuizEndTime)
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide valid final quiz details.",
    });
  }

  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };

  if (toMinutes(finalQuizEndTime) <= toMinutes(finalQuizStartTime)) {
    return res.status(400).json({
      success: false,
      message: "The final quiz end time must be later than its start time.",
    });
  }

  try {
    await Teachers.updateFinalQuiz(classId, req.session.user_id, {
      finalQuizDate,
      finalQuizStartTime,
      finalQuizEndTime,
    });

    const result = await Teachers.getClassDetails(classId, req.session.user_id);

    return res.status(200).json({
      success: true,
      message: "The final quiz information has been updated successfully.",
      class: result.recordsets[0][0],
      sessions: result.recordsets[1],
    });
  } catch (error) {
    if (error.message === "CLASS_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Class not found.",
      });
    }

    if (error.message === "CLASS_NOT_APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved classes can be edited.",
      });
    }

    if (error.message === "SESSIONS_NOT_ASSIGNED") {
      return res.status(409).json({
        success: false,
        message: "Class sessions have not been assigned yet.",
      });
    }

    if (error.message === "INVALID_FINAL_QUIZ_DATE") {
      return res.status(400).json({
        success: false,
        message:
          "The final quiz must take place between 1 and 7 days after the last session.",
      });
    }

    if (error.message === "INVALID_FINAL_QUIZ_TIME") {
      return res.status(400).json({
        success: false,
        message: "The final quiz end time must be later than its start time.",
      });
    }

    throw error;
  }
});

module.exports.saveClassZoomUrls = catchAsync(async (req, res) => {
  const classId = Number(req.params.classId);
  const { sessions } = req.body || {};

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid class ID.",
    });
  }

  if (!Array.isArray(sessions) || sessions.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Please provide the Zoom URLs for all sessions.",
    });
  }

  // Validate every submitted session.
  for (const session of sessions) {
    if (
      !Number.isSafeInteger(session.sessionId) ||
      session.sessionId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid session ID.",
      });
    }

    if (
      typeof session.zoomUrl !== "string" ||
      !session.zoomUrl.trim() ||
      session.zoomUrl.trim().length > 2048
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid Zoom URL for every session.",
      });
    }

    // Validate URL syntax and allow only HTTP or HTTPS.
    try {
      const parsedUrl = new URL(session.zoomUrl.trim());

      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Invalid protocol");
      }
    } catch {
      return res.status(400).json({
        success: false,
        message: `Please provide a valid URL for Session ${session.sessionId}.`,
      });
    }
  }

  // Remove unnecessary whitespace before saving.
  const cleanedSessions = sessions.map((session) => ({
    sessionId: session.sessionId,
    zoomUrl: session.zoomUrl.trim(),
  }));

  try {
    await Teachers.saveClassZoomUrls(
      classId,
      req.session.user_id,
      cleanedSessions,
    );

    return res.status(200).json({
      success: true,
      message: "All Zoom links have been saved successfully.",
    });
  } catch (error) {
    if (error.message === "CLASS_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Class not found.",
      });
    }

    if (error.message === "CLASS_NOT_APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only approved classes can have Zoom links assigned.",
      });
    }

    if (error.message === "CLASS_ALREADY_FINISHED") {
      return res.status(400).json({
        success: false,
        message: "You cannot update Zoom links for a finished class.",
      });
    }

    if (error.message === "QUIZ_DATE_NOT_ASSIGNED") {
      return res.status(409).json({
        success: false,
        message: "The final quiz date has not been assigned.",
      });
    }

    if (
      error.message === "INVALID_SESSION_COUNT" ||
      error.message === "INVALID_SESSION_IDS"
    ) {
      return res.status(400).json({
        success: false,
        message: "The submitted sessions do not match this class.",
      });
    }

    throw error;
  }
});
