const express = require("express");
const crypto = "crypto";
const Razorpay = require("razorpay");
const { Payment, Enrollment, Course, Coupon, RefundRequest, InstructorCommission, Notification } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();
const cryptoModule = require("crypto");

const razorpay = () => process.env.RAZORPAY_KEY_ID
  ? new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
  : null;

function applyCoupon(amount, coupon) {
  let discount = coupon.type === "percentage"
    ? amount * (coupon.value / 100)
    : coupon.value;
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(discount, amount);
  return { discount: Math.round(discount * 100) / 100, total: Math.max(0, Math.round((amount - discount) * 100) / 100) };
}

async function completePayment(payment) {
  if (payment.status === "paid") return payment;
  payment.status = "paid";
  if (!payment.invoiceNumber) {
    payment.invoiceNumber = `INV-${payment.createdAt ? payment.createdAt.getFullYear() : new Date().getFullYear()}-${cryptoModule.randomBytes(5).toString("hex").toUpperCase()}`;
  }
  await payment.save();
  if (payment.purpose === "course") {
    await Enrollment.findOneAndUpdate(
      { student: payment.user, course: payment.reference },
      { student: payment.user, course: payment.reference, payment: payment._id },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    const course = await Course.findById(payment.reference);
    if (course) {
      const commissionRate = 20;
      const grossAmount = payment.amount;
      const platformFee = Math.round(grossAmount * commissionRate) / 100;
      await InstructorCommission.findOneAndUpdate(
        { payment: payment._id },
        {
          instructor: course.instructor,
          course: course._id,
          payment: payment._id,
          grossAmount,
          commissionRate,
          platformFee,
          netAmount: grossAmount - platformFee
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      await Notification.create({
        user: payment.user,
        title: "Course purchase confirmed",
        message: `Payment confirmed for ${course.title}.`,
        type: "payment"
      });
    }
  }
  return payment;
}

router.post("/coupons", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const { code, type, value, maxDiscount, minimumAmount, maxUses, expiresAt } = req.body;
    if (!code || !["percentage", "fixed"].includes(type) || !Number.isFinite(Number(value))) {
      return failure(res, "Valid coupon code, type and value are required", 400);
    }
    if (type === "percentage" && Number(value) > 100) return failure(res, "Percentage coupon cannot exceed 100%", 400);
    const coupon = await Coupon.findOneAndUpdate(
      { code: code.trim().toUpperCase() },
      {
        code: code.trim().toUpperCase(),
        type,
        value: Number(value),
        maxDiscount: maxDiscount === "" || maxDiscount === undefined ? null : Number(maxDiscount),
        minimumAmount: Number(minimumAmount) || 0,
        maxUses: Number(maxUses) || 0,
        expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        active: true
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return success(res, { coupon }, "Coupon created", 201);
  } catch (error) { next(error); }
});

router.post("/coupon/validate", protect, async (req, res, next) => {
  try {
    const { code, amount } = req.body;
    if (!code || amount === undefined) return failure(res, "Coupon code and amount are required", 400);
    const coupon = await Coupon.findOne({ code: code.trim().toUpperCase(), active: true });
    if (!coupon) return failure(res, "Coupon is invalid or inactive", 404);
    if (coupon.expiresAt && coupon.expiresAt <= new Date()) return failure(res, "Coupon has expired", 400);
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return failure(res, "Coupon usage limit reached", 400);
    if (Number(amount) < coupon.minimumAmount) return failure(res, `Minimum purchase amount is ₹${coupon.minimumAmount}`, 400);
    const pricing = applyCoupon(Number(amount), coupon);
    return success(res, { couponCode: coupon.code, ...pricing }, "Coupon applied");
  } catch (error) { next(error); }
});

router.post("/order", protect, async (req, res, next) => {
  try {
    const { purpose, reference, couponCode } = req.body;
    if (!purpose || !reference) return failure(res, "Payment purpose and reference are required", 400);
    if (!["course", "featured-job", "subscription"].includes(purpose)) return failure(res, "Invalid payment purpose", 400);

    if (purpose === "course") {
      const existing = await Enrollment.findOne({ student: req.user._id, course: reference });
      if (existing) return failure(res, "Course is already purchased", 409);
    }

    let originalAmount = Number(req.body.amount);
    if (purpose === "course") {
      const course = await Course.findOne({ _id: reference, status: "approved" });
      if (!course) return failure(res, "Course not found", 404);
      originalAmount = Number(course.discountedPrice ?? course.price ?? 0);
      if (originalAmount === 0) {
        const enrollment = await Enrollment.findOneAndUpdate(
          { student: req.user._id, course: reference },
          { student: req.user._id, course: reference },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        return success(res, { free: true, enrollmentId: enrollment._id }, "Free course enrolled");
      }
    }
    if (!Number.isFinite(originalAmount) || originalAmount <= 0) return failure(res, "Payment amount must be greater than zero", 400);

    let discountAmount = 0;
    let normalizedCoupon = "";
    if (couponCode) {
      const coupon = await Coupon.findOne({ code: couponCode.trim().toUpperCase(), active: true });
      if (!coupon) return failure(res, "Coupon is invalid or inactive", 400);
      if (coupon.expiresAt && coupon.expiresAt <= new Date()) return failure(res, "Coupon has expired", 400);
      if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return failure(res, "Coupon usage limit reached", 400);
      if (originalAmount < coupon.minimumAmount) return failure(res, `Minimum purchase amount is ₹${coupon.minimumAmount}`, 400);
      const pricing = applyCoupon(originalAmount, coupon);
      discountAmount = pricing.discount;
      normalizedCoupon = coupon.code;
      originalAmount = pricing.total;
    }

    const instance = razorpay();
    if (!instance) return failure(res, "Razorpay is not configured", 503);
    if (purpose === "course") {
      const existingPayment = await Payment.findOne({ user: req.user._id, purpose, reference, status: "created" });
      if (existingPayment) {
        if (Number(existingPayment.amount) !== originalAmount || existingPayment.couponCode !== normalizedCoupon) {
          return failure(res, "A checkout for a different price is already pending. Complete it or contact support before changing the coupon.", 409);
        }
        const existingOrder = await instance.orders.fetch(existingPayment.razorpayOrderId);
        return success(res, {
          order: existingOrder,
          paymentId: existingPayment._id,
          keyId: process.env.RAZORPAY_KEY_ID,
          existing: true
        }, "Existing checkout order loaded");
      }
    }
    const order = await instance.orders.create({
      amount: Math.round(originalAmount * 100),
      currency: "INR",
      receipt: `career_hub_${cryptoModule.randomBytes(8).toString("hex")}`
    });
    const payment = await Payment.create({
      user: req.user._id,
      purpose,
      reference,
      amount: originalAmount,
      originalAmount: req.body.originalAmount ? Number(req.body.originalAmount) : originalAmount + discountAmount,
      discountAmount,
      couponCode: normalizedCoupon,
      razorpayOrderId: order.id
    });
    return success(res, { order, paymentId: payment._id, keyId: process.env.RAZORPAY_KEY_ID }, "Payment order created");
  } catch (error) { next(error); }
});

router.post("/verify", protect, async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !paymentId) {
      return failure(res, "Payment verification details are required", 400);
    }
    const expected = cryptoModule.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
    if (expected !== razorpay_signature) {
      await Payment.findOneAndUpdate({ _id: paymentId, user: req.user._id }, { status: "failed", failedReason: "Signature verification failed" });
      return failure(res, "Invalid payment signature", 400);
    }
    const payment = await Payment.findOne({ _id: paymentId, user: req.user._id });
    if (!payment) return failure(res, "Payment record not found", 404);
    if (payment.razorpayPaymentId && payment.razorpayPaymentId !== razorpay_payment_id) {
      return failure(res, "Payment does not match this checkout", 409);
    }
    if (payment.razorpayOrderId !== razorpay_order_id) return failure(res, "Payment order mismatch", 409);
    payment.razorpayPaymentId = razorpay_payment_id;
    payment.razorpaySignature = razorpay_signature;
    await completePayment(payment);
    if (payment.couponCode) {
      await Coupon.updateOne({ code: payment.couponCode }, { $inc: { usedCount: 1 } });
    }
    return success(res, { verified: true, payment }, "Payment verified");
  } catch (error) { next(error); }
});

router.post("/webhook", express.raw({ type: "application/json" }), async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ message: "Webhook secret is not configured" });
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
    const expected = cryptoModule.createHmac("sha256", secret).update(rawBody).digest("hex");
    if (signature !== expected) return res.status(400).json({ message: "Invalid webhook signature" });
    const event = JSON.parse(req.body.toString());
    const eventId = event.event;
    if (event.payload?.payment?.entity) {
      const entity = event.payload.payment.entity;
      const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
      if (payment && !payment.webhookEventId) {
        payment.webhookEventId = eventId;
        payment.razorpayPaymentId = entity.id;
        if (event.event === "payment.captured" || event.event === "payment.authorized") await completePayment(payment);
        if (event.event === "payment.failed") {
          payment.status = "failed";
          payment.failedReason = entity.error_description || "Payment failed";
          await payment.save();
        }
      }
    }
    return res.status(200).json({ received: true });
  } catch (error) { next(error); }
});

router.get("/history", protect, async (req, res, next) => {
  try {
    const payments = await Payment.find({ user: req.user._id }).sort({ createdAt: -1 });
    return success(res, { payments }, "Transaction history loaded");
  } catch (error) { next(error); }
});

router.get("/:id/invoice", protect, async (req, res, next) => {
  try {
    const payment = await Payment.findOne({ _id: req.params.id, user: req.user._id });
    if (!payment) return failure(res, "Payment not found", 404);
    if (payment.status !== "paid") return failure(res, "Invoice is available only for paid payments", 400);
    if (!payment.invoiceNumber) {
      payment.invoiceNumber = `INV-${payment.createdAt.getFullYear()}-${cryptoModule.randomBytes(5).toString("hex").toUpperCase()}`;
      await payment.save();
    }
    return success(res, { invoice: { invoiceNumber: payment.invoiceNumber, amount: payment.amount, originalAmount: payment.originalAmount, discountAmount: payment.discountAmount, couponCode: payment.couponCode, currency: payment.currency, paidAt: payment.updatedAt, paymentId: payment._id } }, "Invoice loaded");
  } catch (error) { next(error); }
});

router.post("/:id/refund-request", protect, async (req, res, next) => {
  try {
    const payment = await Payment.findOne({ _id: req.params.id, user: req.user._id, status: "paid" });
    if (!payment) return failure(res, "Paid payment not found", 404);
    if (!req.body.reason) return failure(res, "Refund reason is required", 400);
    const existing = await RefundRequest.findOne({ payment: payment._id, status: { $in: ["pending", "approved", "processed"] } });
    if (existing) return failure(res, "A refund request already exists", 409);
    const refundRequest = await RefundRequest.create({ payment: payment._id, user: req.user._id, reason: req.body.reason });
    return success(res, { refundRequest }, "Refund request submitted", 201);
  } catch (error) { next(error); }
});

router.get("/refunds/admin", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const refunds = await RefundRequest.find().populate("user", "name email").populate("payment").sort({ createdAt: -1 });
    return success(res, { refunds }, "Refund requests loaded");
  } catch (error) { next(error); }
});

router.get("/refunds/mine", protect, async (req, res, next) => {
  try {
    const refunds = await RefundRequest.find({ user: req.user._id }).populate("payment").sort({ createdAt: -1 });
    return success(res, { refunds }, "Refund requests loaded");
  } catch (error) { next(error); }
});

router.patch("/refunds/:id/process", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const refundRequest = await RefundRequest.findById(req.params.id).populate("payment");
    if (!refundRequest) return failure(res, "Refund request not found", 404);
    if (refundRequest.status === "processed") return failure(res, "Refund request already processed", 409);
    const status = req.body.status;
    if (!["approved", "rejected", "processed"].includes(status)) return failure(res, "Invalid refund status", 400);
    refundRequest.status = status;
    refundRequest.adminNote = req.body.adminNote || "";
    if (status === "processed") {
      refundRequest.processedAt = new Date();
      if (refundRequest.payment?.razorpayPaymentId) {
        const instance = razorpay();
        if (instance) await instance.payments.refund(refundRequest.payment.razorpayPaymentId, { amount: Math.round(refundRequest.payment.amount * 100) });
      }
      refundRequest.payment.status = "refunded";
      await refundRequest.payment.save();
    }
    await refundRequest.save();
    return success(res, { refundRequest }, "Refund request updated");
  } catch (error) { next(error); }
});

module.exports = router;
