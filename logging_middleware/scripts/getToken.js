/**
 * getToken.js — Step 2: Authenticate and retrieve Bearer token
 *
 * Run: npm run get-token
 *
 * This script sends a POST request to the /auth endpoint
 * using your registration credentials + clientID/clientSecret.
 * On success, paste the token into your .env as BEARER_TOKEN.
 */

require("dotenv").config();
const axios = require("axios");

// ─── Configuration ──────────────────────────────────────────
const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";
const AUTH_URL = `${BASE_URL}/auth`;

// ─── Validate required environment variables ────────────────
const requiredFields = {
  EMAIL: process.env.EMAIL,
  NAME: process.env.NAME,
  ROLL_NO: process.env.ROLL_NO,
  ACCESS_CODE: process.env.ACCESS_CODE,
  CLIENT_ID: process.env.CLIENT_ID,
  CLIENT_SECRET: process.env.CLIENT_SECRET,
};

const missingFields = Object.entries(requiredFields)
  .filter(([, value]) => !value || value.startsWith("your_"))
  .map(([key]) => key);

if (missingFields.length > 0) {
  console.error("❌ Missing or placeholder values in .env:");
  missingFields.forEach((field) => console.error(`   → ${field}`));
  console.error("\n💡 Make sure you've run 'npm run register' first and updated .env with CLIENT_ID and CLIENT_SECRET.");
  process.exit(1);
}

// ─── Build request payload ──────────────────────────────────
const payload = {
  email: process.env.EMAIL,
  name: process.env.NAME,
  rollNo: process.env.ROLL_NO,
  accessCode: process.env.ACCESS_CODE,
  clientID: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
};

// ─── Execute authentication ─────────────────────────────────
async function getToken() {
  console.log("🔐 Authenticating with Evaluation Service...");
  console.log(`   URL: ${AUTH_URL}`);
  console.log(`   Email: ${payload.email}`);
  console.log(`   Roll No: ${payload.rollNo}\n`);

  try {
    const response = await axios.post(AUTH_URL, payload, {
      headers: { "Content-Type": "application/json" },
      timeout: 15000,
    });

    console.log("✅ Authentication successful!\n");
    console.log("─── Response ───────────────────────────────");
    console.log(JSON.stringify(response.data, null, 2));
    console.log("────────────────────────────────────────────\n");

    // Extract and display the token
    const token =
      response.data.access_token ||
      response.data.token ||
      response.data.accessToken ||
      response.data.bearer_token;

    if (token) {
      console.log("📋 Next Steps:");
      console.log("   1. Copy the token below into your .env file:");
      console.log(`      BEARER_TOKEN=${token}`);
      console.log("   2. Run: npm start  (to test the logger)\n");
      console.log(`🔑 Token (first 40 chars): ${token.substring(0, 40)}...`);
      console.log(`   Token type: ${response.data.token_type || "Bearer"}`);
      console.log(`   Expires in: ${response.data.expires_in || "N/A"}\n`);
    } else {
      console.log("⚠️  Could not auto-detect token field from response.");
      console.log("   Check the response above and manually copy the token to .env\n");
    }
  } catch (error) {
    console.error("❌ Authentication failed!\n");

    if (error.response) {
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Message: ${JSON.stringify(error.response.data, null, 2)}`);

      if (error.response.status === 401) {
        console.error("\n💡 Tip: Double-check your CLIENT_ID and CLIENT_SECRET in .env");
      }
    } else if (error.code === "ECONNREFUSED" || error.code === "ECONNABORTED") {
      console.error("   Could not connect to the server. Is it running?");
      console.error(`   URL: ${AUTH_URL}`);
    } else {
      console.error(`   Error: ${error.message}`);
    }

    process.exit(1);
  }
}

getToken();
