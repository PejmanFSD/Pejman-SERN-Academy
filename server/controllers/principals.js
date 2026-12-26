const Principals = require("../models/principals");

const isPositiveInteger = (value) =>
  Number.isSafeInteger(Number(value)) && Number(value) > 0;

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

const isValidTime = (value) => {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return false;
  }

  return true;
};

const hasMinimumDuration = (startTime, endTime) => {
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    return false;
  }

  const toMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);

    return hours * 60 + minutes;
  };

  return toMinutes(endTime) - toMinutes(startTime) >= 60;
};

const PrincipalsController = {
  getMySchools: async (req, res) => {
    try {
      const schools = await Principals.getMySchools(req.session.user_id);
      res.status(200).json({ schools });
    } catch (error) {
      console.error("getMySchools:", error);
      res.status(500).json({ message: "Could not retrieve your schools." });
    }
  },

  getApprovedTeachers: async (req, res) => {
    try {
      const schoolId = Number(req.params.schoolId);

      if (!isPositiveInteger(schoolId)) {
        return res.status(400).json({ message: "Invalid school ID." });
      }

      const teachers = await Principals.getApprovedTeachers(
        req.session.user_id,
        schoolId,
      );

      res.status(200).json({ teachers });
    } catch (error) {
      console.error("getApprovedTeachers:", error);
      res
        .status(500)
        .json({ message: "Could not retrieve approved teachers." });
    }
  },

  getEligibleSubjects: async (req, res) => {
    try {
      const schoolId = Number(req.params.schoolId);
      const teacherId = Number(req.params.teacherId);

      if (!isPositiveInteger(schoolId) || !isPositiveInteger(teacherId)) {
        return res.status(400).json({
          message: "Invalid school or teacher ID.",
        });
      }

      const subjects = await Principals.getEligibleSubjects(
        req.session.user_id,
        schoolId,
        teacherId,
      );

      res.status(200).json({ subjects });
    } catch (error) {
      console.error("getEligibleSubjects:", error);
      res
        .status(500)
        .json({ message: "Could not retrieve eligible subjects." });
    }
  },

  createClass: async (req, res) => {
    try {
      const principalId = req.session.user_id;

      const {
        className,
        schoolId,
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
          message:
            "Please provide a valid class name (maximum 200 characters).",
        });
      }

      // 2. Validate IDs, capacity, and number of sessions.

      if (
        !isPositiveInteger(Number(schoolId)) ||
        !isPositiveInteger(Number(teacherId)) ||
        !isPositiveInteger(Number(subjectId)) ||
        !isPositiveInteger(Number(capacity)) ||
        !isPositiveInteger(Number(numberOfSessions))
      ) {
        return res.status(400).json({
          message:
            "School, teacher, subject, capacity, and sessions must be valid positive integers.",
        });
      }

      const sessionCount = Number(numberOfSessions);

      // 3. Validate date formats.

      if (
        !isValidDate(startDate) ||
        !isValidDate(endDate) ||
        !isValidDate(finalQuizDate)
      ) {
        return res.status(400).json({
          message: "Please provide valid class dates.",
        });
      }

      // 4. The class start date must be after today.

      const today = new Date();

      const todayString = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-");

      if (startDate <= todayString) {
        return res.status(400).json({
          message: "The class start date must be after today.",
        });
      }

      // 5. The end date must be at least
      // start date + number of sessions.

      const minimumEndDate = addDays(startDate, sessionCount);

      if (endDate < minimumEndDate) {
        return res.status(400).json({
          message:
            "The class end date must be at least the start date plus the number of sessions.",
        });
      }

      // 6. Final quiz must be at least one day
      // after the class end date.

      const minimumQuizDate = addDays(endDate, 1);

      if (finalQuizDate < minimumQuizDate) {
        return res.status(400).json({
          message:
            "The final quiz date must be at least one day after the class end date.",
        });
      }

      // 7. Validate the sessions array.

      if (!Array.isArray(sessions) || sessions.length !== sessionCount) {
        return res.status(400).json({
          message:
            "The number of submitted sessions must match the number of class sessions.",
        });
      }

      let previousSessionDate = "";

      for (let index = 0; index < sessions.length; index++) {
        const session = sessions[index];

        // Session numbers must be sequential.

        if (session.sessionNumber !== index + 1) {
          return res.status(400).json({
            message: `Invalid session number at row ${index + 1}.`,
          });
        }

        // Validate session date.

        if (!isValidDate(session.sessionDate)) {
          return res.status(400).json({
            message: `Please provide a valid date for Session ${index + 1}.`,
          });
        }

        if (session.sessionDate < startDate || session.sessionDate > endDate) {
          return res.status(400).json({
            message: `Session ${index + 1} must be between the class start and end dates.`,
          });
        }

        // Each session must be at least one day
        // after the previous session.

        if (previousSessionDate && session.sessionDate <= previousSessionDate) {
          return res.status(400).json({
            message: `Session ${index + 1} must be at least one day after the previous session.`,
          });
        }

        // Validate session times.

        if (!hasMinimumDuration(session.startTime, session.endTime)) {
          return res.status(400).json({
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
          message:
            "The final quiz must have an end time at least one hour after its start time.",
        });
      }

      // 9. Create the class and its sessions.

      const result = await Principals.createClass({
        principalId,
        schoolId: Number(schoolId),
        teacherId: Number(teacherId),
        subjectId: Number(subjectId),
        className: className.trim(),
        capacity: Number(capacity),
        numberOfSessions: sessionCount,
        startDate,
        endDate,
        finalQuizDate,
        sessions,
        finalQuizTimes,
      });

      return res.status(201).json({
        message: "The class has been created successfully.",
        classId: result.classId,
      });
    } catch (error) {
      console.error("createClass:", error);

      // SQL Server unique-index violation.

      if (error.number === 2601 || error.number === 2627) {
        return res.status(409).json({
          message: "A class with this name already exists in this school.",
        });
      }

      if (
        error.message ===
        "The selected school, teacher, or subject is not eligible."
      ) {
        return res.status(400).json({
          message: error.message,
        });
      }

      return res.status(500).json({
        message: "Could not create the class.",
      });
    }
  },
};

module.exports = PrincipalsController;
