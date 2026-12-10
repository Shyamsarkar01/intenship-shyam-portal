const express = require("express");
const { Message, SupportTicket, Announcement, Notification, User } = require("../models");
const { protect, authorize } = require("../middleware");
const { sendAuthEmail } = require("../utils/email");
const { success, failure } = require("../utils/response");

const router = express.Router();

function conversationId(a, b) {
  return [a.toString(), b.toString()].sort().join(":");
}

router.get("/messages/:recipientId", protect, async (req, res, next) => {
  try {
    const recipient = await User.findById(req.params.recipientId).select("name role");
    if (!recipient) return failure(res, "Recipient not found", 404);
    const conversation = conversationId(req.user._id, recipient._id);
    const messages = await Message.find({ conversation })
      .populate("sender", "name role")
      .populate("recipient", "name role")
      .sort({ createdAt: 1 });
    await Message.updateMany({ conversation, recipient: req.user._id, readAt: { $exists: false } }, { readAt: new Date() });
    return success(res, { recipient, messages }, "Messages loaded");
  } catch (error) { next(error); }
});

router.post("/messages", protect, async (req, res, next) => {
  try {
    const { recipientId, text } = req.body;
    if (!recipientId || !text?.trim()) return failure(res, "Recipient and message text are required", 400);
    const recipient = await User.findById(recipientId).select("name email");
    if (!recipient) return failure(res, "Recipient not found", 404);
    const message = await Message.create({
      conversation: conversationId(req.user._id, recipient._id),
      sender: req.user._id,
      recipient: recipient._id,
      text: text.trim()
    });
    await Notification.create({
      user: recipient._id,
      title: "New message",
      message: `${req.user.name}: ${text.trim().slice(0, 120)}`,
      type: "message"
    });
    try {
      await sendAuthEmail({
        to: recipient.email,
        subject: "New message on Career Hub",
        text: `${req.user.name} sent you a message: ${text.trim()}`,
        html: `<p><strong>${req.user.name}</strong> sent you a message:</p><p>${text.trim()}</p>`
      });
    } catch (_emailError) {}
    const populated = await Message.findById(message._id).populate("sender", "name role").populate("recipient", "name role");
    return success(res, { message: populated }, "Message sent", 201);
  } catch (error) { next(error); }
});

router.post("/support-tickets", protect, async (req, res, next) => {
  try {
    const { subject, category, message, priority } = req.body;
    if (!subject || !message) return failure(res, "Subject and message are required", 400);
    const ticket = await SupportTicket.create({ user: req.user._id, subject, category, message, priority });
    await Notification.create({
      user: req.user._id,
      title: "Support ticket created",
      message: `Ticket ${ticket._id} was created successfully.`,
      type: "support"
    });
    return success(res, { ticket }, "Support ticket submitted", 201);
  } catch (error) { next(error); }
});

router.get("/support-tickets/mine", protect, async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find({ user: req.user._id }).sort({ createdAt: -1 });
    return success(res, { tickets }, "Support tickets loaded");
  } catch (error) { next(error); }
});

router.get("/support-tickets", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find().populate("user", "name email role").populate("assignedTo", "name email").sort({ createdAt: -1 });
    return success(res, { tickets }, "Support tickets loaded");
  } catch (error) { next(error); }
});

router.patch("/support-tickets/:id", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const allowedStatuses = ["open", "in-progress", "resolved", "closed"];
    if (req.body.status && !allowedStatuses.includes(req.body.status)) return failure(res, "Invalid ticket status", 400);
    const ticket = await SupportTicket.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status, assignedTo: req.body.assignedTo || req.user._id },
      { new: true }
    );
    if (!ticket) return failure(res, "Support ticket not found", 404);
    if (req.body.reply) {
      ticket.replies.push({ sender: req.user._id, message: req.body.reply });
      await ticket.save();
      await Notification.create({ user: ticket.user, title: "Support ticket update", message: req.body.reply, type: "support" });
    }
    return success(res, { ticket }, "Support ticket updated");
  } catch (error) { next(error); }
});

router.post("/announcements", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const { title, message, audience = "all" } = req.body;
    if (!title || !message) return failure(res, "Title and message are required", 400);
    const announcement = await Announcement.create({ author: req.user._id, title, message, audience });
    const userFilter = audience === "all" ? {} : { role: audience };
    const users = await User.find(userFilter).select("_id email name");
    await Notification.insertMany(users.map((user) => ({
      user: user._id,
      title,
      message,
      type: "announcement"
    })));
    await Promise.all(users.slice(0, 100).map((user) =>
      sendAuthEmail({
        to: user.email,
        subject: `Announcement: ${title}`,
        text: message,
        html: `<p>${message}</p>`
      }).catch(() => false)
    ));
    return success(res, { announcement }, "Announcement published", 201);
  } catch (error) { next(error); }
});

router.get("/announcements", protect, async (req, res, next) => {
  try {
    const filter = { published: true, $or: [{ audience: "all" }, { audience: req.user.role }] };
    const announcements = await Announcement.find(filter).populate("author", "name").sort({ publishedAt: -1 });
    return success(res, { announcements }, "Announcements loaded");
  } catch (error) { next(error); }
});

router.post("/alerts/application", protect, authorize("company_owner", "company_manager", "super_admin"), async (req, res, next) => {
  try {
    const { userId, title, message, interview } = req.body;
    if (!userId || !title || !message) return failure(res, "User, title and message are required", 400);
    await Notification.create({ user: userId, title, message: interview ? `${message} Interview: ${new Date(interview).toLocaleString()}` : message, type: "application" });
    const user = await User.findById(userId).select("email");
    if (user) {
      await sendAuthEmail({
        to: user.email,
        subject: title,
        text: interview ? `${message}\nInterview: ${new Date(interview).toLocaleString()}` : message,
        html: `<p>${message}</p>${interview ? `<p>Interview: ${new Date(interview).toLocaleString()}</p>` : ""}`
      }).catch(() => false);
    }
    return success(res, null, "Application alert sent");
  } catch (error) { next(error); }
});

router.get("/whatsapp-enquiry", (req, res) => {
  const phone = (process.env.WHATSAPP_NUMBER || "").replace(/\D/g, "");
  const message = encodeURIComponent(req.query.message || "Hello, I need help with Career Hub.");
  return success(res, { url: phone ? `https://wa.me/${phone}?text=${message}` : null }, "WhatsApp enquiry link loaded");
});

module.exports = router;
