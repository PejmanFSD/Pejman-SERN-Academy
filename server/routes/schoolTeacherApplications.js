const express = require("express");
const router = express.Router();

const { requireRole } = require("../middleware");
const catchAsync = require("../utils/catchAsync");

const controller = require("../controllers/schoolTeacherApplications");
// TEACHER ROUTES
// Get all approved schools
router.get(
  "/teacher/schools",
  requireRole("Teacher"),
  catchAsync(controller.getApprovedSchools),
);
// Apply to a school
router.post(
  "/teacher/schools/:schoolId/apply",
  requireRole("Teacher"),
  catchAsync(controller.applyToSchool),
);
// Request reconsideration
router.post(
  "/teacher/schools/:schoolId/reconsider",
  requireRole("Teacher"),
  catchAsync(controller.requestReconsideration),
);
// Resign from a school
router.patch(
  "/teacher/schools/:schoolId/resign",
  requireRole("Teacher"),
  catchAsync(controller.resignFromSchool),
);
// PRINCIPAL ROUTES
// Get pending applications for one of their schools
router.get(
  "/principal/schools/:schoolId/teacher-applications",
  requireRole("Principal"),
  catchAsync(controller.getPendingTeacherApplications),
);
// Get resigned teachers
router.get(
  "/principal/schools/:schoolId/resigned-teachers",
  requireRole("Principal"),
  catchAsync(controller.getResignedTeachers),
);
// Approve teacher
router.patch(
  "/principal/teacher-applications/:applicationId/approve",
  requireRole("Principal"),
  catchAsync(controller.approveTeacher),
);
// Deny teacher
router.patch(
  "/principal/teacher-applications/:applicationId/deny",
  requireRole("Principal"),
  catchAsync(controller.denyTeacher),
);
// PRINCIPAL: GET PENDING NEW CLASSES
router.get(
  "/principal/classes/pending",
  requireRole("Principal"),
  catchAsync(controller.getPendingNewClasses),
);
// PRINCIPAL: APPROVE A NEW CLASS
router.patch(
  "/principal/classes/:classId/approve",
  requireRole("Principal"),
  catchAsync(controller.approveClass),
);
// PRINCIPAL: DENY A NEW CLASS
router.patch(
  "/principal/classes/:classId/deny",
  requireRole("Principal"),
  catchAsync(controller.denyClass),
);
// PRINCIPAL: CLASS RECONSIDERATION ROUTES
router.get(
  "/principal/classes/reconsiderations",
  requireRole("Principal"),
  catchAsync(controller.getPendingClassReconsiderations),
);

router.patch(
  "/principal/classes/:classId/reconsideration/approve",
  requireRole("Principal"),
  catchAsync(controller.approveClassReconsideration),
);

router.patch(
  "/principal/classes/:classId/reconsideration/deny",
  requireRole("Principal"),
  catchAsync(controller.denyClassReconsideration),
);
// PRINCIPAL: GET ALL APPROVED CLASSES
router.get(
  "/principal/classes/approved",
  requireRole("Principal"),
  catchAsync(controller.getAllApprovedClasses),
);

router.get(
  "/principal/classes/:classId/edit",
  requireRole("Principal"),
  catchAsync(controller.getClassForEdit)
);

router.put(
  "/principal/classes/:classId",
  requireRole("Principal"),
  catchAsync(controller.updateClass)
);

router.delete(
  "/principal/classes/:classId",
  requireRole("Principal"),
  catchAsync(controller.deleteClass),
);

module.exports = router;
