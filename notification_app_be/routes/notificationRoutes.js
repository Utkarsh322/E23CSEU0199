/**
 * notificationRoutes.js — Express Router for Notification Endpoints
 *
 * All routes are prefixed with /api/notifications (set in server.js).
 * Each route is protected by the requireAuth middleware.
 */

const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/authMiddleware");
const controller = require("../controllers/notificationController");

// ─── Apply auth middleware to all routes ─────────────────────
router.use(requireAuth);

// ─── Routes ──────────────────────────────────────────────────

/**
 * GET /api/notifications
 * Query params: ?type=Placement&limit=10
 * Returns all notifications (optionally filtered).
 */
router.get("/", controller.getAllNotifications);

/**
 * GET /api/notifications/unread
 * Returns only unread notifications with count.
 */
router.get("/unread", controller.getUnreadNotifications);

/**
 * GET /api/notifications/summary
 * Returns notification counts grouped by type.
 */
router.get("/summary", controller.getNotificationSummary);

/**
 * GET /api/notifications/:id
 * Returns a single notification by its UUID.
 */
router.get("/:id", controller.getNotificationById);

/**
 * POST /api/notifications/mark-read
 * Body: { "notificationIds": ["uuid-1", "uuid-2"] }
 * Marks the specified notifications as read.
 */
router.post("/mark-read", controller.markAsRead);

module.exports = router;
