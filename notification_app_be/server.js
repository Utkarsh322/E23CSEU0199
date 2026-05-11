/**
 * server.js — Campus Notifications Microservice Entry Point
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Global Middleware ──────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── Request Logger ─────────────────────────────────────────
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// ─── Health Check ───────────────────────────────────────────
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "healthy",
    service: "campus-notifications",
    uptime: `${Math.floor(process.uptime())}s`,
    timestamp: new Date().toISOString(),
  });
});

// ─── API Routes ─────────────────────────────────────────────
app.use("/api/notifications", notificationRoutes);

// ─── 404 Handler ────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: "Not Found",
    message: `Route ${req.method} ${req.originalUrl} does not exist.`,
    availableRoutes: [
      "GET  /health",
      "GET  /api/notifications",
      "GET  /api/notifications/unread",
      "GET  /api/notifications/summary",
      "GET  /api/notifications/:id",
      "POST /api/notifications/mark-read",
    ],
  });
});

// ─── Global Error Handler ───────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Unhandled Error:", err.stack);
  res.status(500).json({ error: "Internal Server Error", message: err.message });
});

// ─── Start Server ───────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🔔 Campus Notifications Microservice`);
  console.log(`🚀 Running on http://localhost:${PORT}`);
  console.log(`📡 Upstream: ${process.env.BASE_URL}\n`);
});

module.exports = app;
