/**
 * priority_inbox.js — Stage 6: Priority Inbox with Scoring
 *
 * Fetches notifications from the evaluation service, scores them by:
 *   - Type weight: Placement (100) > Result (60) > Event (30)
 *   - Recency bonus: up to 50 points for recent notifications
 * Displays the Top-N most important unread notifications.
 *
 * Run: npm run priority
 */

require("dotenv").config();
const axios = require("axios");

// ─── Configuration ──────────────────────────────────────────
const BASE_URL = process.env.BASE_URL || "http://4.224.186.213/evaluation-service";
const NOTIFICATIONS_URL = `${BASE_URL}/notifications`;
const TOP_N = parseInt(process.argv[2]) || 10; // configurable via CLI arg

// ─── Priority Weights ───────────────────────────────────────
const TYPE_WEIGHTS = {
  Placement: 100,
  Result: 60,
  Event: 30,
};

// Max recency bonus (for notifications within the last hour)
const MAX_RECENCY_BONUS = 50;
// Recency window: notifications older than this get 0 recency bonus
const RECENCY_WINDOW_HOURS = 168; // 7 days

// ─── Auth Helper ────────────────────────────────────────────

async function getToken() {
  // Try using existing token first
  let token = process.env.BEARER_TOKEN;

  if (token && token !== "your_bearer_token_here") {
    return token;
  }

  // Auto-refresh if credentials are available
  console.log("🔄 No valid token found, attempting auto-refresh...");
  const payload = {
    email: process.env.AUTH_EMAIL,
    name: process.env.AUTH_NAME,
    rollNo: process.env.AUTH_ROLL_NO,
    accessCode: process.env.AUTH_ACCESS_CODE,
    clientID: process.env.AUTH_CLIENT_ID,
    clientSecret: process.env.AUTH_CLIENT_SECRET,
  };

  const response = await axios.post(`${BASE_URL}/auth`, payload, {
    headers: { "Content-Type": "application/json" },
    timeout: 15000,
  });

  return response.data.access_token;
}

// ─── Scoring Engine ─────────────────────────────────────────

/**
 * Calculate priority score for a notification.
 * @param {object} notification - { ID, Type, Message, Timestamp }
 * @returns {number} Priority score (higher = more important)
 */
function calculateScore(notification) {
  // 1. Type weight
  const typeScore = TYPE_WEIGHTS[notification.Type] || 0;

  // 2. Recency bonus (linear decay over RECENCY_WINDOW_HOURS)
  const now = Date.now();
  const notifTime = new Date(notification.Timestamp).getTime();
  const ageHours = (now - notifTime) / (1000 * 60 * 60);

  let recencyBonus = 0;
  if (ageHours <= RECENCY_WINDOW_HOURS) {
    // Linear decay: full bonus at 0 hours, 0 bonus at window edge
    recencyBonus = MAX_RECENCY_BONUS * (1 - ageHours / RECENCY_WINDOW_HOURS);
    recencyBonus = Math.max(0, Math.round(recencyBonus * 100) / 100);
  }

  return Math.round((typeScore + recencyBonus) * 100) / 100;
}

// ─── Min-Heap for Top-N Tracking ────────────────────────────

/**
 * MinHeap that keeps only the top-N highest-scored items.
 * When a new item arrives, if it scores higher than the current
 * minimum in the heap, it replaces it. This is O(log N) per insert.
 */
class TopNHeap {
  constructor(n) {
    this.n = n;
    this.heap = [];
  }

  /** Get parent/child indices */
  parent(i) { return Math.floor((i - 1) / 2); }
  left(i) { return 2 * i + 1; }
  right(i) { return 2 * i + 2; }

  /** Swap two elements */
  swap(i, j) {
    [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]];
  }

  /** Bubble up to maintain min-heap property */
  bubbleUp(i) {
    while (i > 0 && this.heap[i].score < this.heap[this.parent(i)].score) {
      this.swap(i, this.parent(i));
      i = this.parent(i);
    }
  }

  /** Bubble down to maintain min-heap property */
  bubbleDown(i) {
    const size = this.heap.length;
    let smallest = i;
    const l = this.left(i);
    const r = this.right(i);

    if (l < size && this.heap[l].score < this.heap[smallest].score) smallest = l;
    if (r < size && this.heap[r].score < this.heap[smallest].score) smallest = r;

    if (smallest !== i) {
      this.swap(i, smallest);
      this.bubbleDown(smallest);
    }
  }

  /**
   * Insert a scored notification. Maintains only top-N.
   * @param {object} item - { ...notification, score }
   */
  insert(item) {
    if (this.heap.length < this.n) {
      this.heap.push(item);
      this.bubbleUp(this.heap.length - 1);
    } else if (item.score > this.heap[0].score) {
      // Replace the minimum element
      this.heap[0] = item;
      this.bubbleDown(0);
    }
  }

  /** Extract all items sorted by score descending */
  getSorted() {
    return [...this.heap].sort((a, b) => b.score - a.score);
  }
}

// ─── Main Execution ─────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║         📬 PRIORITY INBOX — Stage 6              ║");
  console.log(`║         🎯 Showing Top ${TOP_N} Notifications${" ".repeat(Math.max(0, 14 - String(TOP_N).length))}║`);
  console.log("╚══════════════════════════════════════════════════╝\n");

  // 1. Get auth token
  let token;
  try {
    token = await getToken();
    console.log("✅ Auth token acquired\n");
  } catch (err) {
    console.error("❌ Failed to get token:", err.message);
    process.exit(1);
  }

  // 2. Fetch notifications
  let notifications;
  try {
    const response = await axios.get(NOTIFICATIONS_URL, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 15000,
    });

    notifications = response.data;
    if (!Array.isArray(notifications)) {
      notifications = notifications.notifications || notifications.data || [];
    }

    console.log(`📥 Fetched ${notifications.length} notifications\n`);
  } catch (err) {
    if (err.response && err.response.status === 401) {
      console.error("❌ Token expired. Please update BEARER_TOKEN in .env");
    } else {
      console.error("❌ Fetch failed:", err.message);
    }
    process.exit(1);
  }

  // 3. Score all notifications and build Top-N heap
  const topN = new TopNHeap(TOP_N);

  notifications.forEach((notif) => {
    const score = calculateScore(notif);
    topN.insert({ ...notif, score });
  });

  // 4. Display results
  const results = topN.getSorted();

  console.log("━━━ Priority Inbox Results ━━━━━━━━━━━━━━━━━━━━━━━\n");
  console.log(
    "Rank".padEnd(6) +
    "Score".padEnd(10) +
    "Type".padEnd(12) +
    "Timestamp".padEnd(22) +
    "Message"
  );
  console.log("─".repeat(80));

  results.forEach((item, idx) => {
    const rank = `#${idx + 1}`.padEnd(6);
    const score = String(item.score).padEnd(10);
    const type = item.Type.padEnd(12);
    const time = item.Timestamp.padEnd(22);
    const msg = item.Message;

    console.log(`${rank}${score}${type}${time}${msg}`);
  });

  console.log("─".repeat(80));
  console.log(`\n📊 Scoring formula:`);
  console.log(`   Score = TypeWeight + RecencyBonus`);
  console.log(`   TypeWeight:   Placement=${TYPE_WEIGHTS.Placement}, Result=${TYPE_WEIGHTS.Result}, Event=${TYPE_WEIGHTS.Event}`);
  console.log(`   RecencyBonus: 0-${MAX_RECENCY_BONUS} pts (linear decay over ${RECENCY_WINDOW_HOURS}h window)\n`);

  // 5. Show type distribution
  const typeCounts = {};
  results.forEach((r) => {
    typeCounts[r.Type] = (typeCounts[r.Type] || 0) + 1;
  });
  console.log("📈 Type distribution in top results:");
  Object.entries(typeCounts)
    .sort(([, a], [, b]) => b - a)
    .forEach(([type, count]) => {
      console.log(`   ${type}: ${count}`);
    });

  console.log("\n✅ Done.\n");
}

main().catch((err) => {
  console.error("💥 Unhandled error:", err.message);
  process.exit(1);
});
