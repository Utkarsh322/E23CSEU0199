/**
 * register.js — Step 1: Register with the Evaluation Service
 *
 * Run: npm run register
 *
 * This script sends a POST request to the /register endpoint.
 * On success, you'll receive clientID and clientSecret —
 * paste them into your .env file for the next step.
 */

require("dotenv").config();
const axios = require("axios");

// ─── Configuration ──────────────────────────────────────────
const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";
const REGISTER_URL = `${BASE_URL}/register`;

// ─── Validate required environment variables ────────────────
const requiredFields = {
  EMAIL: process.env.EMAIL,
  NAME: process.env.NAME,
  MOBILE_NO: process.env.MOBILE_NO,
  GITHUB_USERNAME: process.env.GITHUB_USERNAME,
  ROLL_NO: process.env.ROLL_NO,
  ACCESS_CODE: process.env.ACCESS_CODE,
};

const missingFields = Object.entries(requiredFields)
  .filter(([, value]) => !value || value.startsWith("your_"))
  .map(([key]) => key);

if (missingFields.length > 0) {
  console.error("❌ Missing or placeholder values in .env:");
  missingFields.forEach((field) => console.error(`   → ${field}`));
  console.error("\n💡 Open .env and fill in your actual credentials before running this script.");
  process.exit(1);
}

// ─── Build request payload ──────────────────────────────────
const payload = {
  email: process.env.EMAIL,
  name: process.env.NAME,
  mobileNo: process.env.MOBILE_NO,
  githubUsername: process.env.GITHUB_USERNAME,
  rollNo: process.env.ROLL_NO,
  accessCode: process.env.ACCESS_CODE,
};

// ─── Execute registration ───────────────────────────────────
async function register() {
  console.log("🚀 Registering with Evaluation Service...");
  console.log(`   URL: ${REGISTER_URL}`);
  console.log(`   Email: ${payload.email}`);
  console.log(`   Roll No: ${payload.rollNo}\n`);

  try {
    const response = await axios.post(REGISTER_URL, payload, {
      headers: { "Content-Type": "application/json" },
      timeout: 15000,
    });

    console.log("✅ Registration successful!\n");
    console.log("─── Response ───────────────────────────────");
    console.log(JSON.stringify(response.data, null, 2));
    console.log("────────────────────────────────────────────\n");

    // Extract credentials if present in response
    if (response.data.clientID && response.data.clientSecret) {
      console.log("📋 Next Steps:");
      console.log("   1. Copy the credentials below into your .env file:");
      console.log(`      CLIENT_ID=${response.data.clientID}`);
      console.log(`      CLIENT_SECRET=${response.data.clientSecret}`);
      console.log("   2. Run: npm run get-token\n");
    }
  } catch (error) {
    console.error("❌ Registration failed!\n");

    if (error.response) {
      // Server responded with an error status
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Message: ${JSON.stringify(error.response.data, null, 2)}`);
    } else if (error.code === "ECONNREFUSED" || error.code === "ECONNABORTED") {
      console.error("   Could not connect to the server. Is it running?");
      console.error(`   URL: ${REGISTER_URL}`);
    } else {
      console.error(`   Error: ${error.message}`);
    }

    process.exit(1);
  }
}

register();
