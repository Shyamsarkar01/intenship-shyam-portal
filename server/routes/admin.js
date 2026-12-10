const express = require("express");
const { User, Company, Job, Internship, Course, Payment, Application, AuditLog, WebsiteSetting } = require("../models");
const { protect, authorize } = require("../middleware");
const { writeAuditLog } = require("../utils/audit");
const { success, failure } = require("../utils/response");
const router = express.Router();

router.use(protect, authorize("super_admin"));

router.get("/stats", async (_req, res, next) => {
  try {
    const [users, companies, jobs, internships, courses, applications, roleCounts, paid, recentUsers] = await Promise.all([
      User.countDocuments(), Company.countDocuments(), Job.countDocuments(),
      Internship.countDocuments(), Course.countDocuments(), Application.countDocuments(),
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Payment.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      User.countDocuments({ createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } })
    ]);
    success(res, {
      users, companies, jobs, internships, courses, applications,
      revenue: paid[0]?.total || 0,
      newUsers30Days: recentUsers,
      roleCounts: Object.fromEntries(roleCounts.map((item) => [item._id, item.count]))
    }, "Admin analytics loaded");
  } catch (error) { next(error); }
});

router.get("/users", async (_req, res, next) => {
  try {
    const { role, status, search, page = 1, limit = 20 } = _req.query;
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.status = status;
    if (search) filter.$or = [
      { name: new RegExp(search, "i") },
      { email: new RegExp(search, "i") }
    ];
    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).select("-password"),
      User.countDocuments(filter)
    ]);
    success(res, { users, pagination: { page: Number(page), limit: Number(limit), total } }, "Users loaded");
  }
  catch (error) { next(error); }
});

router.patch("/users/:id/status", async (req, res, next) => {
  try {
    if (!["active", "blocked", "pending"].includes(req.body.status)) return failure(res, "Invalid account status", 400);
    const user = await User.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true }).select("-password");
    if (!user) return failure(res, "User not found", 404);
    if (req.body.status !== "active") user.refreshTokens = (user.refreshTokens || []).map((item) => ({ ...item.toObject?.() || item, revokedAt: new Date() }));
    await user.save();
    await writeAuditLog(req, "update_user_status", "User", user._id, { status: req.body.status });
    success(res, { user }, "Account status updated");
  }
  catch (error) { next(error); }
});

router.get("/companies", async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (search) filter.name = new RegExp(search, "i");
    const companies = await Company.find(filter).populate("owner", "name email status").sort({ createdAt: -1 });
    success(res, { companies }, "Companies loaded");
  } catch (error) { next(error); }
});

router.get("/payments", async (req, res, next) => {
  try {
    const { status, purpose } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (purpose) filter.purpose = purpose;
    const payments = await Payment.find(filter).populate("user", "name email role").sort({ createdAt: -1 }).limit(500);
    success(res, { payments }, "Payments loaded");
  } catch (error) { next(error); }
});

router.get("/approvals/:type", async (req, res, next) => {
  try {
    const models = { jobs: Job, internships: Internship, courses: Course };
    const Model = models[req.params.type];
    if (!Model) return failure(res, "Invalid approval type", 400);
    const recordsQuery = Model.find({ status: { $in: ["pending", "approved", "rejected"] } });
    if (req.params.type === "courses") {
      recordsQuery.populate("instructor", "name email role").populate("company", "name");
    } else {
      recordsQuery.populate("company", "name email");
    }
    const records = await recordsQuery.sort({ createdAt: -1 });
    success(res, { records }, "Approval records loaded");
  } catch (error) { next(error); }
});

router.patch("/:type/:id/status", async (req, res, next) => {
  try {
    const models = { companies: Company, jobs: Job, internships: Internship, courses: Course };
    const Model = models[req.params.type];
    if (!Model) return res.status(400).json({ message: "Invalid resource" });
    const updates = { status: req.body.status };
    if (req.params.type === "companies") {
      updates.verified = req.body.status === "approved";
      updates.verifiedAt = req.body.status === "approved" ? new Date() : undefined;
      updates.rejectionReason = req.body.status === "rejected" ? (req.body.reason || "") : undefined;
    }
    const record = await Model.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!record) return failure(res, "Record not found", 404);
    await writeAuditLog(req, "update_moderation_status", req.params.type, record._id, { status: req.body.status });
    success(res, { record }, "Status updated");
  } catch (error) { next(error); }
});

router.patch("/instructors/:id/status", async (req, res, next) => {
  try {
    const updates = { status: req.body.status };
    if (req.body.status === "active") {
      updates.instructorVerified = true;
      updates.instructorVerifiedAt = new Date();
    }
    const instructor = await User.findOneAndUpdate(
      { _id: req.params.id, role: "instructor" },
      updates,
      { new: true }
    ).select("-password");
    if (!instructor) return failure(res, "Instructor not found", 404);
    await writeAuditLog(req, "update_instructor_status", "User", instructor._id, { status: req.body.status });
    success(res, { instructor }, "Instructor status updated");
  } catch (error) { next(error); }
});

router.get("/reports", async (_req, res, next) => {
  try {
    const [paymentByPurpose, userByRole, listingStatus, applicationsByStatus] = await Promise.all([
      Payment.aggregate([{ $group: { _id: "$purpose", count: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Promise.all(["Job", "Internship", "Course"].map(async (name) => {
        const Model = name === "Job" ? Job : name === "Internship" ? Internship : Course;
        return { name, statuses: await Model.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]) };
      })),
      Application.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
    ]);
    success(res, { paymentByPurpose, userByRole, listingStatus, applicationsByStatus }, "Reports loaded");
  } catch (error) { next(error); }
});

router.get("/settings", async (_req, res, next) => {
  try {
    const settings = await WebsiteSetting.find().sort({ category: 1, key: 1 });
    success(res, { settings }, "Website settings loaded");
  } catch (error) { next(error); }
});

router.put("/settings", async (req, res, next) => {
  try {
    if (!req.body.settings || typeof req.body.settings !== "object") return failure(res, "Settings are required", 400);
    const entries = Object.entries(req.body.settings);
    const saved = [];
    for (const [key, value] of entries) {
      const setting = await WebsiteSetting.findOneAndUpdate(
        { key },
        { key, value, category: req.body.category || "general" },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      saved.push(setting);
    }
    await writeAuditLog(req, "update_website_settings", "WebsiteSetting", null, { keys: entries.map(([key]) => key) });
    success(res, { settings: saved }, "Website settings saved");
  } catch (error) { next(error); }
});

router.get("/audit-logs", async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = await AuditLog.find().populate("actor", "name email role").sort({ createdAt: -1 }).limit(limit);
    success(res, { logs }, "Audit logs loaded");
  } catch (error) { next(error); }
});

module.exports = router;
