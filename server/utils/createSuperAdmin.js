require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { User } = require("../models");

async function createSuperAdmin() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/shree_shyam_career_hub");
  const email = (process.env.SUPER_ADMIN_EMAIL || "admin@careerhub.local").toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`Super admin already exists: ${email}`);
  } else {
    if (!process.env.SUPER_ADMIN_PASSWORD) {
      throw new Error("Set SUPER_ADMIN_PASSWORD in server/.env before creating the super admin.");
    }
    await User.create({
      name: process.env.SUPER_ADMIN_NAME || "Super Admin",
      email,
      password: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12),
      role: "super_admin",
      status: "active",
      emailVerified: true,
      profile: {}
    });
    console.log(`Super admin created: ${email}`);
  }
  await mongoose.disconnect();
}

createSuperAdmin().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
