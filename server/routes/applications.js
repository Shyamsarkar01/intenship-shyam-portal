const express = require("express");
const path = require("path");
const fs = require("fs");
const { Application, Job, Internship, CandidateProfile, Notification } = require("../models");
const { protect, authorize } = require("../middleware");
const { offerLetterUpload } = require("../middleware/upload");
const { success, failure } = require("../utils/response");

const router = express.Router();
const STATUSES = ["Applied", "Under Review", "Shortlisted", "Interview Scheduled", "Selected", "Rejected"];

router.post("/", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const { listingType, listing, coverLetter } = req.body;
    if (!["job", "internship"].includes(listingType) || !listing) {
      return failure(res, "Listing type and listing are required", 400);
    }
    const Model = listingType === "job" ? Job : Internship;
    const listingRecord = await Model.findById(listing).select("company status deadline");
    if (!listingRecord) return failure(res, "Listing not found", 404);
    if (listingRecord.status !== "approved") return failure(res, "Listing is not accepting applications", 400);
    if (listingRecord.deadline && new Date(listingRecord.deadline) <= new Date()) {
      return failure(res, "Application deadline has passed", 400);
    }
    const existing = await Application.findOne({ candidate: req.user._id, listingType, listing });
    if (existing) return failure(res, "Already applied", 409);
    const profile = await CandidateProfile.findOne({ user: req.user._id }).select("+resumePath");
    if (!profile?.resumePath) return failure(res, "Upload a resume before applying", 400);
    const application = await Application.create({
      candidate: req.user._id,
      company: listingRecord.company,
      listingType,
      listing,
      listingTypeModel: listingType === "job" ? "Job" : "Internship",
      resume: profile.resumeUrl,
      coverLetter,
      statusHistory: [{ status: "Applied", changedBy: req.user._id, note: "Application submitted" }]
    });
    return success(res, { application }, "Application submitted", 201);
  } catch (error) { next(error); }
});

router.get("/my", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const applications = await Application.find({ candidate: req.user._id })
      .populate("listing")
      .populate("company", "name verified")
      .sort({ createdAt: -1 });
    return success(res, { applications }, "Application history loaded");
  } catch (error) { next(error); }
});

router.get("/company", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? {} : { company: req.user.company };
    if (req.user.role === "company_manager" && !(req.user.managerPermissions || []).includes("manage_applications")) {
      return failure(res, "Permission denied", 403);
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.listingType) filter.listingType = req.query.listingType;
    if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;
    const applications = await Application.find(filter)
      .populate("candidate", "name email phone")
      .populate("listing")
      .populate("assignedTo", "name email")
      .sort({ createdAt: -1 });
    return success(res, { applications }, "Company applications loaded");
  } catch (error) { next(error); }
});

router.patch("/:id/status", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const { status, interview, note, internshipStartDate, internshipEndDate, internStatus } = req.body;
    if (!STATUSES.includes(status)) return failure(res, "Invalid application status", 400);
    if (req.user.role !== "super_admin" && !(req.user.managerPermissions || []).includes("manage_applications") && req.user.role !== "company_owner") {
      return failure(res, "Permission denied", 403);
    }
    const filter = req.user.role === "super_admin" ? { _id: req.params.id } : { _id: req.params.id, company: req.user.company };
    const application = await Application.findOne(filter);
    if (!application) return failure(res, "Application not found", 404);
    application.status = status;
    if (interview !== undefined) application.interview = interview;
    if (application.listingType === "internship" && status === "Selected") {
      const listing = await Internship.findById(application.listing).select("durationDays startDate endDate");
      const start = internshipStartDate
        ? new Date(internshipStartDate)
        : listing?.startDate && listing.startDate > new Date()
          ? listing.startDate
          : new Date();
      const end = internshipEndDate
        ? new Date(internshipEndDate)
        : listing?.endDate || (listing?.durationDays
          ? new Date(start.getTime() + listing.durationDays * 24 * 60 * 60 * 1000)
          : null);
      if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end <= start))) {
        return failure(res, "Internship end date must be after start date", 400);
      }
      application.internshipStartDate = start;
      application.internshipEndDate = end || undefined;
      application.internStatus = start > new Date() ? "Not Started" : "Ongoing";
    }
    if (internStatus && ["Not Started", "Ongoing", "Completed", "Cancelled"].includes(internStatus)) {
      if (internStatus === "Completed") {
        return failure(res, "Internship completion is automatic after duration and admin task approval", 400);
      }
      application.internStatus = internStatus;
    }
    application.statusHistory = (application.statusHistory || []).concat({
      status,
      changedBy: req.user._id,
      note: note || `Status changed to ${status}`
    });
    await application.save();
    await Notification.create({
      user: application.candidate,
      title: `Application status: ${status}`,
      message: interview ? `Your application interview is scheduled for ${new Date(interview.date).toLocaleString()}.` : `Your application status changed to ${status}.`,
      type: "application"
    });
    return success(res, { application }, "Application status updated");
  } catch (error) { next(error); }
});

router.post("/:id/offer", protect, authorize("company_owner", "company_manager"), offerLetterUpload.single("offerLetter"), async (req, res, next) => {
  try {
    if (!(req.user.role === "company_owner" || (req.user.managerPermissions || []).includes("manage_applications"))) {
      return failure(res, "Permission denied", 403);
    }
    if (!req.file) return failure(res, "Offer letter PDF is required", 400);
    const application = await Application.findOne({ _id: req.params.id, company: req.user.company, status: "Selected" });
    if (!application) return failure(res, "Selected application not found", 404);
    application.offerLetter = `/api/applications/${application._id}/offer`;
    application.offerLetterPath = req.file.path;
    application.offerDetails = req.body.offerDetails ? JSON.parse(req.body.offerDetails) : {};
    await application.save();
    return success(res, { offerLetter: application.offerLetter }, "Offer letter uploaded");
  } catch (error) { next(error); }
});

router.get("/:id/offer", protect, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role === "candidate") filter.candidate = req.user._id;
    else if (req.user.role !== "super_admin") filter.company = req.user.company;
    const application = await Application.findOne(filter).select("+offerLetterPath");
    if (!application?.offerLetterPath || !fs.existsSync(application.offerLetterPath)) {
      return failure(res, "Offer letter not found", 404);
    }
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(path.resolve(application.offerLetterPath));
  } catch (error) { next(error); }
});

router.delete("/:id", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const application = await Application.findOne({ _id: req.params.id, candidate: req.user._id, status: "Applied" });
    if (!application) return failure(res, "Application cannot be withdrawn", 400);
    await application.deleteOne();
    return success(res, null, "Application withdrawn");
  } catch (error) { next(error); }
});

module.exports = router;
