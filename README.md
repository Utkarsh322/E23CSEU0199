# E23CSEU0199 — Backend Microservices Assignment

**Author:** Utkarsh Singh  
**Roll No:** E23CSEU0199  
**Stack:** Node.js · Express · JWT · Axios

---

## 📂 Repository Structure

```
E23CSEU0199/
├── logging_middleware/          # Task 1 — Reusable Logging Middleware
│   ├── logger.js                # Core Log(stack, level, package, message) function
│   ├── index.js                 # Demo runner with valid + invalid test cases
│   ├── scripts/
│   │   ├── register.js          # Step 1: Register with evaluation service
│   │   └── getToken.js          # Step 2: Get JWT Bearer token
│   ├── .env                     # Credentials (not committed)
│   ├── .gitignore
│   └── package.json
│
├── notification_app_be/         # Task 2 — Campus Notifications Microservice
│   ├── server.js                # Express server entry point
│   ├── routes/
│   │   └── notificationRoutes.js
│   ├── controllers/
│   │   └── notificationController.js
│   ├── middleware/
│   │   └── authMiddleware.js    # JWT auth + auto-refresh
│   ├── priority_inbox.js        # Stage 6: Priority scoring script
│   ├── .env                     # Credentials (not committed)
│   ├── .gitignore
│   └── package.json
│
└── notification_system_design.md  # System design document (Stages 1–6)
```

---

## 🔧 Task 1 — Logging Middleware

A reusable logging package that validates and sends structured logs to the evaluation service.

### Features

- **Input validation** — Strict enum checks for `stack`, `level`, and `package` before any API call
- **Bearer token auth** — JWT token attached to all outgoing requests
- **Clear error messages** — Tells you exactly what's wrong and how to fix it

### Quick Start

```bash
cd logging_middleware
npm install

# Step 1: Fill in .env with your credentials, then register
npm run register

# Step 2: Paste clientID + clientSecret into .env, then get token
npm run get-token

# Step 3: Paste token into .env, then run the demo
npm start
```

### Log Function API

```javascript
const { Log } = require("./logger");

await Log("backend", "info", "controller", "User fetched successfully");
```

| Parameter | Valid Values |
|-----------|-------------|
| `stack` | `backend`, `frontend` |
| `level` | `debug`, `info`, `warning`, `error`, `fatal` |
| `package` | `cache`, `controller`, `cron_job`, `db`, `domain`, `handler`, `repository`, `router`, `service`, `utils` |
| `message` | Any non-empty string |

---

## 🔔 Task 2 — Campus Notifications Microservice

A REST API that proxies and enriches campus notifications (Placements, Events, Results) from the evaluation service.

### Features

- **5 RESTful endpoints** — List, filter, get by ID, unread count, summary, mark-read
- **Type filtering** — `?type=Placement&limit=10`
- **Read status tracking** — In-memory Map (simulates DB)
- **Auto token refresh** — Renews expired JWT tokens automatically
- **Priority Inbox** — Weighted scoring algorithm with min-heap for top-N extraction

### Quick Start

```bash
cd notification_app_be
npm install
npm start       # Server on http://localhost:3000
```

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check (no auth) |
| `GET` | `/api/notifications` | All notifications (supports `?type=` and `?limit=`) |
| `GET` | `/api/notifications/unread` | Unread notifications with count |
| `GET` | `/api/notifications/summary` | Counts grouped by type |
| `GET` | `/api/notifications/:id` | Single notification by UUID |
| `POST` | `/api/notifications/mark-read` | Mark notifications as read |

All `/api/*` routes require: `Authorization: Bearer <token>`

### Priority Inbox (Stage 6)

```bash
npm run priority          # Top 10 (default)
node priority_inbox.js 5  # Top 5
```

Scoring: `Score = TypeWeight + RecencyBonus`

| Type | Weight |
|------|--------|
| Placement | 100 |
| Result | 60 |
| Event | 30 |

Recency bonus: 0–50 points (linear decay over 7-day window).

---

## 📄 System Design Document

[`notification_system_design.md`](notification_system_design.md) covers all 6 stages:

| Stage | Topic |
|-------|-------|
| **1** | REST API Design — endpoint contracts, SSE vs WebSocket analysis |
| **2** | Database Schema — PostgreSQL DDL, indexes, scaling to 50K students |
| **3** | Query Optimization — partial indexes, composite keys, cost analysis |
| **4** | Performance — Redis caching, cursor pagination, lazy loading |
| **5** | Bulk Notification Fix — async queues, retry with backoff, dead-letter queue |
| **6** | Priority Inbox — min-heap algorithm, O(M log N) complexity |

---

## 🧪 Testing with Postman

1. Import the endpoints into a Postman collection
2. Set a collection-level variable `token` with your JWT
3. Use **Bearer Token** auth type on all `/api/*` requests

Example request:

```
GET http://localhost:3000/api/notifications?type=Placement&limit=5
Authorization: Bearer {{token}}
```

---

## ⚙️ Environment Variables

Both projects use `.env` files (not committed). Required variables:

```env
BASE_URL=http://4.224.186.213/evaluation-service
BEARER_TOKEN=<your_jwt_token>
AUTH_EMAIL=<your_email>
AUTH_NAME=<your_name>
AUTH_ROLL_NO=<your_roll_no>
AUTH_ACCESS_CODE=<your_access_code>
AUTH_CLIENT_ID=<from_registration>
AUTH_CLIENT_SECRET=<from_registration>
```

---

## 📦 Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **HTTP Client:** Axios
- **Auth:** JWT Bearer Token
- **Config:** dotenv
- **Testing:** Postman
