const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

require("dotenv").config();

const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/shree_shyam_career_hub";
const backupRoot = path.resolve(process.cwd(), "..", "backups");
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = path.join(backupRoot, timestamp);

fs.mkdirSync(backupDir, { recursive: true });

try {
  execFileSync("mongodump", ["--uri", mongoUri, "--out", backupDir], { stdio: "inherit" });
  console.log(`MongoDB backup created: ${backupDir}`);
} catch (error) {
  console.error("MongoDB backup failed. Ensure mongodump is installed and MONGO_URI is valid.");
  process.exit(1);
}
