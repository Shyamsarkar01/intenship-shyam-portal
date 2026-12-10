const jwt = require("jsonwebtoken");
const { User } = require("./models");

exports.protect = async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) return res.status(500).json({ message: "Authentication service is not configured" });
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.split(" ")[1] : null;
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || user.status !== "active") return res.status(401).json({ message: "Account unavailable" });
    if (decoded.role && decoded.role !== user.role) return res.status(401).json({ message: "Invalid session" });
    req.user = user;
    next();
  } catch (_error) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};

exports.authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: "Forbidden" });
