
const express = require("express");
const router = express.Router();

const PrincipalsController = require("../controllers/principals");
const { requireRole } = require("../middleware");

router.get(
  "/my-schools",
  requireRole("Principal"),
  PrincipalsController.getMySchools
);

router.get(
  "/schools/:schoolId/approved-teachers",
  requireRole("Principal"),
  PrincipalsController.getApprovedTeachers
);

router.get(
  "/schools/:schoolId/teachers/:teacherId/eligible-subjects",
  requireRole("Principal"),
  PrincipalsController.getEligibleSubjects
);

router.post(
  "/classes",
  requireRole("Principal"),
  PrincipalsController.createClass
);

module.exports = router;
