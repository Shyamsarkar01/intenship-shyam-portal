const express = require("express");
const fs = require("fs");
const path = require("path");
const { Application, InternTask, Attendance, Evaluation, InternshipCertificate } = require("../models");
const { protect, authorize } = require("../middleware");
const { projectFileUpload } = require("../middleware/upload");
const { success, failure } = require("../utils/response");
const { issueInternshipCertificateIfEligible } = require("../utils/internshipCompletion");

const router = express.Router();

function selectedInternApplication(req) {
  const filter = { listingType: "internship", status: "Selected" };
  if (req.user.role !== "super_admin") filter.company = req.user.company;
  return filter;
}

router.post("/tasks", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    if (req.user.role === "company_manager" && !(req.user.managerPermissions || []).includes("manage_internships")) {
      return failure(res, "Permission denied", 403);
    }
    const { applicationId, title, description, dueDate } = req.body;
    const application = await Application.findOne({
      _id: applicationId,
      ...selectedInternApplication(req)
    });
    if (!application) return failure(res, "Selected intern application not found", 404);
    if (dueDate && new Date(dueDate) <= new Date()) return failure(res, "Due date must be in the future", 400);
    const task = await InternTask.create({
      application: application._id,
      intern: application.candidate,
      company: application.company,
      assignedBy: req.user._id,
      title,
      description,
      dueDate
    });
    return success(res, { task }, "Task assigned", 201);
  } catch (error) { next(error); }
});

router.get("/tasks", protect, async (req, res, next) => {
  try {
    let filter;
    if (req.user.role === "candidate") filter = { intern: req.user._id };
    else if (req.user.role === "super_admin") filter = {};
    else {
      if (req.user.role === "company_manager" && !(req.user.managerPermissions || []).includes("manage_internships")) {
        return failure(res, "Permission denied", 403);
      }
      filter = { company: req.user.company };
    }
    if (req.query.applicationId) filter.application = req.query.applicationId;
    if (req.query.status) filter.status = req.query.status;
    const tasks = await InternTask.find(filter)
      .populate("intern", "name email")
      .populate("company", "name")
      .populate("application")
      .populate("assignedBy", "name email")
      .populate("reviewedBy", "name email")
      .sort({ createdAt: -1 });
    return success(res, { tasks }, "Intern tasks loaded");
  } catch (error) { next(error); }
});

router.post("/tasks/:id/submit", protect, authorize("candidate"), projectFileUpload.array("projectFiles", 5), async (req, res, next) => {
  try {
    const task = await InternTask.findOne({ _id: req.params.id, intern: req.user._id });
    if (!task) return failure(res, "Task not found", 404);
    if (!req.body.submissionNote && !req.files?.length) return failure(res, "Submission note or project files are required", 400);
    task.submissionNote = req.body.submissionNote || "";
    if (req.files?.length) {
      task.projectFiles = (task.projectFiles || []).concat(req.files.map((file) => ({
        name: file.originalname,
        path: file.path,
        mimeType: file.mimetype
      })));
    }
    task.status = "Submitted";
    await task.save();
    return success(res, { task }, "Task submitted");
  } catch (error) { next(error); }
});

router.patch("/tasks/:id/review", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    if (!["Approved", "Rejected"].includes(req.body.status)) return failure(res, "Invalid review status", 400);
    const task = await InternTask.findById(req.params.id);
    if (!task) return failure(res, "Task not found", 404);
    if (task.status !== "Submitted") return failure(res, "Only submitted tasks can be reviewed", 400);
    task.status = req.body.status;
    task.reviewNote = req.body.reviewNote || "";
    task.reviewedBy = req.user._id;
    task.reviewedAt = new Date();
    await task.save();
    const certificate = req.body.status === "Approved"
      ? await issueInternshipCertificateIfEligible(task.application)
      : null;
    return success(res, { task, certificate }, `Task ${req.body.status.toLowerCase()}`);
  } catch (error) { next(error); }
});

router.get("/tasks/:id/files/:fileIndex", protect, async (req, res, next) => {
  try {
    const task = await InternTask.findById(req.params.id).select("+projectFiles.path");
    if (!task) return failure(res, "Task not found", 404);
    if (req.user.role !== "super_admin") {
      if (req.user.role === "candidate") {
        if (task.intern.toString() !== req.user._id.toString()) return failure(res, "Forbidden", 403);
      } else if (req.user.role === "company_owner") {
        if (!req.user.company || task.company.toString() !== req.user.company.toString()) return failure(res, "Forbidden", 403);
      } else if (req.user.role === "company_manager") {
        if (!(req.user.managerPermissions || []).includes("manage_internships")) return failure(res, "Permission denied", 403);
        if (!req.user.company || task.company.toString() !== req.user.company.toString()) return failure(res, "Forbidden", 403);
      } else {
        return failure(res, "Forbidden", 403);
      }
    }
    const file = task.projectFiles[Number(req.params.fileIndex)];
    if (!file?.path || !fs.existsSync(file.path)) return failure(res, "Project file not found", 404);
    return res.sendFile(path.resolve(file.path));
  } catch (error) { next(error); }
});

router.put("/attendance", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    if (req.user.role === "company_manager" && !(req.user.managerPermissions || []).includes("manage_internships")) {
      return failure(res, "Permission denied", 403);
    }
    const { applicationId, date, status, note } = req.body;
    if (!["Present", "Absent", "Leave", "Half Day"].includes(status)) return failure(res, "Invalid attendance status", 400);
    const application = await Application.findOne({ _id: applicationId, listingType: "internship", status: "Selected", company: req.user.company });
    if (!application) return failure(res, "Selected intern not found", 404);
    const day = new Date(date);
    if (!date || Number.isNaN(day.getTime())) return failure(res, "Valid attendance date is required", 400);
    day.setHours(0, 0, 0, 0);
    const attendance = await Attendance.findOneAndUpdate(
      { application: application._id, date: day },
      { application: application._id, intern: application.candidate, company: application.company, date: day, status, note: note || "", markedBy: req.user._id },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, { attendance }, "Attendance recorded");
  } catch (error) { next(error); }
});

router.get("/attendance", protect, async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role === "candidate") filter.intern = req.user._id;
    else if (req.user.role !== "super_admin") filter.company = req.user.company;
    if (req.query.applicationId) filter.application = req.query.applicationId;
    const attendance = await Attendance.find(filter).populate("intern", "name email").sort({ date: -1 });
    return success(res, { attendance }, "Attendance loaded");
  } catch (error) { next(error); }
});

router.put("/evaluation", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    if (req.user.role === "company_manager" && !(req.user.managerPermissions || []).includes("manage_internships")) {
      return failure(res, "Permission denied", 403);
    }
    const { applicationId, technical, communication, punctuality, teamwork, overall, feedback } = req.body;
    const scores = { technical, communication, punctuality, teamwork, overall };
    if (Object.values(scores).some((value) => !Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 5)) {
      return failure(res, "Evaluation scores must be whole numbers from 1 to 5", 400);
    }
    const application = await Application.findOne({ _id: applicationId, listingType: "internship", status: "Selected", company: req.user.company });
    if (!application) return failure(res, "Selected intern not found", 404);
    const evaluation = await Evaluation.findOneAndUpdate(
      { application: application._id },
      { application: application._id, intern: application.candidate, company: application.company, evaluatedBy: req.user._id, ...Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Number(value)])), feedback: feedback || "" },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, { evaluation }, "Performance evaluation saved");
  } catch (error) { next(error); }
});

router.get("/evaluation", protect, async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role === "candidate") filter.intern = req.user._id;
    else if (req.user.role !== "super_admin") filter.company = req.user.company;
    if (req.query.applicationId) filter.application = req.query.applicationId;
    const evaluations = await Evaluation.find(filter).populate("intern", "name email").sort({ createdAt: -1 });
    return success(res, { evaluations }, "Evaluations loaded");
  } catch (error) { next(error); }
});

router.post("/completion", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const certificate = await issueInternshipCertificateIfEligible(req.body.applicationId);
    if (!certificate) return failure(res, "Certificate requires a completed duration and all assigned tasks approved by an admin", 400);
    return success(res, { certificate }, "Internship completion approved");
  } catch (error) { next(error); }
});

router.get("/certificates", protect, async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role === "candidate") filter.intern = req.user._id;
    else if (req.user.role !== "super_admin") filter.company = req.user.company;
    if (req.query.applicationId) filter.application = req.query.applicationId;
    const applicationFilter = req.user.role === "candidate"
      ? { candidate: req.user._id }
      : req.user.role === "super_admin"
        ? {}
        : { company: req.user.company };
    if (req.query.applicationId) applicationFilter._id = req.query.applicationId;
    const applications = await Application.find({
      ...applicationFilter,
      listingType: "internship",
      status: "Selected"
    }).select("_id");
    await Promise.all(applications.map((application) => issueInternshipCertificateIfEligible(application._id)));
    const certificates = await InternshipCertificate.find(filter).populate("intern", "name email").populate("company", "name").sort({ issuedAt: -1 });
    return success(res, { certificates }, "Certificates loaded");
  } catch (error) { next(error); }
});

router.get("/certificates/verify/:code", async (req, res, next) => {
  try {
    const certificate = await InternshipCertificate.findOne({ verificationCode: req.params.code })
      .populate("intern", "name")
      .populate("company", "name verified");
    if (!certificate) return failure(res, "Certificate not found or verification code is invalid", 404);
    return success(res, { certificate }, "Certificate verified");
  } catch (error) { next(error); }
});

module.exports = router;
