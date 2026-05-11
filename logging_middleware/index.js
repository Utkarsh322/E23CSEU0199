/**
 * index.js — Demo / Test Usage of the Logging Middleware
 *
 * Run: npm start
 *
 * Demonstrates all valid combinations and error handling.
 * Make sure BEARER_TOKEN is set in .env before running.
 */

require("dotenv").config();
const { Log, VALID_STACKS, VALID_LEVELS, VALID_PACKAGES } = require("./logger");

// ─── Display available options ──────────────────────────────
function printOptions() {
  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║         LOGGING MIDDLEWARE — DEMO RUNNER         ║");
  console.log("╠══════════════════════════════════════════════════╣");
  console.log("║  Valid Stacks:   backend, frontend               ║");
  console.log("║  Valid Levels:   debug, info, warning,           ║");
  console.log("║                  error, fatal                    ║");
  console.log("║  Valid Packages: cache, controller, cron_job,    ║");
  console.log("║                  db, domain, handler,            ║");
  console.log("║                  repository, router, service,    ║");
  console.log("║                  utils                           ║");
  console.log("╚══════════════════════════════════════════════════╝\n");
}

// ─── Test valid log calls ───────────────────────────────────
async function testValidLogs() {
  console.log("━━━ Test 1: Valid Log Calls ━━━━━━━━━━━━━━━━━━━━━━\n");

  const testCases = [
    {
      stack: "backend",
      level: "info",
      pkg: "controller",
      message: "User controller initialized successfully",
    },
    {
      stack: "backend",
      level: "debug",
      pkg: "db",
      message: "Database connection pool established with 10 connections",
    },
    {
      stack: "backend",
      level: "warning",
      pkg: "service",
      message: "Rate limit threshold at 80% capacity",
    },
    {
      stack: "backend",
      level: "error",
      pkg: "repository",
      message: "Failed to fetch user record: timeout after 5000ms",
    },
    {
      stack: "frontend",
      level: "info",
      pkg: "handler",
      message: "Form submission handler attached to DOM",
    },
    {
      stack: "backend",
      level: "fatal",
      pkg: "cache",
      message: "Redis connection lost — cache layer unavailable",
    },
  ];

  for (const tc of testCases) {
    try {
      const result = await Log(tc.stack, tc.level, tc.pkg, tc.message);
      console.log(`   Response: ${JSON.stringify(result)}\n`);
    } catch (error) {
      console.error(`   ${error.message}\n`);
    }
  }
}

// ─── Test invalid inputs (validation checks) ────────────────
async function testInvalidLogs() {
  console.log("━━━ Test 2: Invalid Input Validation ━━━━━━━━━━━━━\n");

  const invalidCases = [
    {
      label: "Invalid stack value",
      args: ["mobile", "info", "controller", "Test message"],
    },
    {
      label: "Uppercase level",
      args: ["backend", "INFO", "controller", "Test message"],
    },
    {
      label: "Invalid package",
      args: ["backend", "info", "middleware", "Test message"],
    },
    {
      label: "Empty message",
      args: ["backend", "info", "controller", ""],
    },
    {
      label: "Non-string stack",
      args: [123, "info", "controller", "Test message"],
    },
  ];

  for (const tc of invalidCases) {
    try {
      console.log(`   Testing: ${tc.label}`);
      await Log(...tc.args);
      console.log("   ⚠️  Expected an error but call succeeded.\n");
    } catch (error) {
      console.log(`   Caught: ${error.message}\n`);
    }
  }
}

// ─── Main execution ─────────────────────────────────────────
async function main() {
  printOptions();

  // Run valid tests
  await testValidLogs();

  // Run invalid tests (should all throw validation errors locally)
  await testInvalidLogs();

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("✅ All demo tests completed.\n");
}

main().catch((err) => {
  console.error("💥 Unhandled error in main:", err.message);
  process.exit(1);
});
