<div align="center">

# 🎓 AI-Powered Digital Productivity & Safety Monitoring System

**AI Study & Safety Coach**

*Context-aware student focus coaching, real-time parent supervision, and explainable study analytics.*

[![CI](https://img.shields.io/github/actions/workflow/status/shivamrana200526-beep/AI-Powered-Digital-Productivity-Safety-Monitoring/ci.yml?branch=master&label=CI&logo=github)](https://github.com/shivamrana200526-beep/AI-Powered-Digital-Productivity-Safety-Monitoring/actions)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/Electron-31-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?logo=socket.io&logoColor=white)](https://socket.io/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Architecture](#-architecture) • [Quick Start](#-quick-start) • [Testing](#-testing) • [Database Schema](#-database-schema) • [Privacy & Ethics](#-privacy--ethical-monitoring-principles)

</div>

---

A Windows-first desktop and cloud platform that contextually evaluates whether a student's active computer workflow aligns with their assigned study task—while giving connected parents real-time device supervision, safety alerts, and transparent, reconstructable focus reports.

---

## 🏛️ Architecture

```mermaid
flowchart LR
    Student["Student Desktop Client\n(Electron • apps/student-desktop)"] -->|"REST + Socket.IO"| API["Backend API & Realtime Server\n(Express + Socket.IO • services/api)"]
    Parent["Parent Dashboard\n(Web UI • apps/parent-dashboard)"] <-->|"Live Alerts & Heartbeats"| API
    API -->|"Deterministic Engine +\nAI Adapter"| AI["AI Providers\n(Gemini / OpenAI / Mock)"]
    API -->|"Persistence"| DB["PostgreSQL / Embedded PGlite\n(database/migrations)"]
    API -.->|"Security Webhooks"| N8N["n8n Automation\n(Optional)"]
```

### Core Workspaces

| Workspace | Role & Highlights |
| :--- | :--- |
| **`apps/student-desktop`** | Electron client with strict process isolation (`contextIsolation: true`, `nodeIntegration: false`), Win32/PowerShell active-window monitor, aggregate interaction tracker (zero keylogging), 5-second debounced context capture, and non-blocking distraction reminders. |
| **`apps/parent-dashboard`** | Real-time web dashboard over Socket.IO with live device heartbeats, single-use 6-character pairing codes, protection mode toggles, and chronological study timelines. |
| **`apps/landing`** | Static product landing page. |
| **`services/api`** | Express + Socket.IO server with JWT/bcrypt RBAC (`PARENT`, `STUDENT`), deterministic decision engine, provider-agnostic AI adapter (`gemini`, `openai`, `mock`), and dual PostgreSQL / embedded PGlite support. |
| **`packages/*`** | Shared configuration (`@aipd/config`), type definitions (`@aipd/shared-types`), and Zod validation schemas (`@aipd/validation`). |

### Explainable Focus Scoring

Every session score is deterministically computed and reconstructable from the session timeline:

$$\text{focusScore} = \text{clamp}\left(100 - \frac{\text{distractionMin}}{\text{sessionMin}}\times 50 - \frac{\text{idleMin}}{\text{sessionMin}}\times 30 - \text{switchPenalty},\ 0,\ 100\right)$$

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** `18+` (tested on `v24.13.0`)
- **npm** `9+`

### Installation & Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/shivamrana200526-beep/AI-Powered-Digital-Productivity-Safety-Monitoring.git
   cd AI-Powered-Digital-Productivity-Safety-Monitoring
   ```

2. **Install workspace dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   > **Zero-config database:** Leave `DATABASE_URL` empty to automatically run embedded **PGlite** with zero external database setup.

4. **Start the application**
   ```bash
   # Start Backend API & Web Dashboards (port 4000)
   npm run start:api

   # Launch Student Desktop Electron App (in a separate terminal)
   npm run start:student
   ```
   - **API Server:** `http://localhost:4000`
   - **Parent Dashboard:** `http://localhost:4000/parent` (or standalone via `npm run start:parent`)
   - **Student Web View:** `http://localhost:4000/student`

---

## ⚙️ Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `4000` | Backend API & Socket.IO port |
| `NODE_ENV` | `development` | `development` or `production` |
| `DATABASE_URL` | *(empty)* | PostgreSQL connection string; uses embedded PGlite when omitted |
| `SEED_DEMO_DATA` | `true` | Seeds demo parent and student accounts on startup |
| `AI_PROVIDER` | `mock` | AI adapter mode: `mock`, `gemini`, or `openai` |
| `GEMINI_API_KEY` | — | Required when `AI_PROVIDER=gemini` |
| `OPENAI_API_KEY` | — | Required when `AI_PROVIDER=openai` |

---

## 🧪 Testing

The monorepo includes unit and end-to-end integration tests covering authentication, pairing, AI schema validation, the deterministic decision engine, focus scoring, security PINs, and desktop monitoring components.

```bash
# Run all workspace test suites
npm test

# Run backend API tests only
npm test -w @aipd/api

# Run student desktop component tests only
npm test -w @aipd/student-desktop
```

---

## 🗄️ Database Schema

Defined across `database/migrations/` (11 normalized tables):

| Table | Purpose |
| :--- | :--- |
| `users` | Authentication records with `PARENT` / `STUDENT` role constraints |
| `devices` | Student machines, platform, online state, heartbeat, protection mode |
| `parent_student_links` | Authorized parent–student relationships |
| `pairing_codes` | Short-lived, single-use hashed pairing codes (10-minute expiry) |
| `study_sessions` | Assigned study tasks, timestamps, and final focus scores |
| `activity_events` | Foreground window transitions, app names, window titles, idle events |
| `context_captures` | Event-driven screen capture metadata with retention limits |
| `ai_analyses` | Classification (`RELEVANT`, `DISTRACTED`, `POTENTIALLY_HARMFUL`), confidence, risk level |
| `notifications` | Persistent parent and student alerts with severity levels |
| `study_reports` | Final session reports with reconstructable breakdown metrics |
| `audit_logs` | Immutable audit trail for pairing, protection changes, and safety events |

---

## 🔑 Pre-Seeded Demo Accounts

When `SEED_DEMO_DATA=true` is enabled:

| Role | Email | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Parent** | `parent@example.com` | `Password123!` | Full dashboard & pairing access |
| **Student** | `student@example.com` | `Password123!` | Linked device: `Alex-Surface-Laptop` |

---

## 🛡️ Privacy & Ethical Monitoring Principles

1. **Zero Keylogging:** Literal keystrokes are never intercepted, stored, or inspected—only aggregate interaction counts and idle intervals are tracked.
2. **Event-Driven Capture:** Continuous video streaming is prohibited; context captures occur only on foreground window switches with a 5-second cooldown debounce.
3. **Explainable Scoring:** Every focus score deduction is directly traceable to the chronological session timeline.
4. **Transparent Supervision:** Acknowledges OS-level local administrator boundaries on Windows and implements ethical application-level supervision and audit logging instead of intrusive kernel/malware techniques.

---

## 📄 License

Licensed under the [MIT License](LICENSE).
