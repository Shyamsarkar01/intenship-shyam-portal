const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { User, Company, Job, Internship, Application } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();

const PERMISSIONS = ["manage_jobs", "manage_internships", "manage_applications", "manage_courses", "manage_profile"];
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

function canManager(req, permission) {
  return req.user.role === "company_owner" ||
    (req.user.role === "company_manager" && (req.user.managerPermissions || []).includes(permission));
}

router.use(protect, authorize("company_owner", "company_manager"));

router.get("/dashboard", async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked to this account", 404);
    const companyId = req.user.company;
    const [company, managers, jobs, internships, applications] = await Promise.all([
      Company.findById(companyId).populate("owner", "name email"),
      User.find({ company: companyId, role: "company_manager" }).select("-password").sort({ createdAt: -1 }),
      Job.find({ company: companyId }).populate("assignedTo", "name email").sort({ createdAt: -1 }),
      Internship.find({ company: companyId }).populate("assignedTo", "name email").sort({ createdAt: -1 }),
      Application.find({ company: companyId }).populate("candidate", "name email").populate("assignedTo", "name email").sort({ createdAt: -1 })
    ]);
    const recentActivity = managers.flatMap((manager) =>
      (manager.loginHistory || []).slice(-5).map((entry) => ({
        _id: `${manager._id}-${entry.at}`,
        action: `${manager.name} logged in`,
        createdAt: entry.at,
        ip: entry.ip
      }))
    ).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 20);
    const approved = {
      jobs: jobs.filter((item) => item.status === "approved").length,
      internships: internships.filter((item) => item.status === "approved").length
    };
    success(res, {
      company,
      managers,
      jobs,
      internships,
      applications,
      recentActivity,
      analytics: {
        managers: managers.length,
        activeManagers: managers.filter((item) => item.status === "active").length,
        totalJobs: jobs.length,
        totalInternships: internships.length,
        approved,
        applications: applications.length,
        shortlisted: applications.filter((item) => item.status === "Shortlisted").length,
        selected: applications.filter((item) => item.status === "Selected").length
      }
    }, "Company dashboard loaded");
  } catch (error) { next(error); }
});

router.get("/managers", authorize("company_owner"), async (req, res, next) => {
  try {
    const managers = await User.find({ company: req.user.company, role: "company_manager" })
      .select("-password").sort({ createdAt: -1 });
    success(res, { managers, availablePermissions: PERMISSIONS }, "Managers loaded");
  } catch (error) { next(error); }
});

router.post("/managers", authorize("company_owner"), async (req, res, next) => {
  try {
    const { name, email, phone, password, permissions = ["manage_profile"] } = req.body;
    if (!name || !email || !password) return failure(res, "Name, email and password are required", 400);
    if (password.length < 8) return failure(res, "Password must contain at least 8 characters", 400);
    const invalid = permissions.filter((permission) => !PERMISSIONS.includes(permission));
    if (invalid.length) return failure(res, "Invalid manager permission", 400);
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return failure(res, "Email already registered", 409);
    const verificationToken = crypto.randomBytes(32).toString("hex");
    const manager = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone,
      password: await bcrypt.hash(password, 12),
      role: "company_manager",
      status: "pending",
      company: req.user.company,
      managerPermissions: permissions,
      emailVerified: false,
      emailVerificationTokenHash: hashToken(verificationToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });
    success(res, {
      manager: manager.toObject(),
      verificationToken: process.env.NODE_ENV === "production" ? undefined : verificationToken
    }, "Manager account created", 201);
  } catch (error) { next(error); }
});

router.patch("/managers/:id", authorize("company_owner"), async (req, res, next) => {
  try {
    const manager = await User.findOne({ _id: req.params.id, company: req.user.company, role: "company_manager" });
    if (!manager) return failure(res, "Manager not found", 404);
    if (req.body.permissions) {
      const permissions = Array.isArray(req.body.permissions) ? req.body.permissions : [];
      if (permissions.some((permission) => !PERMISSIONS.includes(permission))) return failure(res, "Invalid manager permission", 400);
      manager.managerPermissions = permissions;
    }
    if (["active", "blocked", "pending"].includes(req.body.status)) {
      manager.status = req.body.status;
      if (req.body.status !== "active") {
        manager.refreshTokens = (manager.refreshTokens || []).map((item) => ({ ...item.toObject?.() || item, revokedAt: new Date() }));
      }
    }
    await manager.save();
    success(res, { manager }, "Manager updated");
  } catch (error) { next(error); }
});

router.delete("/managers/:id", authorize("company_owner"), async (req, res, next) => {
  try {
    const manager = await User.findOneAndUpdate(
      { _id: req.params.id, company: req.user.company, role: "company_manager" },
      { company: null, status: "blocked", managerPermissions: [] },
      { new: true }
    );
    if (!manager) return failure(res, "Manager not found", 404);
    await Job.updateMany({ company: req.user.company, assignedTo: manager._id }, { assignedTo: null });
    await Internship.updateMany({ company: req.user.company, assignedTo: manager._id }, { assignedTo: null });
    await Application.updateMany({ company: req.user.company, assignedTo: manager._id }, { assignedTo: null });
    success(res, null, "Manager removed from company");
  } catch (error) { next(error); }
});

router.patch("/assignments/:type/:id", async (req, res, next) => {
  try {
    const permission = req.params.type === "internships" ? "manage_internships" : "manage_jobs";
    if (!canManager(req, permission)) return failure(res, "Permission denied", 403);
    const Model = req.params.type === "internships" ? Internship : Job;
    const record = await Model.findOne({ _id: req.params.id, company: req.user.company });
    if (!record) return failure(res, "Hiring record not found", 404);
    if (req.body.assignedTo) {
      const manager = await User.findOne({ _id: req.body.assignedTo, company: req.user.company, role: "company_manager", status: "active" });
      if (!manager) return failure(res, "Assigned manager is not active for this company", 400);
    }
    record.assignedTo = req.body.assignedTo || null;
    record.hiringResponsibility = req.body.hiringResponsibility || "";
    await record.save();
    success(res, { record }, "Hiring responsibility assigned");
  } catch (error) { next(error); }
});

router.patch("/applications/:id/assign", async (req, res, next) => {
  try {
    if (!canManager(req, "manage_applications")) return failure(res, "Permission denied", 403);
    const application = await Application.findOne({ _id: req.params.id, company: req.user.company });
    if (!application) return failure(res, "Application not found", 404);
    if (req.body.assignedTo) {
      const manager = await User.findOne({ _id: req.body.assignedTo, company: req.user.company, role: "company_manager", status: "active" });
      if (!manager) return failure(res, "Assigned manager is not active for this company", 400);
    }
    application.assignedTo = req.body.assignedTo || null;
    if (req.body.status) application.status = req.body.status;
    await application.save();
    success(res, { application }, "Application reassigned");
  } catch (error) { next(error); }
});

module.exports = router;
