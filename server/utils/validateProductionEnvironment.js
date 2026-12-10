require("dotenv").config();

const required = [
  "JWT_SECRET",
  "MONGO_URI",
  "CLIENT_URL",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET"
];

const missing = required.filter((key) => !process.env[key]);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  missing.push("JWT_SECRET (must contain at least 32 characters)");
}

if (missing.length) {
  console.error(`Production environment validation failed:\n- ${missing.join("\n- ")}`);
  process.exit(1);
}

console.log("Production environment validation passed.");
