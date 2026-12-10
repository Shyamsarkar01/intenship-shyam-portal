const crypto = require("crypto");
const {
  Application,
  InternTask,
  InternshipCertificate,
  User
} = require("../models");

function requiredInternshipEndDate(startDate, durationDays, ...providedEndDates) {
  const endDates = providedEndDates.filter(Boolean).map((date) => new Date(date));
  if (Number(durationDays) > 0) {
    endDates.push(new Date(new Date(startDate).getTime() + Number(durationDays) * 24 * 60 * 60 * 1000));
  }
  return endDates.length
    ? new Date(Math.max(...endDates.map((date) => date.getTime())))
    : null;
}

function internshipDurationComplete(endDate, now = new Date()) {
  return Boolean(endDate) && new Date(endDate) <= new Date(now);
}

function allTasksAdminApproved(tasks) {
  return tasks.length > 0
    && tasks.every((task) => task.status === "Approved" && task.reviewedBy?.role === "super_admin");
}

async function issueInternshipCertificateIfEligible(applicationId) {
  const application = await Application.findOne({
    _id: applicationId,
    listingType: "internship",
    status: "Selected"
  })
    .populate("listing", "title durationDays startDate endDate")
    .populate("company", "name");
  if (!application) return null;

  const tasks = await InternTask.find({ application: application._id })
    .select("status reviewedBy")
    .populate("reviewedBy", "role");
  if (!allTasksAdminApproved(tasks)) return null;

  const startDate = application.internshipStartDate || application.listing?.startDate || application.createdAt;
  const endDate = requiredInternshipEndDate(
    startDate,
    application.listing?.durationDays,
    application.internshipEndDate,
    application.listing?.endDate
  );
  if (!startDate || !internshipDurationComplete(endDate)) return null;

  const reviewingAdmin = tasks.find((task) => task.reviewedBy)?.reviewedBy
    || await User.findOne({ role: "super_admin" }).select("_id");
  if (!reviewingAdmin) return null;

  application.internStatus = "Completed";
  application.internshipStartDate = startDate;
  application.internshipEndDate = endDate;
  await application.save();

  const certificateDetails = {
    application: application._id,
    intern: application.candidate,
    company: application.company._id,
    internshipTitle: application.listing?.title || "Internship",
    certificateNumber: `INTERN-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    verificationCode: crypto.randomBytes(10).toString("hex").toUpperCase(),
    issuedBy: reviewingAdmin._id || reviewingAdmin,
    issuedAt: new Date(),
    startDate,
    endDate
  };
  try {
    return await InternshipCertificate.findOneAndUpdate(
      { application: application._id },
      { $setOnInsert: certificateDetails },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    const certificate = await InternshipCertificate.findOne({ application: application._id });
    if (certificate) return certificate;
    throw error;
  }
}

module.exports = {
  issueInternshipCertificateIfEligible,
  requiredInternshipEndDate,
  internshipDurationComplete,
  allTasksAdminApproved
};
