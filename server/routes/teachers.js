const express = require("express");
const router = express.Router();

const teachersController = require("../controllers/teachers");
const { requireRole } = require("../middleware");

router.get(
  "/my-approved-schools",
  requireRole("Teacher"),
  teachersController.getMyApprovedSchools,
);

router.get(
  "/schools/:schoolId/eligible-subjects",
  requireRole("Teacher"),
  teachersController.getEligibleSubjects,
);

router.get("/classes", requireRole("Teacher"), teachersController.getMyClasses);

router.get(
  "/classes/:classId/details",
  requireRole("Teacher"),
  teachersController.getClassDetails,
);

router.post("/classes", requireRole("Teacher"), teachersController.createClass);

router.post(
  "/classes/:classId/sessions",
  requireRole("Teacher"),
  teachersController.assignClassSessions,
);

router.patch(
  "/classes/:classId/reconsider",
  requireRole("Teacher"),
  teachersController.requestClassReconsideration,
);

module.exports = router;
