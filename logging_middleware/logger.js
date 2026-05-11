/**
 * logger.js — Reusable Logging Middleware
 *
 * Exports a `Log(stack, level, package, message)` function that:
 *   1. Validates all inputs against allowed enum values
 *   2. POSTs the log entry to the evaluation service
 *   3. Returns the API response or throws a descriptive error
 *
 * Usage:
 *   const { Log } = require("./logger");
 *   await Log("backend", "info", "controller", "User fetched successfully");
 */

require("dotenv").config();
const axios = require("axios");

// ─── Configuration ──────────────────────────────────────────
const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";
const LOG_URL = `${BASE_URL}/logs`;

// ─── Allowed Values (Enums) ─────────────────────────────────

/** Valid stack values — must be lowercase */
const VALID_STACKS = ["backend", "frontend"];

/** Valid log level values — must be lowercase */
const VALID_LEVELS = ["debug", "info", "warning", "error", "fatal"];

/** Valid package/module values — must be lowercase */
const VALID_PACKAGES = [
  "cache",
  "controller",
  "cron_job",
  "db",
  "domain",
  "handler",
  "repository",
  "router",
  "service",
  "utils",
];

// ─── Validation Helper ─────────────────────────────────────

/**
 * Validates a value against a list of allowed values.
 * @param {string} paramName  - Name of the parameter (for error messages)
 * @param {string} value      - The value to validate
 * @param {string[]} allowed  - Array of allowed values
 * @throws {Error} If validation fails
 */
function validateEnum(paramName, value, allowed) {
  if (typeof value !== "string") {
    throw new Error(
      `❌ [Validation] "${paramName}" must be a string. Received: ${typeof value}`
    );
  }

  if (value.trim().length === 0) {
    throw new Error(
      `❌ [Validation] "${paramName}" cannot be empty.`
    );
  }

  if (value !== value.toLowerCase()) {
    throw new Error(
      `❌ [Validation] "${paramName}" must be lowercase. Received: "${value}" → Use: "${value.toLowerCase()}"`
    );
  }

  if (!allowed.includes(value)) {
    throw new Error(
      `❌ [Validation] Invalid "${paramName}": "${value}". Allowed values: [${allowed.join(", ")}]`
    );
  }
}

// ─── Core Log Function ──────────────────────────────────────

/**
 * Sends a structured log entry to the evaluation service.
 *
 * @param {string} stack    - "backend" or "frontend"
 * @param {string} level    - "debug" | "info" | "warning" | "error" | "fatal"
 * @param {string} pkg      - Module origin, e.g. "controller", "service", "db"
 * @param {string} message  - Human-readable log message
 * @returns {Promise<object>} API response data
 * @throws {Error} On validation failure or API error
 */
async function Log(stack, level, pkg, message) {
  // ── Step 1: Validate bearer token ──
  const token = process.env.BEARER_TOKEN;

  if (!token || token === "your_bearer_token_here") {
    throw new Error(
      '❌ [Auth] BEARER_TOKEN is not set in .env. Run "npm run get-token" first.'
    );
  }

  // ── Step 2: Validate inputs ──
  validateEnum("stack", stack, VALID_STACKS);
  validateEnum("level", level, VALID_LEVELS);
  validateEnum("package", pkg, VALID_PACKAGES);

  if (typeof message !== "string" || message.trim().length === 0) {
    throw new Error(
      '❌ [Validation] "message" must be a non-empty string.'
    );
  }

  // ── Step 3: Build payload ──
  const payload = {
    stack,
    level,
    package: pkg,
    message: message.trim(),
  };

  // ── Step 4: Send log to evaluation service ──
  try {
    const response = await axios.post(LOG_URL, payload, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      timeout: 15000,
    });

    console.log(
      `✅ [LOG] [${stack}] [${level.toUpperCase()}] [${pkg}] → ${message}`
    );

    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const detail = JSON.stringify(error.response.data);

      if (status === 401) {
        throw new Error(
          `❌ [Auth] Token expired or invalid (401). Run "npm run get-token" to refresh.\n   Detail: ${detail}`
        );
      }

      throw new Error(
        `❌ [API] Log request failed (${status}): ${detail}`
      );
    }

    throw new Error(
      `❌ [Network] Could not reach the logging server: ${error.message}`
    );
  }
}

// ─── Exports ────────────────────────────────────────────────
module.exports = {
  Log,
  VALID_STACKS,
  VALID_LEVELS,
  VALID_PACKAGES,
};
