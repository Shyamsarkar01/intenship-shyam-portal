const express = require("express");
const { Internship } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();
const DURATIONS = [30, 45, 60, 90, 120];

router.get("/", async (req, res, next) => {
  try {
    const { search, durationDays, workMode, company, page = 1, limit = 12, sort = "-createdAt" } = req.query;
    const filter = {
      status: "approved",
      $and: [{ $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: new Date() } }] }]
    };
    if (search) filter.$and.push({ $or: [{ title: new RegExp(search, "i") }, { skills: new RegExp(search, "i") }, { description: new RegExp(search, "i") }] });
    if (durationDays) {
      const duration = Number(durationDays);
      if (!DURATIONS.includes(duration)) return failure(res, "Invalid internship duration", 400);
      filter.durationDays = duration;
    }
    if (workMode) filter.workMode = workMode;
    if (company) filter.company = company;
    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 12, 1), 50);
    const [internships, total] = await Promise.all([
      Internship.find(filter).populate("company").sort(sort === "createdAt" ? "createdAt" : "-createdAt")
        .skip((pageNumber - 1) * limitNumber).limit(limitNumber),
      Internship.countDocuments(filter)
    ]);
    return success(res, {
      internships,
      pagination: { page: pageNumber, limit: limitNumber, total, pages: Math.ceil(total / limitNumber) }
    }, "Internships loaded");
  } catch (error) { next(error); }
});

router.get("/mine", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? {} : { company: req.user.company };
    const internships = await Internship.find(filter).populate("company").populate("assignedTo", "name email").sort({ createdAt: -1 });
    return success(res, { internships }, "Company internships loaded");
  } catch (error) { next(error); }
});

router.post("/", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const company = req.user.role === "super_admin" ? req.body.company : req.user.company;
    if (!company) return failure(res, "A company is required", 400);
    if (!req.body.title) return failure(res, "Internship title is required", 400);
    if (req.body.durationDays && !DURATIONS.includes(Number(req.body.durationDays))) {
      return failure(res, "Duration must be 30, 45, 60, 90 or 120 days", 400);
    }
    if (req.body.startDate && req.body.endDate && new Date(req.body.endDate) <= new Date(req.body.startDate)) {
      return failure(res, "End date must be after start date", 400);
    }
    if (req.body.deadline && new Date(req.body.deadline) <= new Date()) {
      return failure(res, "Application deadline must be in the future", 400);
    }
    const internship = await Internship.create({
      ...req.body,
      company,
      durationDays: req.body.durationDays ? Number(req.body.durationDays) : undefined,
      status: "pending",
      assignedTo: req.body.assignedTo || (req.user.role === "company_manager" ? req.user._id : null)
    });
    return success(res, { internship }, "Internship created and submitted for approval", 201);
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const internship = await Internship.findOne({
      _id: req.params.id,
      status: "approved",
      $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: new Date() } }]
    }).populate("company");
    if (!internship) return failure(res, "Internship not found or applications are closed", 404);
    return success(res, { internship }, "Internship details loaded");
  } catch (error) { next(error); }
});

router.patch("/:id", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? { _id: req.params.id } : { _id: req.params.id, company: req.user.company };
    const existing = await Internship.findOne(filter);
    if (!existing) return failure(res, "Internship not found", 404);
    if (req.body.durationDays && !DURATIONS.includes(Number(req.body.durationDays))) {
      return failure(res, "Duration must be 30, 45, 60, 90 or 120 days", 400);
    }
    if (req.body.startDate && req.body.endDate && new Date(req.body.endDate) <= new Date(req.body.startDate)) {
      return failure(res, "End date must be after start date", 400);
    }
    const allowed = ["title", "durationDays", "stipend", "workMode", "skills", "startDate", "endDate", "location", "deadline", "certificate", "description", "assignedTo", "hiringResponsibility"];
    const update = {};
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    });
    if (update.durationDays) update.durationDays = Number(update.durationDays);
    if (existing.status === "approved" || existing.status === "rejected") update.status = "pending";
    const internship = await Internship.findOneAndUpdate(filter, { $set: update }, { new: true, runValidators: true });
    return success(res, { internship }, "Internship updated");
  } catch (error) { next(error); }
});

router.delete("/:id", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? { _id: req.params.id } : { _id: req.params.id, company: req.user.company };
    const internship = await Internship.findOneAndDelete(filter);
    if (!internship) return failure(res, "Internship not found", 404);
    return success(res, null, "Internship deleted");
  } catch (error) { next(error); }
});

module.exports = router;
