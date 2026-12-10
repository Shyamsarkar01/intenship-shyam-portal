const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Course, Enrollment, CourseQuiz, QuizAttempt, Certificate } = require("../models");
const { protect } = require("../middleware");
const { courseScope, courseManagementAccess } = require("../utils/courseAccess");
const { success, failure } = require("../utils/response");

const router = express.Router();

async function ensureCourseCertificate(course, enrollment) {
  const verificationCode = crypto.randomBytes(12).toString("hex").toUpperCase();
  try {
    return await Certificate.findOneAndUpdate(
      { type: "course", course: course._id, recipient: enrollment.student },
      {
        $setOnInsert: {
          type: "course",
          recipient: enrollment.student,
          course: course._id,
          title: course.title,
          issuerName: course.company?.name || course.instructor?.name || "Career Hub",
          certificateNumber: `COURSE-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
          verificationCode,
          qrPayload: `${process.env.CLIENT_URL || "http://localhost:3000"}/verify-certificate/${verificationCode}`,
          issuedBy: course.instructor?._id || course.instructor,
          issuedAt: enrollment.completedAt,
          startDate: enrollment.createdAt,
          endDate: enrollment.completedAt
        },
        $set: { authorized: true }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    const certificate = await Certificate.findOne({ type: "course", course: course._id, recipient: enrollment.student });
    if (certificate) return certificate;
    throw error;
  }
}

router.get("/courses/:courseId", protect, async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: req.params.courseId }).populate("course");
    if (!enrollment) return failure(res, "Enroll in this course before starting", 403);
    return success(res, { enrollment, course: enrollment.course }, "Learning course loaded");
  } catch (error) { next(error); }
});

router.patch("/courses/:courseId/lesson/:lessonId", protect, async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.courseId)
      .populate("instructor", "name")
      .populate("company", "name");
    if (!course) return failure(res, "Course not found", 404);
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: course._id });
    if (!enrollment) return failure(res, "Enroll in this course before tracking progress", 403);

    let lessonFound = false;
    let moduleTitle = "";
    let lessonTitle = "";
    for (const module of course.modules || []) {
      const lesson = (module.lessons || []).find((item, index) =>
        item._id?.toString() === req.params.lessonId || `${module.title}-${index}` === req.params.lessonId
      );
      if (lesson) {
        lessonFound = true;
        moduleTitle = module.title;
        lessonTitle = lesson.title;
        break;
      }
    }
    if (!lessonFound) return failure(res, "Lesson not found", 404);

    const lessonKey = req.params.lessonId;
    if (!enrollment.completedLessons.includes(lessonKey)) enrollment.completedLessons.push(lessonKey);
    enrollment.lastLesson = lessonKey;
    enrollment.learningHistory = (enrollment.learningHistory || []).concat({
      lessonId: lessonKey,
      moduleTitle,
      lessonTitle,
      watchedAt: new Date(),
      durationWatchedSeconds: Number(req.body.durationWatchedSeconds) || 0
    }).slice(-100);

    const totalLessons = (course.modules || []).reduce((total, module) => total + (module.lessons || []).length, 0);
    enrollment.progress = totalLessons ? Math.round((enrollment.completedLessons.length / totalLessons) * 100) : 0;
    if (enrollment.progress >= 100) {
      enrollment.completedAt = enrollment.completedAt || new Date();
      enrollment.certificateAvailable = true;
    }
    await enrollment.save();
    const certificate = enrollment.certificateAvailable
      ? await ensureCourseCertificate(course, enrollment)
      : null;
    return success(res, { enrollment, certificate }, "Lesson progress saved");
  } catch (error) { next(error); }
});

router.get("/courses/:courseId/history", protect, async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: req.params.courseId });
    if (!enrollment) return failure(res, "Enrollment not found", 404);
    return success(res, {
      progress: enrollment.progress,
      completedLessons: enrollment.completedLessons,
      lastLesson: enrollment.lastLesson,
      learningHistory: enrollment.learningHistory,
      completedAt: enrollment.completedAt,
      certificateAvailable: enrollment.certificateAvailable
    }, "Learning history loaded");
  } catch (error) { next(error); }
});

router.post("/courses/:courseId/quizzes", protect, courseManagementAccess, async (req, res, next) => {
  try {
    const filter = { _id: req.params.courseId, ...courseScope(req.user) };
    const course = await Course.findOne(filter);
    if (!course) return failure(res, "Course not found", 404);
    const { title, type = "quiz", questions, passingScore, durationMinutes } = req.body;
    if (!title || !Array.isArray(questions) || !questions.length) return failure(res, "Title and questions are required", 400);
    for (const question of questions) {
      if (!question.question || !Array.isArray(question.options) || question.options.length < 2) {
        return failure(res, "Each question needs text and at least two options", 400);
      }
      if (!Number.isInteger(Number(question.correctOption)) || Number(question.correctOption) < 0 || Number(question.correctOption) >= question.options.length) {
        return failure(res, "Each question needs a valid correct option", 400);
      }
    }
    const quiz = await CourseQuiz.create({
      course: course._id,
      title,
      type,
      questions,
      passingScore: Number(passingScore) || 60,
      durationMinutes: Number(durationMinutes) || 30
    });
    return success(res, { quiz }, "Quiz created", 201);
  } catch (error) { next(error); }
});

router.get("/courses/:courseId/quizzes", protect, async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: req.params.courseId });
    const course = await Course.findById(req.params.courseId);
    if (req.user.role === "candidate" && !enrollment) return failure(res, "Enroll in this course before viewing quizzes", 403);
    if (!course) return failure(res, "Course not found", 404);
    const quizzes = await CourseQuiz.find({ course: course._id }).sort({ createdAt: -1 });
    const publicQuizzes = quizzes.map((quiz) => ({
      _id: quiz._id,
      title: quiz.title,
      type: quiz.type,
      passingScore: quiz.passingScore,
      durationMinutes: quiz.durationMinutes,
      questionCount: quiz.questions.length
    }));
    return success(res, { quizzes: publicQuizzes }, "Quizzes loaded");
  } catch (error) { next(error); }
});

router.post("/quizzes/:quizId/attempt", protect, async (req, res, next) => {
  try {
    const quiz = await CourseQuiz.findById(req.params.quizId);
    if (!quiz) return failure(res, "Quiz not found", 404);
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: quiz.course });
    if (!enrollment) return failure(res, "Enroll in this course before taking the quiz", 403);
    if (!Array.isArray(req.body.answers)) return failure(res, "Answers are required", 400);
    let score = 0;
    let maxScore = 0;
    quiz.questions.forEach((question, index) => {
      const marks = Number(question.marks) || 1;
      maxScore += marks;
      const answer = req.body.answers.find((item) => Number(item.questionIndex) === index);
      if (answer && Number(answer.selectedOption) === question.correctOption) score += marks;
    });
    const percentage = maxScore ? Math.round((score / maxScore) * 100) : 0;
    const attempt = await QuizAttempt.create({
      quiz: quiz._id,
      course: quiz.course,
      student: req.user._id,
      answers: req.body.answers,
      score,
      maxScore,
      percentage,
      passed: percentage >= quiz.passingScore
    });
    return success(res, { attempt }, "Quiz submitted");
  } catch (error) { next(error); }
});

router.get("/courses/:courseId/materials/:materialIndex", protect, async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findOne({ student: req.user._id, course: req.params.courseId });
    if (!enrollment) return failure(res, "Enroll in this course before downloading materials", 403);
    const course = await Course.findById(req.params.courseId).select("+learningMaterials.path");
    const material = course?.learningMaterials[Number(req.params.materialIndex)];
    if (!material?.path || !fs.existsSync(material.path)) return failure(res, "Learning material not found", 404);
    return res.download(path.resolve(material.path), material.name);
  } catch (error) { next(error); }
});

module.exports = router;
