const express = require("express");
const path = require("path");
const fs = require("fs");
const { CandidateProfile, Company, User, Notification } = require("../models");
const { protect, authorize } = require("../middleware");
const { imageUpload, resumeUpload, companyLogoUpload, companyDocumentUpload, uploadRoot } = require("../middleware/upload");
const { success, failure } = require("../utils/response");
const PDFDocument = require("pdfkit");

const router = express.Router();

function paginated(req, filter, model, populate) {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
  const skip = (page - 1) * limit;
  const allowedSort = ["createdAt", "-createdAt", "name", "-name"];
  const sort = allowedSort.includes(req.query.sort) ? req.query.sort : "-createdAt";
  let query = model.find(filter).sort(sort).skip(skip).limit(limit);
  if (populate) query = query.populate(populate);
  return { page, limit, skip, query };
}

router.get("/candidate/me", protect, authorize("candidate"), async (req, res, next) => {
  try {
    let profile = await CandidateProfile.findOne({ user: req.user._id }).select("+resumePath +photoPath");
    if (!profile) profile = await CandidateProfile.create({ user: req.user._id });
    const checks = [
      Boolean(profile.headline),
      Boolean(profile.summary),
      Boolean(profile.city),
      Boolean(profile.phone),
      (profile.skills || []).length > 0,
      (profile.education || []).length > 0,
      (profile.experience || []).length > 0,
      (profile.projects || []).length > 0,
      Boolean(profile.resumePath),
      Boolean(profile.photoPath)
    ];
    profile = profile.toObject();
    profile.completion = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    profile.completionItems = {
      headline: checks[0], summary: checks[1], city: checks[2], phone: checks[3],
      skills: checks[4], education: checks[5], experience: checks[6],
      projects: checks[7], resume: checks[8], photo: checks[9]
    };
    res.set("Cache-Control", "private, no-store");
    return success(res, { profile }, "Candidate profile loaded");
  } catch (error) { next(error); }
});

router.put("/candidate/me", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const allowed = [
      "headline", "summary", "city", "phone", "skills", "education", "experience",
      "projects", "certifications", "portfolioUrl", "linkedinUrl"
    ];
    const update = {};
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    });

    if (update.skills && (!Array.isArray(update.skills) || update.skills.length > 50)) {
      return failure(res, "Skills must be an array containing up to 50 entries", 400);
    }
    const profile = await CandidateProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: update },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).select("+resumePath +photoPath");
    return success(res, { profile }, "Candidate profile updated");
  } catch (error) { next(error); }
});

router.post("/candidate/photo", protect, authorize("candidate"), imageUpload.single("photo"), async (req, res, next) => {
  try {
    if (!req.file) return failure(res, "Profile photo is required", 400);
    const photoUrl = `/api/profiles/candidate/photo/file`;
    const existing = await CandidateProfile.findOne({ user: req.user._id }).select("+photoPath");
    if (existing?.photoPath && fs.existsSync(existing.photoPath)) fs.unlinkSync(existing.photoPath);
    const profile = await CandidateProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: { photoUrl, photoPath: req.file.path } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).select("+photoPath");
    return success(res, { photoUrl: profile.photoUrl }, "Profile photo uploaded");
  } catch (error) { next(error); }
});

router.get("/candidate/photo/file", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id }).select("+photoPath");
    if (!profile?.photoPath || !fs.existsSync(profile.photoPath)) return failure(res, "Profile photo not found", 404);
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(path.resolve(profile.photoPath));
  } catch (error) { next(error); }
});

router.post("/candidate/resume", protect, authorize("candidate"), resumeUpload.single("resume"), async (req, res, next) => {
  try {
    if (!req.file) return failure(res, "Resume PDF is required", 400);
    const resumeUrl = `/api/profiles/candidate/resume/download`;
    const existing = await CandidateProfile.findOne({ user: req.user._id }).select("+resumePath");
    if (existing?.resumePath && fs.existsSync(existing.resumePath)) fs.unlinkSync(existing.resumePath);
    const profile = await CandidateProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: { resumeUrl, resumePath: req.file.path } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).select("+resumePath");
    return success(res, { resumeUrl: profile.resumeUrl }, "Resume uploaded");
  } catch (error) { next(error); }
});

router.get("/candidate/resume/download", protect, authorize("candidate", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" && req.query.userId
      ? { user: req.query.userId }
      : { user: req.user._id };
    const profile = await CandidateProfile.findOne(filter).select("+resumePath");
    if (!profile?.resumePath || !fs.existsSync(profile.resumePath)) return failure(res, "Resume not found", 404);
    res.set("Cache-Control", "private, no-store");
    return res.download(path.resolve(profile.resumePath), "candidate-resume.pdf");
  } catch (error) { next(error); }
});

router.get("/candidate/admin", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.search) {
      const users = await User.find({
        $or: [
          { name: new RegExp(req.query.search, "i") },
          { email: new RegExp(req.query.search, "i") }
        ],
        role: "candidate"
      }).select("_id");
      filter.user = { $in: users.map((user) => user._id) };
    }
    if (req.query.city) filter.city = new RegExp(req.query.city, "i");
    if (req.query.skill) filter.skills = new RegExp(req.query.skill, "i");
    const { page, limit, query } = paginated(req, filter, CandidateProfile, "user");
    const [profiles, total] = await Promise.all([query, CandidateProfile.countDocuments(filter)]);
    return success(res, { profiles, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, "Candidate profiles loaded");
  } catch (error) { next(error); }
});

router.get("/candidate/resume/pdf", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id });
    if (!profile) return failure(res, "Candidate profile not found", 404);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="candidate-resume.pdf"');
    const pdf = new PDFDocument({ margin: 50 });
    pdf.pipe(res);
    pdf.fontSize(20).text(req.user.name || "Candidate");
    pdf.moveDown(0.5);
    pdf.fontSize(12).text(req.user.email || "");
    pdf.text(profile.phone || "");
    pdf.moveDown();
    pdf.fontSize(16).text(profile.headline || "Professional Profile");
    if (profile.summary) { pdf.moveDown(); pdf.fontSize(12).text(profile.summary); }
    if (profile.skills?.length) { pdf.moveDown(); pdf.fontSize(14).text("Skills"); pdf.fontSize(12).text(profile.skills.join(", ")); }
    if (profile.education?.length) {
      pdf.moveDown(); pdf.fontSize(14).text("Education");
      profile.education.forEach((item) => pdf.fontSize(12).text(`${item.degree || ""} - ${item.institution || ""} (${item.startYear || ""}-${item.endYear || ""})`));
    }
    if (profile.experience?.length) {
      pdf.moveDown(); pdf.fontSize(14).text("Experience");
      profile.experience.forEach((item) => pdf.fontSize(12).text(`${item.title || ""} - ${item.company || ""}${item.current ? " (Current)" : ""}\n${item.description || ""}`));
    }
    if (profile.projects?.length) {
      pdf.moveDown(); pdf.fontSize(14).text("Projects");
      profile.projects.forEach((item) => pdf.fontSize(12).text(`${item.title || ""}${item.url ? ` - ${item.url}` : ""}\n${item.description || ""}`));
    }
    pdf.end();
  } catch (error) { next(error); }
});

router.get("/candidate/saved", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id })
      .populate("savedJobs")
      .populate("savedInternships");
    return success(res, {
      jobs: profile?.savedJobs || [],
      internships: profile?.savedInternships || []
    }, "Saved listings loaded");
  } catch (error) { next(error); }
});

router.put("/candidate/saved/:type/:id", protect, authorize("candidate"), async (req, res, next) => {
  try {
    if (!["job", "internship"].includes(req.params.type)) return failure(res, "Invalid listing type", 400);
    const field = req.params.type === "job" ? "savedJobs" : "savedInternships";
    const profile = await CandidateProfile.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { [field]: req.params.id } },
      { new: true, upsert: true }
    );
    return success(res, { profile }, "Listing saved");
  } catch (error) { next(error); }
});

router.delete("/candidate/saved/:type/:id", protect, authorize("candidate"), async (req, res, next) => {
  try {
    if (!["job", "internship"].includes(req.params.type)) return failure(res, "Invalid listing type", 400);
    const field = req.params.type === "job" ? "savedJobs" : "savedInternships";
    await CandidateProfile.findOneAndUpdate({ user: req.user._id }, { $pull: { [field]: req.params.id } });
    return success(res, null, "Listing removed");
  } catch (error) { next(error); }
});

router.get("/candidate/interviews", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const { Application } = require("../models");
    const applications = await Application.find({
      candidate: req.user._id,
      status: "Interview Scheduled",
      "interview.date": { $exists: true }
    }).populate("listing").populate("company", "name");
    return success(res, { interviews: applications.map((application) => ({
      applicationId: application._id,
      title: application.listing?.title,
      company: application.company?.name,
      ...application.interview
    })) }, "Interview schedule loaded");
  } catch (error) { next(error); }
});

router.get("/candidate/notifications", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const notifications = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100);
    return success(res, { notifications }, "Notifications loaded");
  } catch (error) { next(error); }
});

router.patch("/candidate/notifications/:id/read", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notification) return failure(res, "Notification not found", 404);
    return success(res, { notification }, "Notification marked as read");
  } catch (error) { next(error); }
});

router.get("/company/me", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked to this account", 404);
    const company = await Company.findById(req.user.company).populate("owner", "name email");
    if (!company) return failure(res, "Company not found", 404);
    res.set("Cache-Control", "private, no-store");
    return success(res, { company }, "Company profile loaded");
  } catch (error) { next(error); }
});

router.put("/company/me", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked to this account", 404);
    const allowed = ["name", "email", "phone", "website", "industry", "size", "location", "description", "verificationDetails"];
    if (req.user.role === "company_manager") {
      const managerAllowed = allowed.filter((key) => key !== "verificationDetails");
      const update = {};
      managerAllowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
      const company = await Company.findOneAndUpdate(
        { _id: req.user.company, status: { $ne: "rejected" } },
        { $set: update },
        { new: true, runValidators: true }
      );
      if (!company) return failure(res, "Company not found or unavailable", 404);
      return success(res, { company }, "Company profile updated");
    }
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    const company = await Company.findOneAndUpdate(
      { _id: req.user.company, owner: req.user._id },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!company) return failure(res, "Company not found or unavailable", 404);
    return success(res, { company }, "Company profile updated");
  } catch (error) { next(error); }
});

router.post("/company/logo", protect, authorize("company_owner", "company_manager"), companyLogoUpload.single("logo"), async (req, res, next) => {
  try {
    if (!req.file) return failure(res, "Company logo is required", 400);
    if (!req.user.company) return failure(res, "No company is linked to this account", 404);
    const filter = req.user.role === "company_owner"
      ? { _id: req.user.company, owner: req.user._id }
      : { _id: req.user.company };
    const existing = await Company.findOne(filter).select("+logoPath");
    if (existing?.logoPath && fs.existsSync(existing.logoPath)) fs.unlinkSync(existing.logoPath);
    const company = await Company.findOneAndUpdate(filter, {
      $set: { logo: `/api/profiles/company/logo/file`, logoPath: req.file.path }
    }, { new: true });
    if (!company) return failure(res, "Company not found or unavailable", 404);
    company.logoPath = req.file.path;
    await company.save({ validateBeforeSave: false });
    return success(res, { logoUrl: company.logo }, "Company logo uploaded");
  } catch (error) { next(error); }
});

router.post("/company/documents", protect, authorize("company_owner", "company_manager"), companyDocumentUpload.array("documents", 5), async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked to this account", 404);
    if (!req.files?.length) return failure(res, "At least one verification document is required", 400);
    const filter = req.user.role === "company_owner"
      ? { _id: req.user.company, owner: req.user._id }
      : { _id: req.user.company };
    const documents = req.files.map((file) => ({
      name: file.originalname,
      type: file.mimetype,
      path: file.path
    }));
    const company = await Company.findOneAndUpdate(
      filter,
      {
        $push: { verificationDocuments: { $each: documents } },
        $set: { status: "pending", verified: false, rejectionReason: undefined }
      },
      { new: true, runValidators: true }
    ).select("+verificationDocuments.path");
    if (!company) return failure(res, "Company not found or unavailable", 404);
    return success(res, {
      documents: company.verificationDocuments.map(({ name, type, uploadedAt }) => ({ name, type, uploadedAt }))
    }, "Verification documents uploaded");
  } catch (error) { next(error); }
});

router.get("/company/documents/:documentId", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    let company;
    if (req.user.role === "super_admin" && req.query.companyId) {
      company = await Company.findById(req.query.companyId).select("+verificationDocuments.path");
    } else if (req.user.company) {
      company = await Company.findById(req.user.company).select("+verificationDocuments.path");
    }
    const document = company?.verificationDocuments.find((item) => item._id.toString() === req.params.documentId);
    if (!document?.path || !fs.existsSync(document.path)) return failure(res, "Verification document not found", 404);
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(path.resolve(document.path));
  } catch (error) { next(error); }
});

router.get("/company/logo/file", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    let company;
    if (req.user.role === "super_admin" && req.query.companyId) {
      company = await Company.findById(req.query.companyId);
    } else if (req.user.company) {
      company = await Company.findById(req.user.company);
    }
    if (!company?.logoPath || !fs.existsSync(company.logoPath)) return failure(res, "Company logo not found", 404);
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(path.resolve(company.logoPath));
  } catch (error) { next(error); }
});

router.get("/companies", async (req, res, next) => {
  try {
    const filter = { status: "approved" };
    if (req.query.search) {
      filter.$or = [
        { name: new RegExp(req.query.search, "i") },
        { industry: new RegExp(req.query.search, "i") },
        { location: new RegExp(req.query.search, "i") }
      ];
    }
    if (req.query.industry) filter.industry = new RegExp(req.query.industry, "i");
    if (req.query.location) filter.location = new RegExp(req.query.location, "i");
    const { page, limit, query } = paginated(req, filter, Company);
    const [companies, total] = await Promise.all([query, Company.countDocuments(filter)]);
    return success(res, { companies, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, "Companies loaded");
  } catch (error) { next(error); }
});

router.get("/companies/:id", async (req, res, next) => {
  try {
    const company = await Company.findOne({ _id: req.params.id, status: "approved" }).populate("owner", "name");
    if (!company) return failure(res, "Company not found", 404);
    return success(res, { company }, "Company loaded");
  } catch (error) { next(error); }
});

router.get("/companies/:id/logo", async (req, res, next) => {
  try {
    const company = await Company.findOne({ _id: req.params.id, status: "approved" }).select("+logoPath");
    if (!company?.logoPath || !fs.existsSync(company.logoPath)) return failure(res, "Company logo not found", 404);
    res.set("Cache-Control", "public, max-age=3600");
    return res.sendFile(path.resolve(company.logoPath));
  } catch (error) { next(error); }
});

module.exports = router;
