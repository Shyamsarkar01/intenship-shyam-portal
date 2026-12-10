const express = require("express");
const crypto = require("crypto");
const {
  CandidateProfile, Job, Course, Application, Enrollment, Referral, CareerInsight, User
} = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();

function normalizeSkills(skills = []) {
  return [...new Set(skills.map((skill) => String(skill).trim().toLowerCase()).filter(Boolean))];
}

function overlapCount(profileSkills, listingSkills) {
  const set = new Set(normalizeSkills(profileSkills));
  return normalizeSkills(listingSkills).filter((skill) => set.has(skill)).length;
}

router.get("/recommendations/jobs", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id });
    const skills = normalizeSkills(profile?.skills || []);
    const applications = await Application.find({ candidate: req.user._id }).populate("listing");
    const appliedIds = applications.map((item) => item.listing?._id?.toString()).filter(Boolean);
    const jobs = await Job.find({
      status: "approved",
      $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: new Date() } }]
    }).populate("company").limit(100);

    const recommended = jobs
      .filter((job) => !appliedIds.includes(job._id.toString()))
      .map((job) => {
        const matchedSkills = normalizeSkills(job.skills || []).filter((skill) => skills.includes(skill));
        const skillScore = skills.length ? Math.round((matchedSkills.length / normalizeSkills(job.skills || []).length || 0) * 100) : 0;
        const locationScore = profile?.city && job.location && job.location.toLowerCase().includes(profile.city.toLowerCase()) ? 20 : 0;
        const featuredScore = job.featured ? 10 : 0;
        const score = Math.min(100, skillScore + locationScore + featuredScore);
        return { job, matchedSkills, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
    return success(res, { recommendations: recommended }, "Job recommendations loaded");
  } catch (error) { next(error); }
});

router.get("/recommendations/courses", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id });
    const skills = normalizeSkills(profile?.skills || []);
    const enrollments = await Enrollment.find({ student: req.user._id }).select("course");
    const enrolledIds = enrollments.map((item) => item.course.toString());
    const courses = await Course.find({ status: "approved" }).populate("instructor", "name").limit(100);
    const recommended = courses
      .filter((course) => !enrolledIds.includes(course._id.toString()))
      .map((course) => {
        const text = `${course.title} ${course.category || ""} ${course.description || ""}`.toLowerCase();
        const matchedSkills = skills.filter((skill) => text.includes(skill));
        const score = Math.min(100, matchedSkills.length * 20 + (course.rating || 0) * 10);
        return { course, matchedSkills, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
    return success(res, { recommendations: recommended }, "Course recommendations loaded");
  } catch (error) { next(error); }
});

router.get("/resume/analysis", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id }).select("+resumePath");
    if (!profile) return failure(res, "Candidate profile not found", 404);

    const textParts = [
      profile.headline, profile.summary, ...(profile.skills || []),
      ...(profile.education || []).map((item) => `${item.degree} ${item.institution}`),
      ...(profile.experience || []).map((item) => `${item.title} ${item.company} ${item.description}`),
      ...(profile.projects || []).map((item) => `${item.title} ${item.description}`)
    ];
    const text = textParts.filter(Boolean).join(" ").toLowerCase();
    const keywords = ["javascript", "react", "node", "python", "sql", "communication", "leadership", "mongodb", "aws", "problem solving"];
    const matchedKeywords = keywords.filter((keyword) => text.includes(keyword));
    const missingKeywords = keywords.filter((keyword) => !text.includes(keyword));
    const keywordScore = Math.round((matchedKeywords.length / keywords.length) * 100);
    const completenessChecks = [
      Boolean(profile.headline), Boolean(profile.summary), Boolean(profile.city), Boolean(profile.phone),
      profile.skills?.length > 0, profile.education?.length > 0, profile.experience?.length > 0,
      profile.projects?.length > 0, Boolean(profile.resumePath), Boolean(profile.photoUrl)
    ];
    const resumeScore = Math.round((completenessChecks.filter(Boolean).length / completenessChecks.length) * 100);
    await CareerInsight.findOneAndUpdate(
      { user: req.user._id },
      { user: req.user._id, resumeScore, keywordScore, matchedKeywords, missingKeywords },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, {
      resumeScore,
      keywordScore,
      matchedKeywords,
      missingKeywords,
      completenessItems: completenessChecks
    }, "Resume analysis loaded");
  } catch (error) { next(error); }
});

router.post("/referrals/create", protect, async (req, res, next) => {
  try {
    const existing = await Referral.findOne({ referrer: req.user._id, rewardStatus: { $in: ["pending", "eligible"] } }).sort({ createdAt: -1 });
    if (existing) return success(res, { referral: existing }, "Referral code loaded");
    const code = `CH${req.user._id.toString().slice(-6).toUpperCase()}${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const referral = await Referral.create({ referrer: req.user._id, code });
    return success(res, { referral }, "Referral code created", 201);
  } catch (error) { next(error); }
});

router.post("/referrals/claim", protect, async (req, res, next) => {
  try {
    if (!req.body.code) return failure(res, "Referral code is required", 400);
    const referral = await Referral.findOne({ code: req.body.code.trim().toUpperCase() });
    if (!referral) return failure(res, "Referral code not found", 404);
    if (referral.referrer.toString() === req.user._id.toString()) return failure(res, "You cannot refer yourself", 400);
    if (referral.referredUser) return failure(res, "Referral code has already been used", 409);
    referral.referredUser = req.user._id;
    referral.rewardStatus = "eligible";
    referral.rewardAmount = 100;
    await referral.save();
    return success(res, { referral }, "Referral claimed");
  } catch (error) { next(error); }
});

router.get("/guidance", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const profile = await CandidateProfile.findOne({ user: req.user._id });
    const applications = await Application.find({ candidate: req.user._id });
    const careerGuidance = [
      !profile?.headline ? "Add a focused professional headline." : "Your profile headline is a strong career identity.",
      (profile?.skills || []).length < 5 ? "Add at least five relevant skills." : "Your skill set is broad enough to target specialist roles.",
      (profile?.education || []).length === 0 ? "Add your education to improve employer matching." : "Keep your education details current.",
      applications.length === 0 ? "Start applying to matched roles to build hiring momentum." : `You have ${applications.length} application(s); follow up regularly.`
    ];
    const interviewPreparation = [
      "Prepare a two-minute self-introduction.",
      "Review the job description and map each requirement to an example.",
      "Practice common behavioral questions using the STAR method.",
      "Prepare three thoughtful questions for the interviewer."
    ];
    const searchSuggestions = [
      ...(profile?.skills || []).slice(0, 5),
      profile?.city,
      profile?.headline
    ].filter(Boolean);
    await CareerInsight.findOneAndUpdate(
      { user: req.user._id },
      { user: req.user._id, careerGuidance, interviewPreparation, searchSuggestions },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, { careerGuidance, interviewPreparation, searchSuggestions }, "Career guidance loaded");
  } catch (error) { next(error); }
});

router.get("/analytics", protect, authorize("candidate"), async (req, res, next) => {
  try {
    const [applications, enrollments, profile] = await Promise.all([
      Application.find({ candidate: req.user._id }),
      Enrollment.find({ student: req.user._id }),
      CandidateProfile.findOne({ user: req.user._id })
    ]);
    const statusCounts = {};
    applications.forEach((application) => {
      statusCounts[application.status] = (statusCounts[application.status] || 0) + 1;
    });
    const averageProgress = enrollments.length
      ? Math.round(enrollments.reduce((sum, item) => sum + (item.progress || 0), 0) / enrollments.length)
      : 0;
    const analytics = {
      applications: applications.length,
      statusCounts,
      enrollments: enrollments.length,
      averageCourseProgress: averageProgress,
      skills: profile?.skills?.length || 0,
      projects: profile?.projects?.length || 0,
      savedJobs: profile?.savedJobs?.length || 0
    };
    await CareerInsight.findOneAndUpdate(
      { user: req.user._id },
      { user: req.user._id, advancedAnalytics: analytics },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, { analytics }, "Advanced analytics loaded");
  } catch (error) { next(error); }
});

router.get("/search/suggestions", protect, async (req, res, next) => {
  try {
    const query = (req.query.q || "").toString().trim();
    if (!query) return success(res, { suggestions: [] }, "Search suggestions loaded");
    const [jobs, courses] = await Promise.all([
      Job.find({ status: "approved", title: new RegExp(query, "i") }).select("title").limit(5),
      Course.find({ status: "approved", title: new RegExp(query, "i") }).select("title").limit(5)
    ]);
    const suggestions = [...new Set([...jobs.map((item) => item.title), ...courses.map((item) => item.title)])].slice(0, 10);
    return success(res, { suggestions }, "Search suggestions loaded");
  } catch (error) { next(error); }
});

module.exports = router;
