require("dotenv").config();
const { testDatabaseConnection } = require("../config/database");

testDatabaseConnection().catch((error) => {
  console.error(`MongoDB connection failed: ${error.message}`);
  process.exit(1);
});
