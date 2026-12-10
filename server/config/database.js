const mongoose = require("mongoose");

async function connectDatabase() {
  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/shree_shyam_career_hub";
  await mongoose.connect(mongoUri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  return mongoose.connection;
}

async function testDatabaseConnection() {
  await connectDatabase();
  await mongoose.connection.db.admin().ping();
  console.log("MongoDB ping successful");
  await mongoose.disconnect();
}

module.exports = { connectDatabase, testDatabaseConnection };
