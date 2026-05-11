# Campus Notification System — Design Document

**Author:** Utkarsh Singh (E23CSEU0199)  
**Date:** May 2026  
**Service:** Campus Notifications Microservice (Placements, Events, Results)

---

## Stage 1 — REST API Design

### 1.1 Base URL

```
http://localhost:3000/api
```

### 1.2 Authentication

All endpoints require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <jwt_token>
```

### 1.3 Endpoint Catalog

#### `GET /api/notifications`

Fetch all notifications with optional filtering.

| Item | Detail |
|---|---|
| **Method** | GET |
| **URL** | `/api/notifications?type=Placement&limit=10` |
| **Headers** | `Authorization: Bearer <token>` |
| **Query Params** | `type` (optional): `Event`, `Result`, `Placement`; `limit` (optional): max results |
| **Request Body** | None |

**Response (200 OK):**

```json
{
  "success": true,
  "count": 5,
  "notifications": [
    {
      "ID": "uuid-v4",
      "Type": "Placement",
      "Message": "Microsoft Corporation hiring",
      "Timestamp": "2026-05-11 00:32:31",
      "isRead": false
    }
  ]
}
```

**Error Codes:** `400` invalid type, `401` missing/bad token, `502` upstream failure, `503` upstream unreachable.

---

#### `GET /api/notifications/:id`

Fetch a single notification by UUID.

| Item | Detail |
|---|---|
| **Method** | GET |
| **URL** | `/api/notifications/:id` |
| **Headers** | `Authorization: Bearer <token>` |

**Response (200 OK):**

```json
{
  "success": true,
  "notification": {
    "ID": "uuid-v4",
    "Type": "Event",
    "Message": "traditional-day",
    "Timestamp": "2026-05-10 18:32:39",
    "isRead": false
  }
}
```

**Error Codes:** `400` missing ID, `401` unauthorized, `404` not found.

---

#### `GET /api/notifications/unread`

Fetch only unread notifications with count.

| Item | Detail |
|---|---|
| **Method** | GET |
| **URL** | `/api/notifications/unread` |
| **Headers** | `Authorization: Bearer <token>` |

**Response (200 OK):**

```json
{
  "success": true,
  "unreadCount": 18,
  "notifications": [...]
}
```

---

#### `GET /api/notifications/summary`

Aggregate notification counts by type and read status.

| Item | Detail |
|---|---|
| **Method** | GET |
| **URL** | `/api/notifications/summary` |
| **Headers** | `Authorization: Bearer <token>` |

**Response (200 OK):**

```json
{
  "success": true,
  "summary": {
    "total": 20,
    "unread": 18,
    "byType": {
      "Event": { "total": 8, "unread": 7 },
      "Result": { "total": 5, "unread": 5 },
      "Placement": { "total": 7, "unread": 6 }
    }
  }
}
```

---

#### `POST /api/notifications/mark-read`

Mark one or more notifications as read.

| Item | Detail |
|---|---|
| **Method** | POST |
| **URL** | `/api/notifications/mark-read` |
| **Headers** | `Authorization: Bearer <token>`, `Content-Type: application/json` |

**Request Body:**

```json
{
  "notificationIds": ["uuid-1", "uuid-2", "uuid-3"]
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "3 notification(s) marked as read.",
  "markedIds": ["uuid-1", "uuid-2", "uuid-3"]
}
```

**Error Codes:** `400` missing or invalid `notificationIds` array.

---

### 1.4 Real-Time Notification Mechanism

**Chosen approach: Server-Sent Events (SSE)**

**Why SSE over WebSocket:**

| Factor | SSE | WebSocket |
|---|---|---|
| Direction | Server → Client (one-way) | Bidirectional |
| Protocol | HTTP/1.1 (native) | ws:// (upgrade) |
| Reconnection | Built-in auto-reconnect | Manual implementation |
| Complexity | Low — plain Express route | Higher — separate ws server |
| Firewall/Proxy | Works through standard HTTP | May be blocked |
| Use case fit | Notifications are server-push only | Overkill for read-only feed |

**Justification:** Campus notifications flow one way — from server to students. SSE provides:
- Native browser `EventSource` API with auto-reconnect
- No additional library needed on the server
- Works through corporate proxies and firewalls (important on campus networks)
- Simpler implementation and operational overhead

**SSE Endpoint Design:**

```
GET /api/notifications/stream
Authorization: Bearer <token>
Accept: text/event-stream
```

```
data: {"ID":"uuid","Type":"Placement","Message":"Google hiring","Timestamp":"2026-05-11 10:00:00"}

data: {"ID":"uuid","Type":"Result","Message":"Sem 5 grades released","Timestamp":"2026-05-11 10:01:00"}
```

---

## Stage 2 — Database Schema

### 2.1 Database Choice: PostgreSQL (SQL)

**Justification:**

| Factor | PostgreSQL | MongoDB |
|---|---|---|
| Data structure | Notifications have a **fixed, consistent schema** — ideal for relational | Flexible schema not needed |
| Querying | Complex filters (type + read status + date ranges) are natural in SQL | Requires aggregation pipelines |
| Indexing | Mature B-tree and partial indexes | Limited index types |
| ACID compliance | Full ACID for read-status updates | Eventual consistency by default |
| Joins | Efficient student ↔ notification relationships | Requires `$lookup` (expensive) |
| Scale tools | Table partitioning, connection pooling (pgBouncer) | Sharding (complex ops) |

Notifications have a predictable shape (`ID`, `Type`, `Message`, `Timestamp`, `studentID`, `isRead`) that doesn't evolve arbitrarily — PostgreSQL is the right fit.

### 2.2 Full Schema (DDL)

```sql
-- ─── Students Table ─────────────────────────────────────────
CREATE TABLE students (
    id              SERIAL PRIMARY KEY,
    email           VARCHAR(255) UNIQUE NOT NULL,
    name            VARCHAR(255) NOT NULL,
    roll_no         VARCHAR(50) UNIQUE NOT NULL,
    created_at      TIMESTAMP DEFAULT NOW()
);

-- ─── Notifications Table ────────────────────────────────────
CREATE TYPE notification_type AS ENUM ('Event', 'Result', 'Placement');

CREATE TABLE notifications (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id          INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    notification_type   notification_type NOT NULL,
    message             TEXT NOT NULL,
    is_read             BOOLEAN DEFAULT FALSE,
    created_at          TIMESTAMP DEFAULT NOW(),
    read_at             TIMESTAMP,
    expires_at          TIMESTAMP
);

-- ─── Indexes ────────────────────────────────────────────────
-- Primary lookup: unread notifications for a student, sorted by date
CREATE INDEX idx_notifications_student_unread
    ON notifications (student_id, is_read, created_at DESC)
    WHERE is_read = FALSE;

-- Type-based filtering
CREATE INDEX idx_notifications_type_date
    ON notifications (notification_type, created_at DESC);

-- Student email lookup
CREATE INDEX idx_students_email ON students (email);
```

### 2.3 Core Queries

**Fetch unread notifications for a student:**

```sql
SELECT id, notification_type, message, created_at
FROM notifications
WHERE student_id = $1
  AND is_read = FALSE
ORDER BY created_at DESC
LIMIT 50;
```

**Mark a notification as read:**

```sql
UPDATE notifications
SET is_read = TRUE, read_at = NOW()
WHERE id = $1 AND student_id = $2;
```

**Insert a new notification:**

```sql
INSERT INTO notifications (student_id, notification_type, message)
VALUES ($1, $2, $3)
RETURNING id, notification_type, message, created_at;
```

### 2.4 Scaling Discussion: 50K Students + 5M Notifications

| Problem | Impact | Mitigation |
|---|---|---|
| **Table scan on unread** | Full table scan for each student query | Partial index on `is_read = FALSE` (Stage 3) |
| **Write contention** | Bulk notifications lock rows | Batch inserts with `COPY` or multi-row `INSERT` |
| **Index bloat** | 5M rows → large B-tree indexes | Partial indexes, periodic `REINDEX` |
| **Storage growth** | ~500 bytes/row × 5M ≈ 2.5 GB data + indexes | Table partitioning by `created_at` (monthly) |
| **Connection exhaustion** | 50K students × concurrent queries | Connection pooling (pgBouncer), read replicas |
| **Old data accumulation** | Queries slow as table grows unbounded | Archive notifications older than 6 months to a `notifications_archive` table |

**Partitioning strategy:**

```sql
CREATE TABLE notifications (
    ...
) PARTITION BY RANGE (created_at);

CREATE TABLE notifications_2026_q1 PARTITION OF notifications
    FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE notifications_2026_q2 PARTITION OF notifications
    FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');
```

---

## Stage 3 — Query Optimization

### 3.1 The Slow Query

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

### 3.2 Why This Query Is Slow at Scale

1. **Full table scan:** Without an index on `(studentID, isRead, createdAt)`, PostgreSQL must scan all 5M rows, check each row's `studentID` and `isRead`, then sort the matches.

2. **`SELECT *` waste:** Fetches all columns including potentially large `message` TEXT fields, even if the UI only needs ID, type, and timestamp. This wastes I/O bandwidth and memory.

3. **No LIMIT clause:** Returns *all* unread notifications for a student. A student with 10,000 unread notifications would transfer all of them.

4. **Sort without index support:** `ORDER BY createdAt DESC` requires an in-memory or on-disk sort (filesort) if no index covers the sort order.

### 3.3 Computation Cost

Without indexes, this query is:
- **Filter:** O(N) where N = total rows (5,000,000) — sequential scan
- **Sort:** O(K log K) where K = matching rows for that student
- **I/O:** Reads every 8KB page in the table (potentially hundreds of thousands of pages)
- **Estimated cost:** For a 5M row table with ~100 notifications per student, this means scanning 5M rows to find ~100, then sorting them. At ~10ms per 100K rows scanned, this is **~500ms+ per query**.

### 3.4 Should We Index Every Column?

**No.** Indexes are not free:

| Cost | Explanation |
|---|---|
| **Write overhead** | Every INSERT/UPDATE/DELETE must update all indexes → slower writes |
| **Storage** | Each index is a separate B-tree on disk. 5M rows × 5 indexes = significant disk usage |
| **Maintenance** | Indexes need periodic `VACUUM` and `REINDEX` to prevent bloat |
| **Planner confusion** | Too many indexes can confuse the query planner into picking suboptimal plans |

**Strategy:** Index only the columns that appear in `WHERE`, `JOIN`, and `ORDER BY` clauses of frequent queries. Use **composite indexes** that cover multiple columns in a single index.

### 3.5 Optimized Query

```sql
-- Step 1: Create a composite partial index
CREATE INDEX idx_student_unread_recent
    ON notifications (student_id, created_at DESC)
    WHERE is_read = FALSE;

-- Step 2: Optimized query — select only needed columns + add LIMIT
SELECT id, notification_type, message, created_at
FROM notifications
WHERE student_id = 1042
  AND is_read = FALSE
ORDER BY created_at DESC
LIMIT 50;
```

**Why this is fast:**
- The **partial index** (`WHERE is_read = FALSE`) only indexes unread rows — dramatically smaller than a full index
- The **composite key** `(student_id, created_at DESC)` lets Postgres do an index-only scan: find the student, walk the B-tree in order — no separate sort step
- **`LIMIT 50`** stops scanning after 50 matches — PostgreSQL doesn't even touch the rest
- **Selective columns** reduce I/O and memory transfer

**Cost after optimization:** O(log N) for index lookup + O(50) to read the 50 rows = **< 1ms**.

### 3.6 Placement Notifications in Last 7 Days

```sql
SELECT DISTINCT s.id, s.name, s.email, s.roll_no
FROM students s
INNER JOIN notifications n ON s.id = n.student_id
WHERE n.notification_type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days'
ORDER BY s.name;
```

**Supporting index:**

```sql
CREATE INDEX idx_notifications_placement_recent
    ON notifications (notification_type, created_at DESC)
    WHERE notification_type = 'Placement';
```

---

## Stage 4 — Performance

### 4.1 The Problem

> Notifications are fetched on every page load for every student. The DB is overwhelmed.

### 4.2 Root Cause Analysis

1. **No caching layer:** Every page load = fresh DB query. With 50K students loading pages concurrently, this means thousands of queries/second hitting the same table.
2. **No pagination:** Each query returns ALL notifications (potentially thousands per student).
3. **No stale-data tolerance:** Most notifications don't change between page loads (seconds apart), yet we re-fetch them every time.
4. **Synchronous blocking:** Page rendering waits for the full notification query to complete before the UI can load.

### 4.3 Solutions and Tradeoffs

#### Solution A: Redis Caching Layer

```
Client → Express → Redis Cache → PostgreSQL (cache miss only)
```

| Aspect | Detail |
|---|---|
| **How** | Cache each student's unread notifications in Redis with key `notifs:student:{id}`, TTL = 30s |
| **Cache invalidation** | Invalidate on mark-read or new notification via pub/sub |
| **Benefit** | Reduces DB queries by ~95% for repeated page loads |
| **Tradeoff** | Added infrastructure (Redis), potential stale data within TTL window, cache stampede on cold start |

**Implementation:**

```javascript
async function getUnreadCached(studentId) {
  const cacheKey = `notifs:unread:${studentId}`;
  const cached = await redis.get(cacheKey);

  if (cached) return JSON.parse(cached); // cache hit

  const rows = await db.query(
    `SELECT id, notification_type, message, created_at
     FROM notifications
     WHERE student_id = $1 AND is_read = FALSE
     ORDER BY created_at DESC LIMIT 50`,
    [studentId]
  );

  await redis.setex(cacheKey, 30, JSON.stringify(rows)); // TTL 30s
  return rows;
}
```

#### Solution B: Cursor-Based Pagination

| Aspect | Detail |
|---|---|
| **How** | Return 20 notifications per page, use `created_at` of the last item as cursor |
| **Benefit** | Constant response size, fast DB queries with `LIMIT` |
| **Tradeoff** | Client must manage pagination state, slightly more complex API |

```sql
-- Page 1
SELECT id, notification_type, message, created_at
FROM notifications
WHERE student_id = $1 AND is_read = FALSE
ORDER BY created_at DESC
LIMIT 20;

-- Page 2 (cursor = last item's created_at)
SELECT id, notification_type, message, created_at
FROM notifications
WHERE student_id = $1 AND is_read = FALSE
  AND created_at < $2  -- cursor
ORDER BY created_at DESC
LIMIT 20;
```

#### Solution C: Lazy Loading with Unread Count

| Aspect | Detail |
|---|---|
| **How** | On page load, fetch only the unread **count** (cheap query). Load full notifications only when user clicks the bell icon. |
| **Benefit** | 99% of page loads never fetch full notification data |
| **Tradeoff** | Slight delay when user opens notification panel |

```sql
-- Cheap query on every page load
SELECT COUNT(*) FROM notifications
WHERE student_id = $1 AND is_read = FALSE;

-- Full query only on user interaction
SELECT ... LIMIT 20;
```

#### Solution D: SSE Push (Eliminate Polling)

| Aspect | Detail |
|---|---|
| **How** | Students subscribe to an SSE stream. Server pushes new notifications in real-time. No polling. |
| **Benefit** | Zero DB queries for "checking" new notifications |
| **Tradeoff** | Long-lived HTTP connections consume server memory (~2KB/connection × 50K = ~100MB) |

### 4.4 Recommended Approach: A + B + C Combined

```
Page Load:
  1. Fetch unread COUNT from Redis (or DB fallback)  → ~1ms
  2. Display badge with count
  
User Opens Panel:
  3. Fetch page 1 (20 items) from Redis cache → ~2ms
  4. Subsequent pages: cursor-based pagination → ~5ms/page

New Notification Arrives:
  5. SSE push to connected clients
  6. Invalidate Redis cache for affected students
  7. Increment badge count client-side
```

This hybrid approach reduces DB load by **>95%** while keeping data fresh within 30 seconds.

---

## Stage 5 — Bulk Notification Fix

### 5.1 The Broken Pseudocode

```
function notify_all(student_ids, message):
  for student_id in student_ids:
    send_email(student_id, message)   # calls Email API
    push_to_app(student_id, message)  # real-time push
    save_to_db(student_id, message)   # DB insert
```

### 5.2 All Shortcomings

1. **Sequential processing:** Each student is processed one-by-one. For 50K students, if each operation takes 100ms, total time = **5,000 seconds (~83 minutes)**.

2. **No error isolation:** If `send_email` fails for student #200, the loop crashes. Students #201–50,000 get nothing — no email, no push, no DB record.

3. **Coupled operations:** Email, push, and DB save are in the same synchronous loop. A slow Email API (3rd-party) blocks the DB insert, which is a fast local operation.

4. **No retry mechanism:** Transient email failures (network timeout, rate limit) are treated as permanent failures.

5. **No idempotency:** If the loop crashes and is restarted, students #1–199 get duplicate notifications.

6. **No backpressure:** Sending 50K emails simultaneously will hit email provider rate limits, causing cascading failures.

7. **Memory pressure:** All student IDs are held in memory. No batching or streaming.

### 5.3 Should DB Save and Email Happen Together?

**No.** They must be decoupled for these reasons:

| Concern | Why Decouple |
|---|---|
| **Reliability** | DB save is local and fast (~5ms). Email is external and unreliable (~200ms, can fail). Don't let email failure prevent recording the notification. |
| **Consistency** | The notification record IS the source of truth. It should exist in DB even if email delivery is delayed. |
| **Retryability** | Failed emails can be retried from a queue. But you can only retry if the DB record exists to track delivery status. |
| **Speed** | DB batch insert of 50K rows: ~2 seconds. Sending 50K emails: ~30 minutes. Don't serialize them. |

### 5.4 Redesigned Architecture

```
┌─────────────┐      ┌──────────────────┐      ┌──────────────┐
│  API Server  │─────▶│  Message Queue   │─────▶│   Workers    │
│ (Producer)   │      │  (Redis/RabbitMQ)│      │ (Consumers)  │
└──────┬───────┘      └──────────────────┘      └──────┬───────┘
       │                                               │
       │ 1. Batch INSERT                    3. Process jobs:
       │    into DB                            - send_email
       ▼                                       - push_to_app
┌──────────────┐                               - update status
│  PostgreSQL  │◀──────────────────────────────┘
│  (Durable)   │          4. Update delivery status
└──────────────┘
```

### 5.5 Revised Pseudocode

```javascript
/**
 * STEP 1: Batch insert all notifications into DB first (fast, reliable).
 * This is the source of truth — even if email fails, the notification exists.
 */
async function notifyAll(studentIds, message, type) {
  // ── Phase 1: Durable DB write (batch) ──
  const notificationRecords = studentIds.map((id) => ({
    studentId: id,
    message,
    type,
    emailStatus: "pending",    // track delivery separately
    pushStatus: "pending",
    createdAt: new Date(),
  }));

  // Batch insert in chunks of 1000 (avoid memory spikes)
  const BATCH_SIZE = 1000;
  for (let i = 0; i < notificationRecords.length; i += BATCH_SIZE) {
    const batch = notificationRecords.slice(i, i + BATCH_SIZE);
    await db.batchInsert("notifications", batch);
    console.log(`Inserted batch ${i / BATCH_SIZE + 1}`);
  }

  // ── Phase 2: Enqueue async jobs for email + push ──
  for (const record of notificationRecords) {
    // Each job is independent — failure of one doesn't affect others
    await messageQueue.enqueue("email_queue", {
      jobId: record.id,
      studentId: record.studentId,
      message: record.message,
      retryCount: 0,
      maxRetries: 3,
    });

    await messageQueue.enqueue("push_queue", {
      jobId: record.id,
      studentId: record.studentId,
      message: record.message,
    });
  }

  return { queued: studentIds.length };
}

/**
 * STEP 2: Email worker — processes jobs from the queue with retry.
 */
async function emailWorker(job) {
  try {
    await sendEmail(job.studentId, job.message);

    // Update delivery status in DB
    await db.query(
      `UPDATE notifications SET email_status = 'delivered' WHERE id = $1`,
      [job.jobId]
    );
  } catch (error) {
    if (job.retryCount < job.maxRetries) {
      // Exponential backoff: 1s, 4s, 9s
      const delay = Math.pow(job.retryCount + 1, 2) * 1000;
      await messageQueue.enqueue("email_queue", {
        ...job,
        retryCount: job.retryCount + 1,
      }, { delay });

      console.log(`Retry ${job.retryCount + 1}/${job.maxRetries} for ${job.studentId}`);
    } else {
      // Move to dead-letter queue for manual inspection
      await db.query(
        `UPDATE notifications SET email_status = 'failed' WHERE id = $1`,
        [job.jobId]
      );
      await messageQueue.enqueue("dead_letter_queue", job);
      console.error(`Email permanently failed for ${job.studentId}`);
    }
  }
}

/**
 * STEP 3: Push notification worker.
 */
async function pushWorker(job) {
  try {
    await pushToApp(job.studentId, job.message);
    await db.query(
      `UPDATE notifications SET push_status = 'delivered' WHERE id = $1`,
      [job.jobId]
    );
  } catch (error) {
    await db.query(
      `UPDATE notifications SET push_status = 'failed' WHERE id = $1`,
      [job.jobId]
    );
  }
}
```

**Key improvements:**
- **Phase separation:** DB write first (durable), then async delivery
- **Batch inserts:** 1000 rows at a time to avoid memory spikes
- **Independent queues:** Email and push are separate queues — one doesn't block the other
- **Retry with backoff:** Failed emails retry up to 3 times with exponential backoff
- **Dead-letter queue:** Permanently failed jobs go to DLQ for manual review
- **Status tracking:** Each notification tracks `emailStatus` and `pushStatus` independently
- **Idempotency:** Job IDs prevent duplicate processing on restart

---

## Stage 6 — Priority Inbox

### 6.1 Problem Statement

Given a stream of notifications with types (`Placement`, `Result`, `Event`) and timestamps, find and maintain the **Top-N most important unread notifications** efficiently.

### 6.2 Scoring Formula

```
Score = TypeWeight + RecencyBonus
```

| Component | Formula | Range |
|---|---|---|
| **TypeWeight** | `Placement=100, Result=60, Event=30` | 30–100 |
| **RecencyBonus** | `50 × (1 - ageHours / 168)` (linear decay over 7 days) | 0–50 |
| **Total Score** | Sum of above | 30–150 |

**Rationale:**
- Placement notifications are career-critical → highest weight
- Recency matters: a 1-hour-old Event (score: 30+49.7=79.7) should rank above a 6-day-old Result (score: 60+7.1=67.1)
- The 7-day window ensures old notifications naturally decay out of the top-N

### 6.3 Data Structure: Min-Heap (Size N)

**Why a Min-Heap?**

To maintain the top-N highest-scored items efficiently:

1. Build a min-heap of size N
2. For each new notification, compare its score with the heap's minimum:
   - If `score > heap.min()` → remove min, insert new item
   - Otherwise → skip (it's not in the top-N)

| Operation | Complexity |
|---|---|
| Process all notifications | O(M × log N) where M = total, N = top-N size |
| Insert/remove from heap | O(log N) |
| Get sorted top-N | O(N log N) — extract and sort once |
| Space | O(N) — only N items in memory |

For M = 5,000,000 notifications and N = 10:
- **Naive sort:** O(M log M) = O(5M × 23) ≈ 115M operations
- **Min-heap:** O(M log N) = O(5M × 3.3) ≈ 16.5M operations — **7× faster**

### 6.4 Handling Streaming / Real-Time Updates

As new notifications arrive via SSE:

```javascript
// When a new notification arrives from SSE stream:
sseSource.onmessage = (event) => {
  const notification = JSON.parse(event.data);
  const score = calculateScore(notification);
  topNHeap.insert({ ...notification, score }); // O(log N)
  renderTopN(topNHeap.getSorted());             // O(N log N)
};
```

The heap naturally evicts lower-scored items as higher-scored ones arrive — no full re-sort needed.

### 6.5 Implementation

See `priority_inbox.js` in the project root. Run with:

```bash
npm run priority          # Default: top 10
node priority_inbox.js 5  # Custom: top 5
```

---

## Appendix — API Response Shapes (Live Data)

### Notifications API Response

```json
[
  {
    "ID": "1b639cce-d568-40a2-9bc8-1c8c0d2d3d4e",
    "Type": "Event",
    "Message": "traditional-day",
    "Timestamp": "2026-05-10 18:32:39"
  },
  {
    "ID": "651468c4-d2f2-48da-8585-685002195c0d",
    "Type": "Placement",
    "Message": "Microsoft Corporation hiring",
    "Timestamp": "2026-05-11 00:32:31"
  }
]
```

### Depots API Response

```json
{
  "depots": [
    { "ID": 3, "MechanicHours": 188 },
    { "ID": 4, "MechanicHours": 97 }
  ]
}
```

### Vehicles API Response

```json
{
  "vehicles": [
    { "TaskID": "uuid", "Duration": 2, "Impact": 2 },
    { "TaskID": "uuid", "Duration": 4, "Impact": 5 }
  ]
}
```
