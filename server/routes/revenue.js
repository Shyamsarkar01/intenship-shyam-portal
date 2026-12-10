const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const {
  MonetizationSubscription, Promotion, Payment, InstructorCommission,
  PayoutRequest, Company, Job, Internship, Course
} = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");

const router = express.Router();

const PLANS = {
  free: { monthly: 0, yearly: 0, jobLimit: 1, featuredAllowed: false },
  basic: { monthly: 999, yearly: 9990, jobLimit: 10, featuredAllowed: false },
  premium: { monthly: 2499, yearly: 24990, jobLimit: 100, featuredAllowed: true }
};
const PROMOTION_PRICES = { job: 499, internship: 399 };

const razorpay = () => process.env.RAZORPAY_KEY_ID
  ? new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
  : null;

router.get("/plans", (_req, res) => success(res, { plans: PLANS }, "Plans loaded"));

router.get("/subscriptions/mine", protect, authorize("company_owner"), async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked", 404);
    const subscription = await MonetizationSubscription.findOne({ company: req.user.company }).sort({ createdAt: -1 });
    return success(res, { subscription: subscription || { plan: "free", billingCycle: "monthly", status: "active", amount: 0 } }, "Subscription loaded");
  } catch (error) { next(error); }
});

router.post("/subscriptions/subscribe", protect, authorize("company_owner"), async (req, res, next) => {
  try {
    if (!req.user.company) return failure(res, "No company is linked", 404);
    const { plan, billingCycle = "monthly" } = req.body;
    if (!PLANS[plan]) return failure(res, "Invalid subscription plan", 400);
    if (!["monthly", "yearly"].includes(billingCycle)) return failure(res, "Invalid billing cycle", 400);
    if (plan === "free") {
      const subscription = await MonetizationSubscription.findOneAndUpdate(
        { company: req.user.company },
        { company: req.user.company, owner: req.user._id, plan, billingCycle, amount: 0, status: "active", startsAt: new Date(), expiresAt: null },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      return success(res, { subscription, free: true }, "Free plan activated");
    }

    const amount = PLANS[plan][billingCycle];
    const instance = razorpay();
    if (!instance) return failure(res, "Razorpay is not configured", 503);
    const order = await instance.orders.create({ amount: amount * 100, currency: "INR", receipt: `subscription_${crypto.randomBytes(8).toString("hex")}` });
    const payment = await Payment.create({
      user: req.user._id,
      purpose: "subscription",
      reference: req.user.company,
      amount,
      originalAmount: amount
    });
    payment.razorpayOrderId = order.id;
    await payment.save();
    await MonetizationSubscription.create({
      company: req.user.company,
      owner: req.user._id,
      plan,
      billingCycle,
      amount,
      status: "pending",
      startsAt: new Date(),
      paidPayment: payment._id
    });
    return success(res, { order, paymentId: payment._id, keyId: process.env.RAZORPAY_KEY_ID }, "Subscription checkout created");
  } catch (error) { next(error); }
});

router.post("/subscriptions/activate/:paymentId", protect, authorize("company_owner"), async (req, res, next) => {
  try {
    const payment = await Payment.findOne({ _id: req.params.paymentId, user: req.user._id, purpose: "subscription", status: "paid" });
    if (!payment) return failure(res, "Paid subscription payment not found", 404);
    const subscription = await MonetizationSubscription.findOne({ paidPayment: payment._id, company: req.user.company });
    if (!subscription) return failure(res, "Subscription record not found", 404);
    const durationDays = subscription.billingCycle === "yearly" ? 365 : 30;
    subscription.status = "active";
    subscription.startsAt = new Date();
    subscription.expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
    await subscription.save();
    return success(res, { subscription }, "Subscription activated");
  } catch (error) { next(error); }
});

router.post("/promotions/:type/:listingId", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    if (!["job", "internship"].includes(req.params.type)) return failure(res, "Invalid promotion type", 400);
    if (!req.user.company) return failure(res, "No company is linked", 404);
    const Model = req.params.type === "job" ? Job : Internship;
    const listing = await Model.findOne({ _id: req.params.listingId, company: req.user.company });
    if (!listing) return failure(res, "Listing not found", 404);
    const subscription = await MonetizationSubscription.findOne({ company: req.user.company, status: "active" }).sort({ createdAt: -1 });
    if (!subscription || !["premium"].includes(subscription.plan)) return failure(res, "Premium subscription is required for featured listings", 403);
    const days = Math.min(Math.max(Number(req.body.days) || 7, 1), 90);
    const amount = PROMOTION_PRICES[req.params.type] * days;
    const existing = await Promotion.findOne({ listing: listing._id, status: "active", expiresAt: { $gt: new Date() } });
    if (existing) return failure(res, "Listing is already featured", 409);

    const instance = razorpay();
    if (!instance) return failure(res, "Razorpay is not configured", 503);
    const order = await instance.orders.create({ amount: amount * 100, currency: "INR", receipt: `promotion_${crypto.randomBytes(8).toString("hex")}` });
    const payment = await Payment.create({
      user: req.user._id,
      purpose: "featured-job",
      reference: listing._id,
      amount,
      originalAmount: amount
    });
    payment.razorpayOrderId = order.id;
    await payment.save();
    const promotion = await Promotion.create({
      owner: req.user._id,
      company: req.user.company,
      listingType: req.params.type,
      listing: listing._id,
      listingTypeModel: req.params.type === "job" ? "Job" : "Internship",
      amount,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      payment: payment._id,
      status: "pending"
    });
    return success(res, { order, paymentId: payment._id, promotion, keyId: process.env.RAZORPAY_KEY_ID }, "Promotion checkout created");
  } catch (error) { next(error); }
});

router.post("/promotions/activate/:paymentId", protect, authorize("company_owner", "company_manager"), async (req, res, next) => {
  try {
    const payment = await Payment.findOne({ _id: req.params.paymentId, user: req.user._id, status: "paid" });
    if (!payment) return failure(res, "Paid promotion payment not found", 404);
    const promotion = await Promotion.findOne({ payment: payment._id, company: req.user.company });
    if (!promotion) return failure(res, "Promotion record not found", 404);
    promotion.status = "active";
    await promotion.save();
    if (promotion.listingType === "job") await Job.findByIdAndUpdate(promotion.listing, { featured: true, featuredUntil: promotion.expiresAt });
    else await Internship.findByIdAndUpdate(promotion.listing, { featured: true, featuredUntil: promotion.expiresAt });
    return success(res, { promotion }, "Featured promotion activated");
  } catch (error) { next(error); }
});

router.post("/payouts/request", protect, authorize("instructor", "company_owner"), async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return failure(res, "Payout amount must be greater than zero", 400);
    const payout = await PayoutRequest.create({
      recipient: req.user._id,
      role: req.user.role,
      amount,
      payoutMethod: req.body.payoutMethod || "bank",
      payoutDetails: req.body.payoutDetails || {}
    });
    return success(res, { payout }, "Payout request submitted", 201);
  } catch (error) { next(error); }
});

router.get("/payouts/mine", protect, authorize("instructor", "company_owner"), async (req, res, next) => {
  try {
    const payouts = await PayoutRequest.find({ recipient: req.user._id }).sort({ createdAt: -1 });
    return success(res, { payouts }, "Payout requests loaded");
  } catch (error) { next(error); }
});

router.get("/earnings/mine", protect, authorize("instructor"), async (req, res, next) => {
  try {
    const commissions = await InstructorCommission.find({ instructor: req.user._id }).populate("course", "title").sort({ createdAt: -1 });
    const gross = commissions.reduce((total, item) => total + item.grossAmount, 0);
    const net = commissions.reduce((total, item) => total + item.netAmount, 0);
    const paid = commissions.filter((item) => item.status === "paid").reduce((total, item) => total + item.netAmount, 0);
    const pendingPayouts = await PayoutRequest.aggregate([
      { $match: { recipient: req.user._id, status: { $in: ["pending", "approved"] } } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]);
    return success(res, {
      commissions,
      earnings: { gross, net, paid, pending: net - paid, payoutPending: pendingPayouts[0]?.total || 0 }
    }, "Instructor earnings loaded");
  } catch (error) { next(error); }
});

router.get("/payouts/admin", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const payouts = await PayoutRequest.find().populate("recipient", "name email role").sort({ createdAt: -1 });
    return success(res, { payouts }, "Payout requests loaded");
  } catch (error) { next(error); }
});

router.patch("/payouts/admin/:id", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    if (!["approved", "paid", "rejected"].includes(req.body.status)) return failure(res, "Invalid payout status", 400);
    const payout = await PayoutRequest.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status, adminNote: req.body.adminNote || "", processedAt: new Date() },
      { new: true }
    );
    if (!payout) return failure(res, "Payout request not found", 404);
    if (req.body.status === "paid") {
      await InstructorCommission.updateMany({ instructor: payout.recipient, status: "pending" }, { status: "paid" });
    }
    return success(res, { payout }, "Payout status updated");
  } catch (error) { next(error); }
});

router.get("/revenue/admin", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const [paidPayments, subscriptions, promotions, commissions, payouts] = await Promise.all([
      Payment.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: "$purpose", revenue: { $sum: "$amount" }, transactions: { $sum: 1 } } }
      ]),
      MonetizationSubscription.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$plan", subscriptions: { $sum: 1 }, amount: { $sum: "$amount" } } }
      ]),
      Promotion.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$listingType", revenue: { $sum: "$amount" }, promotions: { $sum: 1 } } }
      ]),
      InstructorCommission.aggregate([
        { $group: { _id: "$status", gross: { $sum: "$grossAmount" }, net: { $sum: "$netAmount" }, platformFee: { $sum: "$platformFee" } } }
      ]),
      PayoutRequest.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, paidOut: { $sum: "$amount" } } }
      ])
    ]);
    const grossRevenue = paidPayments.reduce((total, item) => total + item.revenue, 0);
    return success(res, {
      grossRevenue,
      paidPayments,
      subscriptions,
      promotions,
      commissions,
      payouts: payouts[0]?.paidOut || 0
    }, "Revenue report loaded");
  } catch (error) { next(error); }
});

module.exports = router;
