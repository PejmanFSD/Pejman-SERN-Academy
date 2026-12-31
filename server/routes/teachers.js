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
// Edit one assigned session
router.patch(
  "/classes/:classId/sessions/:sessionId",
  requireRole("Teacher"),
  teachersController.updateClassSession,
);
// Delete one planned or assigned session
router.delete(
  "/classes/:classId/sessions/:sessionNumber",
  requireRole("Teacher"),
  teachersController.deleteClassSession,
);

router.patch(
  "/classes/:classId/final-quiz",
  requireRole("Teacher"),
  teachersController.updateFinalQuiz,
);

router.patch(
  "/classes/:classId/zoom-urls",
  requireRole("Teacher"),
  teachersController.saveClassZoomUrls,
);

module.exports = router;
