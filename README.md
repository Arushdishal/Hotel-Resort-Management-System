# Hotel and Resort Management System

A beginner-level Hotel and Resort Management System with a static HTML/CSS frontend and a Node.js backend.

## Project Scope

The project includes a public hotel website and a local Node.js management backend. Customers can sign up, submit room reservations, and view reservations made while signed in. Staff can manage reservations, room maintenance, guest records, and check-in/check-out. Administrators can manage staff accounts, invoices, and monthly reports.

The backend uses customer, staff, and administrator accounts, scrypt password hashes, and expiring HTTP-only session cookies. Public sign-up creates customer accounts only; staff accounts are created by an administrator. Application records are stored in JSON files under `data/`.

## Project Structure

```text
Hotel-Resort-Management-System/
├── index.html
├── about.html
├── services.html
├── gallery.html
├── contact.html
├── login.html
├── signup.html
├── booking/
│   ├── rooms.html
│   ├── room-details.html
│   ├── booking.html
│   └── booking-confirmation.html
├── staff/
│   ├── dashboard.html
│   ├── reservations.html
│   ├── rooms.html
│   ├── guests.html
│   └── checkin-checkout.html
├── admin/
│   ├── dashboard.html
│   ├── guests.html
│   ├── billing.html
│   └── reports.html
├── customer/
│   └── dashboard.html
├── css/
│   ├── style.css
│   ├── rooms.css
│   ├── staff.css
│   └── admin.css
├── scripts/
│   ├── admin.js
│   ├── api.js
│   ├── auth.js
│   ├── booking.js
│   ├── booking-confirmation.js
│   ├── contact.js
│   ├── customer.js
│   ├── create-admin.js
│   ├── signup.js
│   └── staff.js
├── server.js
├── package.json
├── tests/
│   └── backend.test.js
├── team-files/
│   ├── Arush/
│   ├── Anshu/
│   ├── Anuj/
│   └── Arti/
├── .gitignore
└── README.md
```

## Team Work Division

### Arush Dishal

Public website and authentication interface.

Assigned files:

- index.html
- about.html
- services.html
- gallery.html
- contact.html
- login.html
- css/style.css

Arush is responsible for the customer-facing introduction of the project, navigation, public information pages, contact page and the basic login interface.

### Anshu Yadav

Room listing and reservation workflow.

Assigned files:

- booking/rooms.html
- booking/room-details.html
- booking/booking.html
- booking/booking-confirmation.html
- css/rooms.css

Anshu is responsible for displaying room information, room details, facilities, prices and the frontend booking flow.

### Anuj Kumar

Hotel staff operations.

Assigned files:

- staff/dashboard.html
- staff/reservations.html
- staff/rooms.html
- staff/guests.html
- staff/checkin-checkout.html
- css/staff.css

Anuj is responsible for staff-side reservation management, room status, guest records and check-in/check-out information.

### Arti

Administrative management and billing.

Assigned files:

- admin/dashboard.html
- admin/guests.html
- admin/billing.html
- admin/reports.html
- css/admin.css

Arti is responsible for the administration dashboard, guest records, billing information and basic reports.

## Run the application

- Install Node.js 18 or newer.
- In the project folder, run `npm run create-admin` and follow the prompts. The first admin password must be at least 12 characters.
- Run `npm start`.
- Open `http://localhost:3000`. Do not open the HTML files directly; forms and management pages need the server. `PORT` controls the listening port (default `3000`); the server binds to `0.0.0.0` for hosting platforms.

Anyone can create a customer account from the Login page. To link a booking to that account, sign in before booking; the customer dashboard then shows those reservations. The administrator can create staff accounts from the admin dashboard. To present the full management workflow, submit a booking, sign in as staff, confirm and check in/out the reservation, then sign in as admin to record payment and view reports.

Reservations, rooms, users, sessions, invoices and contact messages are saved as JSON files in `data/`, or in `DATA_DIR` when configured. The folder is created automatically and its JSON files are excluded from Git. Back up these files if you need to keep local data. JSON file storage is intended for a single-instance demo, not concurrent production traffic.

## API

- `GET /health` and `GET /api/health` check that the server is running.
- `POST /api/bookings` validates and saves a room booking.
- `POST /api/contact` validates and saves a contact message.
- `/api/auth/signup` creates a customer account and signs it in.
- `/api/auth/*` handles sign-in/out and returns the current account.
- `GET /api/my/bookings` returns bookings linked to the signed-in customer.
- Staff endpoints provide reservations, rooms, guests and dashboard data.
- Admin endpoints provide staff account creation, invoices, billing and reports.

Run the backend tests with `npm test`.

This is suitable for a local classroom/demo presentation, not public production hosting. For deployment, use HTTPS, a production database, backups, and operational security controls.

## Deploy to Render

1. Push the project to a private or public GitHub repository. Do not commit `.env` files or `data/*.json`.
2. In Render, choose **New + > Web Service**, connect the repository, and select the project root.
3. Use **Node** as the runtime, `npm install` as the build command, and `npm start` as the start command.
4. Configure `NODE_ENV=production`. Render provides `PORT`; do not hardcode it. Add `DATA_DIR=/var/data` if you attach a persistent disk mounted at `/var/data`.
5. Add a persistent disk mounted at `/var/data` before relying on JSON data. Without a persistent disk, Render's filesystem is ephemeral and data can be lost when the service restarts or redeploys. Keep this single-instance; JSON storage is not safe for multiple instances.
6. Deploy, then open the service's `/health` URL and confirm it returns `{"status":"ok"}`.
7. Create the initial administrator on the running service using `npm run create-admin` from the Render Shell. Do not put an administrator password in source control. The Render plan must provide Shell access for this step.

The app's health endpoint confirms the HTTP server is responding; it does not check external services. This setup is appropriate only for a low-traffic demonstration. Use a managed database and operational controls before handling real guest information or payments.

Environment variables:

| Variable | Local default | Render setting |
|---|---|---|
| `PORT` | `3000` | Supplied by Render automatically |
| `NODE_ENV` | Not set | `production` |
| `DATA_DIR` | `<project>/data` | `/var/data` when using a persistent disk |

## Technology

- Node.js (built-in HTTP server and file system APIs)
- HTML
- CSS
- JavaScript

## Git Workflow

Each team member should commit their own assigned files.

Example:

```bash
git add index.html about.html services.html gallery.html contact.html login.html css/style.css
git commit -m "Add Arush frontend pages"
git push origin main
```

Anshu:

```bash
git add booking/ css/rooms.css
git commit -m "Add room and booking pages"
git push origin main
```

Anuj:

```bash
git add staff/ css/staff.css
git commit -m "Add staff management pages"
git push origin main
```

Arti:

```bash
git add admin/ css/admin.css
git commit -m "Add admin management pages"
git push origin main
```

The commands assume the repository is already created and cloned.
