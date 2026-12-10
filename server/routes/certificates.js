const express = require("express");
const crypto = require("crypto");
const QRCode = require("qrcode");
const PDFDocument = require("pdfkit");
const { Certificate, InternshipCertificate, Enrollment, Course, Application, User } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");
const { issueInternshipCertificateIfEligible } = require("../utils/internshipCompletion");

const router = express.Router();

function verificationUrl(code) {
  return `${process.env.CLIENT_URL || "http://localhost:3000"}/verify-certificate/${code}`;
}

router.post("/course/:enrollmentId/issue", protect, authorize("instructor", "super_admin"), async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findById(req.params.enrollmentId).populate("course").populate("student", "name email");
    if (!enrollment) return failure(res, "Enrollment not found", 404);
    if (req.user.role !== "super_admin" && enrollment.course.instructor.toString() !== req.user._id.toString()) {
      return failure(res, "Permission denied", 403);
    }
    if (enrollment.progress < 100 || !enrollment.completedAt) return failure(res, "Course is not completed", 400);
    const existing = await Certificate.findOne({ type: "course", course: enrollment.course._id, recipient: enrollment.student._id });
    if (existing) return success(res, { certificate: existing }, "Course certificate already issued");

    const certificateNumber = `COURSE-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const verificationCode = crypto.randomBytes(12).toString("hex").toUpperCase();
    const qrPayload = verificationUrl(verificationCode);
    const certificate = await Certificate.create({
      type: "course",
      recipient: enrollment.student._id,
      course: enrollment.course._id,
      title: enrollment.course.title,
      issuerName: req.user.name,
      certificateNumber,
      verificationCode,
      qrPayload,
      issuedBy: req.user._id,
      authorized: req.user.role === "super_admin",
      issuedAt: new Date(),
      startDate: enrollment.createdAt,
      endDate: enrollment.completedAt
    });
    return success(res, { certificate }, "Course certificate issued", 201);
  } catch (error) { next(error); }
});

router.post("/internship/:applicationId/issue", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const internshipCertificate = await issueInternshipCertificateIfEligible(req.params.applicationId);
    if (!internshipCertificate) {
      return failure(res, "Certificate requires a completed duration and all assigned tasks approved by an admin", 400);
    }
    const application = await Application.findById(req.params.applicationId).populate("candidate", "name email").populate("listing").populate("company", "name");
    if (!application || application.listingType !== "internship" || application.status !== "Selected") {
      return failure(res, "Eligible internship application not found", 404);
    }
    if (application.internStatus !== "Completed") return failure(res, "Internship is not completed", 400);
    const existing = await Certificate.findOne({ type: "internship", application: application._id, revoked: false });
    if (existing) return success(res, { certificate: existing }, "Internship certificate already issued");

    const certificateNumber = `INTERN-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const verificationCode = crypto.randomBytes(12).toString("hex").toUpperCase();
    const qrPayload = verificationUrl(verificationCode);
    const certificate = await Certificate.create({
      type: "internship",
      recipient: application.candidate._id,
      application: application._id,
      title: application.listing?.title || "Internship",
      issuerName: application.company?.name || req.user.name,
      certificateNumber,
      verificationCode,
      qrPayload,
      issuedBy: req.user._id,
      authorized: req.user.role === "super_admin",
      issuedAt: new Date(),
      startDate: application.internshipStartDate,
      endDate: application.internshipEndDate
    });
    return success(res, { certificate }, "Internship certificate issued", 201);
  } catch (error) { next(error); }
});

router.patch("/:id/authorize", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const certificate = await Certificate.findByIdAndUpdate(
      req.params.id,
      { authorized: req.body.authorized !== false, revoked: false, revokedAt: undefined, revokedBy: undefined, revocationReason: undefined },
      { new: true }
    );
    if (!certificate) return failure(res, "Certificate not found", 404);
    return success(res, { certificate }, "Certificate authorization updated");
  } catch (error) { next(error); }
});

router.patch("/:id/revoke", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const certificate = await Certificate.findByIdAndUpdate(
      req.params.id,
      { revoked: true, revokedAt: new Date(), revokedBy: req.user._id, revocationReason: req.body.reason || "" },
      { new: true }
    );
    if (!certificate) return failure(res, "Certificate not found", 404);
    return success(res, { certificate }, "Certificate revoked");
  } catch (error) { next(error); }
});

router.get("/mine", protect, async (req, res, next) => {
  try {
    let filter = { recipient: req.user._id };
    if (req.user.role === "super_admin") filter = {};
    const certificates = await Certificate.find(filter)
      .populate("recipient", "name email")
      .populate("course", "title")
      .sort({ issuedAt: -1 });
    return success(res, { certificates }, "Certificates loaded");
  } catch (error) { next(error); }
});

router.get("/verify/:code", async (req, res, next) => {
  try {
    const certificate = await Certificate.findOne({ verificationCode: req.params.code })
      .populate("recipient", "name")
      .populate("course", "title");
    if (!certificate) return failure(res, "Certificate not found or verification code is invalid", 404);
    if (certificate.revoked) return success(res, { certificate, revoked: true }, "Certificate has been revoked", 200);
    if (!certificate.authorized) return failure(res, "Certificate is awaiting authorized approval", 403);
    return success(res, { certificate, revoked: false, verified: true }, "Certificate verified");
  } catch (error) { next(error); }
});

router.get("/:id/pdf", protect, async (req, res, next) => {
  try {
    const filter = req.user.role === "super_admin"
      ? { _id: req.params.id }
      : { _id: req.params.id, recipient: req.user._id };
    const certificate = await Certificate.findOne(filter).populate("recipient", "name").populate("course", "title");
    if (!certificate) return failure(res, "Certificate not found", 404);
    if (certificate.revoked) return failure(res, "Revoked certificates cannot be exported", 403);
    if (!certificate.authorized) return failure(res, "Certificate must be authorized before export", 403);

    const qrDataUrl = await QRCode.toDataURL(certificate.qrPayload);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${certificate.certificateNumber}.pdf"`);
    const pdf = new PDFDocument({ size: "A4", layout: "landscape", margin: 60 });
    pdf.pipe(res);
    pdf.rect(30, 30, 785, 535).stroke("#cba64a");
    pdf.moveDown(2);
    pdf.fontSize(28).fillColor("#0b1f3a").text("CERTIFICATE OF COMPLETION", { align: "center" });
    pdf.moveDown();
    pdf.fontSize(16).text("This certificate is awarded to", { align: "center" });
    pdf.moveDown();
    pdf.fontSize(24).text(certificate.recipient?.name || "Recipient", { align: "center" });
    pdf.moveDown();
    pdf.fontSize(14).text(`for successfully completing ${certificate.title}`, { align: "center" });
    pdf.moveDown(2);
    pdf.fontSize(12).text(`Certificate No: ${certificate.certificateNumber}`, { align: "center" });
    pdf.text(`Issue Date: ${certificate.issuedAt.toLocaleDateString()}`, { align: "center" });
    pdf.text(`Issued By: ${certificate.issuerName}`, { align: "center" });
    pdf.image(qrDataUrl, 690, 430, { width: 110 });
    pdf.end();
  } catch (error) { next(error); }
});

router.get("/internship/mine", protect, async (req, res, next) => {
  try {
    const certificates = await InternshipCertificate.find({ intern: req.user._id }).populate("company", "name");
    return success(res, { certificates }, "Internship certificates loaded");
  } catch (error) { next(error); }
});

module.exports = router;
