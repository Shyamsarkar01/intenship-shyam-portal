require("dotenv").config();
const express = require("express");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const { connectDatabase } = require("./config/database");
const { notFound } = require("./middleware/notFound");
const { errorHandler } = require("./middleware/errorHandler");
const { success } = require("./utils/response");

const authRoutes = require("./routes/auth");
const jobRoutes = require("./routes/jobs");
const internshipRoutes = require("./routes/internships");
const courseRoutes = require("./routes/courses");
const applicationRoutes = require("./routes/applications");
const paymentRoutes = require("./routes/payments");
const adminRoutes = require("./routes/admin");
const profileRoutes = require("./routes/profiles");
const companyRoutes = require("./routes/company");
const internshipManagementRoutes = require("./routes/internshipManagement");
const lmsRoutes = require("./routes/lms");
const certificateRoutes = require("./routes/certificates");
const revenueRoutes = require("./routes/revenue");
const communicationRoutes = require("./routes/communications");
const careerRoutes = require("./routes/career");
const path = require("path");
const fs = require("fs");
const cloudinary = require("cloudinary").v2;

const app = express();
app.set("trust proxy", 1);

if (process.env.CLOUDINARY_CLOUD_NAME) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true }));
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));
app.use("/api/", rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));

app.use((req, _res, next) => {
  const scrub = (value) => {
    if (typeof value === "string") {
      return value
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
        .replace(/<[^>]*>/g, "")
        .replace(/[${}]/g, "");
    }
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrub(item)]));
    }
    return value;
  };
  if (req.body && typeof req.body === "object") req.body = scrub(req.body);
  if (req.query && typeof req.query === "object") {
    for (const key of Object.keys(req.query)) req.query[key] = scrub(req.query[key]);
  }
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many authentication attempts", errors: null }
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/forgot-password", authLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/internships", internshipRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profiles", profileRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/internship-management", internshipManagementRoutes);
app.use("/api/lms", lmsRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/revenue", revenueRoutes);
app.use("/api/communications", communicationRoutes);
app.use("/api/career", careerRoutes);

app.get("/api/health", (_req, res) => success(res, {
  service: "SHREE SHYAM CAREER HUB API",
  database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
}, "API is healthy"));

const publicDir = path.resolve(__dirname, "public");
if (process.env.NODE_ENV === "production" && fs.existsSync(publicDir)) {
  app.use(express.static(publicDir, { maxAge: "1d", etag: true }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    return res.sendFile(path.join(publicDir, "index.html"));
  });
}

app.use(notFound);
app.use(errorHandler);

async function start() {
  if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
    throw new Error("A strong JWT_SECRET is required in production");
  }
  await connectDatabase();
  const port = process.env.PORT || 5000;
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true }
  });
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      next();
    } catch (_error) {
      next(new Error("Invalid or expired token"));
    }
  });
  io.on("connection", (socket) => {
    socket.join(`user:${socket.userId}`);
    socket.on("message", (payload) => {
      if (!payload?.recipientId) return;
      io.to(`user:${payload.recipientId}`).emit("message", {
        senderId: socket.userId,
        text: payload.text,
        sentAt: new Date()
      });
    });
  });
  app.set("io", io);
  httpServer.listen(port, () => console.log(`Server running on http://localhost:${port}`));
}

if (require.main === module) start().catch((error) => {
  console.error("Unable to start server:", error.message);
  process.exit(1);
});

module.exports = { app, start };
