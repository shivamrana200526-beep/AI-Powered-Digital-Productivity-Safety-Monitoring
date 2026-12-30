# Comprehensive Technical Audit: AI-Powered Digital Productivity & Safety Monitoring System (StudySafe / AIPD)

**Audit Date:** November 29, 2026  
**Audit Type:** Read-Only Source Code & Architecture Audit (for ST1 Academic Report Finalization)  
**Primary Evidence:** Current repository source code (`D:\AIPD`), configuration files, SQL migrations, test suites, and live test execution  
**Comparison Baseline:** Submitted Stage 1 (ST1) Project Proposal (*"AI-Powered Digital Productivity & Safety Monitoring System"*, Chitkara University, August 2026)

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Complete Feature Audit](#2-complete-feature-audit)
3. [Complete Technical Architecture](#3-complete-technical-architecture)
4. [Technology Stack](#4-technology-stack)
5. [AI and Machine Learning Implementation](#5-ai-and-machine-learning-implementation)
6. [Database Design](#6-database-design)
7. [Complete API Documentation](#7-complete-api-documentation)
8. [Important Workflows](#8-important-workflows)
9. [Security, Privacy and Reliability](#9-security-privacy-and-reliability)
10. [Testing and Validation](#10-testing-and-validation)
11. [Changes Compared to ST1 Report](#11-changes-compared-to-st1-report)
12. [Report-Ready Technical Content (Academic Format)](#12-report-ready-technical-content-academic-format)
13. [Final Audit Summary & Checklist](#13-final-audit-summary--checklist)

---

## 1. Project Overview

### 1.1 Project Title and Objective
- **Project Title:** AI-Powered Digital Productivity & Safety Monitoring System (branded in UI as **StudySafe — AI Study & Safety Coach**).
- **Objective:** To design and implement a task-aware, context-aware digital productivity and safety monitoring platform for Windows desktop and web environments. Instead of blocking applications solely by process name or counting raw screen time, the system evaluates foreground application metadata and visual screen captures against a student's active study task using AI analysis, enforces deterministic safety/focus rules, provides non-blocking feedback to the student, and delivers real-time telemetry, alerts, and explainable focus reports to connected parents.

### 1.2 Problem Statement
Students routinely use the same personal computer for academic work (IDEs, documentation, educational videos, digital notes) and entertainment/communication (social media, gaming, streaming). Conventional parental-control and screen-time tools suffer from three gaps:
1. **Lack of Task Context:** Counting time per application cannot distinguish watching an educational coding lecture on YouTube from watching unrelated entertainment.
2. **Over-Restrictive Blocking:** Hard-blocking browsers or platforms disrupts legitimate research.
3. **Opaque Reporting:** Raw app-usage logs fail to tell parents whether study time actually aligned with the intended learning objective.

### 1.3 Proposed & Implemented Solution
The implemented system bridges desktop monitoring, web dashboards, and AI contextual analysis:
- **Student Focus Studio (`apps/student-desktop`):** Runs either as an **Electron desktop application** (with native Windows `user32.dll` foreground-window inspection and `desktopCapturer` screen capture) or as a **web client** served at `/student`. Students sign in, pair their device to a parent account using a 6-character code, select or propose study tasks, and run timed study sessions.
- **Parent Supervision Dashboard (`apps/parent-dashboard`):** A web dashboard served at `/parent` (and port `3000` in standalone dev mode) offering real-time Socket.IO monitoring, live hero screenshot previews, a chronological activity feed, task assignment/approval, device pairing and protection toggles, a 4–6 digit **Parent Security PIN & Anti-Tamper Shield**, and explainable post-session reports.
- **Backend API & Engines (`services/api`):** An Express + Socket.IO server backed by PostgreSQL / embedded PGlite (`@electric-sql/pglite`), containing a provider-agnostic AI Adapter (`ollama`, `gemini`, `openai`, `mock`), a deterministic Decision Engine, an explainable Productivity Engine, and an optional n8n anti-tamper webhook orchestrator.

### 1.4 Target Users
1. **Students (Primary Monitored Users / Learners):** Need structured study sessions, task management, non-intrusive distraction nudges, and transparent feedback on focus scores.
2. **Parents / Guardians (Supervisors):** Need visibility into device online status, real-time study alignment, safety alerts for harmful/explicit activity, tamper-resistant control locks, and post-session productivity reports.

### 1.5 Current Development Status
The project has progressed beyond an initial proposal into a **working full-stack prototype** deployed as a Node.js workspaces monorepo (`@aipd/api`, `@aipd/student-desktop`, `@aipd/parent-dashboard`, `@aipd/config`, `@aipd/shared-types`, `@aipd/validation`), with 12 database tables across 2 SQL migrations, 55 passing automated unit/integration tests, Windows one-command startup (`scripts/start-all.js`), and Vercel serverless deployment configuration (`vercel.json`).

---

## 2. Complete Feature Audit

| Domain | Feature | Status | How It Works Internally | Frontend Components | Backend Routes & Services | Database Tables |
|---|---|---|---|---|---|---|
| **Auth & RBAC** | User Registration & Login | **Fully Implemented** | Passwords hashed with `bcryptjs` (salt 10); stateless JWT signed (`7d` default expiry); login accepts email, name, or demo aliases (`parent`, `student`, `sarah`, `alex`). | `apps/parent-dashboard/app.js`, `apps/student-desktop/src/app.js` | `services/api/src/auth/authRoutes.js`, `authService.js`, `authMiddleware.js` | `users` |
| **Auth & Security** | Parent Security PIN & Anti-Tamper Shield | **Fully Implemented** | 4–6 digit PIN hashed via `bcryptjs`. 5 failed attempts trigger a 15-min lockout (`423 Locked`), in-app critical notification, and n8n webhook (`TAMPER_LOCKOUT_TRIGGERED`). Auto-locks UI after 5 min. | `apps/parent-dashboard/index.html`, `app.js` (`#parent-security-modal`, `#tamper-guard-pill`) | `authRoutes.js` (`/pin/status`, `/pin/verify`, `/pin/set`), `pinService.js` | `users`, `notifications`, `audit_logs` |
| **Device Pairing** | 6-Char Single-Use Pairing Code | **Fully Implemented** | `crypto.randomBytes` generates 6-char code (omits `0/O/1/I`); stored as SHA-256 hash with 10-min expiry; redemption creates `parent_student_links` + `devices` row + `DEVICE_PAIRED` audit log + Socket.IO `device:paired`. | `apps/parent-dashboard/app.js` (`generatePairingCode`), `apps/student-desktop/src/app.js` (`#pairing-form`, `quickPairWithDemoParent`) | `pairingRoutes.js` (`/code`, `/redeem`), `pairingService.js` | `pairing_codes`, `parent_student_links`, `devices`, `audit_logs` |
| **Device Management** | Heartbeat, Online/Offline Sweep & Protection Toggle | **Fully Implemented** | Student sends `POST /api/devices/:id/heartbeat` every 30s (Electron `main.js` & Web `startWebHeartbeat`). Server sweeps devices with no heartbeat >90s to `OFFLINE` every 30s. Parent toggles `protection_enabled` (PIN-gated in UI). | `apps/parent-dashboard/app.js` (`renderDevices`, `updateProtection`), `apps/student-desktop/src/app.js` | `deviceRoutes.js`, `deviceService.js` (`sweepOfflineDevices`, `updateDeviceProtection`) | `devices`, `parent_student_links`, `audit_logs` |
| **Desktop Monitoring** | Windows Active Window & Process Monitor | **Implemented (Windows) / Mock Fallback (non-Windows)** | Polls every 2000ms via PowerShell + inline C# `user32.dll` (`GetForegroundWindow`, `GetWindowText`, `GetWindowThreadProcessId`) to emit `window-changed` events. Falls back to mock VS Code window on non-Windows. | N/A (Electron Main Process) | `apps/student-desktop/electron/active-window-monitor.js`, `main.js` | `activity_events` (via API) |
| **Activity Tracking** | Privacy-Preserving Input & Idle Tracker | **Implemented (Aggregate Only)** | Tracks aggregate interaction timestamps (`recordInteraction()`), never raw key codes. Checks every 5s; emits `IDLE_START` after `idleThresholdSeconds` (300s default) and `IDLE_END` on next input. | `apps/student-desktop/src/app.js` (click listener), `preload.js` | `apps/student-desktop/electron/input-tracker.js`, `activityRoutes.js`, `activityService.js` | `activity_events` |
| **Screenshot Capture** | Event-Driven, Instant Switch & 2-Min Periodic Captures | **Fully Implemented (Electron & Web)** | **Electron:** `desktopCapturer.getSources` (1280×720) on baseline, window switch, 2-min interval (`120000ms`), and on-demand (`parent:request_screenshot`). **Web:** `getDisplayMedia` frame grab or fallback HTML5 Canvas workspace snapshot on baseline, 2-min interval, `visibilitychange`, `window.blur`/`focus`. | `apps/student-desktop/src/app.js` (`captureLiveScreen`, `startWebMonitoring`), `apps/parent-dashboard/app.js` (Hero view, Captures gallery, Lightbox) | `apps/student-desktop/electron/context-capture.js`, `main.js`; `activityService.js`, `sessionRoutes.js` (`/:id/captures`) | `context_captures`, `activity_events` |
| **AI Analysis** | Multimodal Context Classification | **Implemented (External APIs + Local Rule-Based Fallback)** | Supports `ollama` (`llama3.2:latest`), `gemini` (`gemini-1.5-flash` multimodal inlineData), `openai` (`gpt-4o-mini` image_url), and deterministic `mock` keyword/rule engine. Validated with Zod + 1× retry. **Note:** No custom ML model is trained. | Displays classification pills & reasons in `apps/parent-dashboard/app.js` | `services/api/src/ai/aiAdapter.js`, `aiRoutes.js` (`/api/ai/analyze`), `activityService.js` | `ai_analyses` |
| **Decision Engine** | Deterministic Policy & Cooldown Deduplication | **Fully Implemented** | Evaluates `sessionActive`, `aiResult`, `parentProtectionEnabled`, confidence thresholds (`0.70` distraction, `0.80` safety), and 60s in-memory cooldown cache to output `CONTINUE`, `WARN_STUDENT`, `ALERT_PARENT`, `RECORD_ONLY`, `UNCERTAIN`, or `AI_ERROR`. | Distraction toast in Student UI; Safety alert toast/banner in Parent UI | `services/api/src/decision/decisionEngine.js`, `activityService.js` | `notifications`, `audit_logs` |
| **Productivity Engine** | Explainable Focus Score & Timeline | **Fully Implemented** | Computes `100 - distractionDeduction - idleDeduction - excessiveSwitchPenalty`, clamped `[0, 100]`, plus chronological timeline, distraction/safety explanations, and rule-based text recommendations. | `apps/student-desktop/src/app.js` (`renderReport`), `apps/parent-dashboard/app.js` (`renderReportDetail`) | `services/api/src/productivity/productivityEngine.js`, `sessionService.js` | `study_sessions`, `study_reports` |
| **Task Workflow** | Parent Task Assignment & Student Task Proposal | **Fully Implemented (Added post-ST1)** | Parents assign `APPROVED` tasks directly to linked student (`task:assigned` socket event); students propose `PENDING` tasks (`task:proposed` socket + notification); parents approve via `PATCH /api/tasks/:id/status`. | `apps/parent-dashboard/app.js` (`#assign-task-modal`), `apps/student-desktop/src/app.js` (`#propose-task-modal`) | `services/api/src/tasks/taskRoutes.js`, `taskService.js` | `tasks`, `notifications` |
| **Study Sessions** | Session Lifecycle & Live Parent Supervision | **Fully Implemented** | Start/end sessions, list history, retrieve active session for parent with latest screenshot & 25 recent events, retrieve session captures. | `apps/student-desktop/src/app.js`, `apps/parent-dashboard/app.js` (`#live-task-hero`) | `sessionRoutes.js`, `sessionService.js` | `study_sessions`, `study_reports`, `context_captures` |
| **Notifications & Alerts** | Persistent Alerts & Real-Time WebSockets | **Fully Implemented** | Persists alerts in DB, emits `notification:new` & `parent:safety_alert` over Socket.IO, supports marking as read (`POST /api/notifications/:id/read`), triggers browser `Notification` API and Web Audio chime in parent UI. | `apps/parent-dashboard/app.js` (`renderAlerts`, `showSecurityToast`) | `notificationRoutes.js`, `notificationService.js`, `websocket/index.js` | `notifications` |
| **Automation & Webhooks** | n8n Security Workflow & Anti-Tamper Webhook | **Implemented (Local / Self-Hosted Optional)** | `webhookService.js` logs to `audit_logs` and POSTs to `N8N_SECURITY_WEBHOOK_URL` (3.5s timeout). On local startup, `n8nService.js` / `n8nActivator.js` can auto-launch n8n on port 5678 and import/activate `docs/n8n/aipd-parent-shield-workflow.json`. | N/A (Backend automation) | `webhookService.js`, `n8nService.js`, `n8nActivator.js`, `scripts/start-all.js` | `audit_logs` |
| **Demo & Deployment** | 1-Click Demo Mode & Vercel Serverless Support | **Fully Implemented (Added post-ST1)** | Landing page (`/`) + `/parent?demo=1` + `/student?demo=1` log into seeded accounts (`Sarah Jenkins`, `Alex Jenkins`). Student web client auto-selects seeded device. `server.js` runs lazy `ensureDbReady()` for Vercel (`vercel.json`). | `apps/landing/index.html`, `apps/parent-dashboard/app.js`, `apps/student-desktop/src/app.js` | `authService.js`, `server.js`, `database/seed/seed.sql`, `vercel.json` | All seeded tables |

> **Important Note on Partially Implemented / Platform-Specific Behaviors:**
> - **Offline Queue (`apps/student-desktop/electron/main.js`):** Implemented in the Electron main process (`offlineQueue` flushed via `POST /api/activity/events/batch`), **not** implemented in the web browser fallback (`apps/student-desktop/src/app.js`).
> - **Service Watchdog (`apps/student-desktop/electron/service-adapter.js`):** Implemented as a standalone class with unit tests (`desktop-components.test.js`), instantiated in `electron/main.js` (`const serviceAdapter = new ServiceAdapter()`), but `startWatchdog()` is not actively hooked into an external Windows service binary or IPC handler in `main.js`.
> - **Social Login Buttons:** In both `apps/parent-dashboard/app.js` and `apps/student-desktop/src/app.js`, clicking Google/Microsoft social buttons calls `handleSocialLogin()`, which routes to the demo account login (`loginAsDemoParent` / `loginAsDemoStudent`) rather than real OAuth.

---

## 3. Complete Technical Architecture

### 3.1 Architectural Layers
1. **Presentation Layer (Static HTML/CSS/Vanilla JS):**
   - **Landing Portal (`apps/landing`):** Served at `/` by Express; provides role selection (Parent vs. Child) and 1-click demo links.
   - **Parent Dashboard (`apps/parent-dashboard`):** Served at `/parent` (or standalone `server.js` on port `3000`); uses dynamic `HOST_ORIGIN`, REST `fetch`, Socket.IO client (`4.7.5`), Web Audio chime, and browser Notifications.
   - **Student Focus Studio (`apps/student-desktop/src`):** Served both inside Electron (`mainWindow.loadFile`) and over HTTP at `/student`. Uses `window.electronAPI` IPC bridge when running in Electron, falling back seamlessly to REST + Web APIs (`getDisplayMedia`, Canvas, `visibilitychange`, `blur`/`focus`) in a standard browser.
2. **Desktop Agent Layer (`apps/student-desktop/electron`):**
   - Hardened Electron `BrowserWindow` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) with `preload.js` allowlisting IPC methods.
   - Sub-engines: `ActiveWindowMonitor` (Win32 `user32.dll` via PowerShell), `InputTracker` (aggregate idle detection), `ContextCapture` (`desktopCapturer` 1280×720), and `ServiceAdapter`.
3. **API & Real-Time Application Layer (`services/api/src`):**
   - Express HTTP server (`cors`, `express.json({ limit: '15mb' })`) + `http.Server` + Socket.IO server.
   - JWT authentication middleware (`authMiddleware.js`) and Zod validation (`@aipd/validation`).
   - Background device offline sweeper (`setInterval` every 30s) and lazy serverless DB initializer (`ensureDbReady()`).
4. **Intelligence & Policy Layer (`services/api/src/ai`, `decision`, `productivity`):**
   - Provider-agnostic AI Adapter (`ollama`, `gemini`, `openai`, `mock`) → Deterministic Decision Engine → Productivity Engine.
5. **Data Persistence Layer (`services/api/src/db`, `database/`):**
   - Dual-mode SQL adapter: connects to PostgreSQL via `pg.Pool` when `DATABASE_URL` is configured, or automatically provisions embedded **PGlite** (`@electric-sql/pglite`) on disk (`./.pglite-data` / `/tmp/.pglite-data`) or in-memory during tests.
6. **External Automation Layer (`services/api/src/n8n`, `notifications/webhookService.js`):**
   - Dispatches `POST` security webhooks to n8n (`http://localhost:5678/webhook/aipd-security-alert`) for `EXPLICIT_SAFETY_ALERT`, `PROTECTION_MODE_CHANGED`, `PARENT_PIN_VERIFIED`, `PARENT_PIN_UPDATED`, `TAMPER_SUSPECTED`, and `TAMPER_LOCKOUT_TRIGGERED`.

### 3.2 Text-Based System Architecture & Data Flow Diagram

```text
+-----------------------------------------------------------------------+
|                       STUDENT WORKSTATION                             |
|  +-----------------------------+    +------------------------------+  |
|  | Electron Main Process       |    | Student UI (Renderer / Web)  |  |
|  | - ActiveWindowMonitor (2s)  |<-->| - Auth & Device Pairing      |  |
|  |   (PowerShell + user32.dll) |IPC | - Task Select / Propose      |  |
|  | - InputTracker (5s idle chk)|    | - Web fallback: visibility,  |  |
|  | - ContextCapture (1280x720) |    |   blur/focus, Canvas/Display |  |
|  | - Offline Queue & Heartbeat |    | - Distraction Toast Alerts   |  |
|  +--------------+--------------+    +---------------+--------------+  |
+-----------------|-----------------------------------|-----------------+
                  | HTTPS REST (JSON + Base64 SS)     | Socket.IO
                  v                                   v
+-----------------------------------------------------------------------+
|                 BACKEND API SERVER (Express + Socket.IO :4000)        |
|                                                                       |
|  [Auth & PIN Shield]   [Pairing & Devices]   [Sessions & Tasks]       |
|          |                     |                     |                |
|          v                     v                     v                |
|  +-----------------------------------------------------------------+  |
|  | Activity Ingestion Pipeline (activityService.js)                |  |
|  |  1. Save event -> activity_events                               |  |
|  |  2. Save screenshot -> context_captures + emit session:capture  |  |
|  |  3. AI Adapter (Ollama / Gemini / OpenAI / Mock) -> Zod Check   |  |
|  |  4. Decision Engine (Thresholds + 60s Cooldown Deduplication)   |  |
|  |  5. Emit WARN_STUDENT | ALERT_PARENT | parent:activity_update  |  |
|  +---------------------------------+-------------------------------+  |
|                                    |                                  |
|  [Productivity Engine]             |         [30s Offline Sweeper]    |
|  (Focus Score + Timeline)          |                                  |
+------------------------------------+----------------------------------+
         |                           |                       |
         v                           v                       v
+--------------------+    +--------------------+    +-------------------+
| Database           |    | n8n Automation     |    | Parent Dashboard  |
| PostgreSQL /       |    | (:5678 Webhook)    |    | (/parent Web UI)  |
| Embedded PGlite    |    | Anti-Tamper Shield |    | - Live Hero & SS  |
| (12 SQL Tables)    |    | Workflow           |    | - Live Feed       |
+--------------------+    +--------------------+    | - Security PIN    |
                                                    | - Study Reports   |
                                                    +-------------------+
```

---

## 4. Technology Stack

All versions below are verified directly from `package.json` files and source configurations (not guessed):

| Category | Technology | Verified Version / Spec | Where Used | Purpose |
|---|---|---|---|---|
| **Runtime** | Node.js | `v24.13.0` (observed in workspace; ESM `"type": "module"`) | Root, Backend API, Desktop Main, Scripts | JavaScript runtime for server, tooling, and Electron main process |
| **Backend Framework** | Express | `^4.21.0` (`services/api/package.json`) | `services/api/src/server.js` | REST API routing, static file serving (`/`, `/parent`, `/student`, `/assets`), error middleware |
| **Real-Time Engine** | Socket.IO & `socket.io-client` | `^4.7.5` (`services/api`, `apps/parent-dashboard`, `apps/student-desktop`) | `services/api/src/websocket/index.js`, frontends | Bi-directional real-time events (`session:capture_taken`, `parent:activity_update`, `parent:safety_alert`, `task:*`, `device:*`) |
| **Desktop Framework** | Electron | `^31.3.1` (`apps/student-desktop/package.json`) | `apps/student-desktop/electron/*` | Cross-platform desktop shell, `BrowserWindow`, `desktopCapturer`, `ipcMain`/`contextBridge` |
| **OS Native Bridge** | PowerShell + C# `user32.dll` P/Invoke | Windows native (`Add-Type`) | `apps/student-desktop/electron/active-window-monitor.js` | Reads `GetForegroundWindow`, `GetWindowText`, and `GetWindowThreadProcessId` |
| **Database (Embedded)** | PGlite (`@electric-sql/pglite`) | `^0.2.14` (`services/api/package.json`) | `services/api/src/db/index.js` | Zero-dependency PostgreSQL-compatible embedded DB (in-memory for tests, file-backed in dev/Vercel `/tmp`) |
| **Database (External)** | PostgreSQL (`pg`) | `^8.13.0` (`services/api/package.json`) | `services/api/src/db/index.js` | Production connection pooling when `DATABASE_URL` is provided |
| **Validation** | Zod | `^3.23.8` (`packages/validation`, `services/api`) | `packages/validation/index.js`, `aiAdapter.js` | Strict schema validation for HTTP payloads and AI JSON responses |
| **Authentication** | `jsonwebtoken` & `bcryptjs` | `^9.0.2` / `^2.4.3` (`services/api/package.json`) | `authService.js`, `pinService.js` | JWT signing/verification and bcrypt password/PIN hashing |
| **Utilities** | `cors`, `dotenv`, `uuid` | `^2.8.5`, `^16.4.5`, `^10.0.0` | `services/api` | CORS headers, `.env` loading, UUID v4 entity primary keys |
| **Frontend Stack** | HTML5, CSS3, Vanilla JS, Canvas API, `getDisplayMedia` | Native Browser APIs | `apps/landing`, `apps/parent-dashboard`, `apps/student-desktop/src` | Zero-bundler modular UIs, lightbox modal, Web Audio alerts, fallback workspace capture |
| **AI Providers** | Ollama (`llama3.2:latest`), Google Gemini (`gemini-1.5-flash`), OpenAI (`gpt-4o-mini`), Built-in Mock | Configured in `packages/config/index.js` | `services/api/src/ai/aiAdapter.js` | Contextual activity classification via `fetch()` HTTP APIs |
| **Automation** | n8n (`aipd-parent-shield-workflow.json`) | Local self-hosted (`http://localhost:5678`) | `services/api/src/n8n/*`, `docs/n8n/*` | Automated anti-tamper & safety webhook workflow orchestration |
| **Hosting / Deploy** | Vercel (`@vercel/node`) | `vercel.json` (version 2) | Root `vercel.json`, `services/api/src/server.js` | Serverless deployment of Express API and static frontends |
| **Testing** | Node.js Built-in Test Runner (`node --test`) | Built-in (`node:test`, `node:assert`) | `services/api/tests/*.test.js`, `apps/student-desktop/tests/*.test.js` | Unit and end-to-end integration tests |

---

## 5. AI and Machine Learning Implementation

### 5.1 Supported Providers & Models (`packages/config/index.js`, `services/api/src/ai/aiAdapter.js`)
The system uses a **provider-agnostic AI Adapter** selected via `AI_PROVIDER` (automatically forced to `'mock'` when `NODE_ENV === 'test'`; defaults to `'ollama'` otherwise):
1. **Ollama (Local LLM):** Calls `${ollamaBaseUrl}/api/chat` (default `http://localhost:11434`, model `llama3.2:latest`, 25s `AbortController` timeout, `format: 'json'`, `temperature: 0.1`). *Note: `callOllama()` sends text context only (`task`, `appName`, `processName`, `windowTitle`, `idleSeconds`, `recentActivity`) — it does not attach `visualContext` image bytes.*
2. **Google Gemini (Multimodal):** Calls `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent` (default `gemini-1.5-flash`, `responseMimeType: 'application/json'`, `temperature: 0.1`). When `visualContext` starts with `data:image`, it splits the base64 payload and attaches it as `inlineData`.
3. **OpenAI (Multimodal):** Calls `${openaiBaseUrl}/chat/completions` (default `gpt-4o-mini`, `response_format: { type: 'json_object' }`, `temperature: 0.1`). When `visualContext` is present, it sends a multimodal content array (`text` + `image_url`).
4. **Deterministic Mock / Rule-Based Analyzer (`mockAiAnalyze`):** Used in tests, offline mode, Vercel default (`AI_PROVIDER=mock`), or as a fallback when Ollama fails.

### 5.2 Custom ML vs. External Pretrained APIs vs. Rule-Based Logic
- **No custom-trained ML/deep-learning model** exists in the repository. There are no training pipelines, Python ML scripts, model weight files, or dataset-splitting code in the codebase.
- **External Pretrained Models:** Vision-language and LLM inference is delegated to external/local APIs (Gemini 1.5 Flash, OpenAI GPT-4o-mini, Ollama Llama 3.2).
- **Rule-Based Logic:** `mockAiAnalyze()` uses keyword matching against harmful keywords (e.g., `self-harm`, `explicit`, `gambling`), task keyword overlap + coding tool matching (`vs code`, `pycharm`, `powershell`, etc.), and distraction app matching (`netflix`, `tiktok`, `discord`, `steam`, `youtube` without task keyword overlap), returning structured confidence scores (`0.98`, `0.92`, `0.88`, or default `0.72`).

### 5.3 Prompt Structure, Validation & Error Handling
- **Input Passed to AI:** Assigned `task`, `appName`, `processName`, `windowTitle`, `idleSeconds`, up to 3 `recentActivity` strings, and `visualContext` (for Gemini/OpenAI).
- **Schema Validation:** Every response is parsed with `aiResponseSchema` (Zod):
  - `category`: `'RELEVANT' | 'DISTRACTED' | 'POTENTIALLY_HARMFUL'`
  - `confidence`: `0.0–1.0`
  - `reason`: string (`1–500` chars)
  - `taskRelevance`: `0.0–1.0`
  - `riskLevel`: `'NONE' | 'LOW' | 'MEDIUM' | 'HIGH'`
  - `suggestedStudentMessage`: optional string
  - `requiresParentAlert`: boolean
- **Retries & Fallbacks:**
  - `analyzeContext()` performs up to **2 attempts** (initial + 1 retry) if JSON parsing or Zod validation fails.
  - If Ollama fails (e.g., service not running or 25s timeout), `analyzeContext()` catches the error and falls back to `mockAiAnalyze(context)`.
  - If Gemini/OpenAI fails (including HTTP 429 quota/rate limits or invalid JSON after retry), `analyzeContext()` returns `{ success: false, category: 'UNCERTAIN', confidence: 0.0, ... }`. There is **no dedicated HTTP 429 backoff/retry**, only the generic 1× retry loop.

### 5.4 Deterministic Decision Engine (`services/api/src/decision/decisionEngine.js`)
Evaluates AI output independently from the LLM:
1. **Inactive Session (`!sessionActive`):** Returns `RECORD_ONLY` (`UNCERTAIN`).
2. **AI Error (`!aiResult || aiResult.success === false`):** Returns `AI_ERROR` without warning/alerting.
3. **Relevant (`RELEVANT`):** Returns `CONTINUE`.
4. **Potentially Harmful (`POTENTIALLY_HARMFUL` && `confidence >= 0.80`):** Checks 60s cooldown cache (`harmful:${sessionId}:${appName}`). If `parentProtectionEnabled` and not deduplicated → `ALERT_PARENT`; otherwise `RECORD_ONLY`.
5. **Distracted (`DISTRACTED` && `confidence >= 0.70`):** Checks 60s cooldown cache (`distracted:${sessionId}:${appName}`). If not deduplicated → `WARN_STUDENT`; otherwise `RECORD_ONLY`.
6. **Fallback:** Confidence below threshold returns `UNCERTAIN`.

### 5.5 Focus Score Calculation (`services/api/src/productivity/productivityEngine.js`)
Implemented in `calculateFocusScore()`:
$$\text{focusScore} = \text{clamp}\Big(100 - \text{distractionDeduction} - \text{idleDeduction} - \text{excessiveSwitchPenalty},\; 0,\; 100\Big)$$
Where:
- `safeSessionMinutes = Math.max(sessionMinutes, 1)`
- `distractionDeduction = min(distractionMinutes / safeSessionMinutes, 1) * 50`
- `idleDeduction = min(idleMinutes / safeSessionMinutes, 1) * 30`
- `expectedMaxSwitches = Math.max(10, Math.ceil((safeSessionMinutes / 10) * 8))`
- `excessiveSwitchPenalty = switchCount > expectedMaxSwitches ? Math.min((switchCount - expectedMaxSwitches) * 1.5, 20) : 0`
- Rounded to 1 decimal place; `productiveMinutes = Math.max(0, safeSessionMinutes - distractionMinutes - idleMinutes)`.

---

## 6. Database Design

### 6.1 Database Technology
- **Dialect:** PostgreSQL 13+ SQL (`database/migrations/001_initial_schema.sql`, `002_parent_security_pin.sql`).
- **Dual Runtime (`services/api/src/db/index.js`):**
  - If `DATABASE_URL` is set and reachable, uses `pg.Pool`.
  - Otherwise, initializes embedded **PGlite** (`@electric-sql/pglite`), using in-memory storage during tests and persistent file storage (`PGLITE_DATA_DIR`, `./.pglite-data` locally or `/tmp/.pglite-data` on Vercel).

### 6.2 Schema Summary (12 Verified Tables)

| Table Name | Purpose | Primary Key | Key Columns & Types | Foreign Keys & Constraints |
|---|---|---|---|---|
| `users` | Parent & Student accounts + Security PIN state | `id` (`UUID`) | `role` (`VARCHAR(20)` CHECK `PARENT`/`STUDENT`), `name`, `email` (`UNIQUE`), `password_hash`, `security_pin_hash` *(mig 002)*, `pin_failed_attempts` (`INTEGER` default 0), `pin_locked_until` (`TIMESTAMPTZ`) | Indexes: `idx_users_email`, `idx_users_role` |
| `devices` | Enrolled student devices & protection policy | `id` (`UUID`) | `device_name`, `platform` (default `'Windows'`), `status` (`ONLINE`/`OFFLINE`), `last_heartbeat`, `protection_enabled` (`BOOLEAN` default `FALSE`) | FK `student_id -> users(id) ON DELETE CASCADE`; Indexes: `idx_devices_student`, `idx_devices_status` |
| `parent_student_links` | Active/revoked parent-child associations | `id` (`UUID`) | `status` (`ACTIVE`/`REVOKED`), `created_at` | FK `parent_id -> users(id)`, `student_id -> users(id)` (`CASCADE`); `UNIQUE(parent_id, student_id)` |
| `pairing_codes` | Short-lived, single-use pairing code hashes | `id` (`UUID`) | `code_hash` (`VARCHAR(255)`), `expires_at`, `used_at` | FK `parent_id -> users(id) ON DELETE CASCADE`; Indexes on `parent_id`, `expires_at` |
| `study_sessions` | Study session lifecycle & computed focus score | `id` (`UUID`) | `task_text` (`TEXT`), `started_at`, `ended_at`, `status` (`PENDING`/`ACTIVE`/`PAUSED`/`COMPLETED`/`CANCELLED`), `focus_score` (`NUMERIC(5,2)`) | FK `student_id -> users(id)`, `device_id -> devices(id)` (`CASCADE`) |
| `activity_events` | Telemetry events (window changes, idle, snapshots) | `id` (`UUID`) | `event_type`, `timestamp`, `app_name`, `process_name`, `window_title`, `idle_seconds` (`INTEGER`), `metadata_json` (`JSONB`) | FK `session_id -> study_sessions(id) ON DELETE CASCADE` |
| `context_captures` | Base64 screen snapshots with retention timestamp | `id` (`UUID`) | `storage_ref` (`TEXT`), `captured_at`, `retention_expires_at` | FK `session_id -> study_sessions(id) ON DELETE CASCADE`, `activity_event_id -> activity_events(id) ON DELETE SET NULL` |
| `ai_analyses` | AI classification outputs & latency metrics | `id` (`UUID`) | `category` (`RELEVANT`/`DISTRACTED`/`POTENTIALLY_HARMFUL`/`UNCERTAIN`/`AI_ERROR`), `confidence` (`NUMERIC(4,3)`), `task_relevance`, `risk_level`, `reason`, `model_name`, `latency_ms`, `raw_response_json` (`JSONB`) | FK `activity_event_id -> activity_events(id) ON DELETE CASCADE` |
| `notifications` | In-app safety alerts & task notifications | `id` (`UUID`) | `type`, `title`, `body`, `severity` (`INFO`/`WARNING`/`CRITICAL`), `read_at` | FK `recipient_user_id -> users(id) ON DELETE CASCADE`, `related_event_id -> activity_events(id) ON DELETE SET NULL` |
| `study_reports` | Final session breakdown & explainable summary | `id` (`UUID`) | `focus_score`, `productive_minutes`, `distraction_minutes`, `idle_minutes`, `summary_json` (`JSONB`) | `session_id` (`UNIQUE` FK `study_sessions(id)`), `student_id` (FK `users`), `parent_id` (FK `users`) |
| `audit_logs` | Immutable security & pairing audit trail | `id` (`UUID`) | `action`, `entity_type`, `entity_id`, `timestamp`, `metadata_json` (`JSONB`) | FK `actor_user_id -> users(id) ON DELETE SET NULL` |
| `tasks` | Parent-assigned and student-proposed study tasks *(Added post-ST1)* | `id` (`UUID`) | `created_by_role` (`PARENT`/`STUDENT`), `title`, `description`, `subject`, `status` (`PENDING`/`APPROVED`/`IN_PROGRESS`/`COMPLETED`) | FK `student_id -> users(id)`, `parent_id -> users(id)` (`CASCADE`) |

### 6.3 Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ DEVICES : "owns (student)"
    USERS ||--o{ PARENT_STUDENT_LINKS : "links parent/student"
    USERS ||--o{ PAIRING_CODES : "generates (parent)"
    USERS ||--o{ STUDY_SESSIONS : "starts (student)"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ AUDIT_LOGS : "triggers"
    USERS ||--o{ TASKS : "assigns/proposes"
    DEVICES ||--o{ STUDY_SESSIONS : "hosts"
    STUDY_SESSIONS ||--o{ ACTIVITY_EVENTS : "records"
    STUDY_SESSIONS ||--o{ CONTEXT_CAPTURES : "stores"
    STUDY_SESSIONS ||--|| STUDY_REPORTS : "summarizes"
    ACTIVITY_EVENTS ||--o| AI_ANALYSES : "analyzed by"
    ACTIVITY_EVENTS ||--o{ CONTEXT_CAPTURES : "triggers"
    ACTIVITY_EVENTS ||--o{ NOTIFICATIONS : "relates to"
```

---

## 7. Complete API Documentation

All endpoints are mounted under `services/api/src/server.js`. Protected routes require `Authorization: Bearer <JWT>`.

### System Health
| Method | Path | Auth | Purpose | Response / Errors | Controller/Service |
|---|---|---|---|---|---|
| `GET` | `/health` & `/api/health` | Public | Server liveness check | `200 { status, service, timestamp }` | `server.js` |

### Authentication & Parent Security PIN (`/api/auth`)
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ email, password (min 6), name (min 2), role }` | `201 { user, token }` / `400` Zod, `409` duplicate | `authRoutes.js` / `authService.js` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200 { user, token }` / `400` Zod, `401` invalid | `authRoutes.js` / `authService.js` |
| `GET` | `/api/auth/me` | Authenticated | — | `200 { user }` / `401` | `authRoutes.js` |
| `GET` | `/api/auth/pin/status` | `PARENT` | — | `200 { hasPin, isLocked, lockedUntil, remainingLockSeconds, failedAttempts, maxAttempts, autoLockMinutes }` | `pinService.js` |
| `POST` | `/api/auth/pin/verify` | `PARENT` | `{ pin (4-6 digits) }` | `200 { success, verified, pinToken, expiresInMinutes }` / `401` wrong PIN, `423` locked | `pinService.js` |
| `POST` | `/api/auth/pin/set` | `PARENT` | `{ pin (4-6 digits), currentPin? }` | `200 { success, message }` / `400`, `401` wrong current PIN | `pinService.js` |

### Pairing (`/api/pairing`)
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `POST` | `/api/pairing/code` | `PARENT` | — | `201 { code, expiresAt, expiresInMinutes }` | `pairingRoutes.js` / `pairingService.js` |
| `POST` | `/api/pairing/redeem` | `STUDENT` | `{ code, deviceName, platform? }` | `200 { success, deviceId, parentId, deviceName, platform, message }` / `400` invalid/expired/used | `pairingRoutes.js` / `pairingService.js` |

### Devices (`/api/devices`)
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `GET` | `/api/devices` | Authenticated | — | `200 { devices }` (linked children's devices for parent, own for student) | `deviceRoutes.js` / `deviceService.js` |
| `GET` | `/api/devices/parent-link-status` | Authenticated | — | `200 { isLinked: boolean }` | `deviceRoutes.js` |
| `GET` | `/api/devices/:id/status` | Authenticated | — | `200 { ...device, isOnline, calculatedStatus }` / `404` | `deviceRoutes.js` / `deviceService.js` |
| `POST` | `/api/devices/:id/heartbeat` | `STUDENT` | — | `200 { success, lastHeartbeat, status: 'ONLINE' }` / `404` | `deviceRoutes.js` / `deviceService.js` |
| `PATCH` | `/api/devices/:id/protection` | `PARENT` | `{ protectionEnabled, pin? }` | `200 { success, deviceId, protectionEnabled }` / `400`, `401`, `403`, `423` | `deviceRoutes.js` / `deviceService.js` |

### Study Sessions (`/api/sessions`)
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `GET` | `/api/sessions` | Authenticated | — | `200 { sessions }` (up to 50 recent) | `sessionRoutes.js` / `sessionService.js` |
| `POST` | `/api/sessions` | `STUDENT` | `{ deviceId (UUID), taskText (min 3 chars) }` | `201 { id, studentId, deviceId, taskText, startedAt, status, ... }` / `400`, `404` | `sessionRoutes.js` / `sessionService.js` |
| `GET` | `/api/sessions/active-for-parent` & `/active` | `PARENT` | — | `200 { activeSession }` (includes `latestActivity`, `recentEvents`, `latestScreenshot`, `captureCount`) | `sessionRoutes.js` / `sessionService.js` |
| `GET` | `/api/sessions/:id/captures` | Authenticated | — | `200 { captures }` / `404` | `sessionRoutes.js` / `sessionService.js` |
| `GET` | `/api/sessions/:id` | Authenticated | — | `200 { ...session, summary }` / `404` | `sessionRoutes.js` / `sessionService.js` |
| `POST` | `/api/sessions/:id/end` | `STUDENT` | — | `200 { reportId, sessionId, taskText, startedAt, endedAt, focusScore, summary }` / `404` | `sessionRoutes.js` / `sessionService.js` |

### Tasks (`/api/tasks`)
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `GET` | `/api/tasks` | Authenticated | — | `200 { tasks }` | `taskRoutes.js` / `taskService.js` |
| `POST` | `/api/tasks` | Authenticated | `{ title, description?, subject?, studentId? }` | `201 { task }` (`APPROVED` if Parent, `PENDING` if Student) / `400`, `403` | `taskRoutes.js` / `taskService.js` |
| `PATCH` | `/api/tasks/:id/status` | Authenticated | `{ status }` | `200 { task }` / `400`, `404` | `taskRoutes.js` / `taskService.js` |

### Activity, AI, Reports & Notifications
| Method | Path | Auth / Role | Request Body | Response / Errors | Service |
|---|---|---|---|---|---|
| `POST` | `/api/activity/events` | `STUDENT` | `activityEventSchema` (`sessionId`, `eventType`, `timestamp`, `appName`, `processName`, `windowTitle`, `idleSeconds`, `metadata`, `visualContext`) | `201 { eventId, sessionId, eventType, timestamp, aiResult, decision }` / `400`, `404` | `activityRoutes.js` / `activityService.js` |
| `POST` | `/api/activity/events/batch` | `STUDENT` | `{ events: [1..100] }` | `201 { count, results }` / `400`, `404` | `activityRoutes.js` / `activityService.js` |
| `POST` | `/api/ai/analyze` | Authenticated | `{ task, appName?, processName?, windowTitle?, idleSeconds?, visualContext?, recentActivity? }` | `200 { success, data, latencyMs, model, raw }` / `400`, `500` | `aiRoutes.js` / `aiAdapter.js` |
| `GET` | `/api/reports` | Authenticated | — | `200 { reports }` | `reportRoutes.js` |
| `GET` | `/api/reports/:id` | Authenticated | — | `200 { ...report }` / `404` | `reportRoutes.js` |
| `GET` | `/api/notifications` | Authenticated | — | `200 { notifications }` (latest 100) | `notificationRoutes.js` / `notificationService.js` |
| `POST` | `/api/notifications/:id/read` | Authenticated | — | `200 { success: true, notification }` / `404` | `notificationRoutes.js` / `notificationService.js` |

---

## 8. Important Workflows

- **A. Parent Registration & Login:** Parent accesses `/parent`, registers (`POST /api/auth/register`, role `PARENT`) or logs in (`POST /api/auth/login`). JWT is stored in `localStorage.parent_token`. `initDashboard()` loads `/auth/me`, initializes Socket.IO (`parent:<id>` room), fetches PIN status, active session, devices, notifications, reports, captures, and tasks, and starts a 60s refresh interval.
- **B. Student Registration & Login:** Student accesses `/student` or Electron app, registers (`STUDENT`) or logs in. JWT stored in `localStorage.student_token`. `setupAuthenticatedUser()` connects Socket.IO (`student:<id>` and `user:<id>` rooms), checks `/api/devices` and `/api/devices/parent-link-status`, auto-selects an existing paired device if `isParentLinked` is true (or prompts for pairing), and starts a 30s web heartbeat.
- **C. Device Pairing:** Parent clicks "Generate Pairing Code" (`POST /api/pairing/code`) -> receives 6-char code valid 10 mins. Student enters code + device name -> `POST /api/pairing/redeem` verifies SHA-256 hash, marks `used_at`, upserts `parent_student_links`, inserts `devices` row (`protection_enabled = TRUE`), logs `DEVICE_PAIRED` in `audit_logs`, and emits `device:paired` to parent.
- **D. Starting a Study Session:** Student picks an approved task or types a task title and submits (`POST /api/sessions`). Backend creates `ACTIVE` row in `study_sessions` and emits `session:started` to parent. Client starts elapsed timer and monitoring (Electron IPC `session:start` or web `startWebMonitoring`).
- **E. Desktop Activity Monitoring:** In Electron (`main.js`), `ActiveWindowMonitor` polls foreground window every 2s; `InputTracker` tracks aggregate interaction timestamps and emits `IDLE_START`/`IDLE_END` at 300s inactivity. In web mode, `visibilitychange` and `window.blur`/`focus` events detect screen/tab switches.
- **F. Screenshot Capture & Processing:** Electron captures 1280×720 screen thumbnails via `desktopCapturer` on baseline, window switch (`WINDOW_SWITCH` bypasses 5s cooldown), 2-min interval, and parent on-demand request (`parent:request_screenshot`). Web mode grabs frames from `getDisplayMedia` (or renders a dynamic study workspace Canvas fallback). Base64 data URLs are sent in `visualContext`, stored in `context_captures` with 7-day `retention_expires_at`, and pushed immediately to parent via Socket.IO `session:capture_taken`.
- **G. AI Analysis & Classification:** `activityService.js` invokes `analyzeContext()` on `ACTIVE_WINDOW_CHANGE`, `APP_SWITCH`, or events with `visualContext`, passing recent 3 events + task + metadata + image. Result is Zod-validated and stored in `ai_analyses`.
- **H. Focus Score Calculation:** On session end (or `getSessionDetails`), `buildSessionSummary()` walks events chronologically, sums `distractionMinutes` across intervals tagged `DISTRACTED`, sums `idleSecondsTotal`, counts switches, and runs `calculateFocusScore()`.
- **I. Parent Notifications & Alerts:** When `evaluateDecision()` returns `ALERT_PARENT`, `activityService.js` creates a `CRITICAL` row in `notifications`, emits `parent:safety_alert` (with attached screenshot) to `parent:<id>`, and dispatches `EXPLICIT_SAFETY_ALERT` to `webhookService.js` (which logs to `audit_logs` and POSTs to n8n).
- **J. Ending a Study Session:** Student clicks End Session -> `POST /api/sessions/:id/end` stops monitors, computes final summary, sets `study_sessions.status = 'COMPLETED'`, upserts `study_reports`, emits `session:ended` to parent, and returns report JSON.
- **K. Generating & Viewing Reports:** Student views immediate post-session breakdown (`renderReport`). Parent views session list in Reports tab (`GET /api/reports`), clicks a session (`GET /api/sessions/:id` + `/:id/captures`), and inspects focus deductions, AI summary, recommendations, captured screenshots, and chronological timeline.
- **L. Demo / Tester Mode:** Landing page (`/`) offers `?demo=1` links for Sarah (Parent) and Alex (Student); login forms have 1-click demo buttons; student pairing screen has "1-Click Quick Pair (Demo Parent: Sarah)" (`quickPairWithDemoParent`); Parent PIN modal has a "Use Demo PIN (`1234`)" helper.

---

## 9. Security, Privacy and Reliability

| Control Area | Verified Implementation | Honest Limitations / Gaps |
|---|---|---|
| **Password & PIN Hashing** | `bcryptjs` with 10 salt rounds (`authService.js`, `pinService.js`). | Demo accounts (`parent@example.com`, `student@example.com`) include a hardcoded dev convenience check accepting `Password123!` or `password123` in `authService.js` lines 78–82; if no PIN hash is set, `1234` is accepted (`pinService.js` line 74). |
| **Token & Session Auth** | JWT (`7d` expiry) verified on every protected HTTP request (`authMiddleware.js`) and Socket.IO handshake (`websocket/index.js`). | `packages/config/index.js` contains a fallback dev `jwtSecret` if `JWT_SECRET` env var is omitted; no token revocation/blacklist on logout (logout clears `localStorage` client-side). |
| **RBAC & Resource Ownership** | `requireRole('PARENT' | 'STUDENT')` enforces role boundaries; queries scope devices, sessions, and reports via `parent_student_links` (`status = 'ACTIVE'`) or `student_id`. | `PATCH /api/tasks/:id/status` in `taskService.js` checks task existence (`SELECT * FROM tasks WHERE id = $1`) without checking whether `user` owns or is linked to the task. |
| **Parent PIN & Tamper Shield** | 5 wrong attempts trigger 15-min DB lockout (`423`), critical notification, and n8n webhook (`pinService.js`). | In `deviceRoutes.js` / `deviceService.js`, `pin` is optional in `updateProtectionSchema`: backend only verifies PIN *if* `pin` is supplied in the body; the PIN gate is enforced primarily in the Parent UI (`apps/parent-dashboard/app.js`). |
| **Privacy & No Keylogging** | `InputTracker` (`input-tracker.js`) increments an integer counter and timestamp only; zero key codes, typed text, or clipboard data are captured. Electron uses `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. | Base64 screenshots (`storage_ref`) are stored in `context_captures` up to 15MB request limit; `retention_expires_at` is set to +7 days, though **no automated background purge/cleanup job** for expired screenshots exists yet. |
| **Reliability & Offline** | Electron main process queues failed activity POSTs in `offlineQueue` and flushes via `/api/activity/events/batch`. AI Adapter retries 1× and falls back from Ollama to `mockAiAnalyze`. | Web browser student client does not persist an offline queue. On Vercel serverless, Socket.IO WebSockets do not persist across serverless invocations, and `/tmp/.pglite-data` resets on cold starts unless `DATABASE_URL` points to external PostgreSQL. |

---

## 10. Testing and Validation

### 10.1 Executed Test Run (Verified in This Session)
Command executed: `npm test --workspaces --if-present`

| Workspace | Test Suite File(s) | Runner | Result (Executed Live) |
|---|---|---|---|
| `@aipd/api` | `ai-adapter.test.js`, `auth.test.js`, `decision-engine.test.js`, `e2e-session-flow.test.js`, `pairing.test.js`, `productivity.test.js`, `security-pin.test.js` | `node --test --test-concurrency=1` | **50 / 50 Passed** (0 failed, 0 skipped, ~17.66s; uses in-memory PGlite and `AI_PROVIDER=mock`) |
| `@aipd/student-desktop` | `desktop-components.test.js` | `node --test` | **5 / 5 Passed** (0 failed, 0 skipped, ~0.12s; tests `ActiveWindowMonitor`, `InputTracker`, `ContextCapture`, `ServiceAdapter`) |
| `@aipd/parent-dashboard` | None present | — | **0 automated frontend tests** |
| **Total** | **8 test files** | **Node.js `node:test`** | **55 / 55 Automated Tests Passed** |

### 10.2 Build, Lint & Live Verification Status
- **Linting:** No ESLint/Prettier config or `lint` script is configured in `package.json`.
- **TypeScript Build:** Codebase uses ESM JavaScript (`.js`) with JSDoc and a declaration file (`packages/shared-types/index.d.ts`); no compilation step is required.
- **Live Cloud Verification (Executed in Session):** Deployed to Vercel (`https://studysafe-aipd.vercel.app`) and verified `/api/health` (`200 OK`) and `POST /api/auth/login` (`200 OK` returning JWT for `parent@example.com`).

---

## 11. Changes Compared to ST1 Report

| ST1 Report Section | What the Original ST1 Report Says | Current Implementation | Required Report Update |
|---|---|---|---|
| **1.4 / 4.4 / 4.9 (Architecture & Clients)** | Describes a Student Desktop Application + Parent Interface + Backend + Database. | Expanded into a **Node.js monorepo** with 3 web entry points (`/`, `/parent`, `/student`), an **Electron 31.3.1** desktop app with browser fallback mode, and **Vercel** serverless support. | Update architecture description & diagram to include the web browser fallback mode, Landing Portal, and Socket.IO real-time server. |
| **4.1 / 4.4 (Task Management)** | Student simply enters a study task string upon starting a session. | Added a full **Parent–Student Task Workflow** (`tasks` table, `/api/tasks`, parent assignment modal, student proposal modal, approval status, and Socket.IO events). | Add Task Management module and workflow to Sections 4.1, 4.4, and 4.7. |
| **4.1 / 4.4 (Security & Automation)** | Mentions basic login and "parent-controlled protection" toggle only. | Added **Parent Security PIN (4–6 digits) & Anti-Tamper Shield** (5-attempt lockout, 5-min auto-lock) + **n8n Security Webhook & Auto-Orchestrator** (`aipd-parent-shield-workflow.json`). | Add Security PIN Shield, `audit_logs`, and n8n webhook automation to Components, Architecture, and Security sections. |
| **4.1 / 4.4 (Context Capture)** | Mentions event-driven screen context capture only. | Implemented **3-trigger capture**: baseline on session start, instant capture on window/tab switch (`visibilitychange`, `blur`/`focus`, Electron `window-changed`), 2-minute periodic snapshots (`120000ms`), and parent on-demand capture. | Clarify event-driven + 2-min periodic + on-demand capture triggers and 1280×720 Base64 storage in `context_captures`. |
| **4.2 / 4.3 / 4.5 (Dataset, Training Split & Evaluation)** | Proposes collecting a custom dataset, splitting into train/validation/test sets, and measuring Accuracy, Precision, Recall, F1, and Confusion Matrix. | **No custom ML model was trained**, and no train/val/test dataset or confusion matrix script exists. The system integrates external APIs (Gemini, OpenAI, Ollama) + a rule-based mock engine + 55 software unit/E2E tests. | **CRITICAL UPDATE:** Replace ML training/split claims with API-based multimodal integration + rule-based fallback, and update Evaluation to reflect the 55 automated tests and latency/reliability checks. |
| **4.8 / 4.10 (E-R Diagram & Data Dictionary)** | Lists 7 conceptual entities (`User`, `Device`, `StudySession`, `ActivityEvent`, `AIAnalysis`, `Notification`, `StudyReport`). | Database actually implements **12 tables**: adds `parent_student_links`, `pairing_codes`, `context_captures`, `audit_logs`, `tasks`, plus PIN columns on `users`. | Replace Figure 4.4 (E-R Diagram) and Table 4.3 (Data Dictionary) with the 12-table schema. |
| **6 (References)** | Contains 6 references, with a note stating FA-2 requires at least 10 references. | Still has only 6 references in the ST1 file. | Add at least 4–6 additional technical references (Socket.IO, PostgreSQL/PGlite, Zod, NIST/OWASP, n8n, Node.js) to reach 10+. |
| **1.1, 1.2, 1.3, 2, 3, 5 (Intro, Problem, Objectives, Outcomes)** | Framing of task-aware vs. app-based monitoring and core goals. | Core problem statement and objectives remain fully aligned with the implemented system. | Keep mostly unchanged; minor wording tweaks to mention web+desktop support and security PIN shield. |

---

## 12. Report-Ready Technical Content

*(The sections below are written in formal B.Tech CSE academic prose, reflecting only verified current implementation details.)*

### 1. Introduction *(Minor Revision Needed)*
Keep ST1 Sections 1.1–1.3 largely intact, updating Section 1.4 (*Brief Description of the Proposed Solution*) to state that the implemented platform operates as a unified Node.js monorepo comprising an Electron-based Windows desktop agent (with a browser-compatible Web Studio fallback), a real-time Socket.IO Parent Supervision Dashboard, a provider-agnostic AI analysis layer (Ollama, Google Gemini, OpenAI, and deterministic rule-based fallback), a deterministic Decision Engine, an explainable Productivity Engine, and a PIN-protected Anti-Tamper Shield.

### 2. Problem Statement *(Unchanged)*
The ST1 Section 2 problem statement accurately describes the ambiguity of application-level screen-time monitoring and remains valid without structural changes.

### 3. Objectives *(Minor Revision Needed)*
Retain the three core objectives from ST1 Section 3 and add a fourth objective covering **tamper-resistant parental governance and privacy-preserving supervision** (6-character cryptographic device pairing, Master Security PIN lockout, aggregate-only input tracking without keylogging, and automated audit logging).

### 4. Proposed System *(Replace ST1 Section 4.1 / 4.4)*
The implemented system ("StudySafe / AIPD") replaces traditional app-blocking with task-contextualized supervision across three user-facing entry points:
1. **Landing Portal (`/`):** Provides role-based navigation and instant 1-click demo access for evaluation.
2. **Student Focus Studio (`apps/student-desktop`):** Supports both native Windows monitoring via Electron (`contextIsolation: true`) and web-browser sessions (`/student`). Students pair their device, select parent-approved tasks or propose new tasks, and run supervised study sessions.
3. **Parent Supervision Console (`apps/parent-dashboard`):** Delivers live Socket.IO session telemetry, a live hero screen-capture preview, an interactive capture gallery, task management, device protection controls protected by a 4–6 digit Master PIN, and explainable post-session reports.

### 5. Existing System and Limitations *(Unchanged — matches ST1 Section 1.2)*
Retain existing analysis of screen-time trackers and rigid website blockers.

### 6. Functional Requirements *(New Subsection for Report)*
- **FR-1 (Authentication & RBAC):** The system shall support registration, login, and JWT-authenticated role separation (`PARENT`, `STUDENT`).
- **FR-2 (Device Pairing):** Parents shall generate 10-minute, single-use 6-character codes; students shall redeem codes to bind devices and establish `ACTIVE` parent-student links.
- **FR-3 (Task Management):** Parents shall assign approved tasks; students shall propose pending tasks subject to parent approval.
- **FR-4 (Monitoring & Screen Capture):** The client shall track foreground window/tab changes, aggregate interaction/idle states (300s threshold), and capture screen context on baseline, window switches, 2-minute intervals, and on-demand parent requests.
- **FR-5 (Contextual AI & Decision):** The backend shall classify activity against the active task into `RELEVANT`, `DISTRACTED`, or `POTENTIALLY_HARMFUL`, validate outputs against a strict JSON schema, and apply cooldown-deduplicated policies (`CONTINUE`, `WARN_STUDENT`, `ALERT_PARENT`).
- **FR-6 (Reporting & Security):** The system shall generate reconstructable focus scores (`0–100`) and enforce a Parent Master PIN with 5-attempt lockout and audit logging.

### 7. Non-Functional Requirements *(New Subsection for Report)*
- **NFR-1 (Privacy):** Zero keystroke-content or clipboard logging; aggregate interaction counts only.
- **NFR-2 (Isolation & Security):** Electron `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`; bcrypt password/PIN hashing; parameterized SQL queries.
- **NFR-3 (Portability & Persistence):** Dual PostgreSQL (`pg`) / embedded PGlite database initialization with zero-config startup.
- **NFR-4 (Fault Tolerance):** 1× AI schema retry, Ollama-to-deterministic fallback, and Electron offline event batching.

### 8. System Architecture *(Update ST1 Section 4.9)*
Use the 6-layer architecture and updated data-flow diagram provided in Section 3 of this audit, explicitly documenting Express REST (`/api/*`), Socket.IO rooms (`parent:<id>`, `student:<id>`, `user:<id>`), and external n8n webhook integration.

### 9. Technology Stack *(New / Updated Section)*
Incorporate the verified dependency table from Section 4 of this audit (Node.js v24.13.0, Express 4.21.0, Socket.IO 4.7.5, Electron 31.3.1, PGlite 0.2.14, PostgreSQL `pg` 8.13.0, Zod 3.23.8, `bcryptjs` 2.4.3, `jsonwebtoken` 9.0.2, PowerShell/Win32 `user32.dll`, Ollama/Gemini/OpenAI APIs, n8n, Vercel).

### 10. Database Design *(Replace ST1 Section 4.8 & 4.10)*
Replace the 7-entity diagram with the verified **12-table relational schema** and Mermaid ER diagram documented in Section 6 of this audit.

### 11. Module Description *(Update ST1 Table 4.1)*
Detail the actual implemented modules: Auth & PIN Shield (`authService`, `pinService`), Pairing (`pairingService`), Devices (`deviceService`), Sessions (`sessionService`), Tasks (`taskService`), Activity Pipeline (`activityService`), AI Adapter (`aiAdapter`), Decision Engine (`decisionEngine`), Productivity Engine (`productivityEngine`), Notifications & Webhooks (`notificationService`, `webhookService`, `n8nService`), and Electron Monitoring Engines (`ActiveWindowMonitor`, `InputTracker`, `ContextCapture`).

### 12. System Workflows *(Update ST1 Section 4.6)*
Document the verified end-to-end workflows (A–L in Section 8 of this audit), highlighting real-time Socket.IO events (`session:started`, `session:capture_taken`, `parent:activity_update`, `parent:safety_alert`, `session:ended`, `task:assigned`, `task:proposed`).

### 13. AI Implementation *(Replace ST1 Section 4.2 & 4.3)*
Accurately state that contextual classification uses **pretrained LLM/VLM APIs** (Google Gemini `gemini-1.5-flash` and OpenAI `gpt-4o-mini` with base64 visual input; local Ollama `llama3.2:latest` with text context) alongside a **deterministic rule-based analyzer** (`mockAiAnalyze`) for offline/testing execution, strict Zod schema enforcement, and a separate rule-based Decision Engine and Focus Score mathematical model. Remove unimplemented claims of custom dataset splitting and model training.

### 14. Security and Privacy *(New / Expanded Section)*
Detail bcrypt credential hashing, SHA-256 pairing code hashing, JWT RBAC, Electron context isolation, zero-keylogging `InputTracker`, immutable `audit_logs`, and the 5-attempt / 15-minute Parent Security PIN lockout with n8n webhook alerting, while transparently noting current limitations (optional backend PIN parameter on device toggle, no automated screenshot purge cron).

### 15. Testing and Validation *(Replace ST1 Section 4.5)*
Report the executed automated test suite results: **55 / 55 tests passing** using Node.js `node:test` (50 backend unit/E2E tests across 7 suites + 5 Electron desktop component tests), plus live Vercel deployment verification (`/api/health` and `/api/auth/login`). Note that formal precision/recall benchmarking against a labeled real-world dataset remains future work.

### 16. Current Implementation Status *(New Section)*
Summarize all implemented modules, web + desktop dual support, 1-click demo mode, and live Vercel deployment (`https://studysafe-aipd.vercel.app`), clearly separating implemented features from partial/desktop-only features (offline batching only in Electron; `ServiceAdapter` watchdog not attached to Windows SCM).

### 17. Limitations and Future Scope *(Update ST1 Section 5)*
- **Current Limitations:** No custom-trained classifier; Ollama integration sends text metadata only (no image attachment); Vercel serverless terminates persistent Socket.IO connections and uses ephemeral `/tmp` PGlite storage unless `DATABASE_URL` is configured; no automated background deletion job for expired `context_captures`; no frontend automated tests.
- **Future Scope:** Host backend on persistent WebSocket infrastructure (e.g., Render/Railway) with managed PostgreSQL; add automated 7-day screenshot retention cleanup; attach multimodal vision support for local Ollama vision models (e.g., `llava`/`llama3.2-vision`); conduct labeled precision/recall/F1 evaluation on controlled benchmark scenarios.

### 18. Conclusion *(Minor Revision Needed)*
Conclude that the implemented StudySafe / AIPD prototype successfully demonstrates task-aware, privacy-preserving productivity and safety monitoring, bridging desktop telemetry, AI contextual classification, deterministic parental alerting, and explainable focus analytics.

---

## 13. Final Audit Summary & Checklist

### 1. Concise List of Major Changes Since ST1
1. **Added Parent–Student Task Workflow** (`tasks` table, `/api/tasks`, assign/propose/approve UI & Socket.IO events).
2. **Added Parent Master Security PIN & Anti-Tamper Shield** (`002_parent_security_pin.sql`, `pinService.js`, 5-attempt 15-min lockout, 5-min auto-lock modal).
3. **Added n8n Security Webhook & Auto-Orchestrator** (`webhookService.js`, `n8nService.js`, `n8nActivator.js`, `aipd-parent-shield-workflow.json`).
4. **Expanded Database from 7 Conceptual Entities to 12 SQL Tables** (added `parent_student_links`, `pairing_codes`, `context_captures`, `audit_logs`, `tasks`).
5. **Added Web Browser Student Mode & Landing Portal** (`/`, `/student` with `getDisplayMedia`/Canvas fallback + instant `visibilitychange`/`blur` capture, 30s web heartbeat, and smart auto-device selection).
6. **Added Multi-Provider AI Adapter & Deterministic Rule Fallback** (Ollama, Gemini, OpenAI, Mock + Zod validation).
7. **Added Embedded PGlite Database & Vercel Serverless Support** (`vercel.json`, lazy `ensureDbReady()`).
8. **Added 1-Click Demo Mode & 55 Automated Tests** (`50` API + `5` Desktop tests).

### 2. Prioritized Checklist of ST1 Sections to Update
1. **Priority 1 (Critical Accuracy Fix):** **Section 4.2, 4.3, 4.5** — Remove claims of custom ML dataset splitting/training and confusion-matrix results; replace with API-based LLM/VLM integration + rule-based fallback + 55 passing automated software tests.
2. **Priority 2 (Schema & Data):** **Section 4.8 & 4.10** — Update E-R diagram and Data Dictionary from 7 entities to the 12 actual SQL tables.
3. **Priority 3 (Architecture & Features):** **Section 1.4, 4.1, 4.4, 4.6, 4.7, 4.9** — Add Task Management, Security PIN Shield, n8n webhook automation, Web fallback mode, 2-min periodic + instant switch capture, and Socket.IO real-time layer.
4. **Priority 4 (Academic Compliance):** **Section 6 (References)** — Expand from 6 references to 10+ references as noted in the ST1 document.
5. **Priority 5 (New Sections for Final Report):** Add **Technology Stack**, **API Documentation**, **Security & Privacy**, **Testing & Validation**, **Current Implementation Status**, and **Limitations & Future Scope**.

### 3. Information That Could Not Be Verified
- **Real External AI Provider Accuracy / Latency:** Because `NODE_ENV=test` forces `AI_PROVIDER=mock` and no live `GEMINI_API_KEY`, `OPENAI_API_KEY`, or running local Ollama server was queried during tests, live multimodal accuracy/precision/recall/F1 metrics on external models could not be measured.
- **Electron Native GUI & Windows `user32.dll` End-to-End Runtime:** `desktop-components.test.js` runs `ActiveWindowMonitor` with `mockMode: true`; launching the full Electron `BrowserWindow` GUI and native `desktopCapturer` on Windows was not executed during this read-only audit.
- **n8n External Delivery:** n8n was not running on port `5678` during the test run (`fetch failed` logged safely by `webhookService.js`), so live end-to-end n8n Telegram/SMS node execution was not verified.

### 4. Final Summary of Current Project State
The project is a **complete, functional full-stack prototype** with clean modular separation across `@aipd/api`, `@aipd/student-desktop`, `@aipd/parent-dashboard`, and shared packages. All **55/55 automated tests pass**, the code is pushed to GitHub, and a live instance is deployed on Vercel (`https://studysafe-aipd.vercel.app`) with `/api/health` and `/api/auth/login` verified. Updating the ST1 report to reflect the 12-table database, external AI API + deterministic engine design, task workflow, Security PIN Shield, and actual test coverage will bring the academic documentation into 100% alignment with the codebase.
