const express = require("express");
const { Course, Enrollment, CourseReview, CourseWishlist, CourseCart, Company } = require("../models");
const { protect } = require("../middleware");
const { courseScope, courseManagementAccess } = require("../utils/courseAccess");
const { courseThumbnailUpload, courseMaterialUpload } = require("../middleware/upload");
const { success, failure } = require("../utils/response");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const { category, search, level, language, price, minPrice, maxPrice, sort = "-createdAt", page = 1, limit = 12 } = req.query;
    const filter = { status: "approved" };
    if (category) filter.category = new RegExp(category, "i");
    if (level) filter.level = level;
    if (language) filter.language = new RegExp(language, "i");
    if (search) {
      filter.$or = [
        { title: new RegExp(search, "i") },
        { description: new RegExp(search, "i") },
        { category: new RegExp(search, "i") }
      ];
    }
    if (price === "free") filter.price = 0;
    if (price === "paid") filter.price = { $gt: 0 };
    if (minPrice || maxPrice) {
      const effectivePrice = filter.price && typeof filter.price === "object" ? {} : {};
      if (minPrice) effectivePrice.$gte = Number(minPrice);
      if (maxPrice) effectivePrice.$lte = Number(maxPrice);
      filter.discountedPrice = effectivePrice;
    }
    const allowedSort = ["-createdAt", "createdAt", "-rating", "-enrollmentCount", "discountedPrice", "-discountedPrice"];
    const sortValue = allowedSort.includes(sort) ? sort : "-createdAt";
    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 12, 1), 50);
    const [courses, total] = await Promise.all([
      Course.find(filter).populate("instructor", "name").populate("company", "name").sort(sortValue)
        .skip((pageNumber - 1) * limitNumber).limit(limitNumber),
      Course.countDocuments(filter)
    ]);
    return success(res, {
      courses,
      pagination: { page: pageNumber, limit: limitNumber, total, pages: Math.ceil(total / limitNumber) }
    }, "Courses loaded");
  } catch (error) { next(error); }
});

router.post("/", protect, courseManagementAccess, async (req, res, next) => {
  try {
    if (!req.body.title) return failure(res, "Course title is required", 400);
    if (req.body.price !== undefined && Number(req.body.price) < 0) return failure(res, "Course price cannot be negative", 400);
    if (req.body.discountedPrice !== undefined && Number(req.body.discountedPrice) < 0) return failure(res, "Discounted price cannot be negative", 400);
    let instructor = req.user._id;
    let company = null;
    if (["company_owner", "company_manager"].includes(req.user.role)) {
      company = await Company.findOne({ _id: req.user.company, status: "approved" }).select("owner");
      if (!company) return failure(res, "An approved company profile is required to publish courses", 403);
      instructor = company.owner;
    }
    const course = await Course.create({
      ...req.body,
      instructor,
      company: company?._id || null,
      createdBy: req.user._id,
      isSample: false,
      status: "pending",
      rating: 0,
      enrollmentCount: 0
    });
    return success(res, { course }, "Course created and submitted for approval", 201);
  } catch (error) { next(error); }
});

router.patch("/:id", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const existing = await Course.findOne(filter);
    if (!existing) return failure(res, "Course not found", 404);
    if (req.body.price !== undefined && Number(req.body.price) < 0) return failure(res, "Course price cannot be negative", 400);
    if (req.body.discountedPrice !== undefined && Number(req.body.discountedPrice) < 0) return failure(res, "Discounted price cannot be negative", 400);
    const allowed = ["title", "slug", "thumbnail", "description", "category", "duration", "price", "discountedPrice", "level", "language", "modules"];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    if (existing.status === "approved" || existing.status === "rejected") update.status = "pending";
    const course = await Course.findOneAndUpdate(filter, { $set: update }, { new: true, runValidators: true });
    return success(res, { course }, "Course updated");
  } catch (error) { next(error); }
});

router.delete("/:id", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOneAndDelete(filter);
    if (!course) return failure(res, "Course not found", 404);
    return success(res, null, "Course deleted");
  } catch (error) { next(error); }
});

router.get("/my/enrollments", protect, async (req, res, next) => {
  try {
    const enrollments = await Enrollment.find({ student: req.user._id }).populate("course");
    return success(res, { enrollments }, "Enrollments loaded");
  } catch (error) { next(error); }
});

router.get("/instructor/mine", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const courses = await Course.find(courseScope(req.user)).populate("company", "name").sort({ createdAt: -1 });
    return success(res, { courses }, "Instructor courses loaded");
  } catch (error) { next(error); }
});

router.post("/:id/submit", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOne(filter);
    if (!course) return failure(res, "Course not found", 404);
    if (!course.modules?.length) return failure(res, "Add at least one module before submission", 400);
    course.status = "pending";
    await course.save();
    return success(res, { course }, "Course submitted for approval");
  } catch (error) { next(error); }
});

router.post("/:id/thumbnail", protect, courseManagementAccess, courseThumbnailUpload.single("thumbnail"), async (req, res, next) => {
  try {
    if (!req.file) return failure(res, "Course thumbnail is required", 400);
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOneAndUpdate(filter, { $set: { thumbnail: `/api/courses/${req.params.id}/thumbnail/file` } }, { new: true });
    if (!course) return failure(res, "Course not found", 404);
    course.thumbnailPath = req.file.path;
    await course.save({ validateBeforeSave: false });
    return success(res, { thumbnail: course.thumbnail }, "Course thumbnail uploaded");
  } catch (error) { next(error); }
});

router.get("/:id/thumbnail/file", async (req, res, next) => {
  try {
    const fs = require("fs");
    const path = require("path");
    const course = await Course.findById(req.params.id);
    if (!course?.thumbnailPath || !fs.existsSync(course.thumbnailPath)) return failure(res, "Course thumbnail not found", 404);
    return res.sendFile(path.resolve(course.thumbnailPath));
  } catch (error) { next(error); }
});

router.post("/:id/materials", protect, courseManagementAccess, courseMaterialUpload.array("materials", 10), async (req, res, next) => {
  try {
    if (!req.files?.length) return failure(res, "At least one learning material is required", 400);
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOne(filter);
    if (!course) return failure(res, "Course not found", 404);
    course.learningMaterials = (course.learningMaterials || []).concat(req.files.map((file) => ({
      name: file.originalname,
      path: file.path,
      mimeType: file.mimetype
    })));
    await course.save();
    return success(res, { learningMaterials: course.learningMaterials.map(({ name, mimeType, uploadedAt }) => ({ name, mimeType, uploadedAt })) }, "Learning materials uploaded");
  } catch (error) { next(error); }
});

router.put("/:id/assignments", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOne(filter);
    if (!course) return failure(res, "Course not found", 404);
    const { title, description, dueDate, maxMarks } = req.body;
    if (!title) return failure(res, "Assignment title is required", 400);
    course.assignments = (course.assignments || []).concat({ title, description, dueDate, maxMarks: Number(maxMarks) || 100 });
    await course.save();
    return success(res, { assignments: course.assignments }, "Assignment added");
  } catch (error) { next(error); }
});

router.get("/:id/students", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.id, ...courseScope(req.user) };
    const course = await Course.findOne(filter);
    if (!course) return failure(res, "Course not found", 404);
    const enrollments = await Enrollment.find({ course: course._id }).populate("student", "name email phone").sort({ createdAt: -1 });
    return success(res, { students: enrollments.map((item) => ({ enrollmentId: item._id, progress: item.progress, student: item.student, enrolledAt: item.createdAt })) }, "Course students loaded");
  } catch (error) { next(error); }
});

router.get("/wishlist", protect, async (req, res, next) => {
  try {
    const wishlist = await CourseWishlist.find({ user: req.user._id }).populate("course");
    return success(res, { courses: wishlist.map((item) => item.course).filter(Boolean) }, "Wishlist loaded");
  } catch (error) { next(error); }
});

router.put("/wishlist/:id", protect, async (req, res, next) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, status: "approved" });
    if (!course) return failure(res, "Course not found", 404);
    await CourseWishlist.findOneAndUpdate(
      { user: req.user._id, course: course._id },
      { user: req.user._id, course: course._id },
      { upsert: true, new: true }
    );
    return success(res, null, "Course added to wishlist");
  } catch (error) { next(error); }
});

router.delete("/wishlist/:id", protect, async (req, res, next) => {
  try {
    await CourseWishlist.findOneAndDelete({ user: req.user._id, course: req.params.id });
    return success(res, null, "Course removed from wishlist");
  } catch (error) { next(error); }
});

router.get("/cart", protect, async (req, res, next) => {
  try {
    const cart = await CourseCart.findOne({ user: req.user._id }).populate("courses");
    return success(res, { courses: cart?.courses || [] }, "Cart loaded");
  } catch (error) { next(error); }
});

router.put("/cart/:id", protect, async (req, res, next) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, status: "approved" });
    if (!course) return failure(res, "Course not found", 404);
    const cart = await CourseCart.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { courses: course._id }, $set: { updatedAt: new Date() } },
      { upsert: true, new: true }
    ).populate("courses");
    return success(res, { courses: cart.courses }, "Course added to cart");
  } catch (error) { next(error); }
});

router.delete("/cart/:id", protect, async (req, res, next) => {
  try {
    const cart = await CourseCart.findOneAndUpdate(
      { user: req.user._id },
      { $pull: { courses: req.params.id }, $set: { updatedAt: new Date() } },
      { new: true }
    ).populate("courses");
    return success(res, { courses: cart?.courses || [] }, "Course removed from cart");
  } catch (error) { next(error); }
});

router.get("/:id/reviews", async (req, res, next) => {
  try {
    const reviews = await CourseReview.find({ course: req.params.id, status: "visible" })
      .populate("user", "name").sort({ createdAt: -1 });
    return success(res, { reviews }, "Reviews loaded");
  } catch (error) { next(error); }
});

router.post("/:id/reviews", protect, async (req, res, next) => {
  try {
    const { rating, title, comment } = req.body;
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return failure(res, "Rating must be a whole number from 1 to 5", 400);
    }
    const course = await Course.findOne({ _id: req.params.id, status: "approved" });
    if (!course) return failure(res, "Course not found", 404);
    const enrolled = await Enrollment.findOne({ student: req.user._id, course: course._id });
    if (!enrolled) return failure(res, "Enroll in the course before reviewing", 403);
    const review = await CourseReview.findOneAndUpdate(
      { course: course._id, user: req.user._id },
      { course: course._id, user: req.user._id, rating: numericRating, title: title || "", comment: comment || "", status: "visible" },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    const summary = await CourseReview.aggregate([
      { $match: { course: course._id, status: "visible" } },
      { $group: { _id: "$course", average: { $avg: "$rating" }, count: { $sum: 1 } } }
    ]);
    course.rating = summary[0]?.average || 0;
    await course.save();
    return success(res, { review, rating: course.rating }, "Review saved");
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, status: "approved" })
      .populate("instructor", "name")
      .populate("company", "name");
    if (!course) return failure(res, "Course not found", 404);
    return success(res, { course }, "Course details loaded");
  } catch (error) { next(error); }
});

module.exports = router;
