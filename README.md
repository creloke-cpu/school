# Node.js + React Fullstack App (Railway Ready)

A simple, clean fullstack application with Express, React 18 (Vite), and a production multi-stage Dockerfile configured for instant deployment on **Railway**.

---

## 📁 Project Structure

```text
d:\School\
├── backend/
│   ├── .env                  # Backend environment variables
│   ├── .env.example
│   ├── Dockerfile            # Standalone backend container
│   ├── package.json
│   └── server.js             # Express API + React static file serving
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── App.jsx           # Clean one-page test dashboard
│       ├── index.css
│       └── main.jsx
├── Dockerfile                # Root multi-stage Dockerfile (Frontend + Backend for Railway)
├── railway.json              # Railway deployment configuration
├── docker-compose.yml        # Local container testing
├── package.json
└── README.md
```

---

## Local development with PostgreSQL

Start the app and database together:

```bash
docker compose up --build
```

The backend uses `DATABASE_URL=postgres://school:school@db:5432/school`
inside Compose. To run the backend directly on the host, copy
`backend/.env.example` to `backend/.env`; that configuration connects to
PostgreSQL on `localhost`.

The database-backed API exposes:

- `GET /api/db/health` to verify the database connection
- `GET /api/records` to list records
- `POST /api/records` with `{ "name": "Example" }` to create a record

Migrations in `backend/migrations` run automatically at startup (or with
`npm run migrate`). They preserve the original integer-key tables while adding
roles, student/instructor profiles, lesson types, availability, bookings,
payments, and audit logging. Demo lesson types and an instructor are seeded idempotently.

Authentication is passwordless and database-backed. A user is created or
updated when a sign-in link is requested, and one-time links expire after 15
minutes. Successful verification creates a secure 30-day HTTP-only session.
Development links are returned only when `DEV_AUTH_LINKS=true` and
`NODE_ENV` is not `production`. Configure `WEB_ORIGIN` to the exact allowed
frontend origin. Production email-only delivery uses Resend. Set
`AUTH_LINK_ORIGIN`, `RESEND_API_KEY`, and `AUTH_EMAIL_FROM` in the backend
environment. `AUTH_EMAIL_FROM` must use a domain verified with Resend. The API also
provides `/api/health` and `/api/ready`; all responses include a request ID and
auth endpoints are rate limited.

The public home page explains FirstGear's UK driving lessons and £45 hourly
rate. Users select Sign up / sign in to access passwordless email login.
Instructors can submit an application from their account; applications remain
hidden from student bookings until approved by an administrator. The
superadmin account is `steveotien8@gmail.com`; sign in through the normal
FirstGear login page.

## Install FirstGear on Android

FirstGear is an installable web app and uses the existing hosted service, so no
separate Android build or Play Store download is required. Deploy the site over
HTTPS, open its URL in Chrome on Android, sign in, then choose **Install app**
from Chrome's menu (or tap the install prompt when Chrome offers it). The app
needs an internet connection to use bookings, payments, and account features.
The service worker may keep the app shell available offline, but it never caches
API responses or account data.

### Android push notifications

Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on the backend
before enabling push. Generate a key pair with
`npx --prefix backend web-push generate-vapid-keys`; keep the private key in
the deployment's secret variables, not in source control. Set the subject to
a support contact such as `mailto:support@example.com`. Keep the same key pair
across deployments; changing it requires users to re-enable notifications.
Restart the service after setting the variables. If they are absent, the app
continues to work but the notification opt-in reports that push is unavailable.

Students and instructors can enable or disable push from the Account section;
administrators can do so from their overview. They must allow notifications on
their Android device. The backend stores subscriptions for
the signed-in session and removes them on sign-out. It sends a generic,
privacy-preserving notification for booking and payment updates and messages;
the full update appears in the dashboard. Confirmed lessons generate reminders
approximately 24 hours and one hour before their start, when booked at least
that far ahead. Cancelled or rescheduled lessons do not receive stale reminders.
The backend runs the reminder and delivery worker once per minute; it must
remain running for timely delivery. Delivery depends on Google and device
settings and cannot be guaranteed.

Students and instructors can open the inbox from the envelope icon. Its badge
shows unread updates; opening the inbox marks the displayed updates as read.
Students can message the instructor assigned to their next active lesson, and
instructors can message students from their student list. Messages can be
answered directly from the inbox. For older messages without a recorded sender,
the user must choose the recipient from their connected students or instructors.

For the Google Play TWA package, `/.well-known/assetlinks.json` associates the
site with `com.firstgear.drivingschool`. If Google Play App Signing is enabled,
add the Play Console app-signing certificate fingerprint to this file after
the first upload, then redeploy the website so Play-distributed installs verify
the domain.

---

## 🚂 Deploy to Railway (Step-by-Step)

### Option 1: Via GitHub (Recommended)
1. Push this folder to a GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```
2. Log into [Railway.app](https://railway.app).
3. Click **"New Project"** → **"Deploy from GitHub repo"**.
4. Select your repository.
5. Railway automatically detects `Dockerfile` and `railway.json`.
6. Once deployed, click on your project service → **Settings** → **Networking** → Click **"Generate Domain"** (e.g. `your-app.up.railway.app`).
7. Open the generated domain in your browser! Both the React UI and the Node.js API are live!

### Option 2: Via Railway CLI
```bash
# 1. Install Railway CLI (if not installed)
npm install -g @railway/cli

# 2. Login to Railway
railway login

# 3. Initialize project
railway init

# 4. Deploy container
railway up
```

---

## 🔑 Key Railway Compatibility Features
1. **Dynamic Port**: Railway assigns `PORT` at runtime. The backend automatically reads `process.env.PORT` and binds to `0.0.0.0`.
2. **Zero CORS Issues**: The React client and Express API run together on the same domain, so `/api/test` calls work seamlessly out-of-the-box.
3. **Multi-stage Build**: React is built in Stage 1 and served by Node.js in Stage 2, keeping the final container lightweight and fast.
