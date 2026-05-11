/**
 * notificationController.js — Business Logic for Notification Routes
 *
 * Handles fetching, filtering, and managing notifications from the
 * evaluation service upstream API.
 */

const axios = require("axios");
const { getAuthHeaders } = require("../middleware/authMiddleware");

const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";
const NOTIFICATIONS_URL = `${BASE_URL}/notifications`;

// ─── In-memory store for read status (simulates DB) ─────────
const readStatus = new Map(); // Map<notificationID, boolean>

// ─── Valid notification types ───────────────────────────────
const VALID_TYPES = ["Event", "Result", "Placement"];

/**
 * GET /api/notifications
 * Fetch all notifications from the upstream service.
 * Supports query params: ?type=Placement&limit=10
 */
async function getAllNotifications(req, res) {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(NOTIFICATIONS_URL, { headers, timeout: 15000 });

    let notifications = response.data;

    // Normalize: API might return an array directly or wrapped in an object
    if (!Array.isArray(notifications)) {
      notifications = notifications.notifications || notifications.data || [];
    }

    // Enrich with read status from our local store
    notifications = notifications.map((n) => ({
      ...n,
      isRead: readStatus.get(n.ID) || false,
    }));

    // ── Filter by type (optional) ──
    const { type, limit } = req.query;

    if (type) {
      if (!VALID_TYPES.includes(type)) {
        return res.status(400).json({
          error: "Bad Request",
          message: `Invalid type "${type}". Valid types: ${VALID_TYPES.join(", ")}`,
        });
      }
      notifications = notifications.filter((n) => n.Type === type);
    }

    // ── Sort by timestamp (most recent first) ──
    notifications.sort(
      (a, b) => new Date(b.Timestamp) - new Date(a.Timestamp)
    );

    // ── Limit results (optional) ──
    if (limit && !isNaN(parseInt(limit))) {
      notifications = notifications.slice(0, parseInt(limit));
    }

    console.log(`📬 Fetched ${notifications.length} notifications`);

    return res.status(200).json({
      success: true,
      count: notifications.length,
      notifications,
    });
  } catch (error) {
    console.error("❌ Error fetching notifications:", error.message);
    return handleUpstreamError(res, error);
  }
}

/**
 * GET /api/notifications/:id
 * Fetch a single notification by ID.
 */
async function getNotificationById(req, res) {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Notification ID is required.",
      });
    }

    const headers = await getAuthHeaders();
    const response = await axios.get(NOTIFICATIONS_URL, { headers, timeout: 15000 });

    let notifications = response.data;
    if (!Array.isArray(notifications)) {
      notifications = notifications.notifications || notifications.data || [];
    }

    const notification = notifications.find((n) => n.ID === id);

    if (!notification) {
      return res.status(404).json({
        error: "Not Found",
        message: `Notification with ID "${id}" not found.`,
      });
    }

    return res.status(200).json({
      success: true,
      notification: {
        ...notification,
        isRead: readStatus.get(notification.ID) || false,
      },
    });
  } catch (error) {
    console.error("❌ Error fetching notification by ID:", error.message);
    return handleUpstreamError(res, error);
  }
}

/**
 * POST /api/notifications/mark-read
 * Mark one or more notifications as read.
 * Body: { "notificationIds": ["id1", "id2"] }
 */
async function markAsRead(req, res) {
  try {
    const { notificationIds } = req.body;

    if (!notificationIds || !Array.isArray(notificationIds) || notificationIds.length === 0) {
      return res.status(400).json({
        error: "Bad Request",
        message: 'Request body must include "notificationIds" as a non-empty array.',
      });
    }

    // Validate each ID is a string
    const invalidIds = notificationIds.filter((id) => typeof id !== "string");
    if (invalidIds.length > 0) {
      return res.status(400).json({
        error: "Bad Request",
        message: "All notification IDs must be strings.",
      });
    }

    // Mark each as read
    let markedCount = 0;
    notificationIds.forEach((id) => {
      readStatus.set(id, true);
      markedCount++;
    });

    console.log(`✅ Marked ${markedCount} notifications as read`);

    return res.status(200).json({
      success: true,
      message: `${markedCount} notification(s) marked as read.`,
      markedIds: notificationIds,
    });
  } catch (error) {
    console.error("❌ Error marking notifications:", error.message);
    return res.status(500).json({
      error: "Internal Server Error",
      message: error.message,
    });
  }
}

/**
 * GET /api/notifications/unread
 * Get count and list of unread notifications.
 */
async function getUnreadNotifications(req, res) {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(NOTIFICATIONS_URL, { headers, timeout: 15000 });

    let notifications = response.data;
    if (!Array.isArray(notifications)) {
      notifications = notifications.notifications || notifications.data || [];
    }

    // Filter to only unread
    const unread = notifications.filter((n) => !readStatus.get(n.ID));

    // Sort by timestamp descending
    unread.sort((a, b) => new Date(b.Timestamp) - new Date(a.Timestamp));

    console.log(`📭 ${unread.length} unread notifications`);

    return res.status(200).json({
      success: true,
      unreadCount: unread.length,
      notifications: unread,
    });
  } catch (error) {
    console.error("❌ Error fetching unread notifications:", error.message);
    return handleUpstreamError(res, error);
  }
}

/**
 * GET /api/notifications/summary
 * Get notification counts grouped by type.
 */
async function getNotificationSummary(req, res) {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(NOTIFICATIONS_URL, { headers, timeout: 15000 });

    let notifications = response.data;
    if (!Array.isArray(notifications)) {
      notifications = notifications.notifications || notifications.data || [];
    }

    // Build summary
    const summary = {
      total: notifications.length,
      unread: notifications.filter((n) => !readStatus.get(n.ID)).length,
      byType: {},
    };

    VALID_TYPES.forEach((type) => {
      const ofType = notifications.filter((n) => n.Type === type);
      summary.byType[type] = {
        total: ofType.length,
        unread: ofType.filter((n) => !readStatus.get(n.ID)).length,
      };
    });

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    console.error("❌ Error building summary:", error.message);
    return handleUpstreamError(res, error);
  }
}

// ─── Error handler for upstream API failures ────────────────

function handleUpstreamError(res, error) {
  if (error.response) {
    const status = error.response.status;
    if (status === 401) {
      return res.status(502).json({
        error: "Bad Gateway",
        message:
          "Upstream authentication failed. Bearer token may be expired. Restart the server or update BEARER_TOKEN in .env.",
      });
    }
    return res.status(502).json({
      error: "Bad Gateway",
      message: `Upstream API returned ${status}: ${JSON.stringify(error.response.data)}`,
    });
  }

  if (error.code === "ECONNREFUSED" || error.code === "ECONNABORTED") {
    return res.status(503).json({
      error: "Service Unavailable",
      message: "Cannot reach the upstream notification service.",
    });
  }

  return res.status(500).json({
    error: "Internal Server Error",
    message: error.message,
  });
}

module.exports = {
  getAllNotifications,
  getNotificationById,
  markAsRead,
  getUnreadNotifications,
  getNotificationSummary,
};
