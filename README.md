# Shree Shyam Career Hub

Full-stack career ecosystem built with Create React App, Express, MongoDB and Mongoose.

## Modules

- Candidate, company/recruiter, instructor and admin role authentication
- Job, internship and course discovery
- Application tracking and status updates
- Course enrollment and progress models
- Razorpay order creation and backend signature verification
- Responsive navy-and-gold UI
- Admin statistics and moderation APIs

## Prerequisites

- Node.js 18+
- MongoDB running locally
- Optional: Razorpay and Cloudinary accounts

## Installation

```bash
npm install
npm run install:all
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Start MongoDB, then run:

```bash
npm install --prefix server --save-dev nodemon
npm run dev
```

Open `http://localhost:3000`. The API runs at `http://localhost:5000`.

## MongoDB setup

Install MongoDB Community Server and start the MongoDB service. The default application URI is:

```text
mongodb://127.0.0.1:27017/shree_shyam_career_hub
```

On Windows, MongoDB can be started by starting the `MongoDB` service or by running `mongod --dbpath C:\data\db`.
Verify the configured database connection:

```bash
npm run test:db
```

## Authentication

Seed the bootstrap super administrator:

```bash
npm run seed:admin
```

The public registration flows are available at:

- `/register/candidate`
- `/register/company`
- `/register/instructor`
- `/login`

API authentication routes include registration, email verification, login, refresh, logout,
forgot/reset password, profile management, login history and super-admin account status control.

## Phase 03 profile APIs

- `GET /api/profiles/candidate/me`
- `PUT /api/profiles/candidate/me`
- `POST /api/profiles/candidate/photo`
- `POST /api/profiles/candidate/resume`
- `GET /api/profiles/candidate/resume/download`
- `GET /api/profiles/company/me`
- `PUT /api/profiles/company/me`
- `POST /api/profiles/company/logo`
- `GET /api/profiles/companies?page=1&limit=10&search=&industry=&location=&sort=-createdAt`
- `GET /api/profiles/companies/:id`

Profile uploads are stored in `server/uploads`. Resume and candidate photo access require authentication.
Company logo upload is restricted to the linked company owner or manager. Public approved company logo
records are served through `/api/profiles/companies/:id/logo`.

## Environment

Set `MONGO_URI`, `JWT_SECRET`, Razorpay keys and Cloudinary credentials in `server/.env`.
Set `REACT_APP_API_URL` in `client/.env`.

## Course content

The catalog includes clearly labeled sample courses, jobs, internships, and fictional sample organizations for browsing and workflow testing. Sample content is not official institute curriculum, real employers, or real vacancies; sample courses are free. Use `npm --prefix server run seed:sample-listings` to publish or refresh the local sample catalog. The command is idempotent and preserves existing enrollments and certificates. Company course submissions remain pending until an administrator approves them.

Company owners and managers with the `manage_courses` permission can create and submit courses from the Company Panel. Those submissions stay pending until an administrator approves them. Students can pay for paid courses through Razorpay Checkout; free courses enroll directly. Course certificates are issued automatically at 100% lesson progress.

Companies can define internship durations (including 30, 45, and 60 days), assign and track tasks, and monitor submissions. Platform administrators review submitted tasks from the Admin Panel's **Intern tasks** tab. Internship certificates are issued only after the duration has ended and every assigned task has been approved by an administrator.

For paid course checkout, configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. Without these credentials, the API reports that Razorpay is not configured and cannot accept real payments.

## Main API routes

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET|POST /api/jobs`
- `GET|POST /api/internships`
- `GET|POST /api/courses`
- `POST /api/applications`
- `POST /api/payments/order`
- `POST /api/payments/verify`
- `GET /api/admin/stats`
