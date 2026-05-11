/**
 * authMiddleware.js — JWT Bearer Token Middleware
 *
 * Attaches the evaluation-service Bearer token to all outgoing requests.
 * Also provides a token-refresh utility that auto-renews expired tokens.
 */

const axios = require("axios");

const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";

// ─── In-memory token cache ──────────────────────────────────
let cachedToken = process.env.BEARER_TOKEN || "";
let tokenExpiresAt = 0; // epoch seconds

/**
 * Refresh the Bearer token using stored auth credentials.
 * Updates the in-memory cache so subsequent requests use the new token.
 * @returns {Promise<string>} Fresh access token
 */
async function refreshToken() {
  const payload = {
    email: process.env.AUTH_EMAIL,
    name: process.env.AUTH_NAME,
    rollNo: process.env.AUTH_ROLL_NO,
    accessCode: process.env.AUTH_ACCESS_CODE,
    clientID: process.env.AUTH_CLIENT_ID,
    clientSecret: process.env.AUTH_CLIENT_SECRET,
  };

  // Validate that auth credentials exist
  const missing = Object.entries(payload)
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (missing.length > 0) {
    throw new Error(
      `Cannot refresh token — missing env vars: ${missing.join(", ")}`
    );
  }

  console.log("🔄 Refreshing Bearer token...");

  const response = await axios.post(`${BASE_URL}/auth`, payload, {
    headers: { "Content-Type": "application/json" },
    timeout: 15000,
  });

  const newToken = response.data.access_token;
  const expiresIn = response.data.expires_in; // epoch timestamp

  cachedToken = newToken;
  tokenExpiresAt = expiresIn;

  console.log("✅ Token refreshed successfully.");
  return newToken;
}

/**
 * Get a valid Bearer token. Auto-refreshes if expired.
 * @returns {Promise<string>} Valid access token
 */
async function getValidToken() {
  const now = Math.floor(Date.now() / 1000);

  // Refresh if token is expired or about to expire in 60s
  if (!cachedToken || (tokenExpiresAt > 0 && now >= tokenExpiresAt - 60)) {
    try {
      await refreshToken();
    } catch (err) {
      console.error("❌ Token refresh failed:", err.message);
      // Fall back to the env token if refresh fails
      if (process.env.BEARER_TOKEN) {
        cachedToken = process.env.BEARER_TOKEN;
      }
    }
  }

  return cachedToken;
}

/**
 * Express middleware: validates that the request has a Bearer token.
 * For local API routes — checks incoming requests.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Missing or invalid Authorization header. Use: Bearer <token>",
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token || token.length < 10) {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Bearer token is malformed or too short.",
    });
  }

  // Attach token to request for downstream use
  req.bearerToken = token;
  next();
}

/**
 * Build axios headers with a valid Bearer token for upstream API calls.
 * @returns {Promise<object>} Headers object with Authorization
 */
async function getAuthHeaders() {
  const token = await getValidToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

module.exports = {
  requireAuth,
  getAuthHeaders,
  getValidToken,
  refreshToken,
};
