const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { User, Company } = require("../models");
const { protect, authorize } = require("../middleware");
const { success, failure } = require("../utils/response");
const { sendAuthEmail } = require("../utils/email");

const router = express.Router();
const PUBLIC_ROLES = ["candidate", "company_owner", "instructor"];
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const randomToken = () => crypto.randomBytes(32).toString("hex");

function accessToken(user) {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || "15m" }
  );
}

async function createRefreshSession(user, req) {
  const refreshToken = randomToken();
  user.refreshTokens = (user.refreshTokens || []).filter(
    (item) => !item.revokedAt && item.expiresAt > new Date()
  ).slice(-4);
  user.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });
  user.loginHistory = (user.loginHistory || []).concat({
    at: new Date(),
    ip: req.ip,
    userAgent: req.get("user-agent") || ""
  }).slice(-20);
  await user.save();
  return refreshToken;
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    avatar: user.avatar,
    profile: user.profile,
    company: user.company,
    instructorVerified: user.instructorVerified,
    instructorBio: user.instructorBio
  };
}

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, phone, password, role = "candidate", profile = {}, company = {} } = req.body;
    if (!name || !email || !password) return failure(res, "Name, email and password are required", 400);
    if (!PUBLIC_ROLES.includes(role)) return failure(res, "This role cannot be registered publicly", 403);
    if (password.length < 8) return failure(res, "Password must contain at least 8 characters", 400);

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return failure(res, "Email already registered", 409);

    const autoVerifyEmail = process.env.NODE_ENV === "development";
    const verificationToken = autoVerifyEmail ? null : randomToken();
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone,
      password: await bcrypt.hash(password, 12),
      role,
      status: autoVerifyEmail ? "active" : "pending",
      emailVerified: autoVerifyEmail,
      emailVerificationTokenHash: autoVerifyEmail ? undefined : hashToken(verificationToken),
      emailVerificationExpires: autoVerifyEmail ? undefined : new Date(Date.now() + 24 * 60 * 60 * 1000),
      profile
    });

    if (role === "company_owner") {
      if (!company.name) {
        await User.findByIdAndDelete(user._id);
        return failure(res, "Company name is required", 400);
      }
      const registeredCompany = await Company.create({
        name: company.name,
        email: company.email || normalizedEmail,
        phone: company.phone || phone,
        website: company.website,
        industry: company.industry,
        size: company.size,
        location: company.location,
        description: company.description,
        verificationDetails: company.verificationDetails,
        owner: user._id,
        status: "pending"
      });
      user.company = registeredCompany._id;
      await user.save();
    }

    if (!autoVerifyEmail) {
      const verificationUrl = `${process.env.CLIENT_URL || "http://localhost:3000"}/verify-email/${verificationToken}`;
      try {
        await sendAuthEmail({
          to: normalizedEmail,
          subject: "Verify your Career Hub account",
          text: `Verify your account: ${verificationUrl}`,
          html: `<p>Verify your account:</p><p><a href="${verificationUrl}">Verify email</a></p>`
        });
      } catch (error) {
        if (process.env.NODE_ENV === "production") throw error;
        console.warn("Verification email could not be sent:", error.message);
      }
    }

    return success(res, {
      user: publicUser(user),
      verificationToken: !autoVerifyEmail && process.env.NODE_ENV !== "production" ? verificationToken : undefined
    }, autoVerifyEmail
      ? "Registration successful. Email verified automatically in development."
      : "Registration successful. Verify your email to activate the account.", 201);
  } catch (error) { next(error); }
});

router.post("/verify-email", async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) return failure(res, "Verification token is required", 400);
    const user = await User.findOne({
      emailVerificationTokenHash: hashToken(token),
      emailVerificationExpires: { $gt: new Date() }
    }).select("+emailVerificationTokenHash +emailVerificationExpires");
    if (!user) return failure(res, "Verification token is invalid or expired", 400);
    user.emailVerified = true;
    user.status = "active";
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();
    return success(res, null, "Email verified and account activated");
  } catch (error) { next(error); }
});

router.post("/resend-verification", async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return failure(res, "Email is required", 400);
    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail })
      .select("+emailVerificationTokenHash +emailVerificationExpires");
    if (user && !user.emailVerified) {
      const verificationToken = randomToken();
      user.emailVerificationTokenHash = hashToken(verificationToken);
      user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();
      const verificationUrl = `${process.env.CLIENT_URL || "http://localhost:3000"}/verify-email/${verificationToken}`;
      await sendAuthEmail({
        to: normalizedEmail,
        subject: "Verify your Career Hub account",
        text: `Verify your account: ${verificationUrl}`,
        html: `<p>Verify your account:</p><p><a href="${verificationUrl}">Verify email</a></p>`
      });
      if (process.env.NODE_ENV !== "production") {
        return success(res, { verificationToken }, "A new verification link has been sent");
      }
    }
    return success(res, null, "If the account exists and is unverified, a verification link has been sent");
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return failure(res, "Email and password are required", 400);
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return failure(res, "Invalid credentials", 401);
    }
    if (user.status === "blocked") return failure(res, "Account suspended", 403);
    if (!user.emailVerified) return failure(res, "Verify your email before logging in", 403);
    if (user.status !== "active") return failure(res, "Account is awaiting activation", 403);

    const refreshToken = await createRefreshSession(user, req);
    return success(res, {
      accessToken: accessToken(user),
      refreshToken,
      expiresIn: 15 * 60,
      user: publicUser(user)
    }, "Login successful");
  } catch (error) { next(error); }
});

router.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return failure(res, "Refresh token is required", 401);
    const tokenHash = hashToken(refreshToken);
    const user = await User.findOne({ "refreshTokens.tokenHash": tokenHash });
    if (!user) return failure(res, "Refresh session is invalid", 401);
    const session = user.refreshTokens.find((item) => item.tokenHash === tokenHash);
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      return failure(res, "Refresh session is expired", 401);
    }
    if (user.status !== "active" || user.status === "blocked") {
      return failure(res, "Account is not available", 401);
    }

    session.revokedAt = new Date();
    const replacement = await createRefreshSession(user, req);
    return success(res, {
      accessToken: accessToken(user),
      refreshToken: replacement,
      expiresIn: 15 * 60
    }, "Session refreshed");
  } catch (error) { next(error); }
});

router.post("/logout", protect, async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      const session = req.user.refreshTokens.find((item) => item.tokenHash === hashToken(refreshToken));
      if (session) session.revokedAt = new Date();
      await req.user.save();
    }
    return success(res, null, "Logged out successfully");
  } catch (error) { next(error); }
});

router.post("/forgot-password", async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return failure(res, "Email is required", 400);
    const user = await User.findOne({ email: email.trim().toLowerCase() })
      .select("+passwordResetTokenHash +passwordResetExpires");
    if (user) {
      const resetToken = randomToken();
      user.passwordResetTokenHash = hashToken(resetToken);
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      const resetUrl = `${process.env.CLIENT_URL || "http://localhost:3000"}/reset-password/${resetToken}`;
      try {
        await sendAuthEmail({
          to: user.email,
          subject: "Reset your Career Hub password",
          text: `Reset your password: ${resetUrl}`,
          html: `<p>Reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`
        });
      } catch (error) {
        if (process.env.NODE_ENV === "production") throw error;
        console.warn("Reset email could not be sent:", error.message);
      }
      if (process.env.NODE_ENV !== "production") {
        return success(res, { resetToken }, "If the account exists, reset instructions have been sent");
      }
    }
    return success(res, null, "If the account exists, reset instructions have been sent");
  } catch (error) { next(error); }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return failure(res, "Reset token and password are required", 400);
    if (password.length < 8) return failure(res, "Password must contain at least 8 characters", 400);
    const user = await User.findOne({
      passwordResetTokenHash: hashToken(token),
      passwordResetExpires: { $gt: new Date() }
    }).select("+password +passwordResetTokenHash +passwordResetExpires");
    if (!user) return failure(res, "Reset token is invalid or expired", 400);
    user.password = await bcrypt.hash(password, 12);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    user.refreshTokens.forEach((session) => { session.revokedAt = new Date(); });
    await user.save();
    return success(res, null, "Password reset successfully");
  } catch (error) { next(error); }
});

router.put("/change-password", protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return failure(res, "Current and new passwords are required", 400);
    if (newPassword.length < 8) return failure(res, "Password must contain at least 8 characters", 400);
    const user = await User.findById(req.user._id).select("+password");
    if (!(await bcrypt.compare(currentPassword, user.password))) return failure(res, "Current password is incorrect", 400);
    user.password = await bcrypt.hash(newPassword, 12);
    user.refreshTokens.forEach((session) => { session.revokedAt = new Date(); });
    await user.save();
    return success(res, null, "Password changed successfully");
  } catch (error) { next(error); }
});

router.get("/me", protect, (req, res) => success(res, { user: publicUser(req.user) }, "Profile loaded"));

router.put("/profile", protect, async (req, res, next) => {
  try {
    const allowed = ["name", "phone", "avatar", "profile", "instructorBio"];
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) req.user[key] = req.body[key];
    });
    await req.user.save();
    return success(res, { user: publicUser(req.user) }, "Profile updated");
  } catch (error) { next(error); }
});

router.get("/login-history", protect, (req, res) => {
  return success(res, { history: (req.user.loginHistory || []).slice().reverse() }, "Login history loaded");
});

router.patch("/users/:id/status", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["active", "blocked", "pending"].includes(status)) return failure(res, "Invalid account status", 400);
    const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!user) return failure(res, "User not found", 404);
    if (status !== "active") user.refreshTokens.forEach((session) => { session.revokedAt = new Date(); });
    await user.save();
    return success(res, { user: publicUser(user) }, "Account status updated");
  } catch (error) { next(error); }
});

router.post("/company/managers", protect, authorize("company_owner"), async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !password) return failure(res, "Name, email and password are required", 400);
    if (password.length < 8) return failure(res, "Password must contain at least 8 characters", 400);
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return failure(res, "Email already registered", 409);
    const verificationToken = randomToken();
    const manager = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone,
      password: await bcrypt.hash(password, 12),
      role: "company_manager",
      status: "pending",
      company: req.user.company,
      emailVerified: false,
      emailVerificationTokenHash: hashToken(verificationToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });
    return success(res, {
      manager: publicUser(manager),
      verificationToken: process.env.NODE_ENV === "production" ? undefined : verificationToken
    }, "Company manager created", 201);
  } catch (error) { next(error); }
});

module.exports = router;
