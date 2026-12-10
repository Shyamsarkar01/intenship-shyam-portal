const express = require("express");
const { Job } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const {
      search, location, jobType, category, company, experience, featured,
      sort = "-createdAt", page = 1, limit = 12
    } = req.query;
    const filter = {
      status: "approved",
      $and: [{ $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: new Date() } }] }]
    };
    if (search) {
      filter.$and.push({
        $or: [
          { title: new RegExp(search, "i") },
          { skills: new RegExp(search, "i") },
          { description: new RegExp(search, "i") },
          { qualification: new RegExp(search, "i") }
        ]
      });
    }
    if (location) filter.location = new RegExp(location, "i");
    if (jobType) filter.jobType = jobType;
    if (category) filter.category = category;
    if (company) filter.company = company;
    if (experience) filter.experience = new RegExp(experience, "i");
    if (featured === "true") filter.featured = true;

    const allowedSort = ["-createdAt", "createdAt", "-featured", "-deadline", "salary"];
    const sortValue = allowedSort.includes(sort) ? sort : "-createdAt";
    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 12, 1), 50);
    const skip = (pageNumber - 1) * limitNumber;
    const [jobs, total] = await Promise.all([
      Job.find(filter).populate("company").sort(sortValue).skip(skip).limit(limitNumber),
      Job.countDocuments(filter)
    ]);
    return success(res, {
      jobs,
      pagination: { page: pageNumber, limit: limitNumber, total, pages: Math.ceil(total / limitNumber) }
    }, "Jobs loaded");
  } catch (error) { next(error); }
});

router.get("/mine", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? {} : { company: req.user.company };
    const jobs = await Job.find(filter).populate("company").populate("assignedTo", "name email").sort({ createdAt: -1 });
    return success(res, { jobs }, "Company jobs loaded");
  } catch (error) { next(error); }
});

router.post("/", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const company = req.user.role === "super_admin" ? req.body.company : req.user.company;
    if (!company) return failure(res, "A company is required", 400);
    if (!req.body.title) return failure(res, "Job title is required", 400);
    if (req.body.deadline && new Date(req.body.deadline) <= new Date()) {
      return failure(res, "Application deadline must be in the future", 400);
    }
    const job = await Job.create({
      ...req.body,
      company,
      status: "pending",
      featured: req.user.role === "super_admin" ? Boolean(req.body.featured) : false,
      assignedTo: req.body.assignedTo || (req.user.role === "company_manager" ? req.user._id : null)
    });
    return success(res, { job }, "Job created and submitted for approval", 201);
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const job = await Job.findOne({
      _id: req.params.id,
      status: "approved",
      $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: new Date() } }]
    }).populate("company");
    if (!job) return failure(res, "Job not found or applications are closed", 404);
    return success(res, { job }, "Job details loaded");
  } catch (error) { next(error); }
});

router.patch("/:id", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? { _id: req.params.id } : { _id: req.params.id, company: req.user.company };
    const existing = await Job.findOne(filter);
    if (!existing) return failure(res, "Job not found", 404);
    if (req.body.deadline && new Date(req.body.deadline) <= new Date()) {
      return failure(res, "Application deadline must be in the future", 400);
    }
    const allowed = [
      "title", "category", "skills", "location", "jobType", "salary",
      "experience", "qualification", "description", "deadline", "vacancies",
      "assignedTo", "hiringResponsibility"
    ];
    if (req.user.role === "super_admin" && req.body.featured !== undefined) allowed.push("featured");
    const update = {};
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    });
    if (existing.status === "approved" || existing.status === "rejected") update.status = "pending";
    const job = await Job.findOneAndUpdate(filter, { $set: update }, { new: true, runValidators: true });
    return success(res, { job }, "Job updated");
  } catch (error) { next(error); }
});

router.delete("/:id", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin" ? { _id: req.params.id } : { _id: req.params.id, company: req.user.company };
    const job = await Job.findOneAndDelete(filter);
    if (!job) return failure(res, "Job not found", 404);
    return success(res, null, "Job deleted");
  } catch (error) { next(error); }
});

module.exports = router;
