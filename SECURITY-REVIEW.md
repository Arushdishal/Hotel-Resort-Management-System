# Security and Project Audit

Date: 2026-11-29

## Security findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | server.js | 322, 839-842 | The default runtime uses plaintext HTTP; credentials and the session cookie are not protected outside localhost unless TLS is terminated or NODE_ENV enables Secure cookies. | 9/10 |

## Working features

- Public pages and static assets load successfully.
- Protected staff and administrator pages redirect unauthenticated users to login.
- Customer, staff, and administrator role separation is enforced by server-side API authorization.
- Customer registration and login use salted scrypt password hashes and HTTP-only session cookies.
- Bookings validate dates, room type, guest count, email, phone, and overlapping active reservations.
- Staff can confirm, cancel, check in, check out, and manage room maintenance.
- Check-out creates a pending invoice; administrators can mark invoices paid or pending.
- Customer dashboards show reservations linked to the signed-in customer.
- Guest aggregation, staff dashboards, administrator dashboards, and monthly reports work.
- Contact messages are validated and persisted.
- JSON writes are queued and use temporary-file renaming.
- The source server, setup script, package metadata, JSON data files, and missing routes are not publicly exposed.
- The automated backend test suite passes.

## Broken features

- `/booking/room-details.html` is not dynamic. Links for Standard and Suite rooms always display the Deluxe Room content and ₹3,000/night.
- The live data contains bookings, rooms, and one customer account but no administrator account. Administrator and staff workflows require running `npm run create-admin` first.
- Booking dates do not reject past check-in dates in the server or require a minimum date in the booking form.
- `booking-confirmation.js` calls `JSON.parse` without a guard, so corrupt or malformed sessionStorage data can produce a browser console error.
- The live session records are expired and will not keep users signed in.

## Missing features

- No public room availability status is loaded for Standard or Suite room detail pages.
- No customer cancellation or reservation modification workflow.
- No password reset, password change, email verification, account deletion, or user deactivation.
- No contact-message inbox or administrator view.
- No real payment processing or refund workflow.
- No booking search, filtering, pagination, export, or audit trail.
- No email or SMS confirmation notifications.
- No customer profile management.
- No staff account editing/deactivation or booking deletion.
- No environment configuration template or deployment configuration.
- No production database, migration system, backup, restore, or high-availability support.

## Security issues

- The default server is plaintext HTTP. Session cookies receive `Secure` only under production environment or a TLS socket.
- No CSP, X-Frame-Options, Referrer-Policy, or HSTS headers are configured.
- Login throttling is process-local and keyed by IP; it does not provide distributed protection or account-level lockout.
- No terminal password masking in `scripts/create-admin.js`.
- Sessions and data files use local JSON storage and are not suitable for concurrent or public production deployment.
- There is no audit log for staff/admin state changes.
- There is no CSRF token. Mutating JSON endpoints do have same-origin `Origin`/`Host` checks, but a form submission can still not be relied on as a complete CSRF design for future APIs.
- Customer signup may be used for account enumeration: duplicate accounts return a 409 response.

## Deployment blockers

- `NODE_ENV=production` must be configured and HTTPS must terminate before traffic reaches the app.
- Reverse proxy or TLS configuration is absent.
- There is no database; JSON files are not safe for concurrent replicas.
- No backup/restore procedure or persistent-volume configuration is included.
- The data directory is Git-ignored, so deployments need an external persistent datastore or volume.
- No environment template, Docker configuration, process manager configuration, CI workflow, or hosting configuration is included.
- There is no health-check process other than the basic `/api/health` endpoint.
- No logging, metrics, monitoring, error tracing, or secrets management is included.
- The project binds to all interfaces on port 3000.
- An administrator must be provisioned through `npm run create-admin` before staff/admin features become usable.

## Package and dependency audit

- `package.json` has no third-party runtime or development dependencies.
- `package-lock.json` lockfile version 3 contains only the local package.
- Scripts: `npm start`, `npm run create-admin`, and `npm test`.
- Runtime uses Node.js built-in modules and the built-in test runner.
- README requires Node.js 18 or newer. The tested runtime is Node.js 22.16.0.
- Gallery and room images load from external Unsplash URLs; these can fail without internet access.

## Files requiring modification

- `booking/room-details.html` - make the room details dynamic or create valid separate detail pages.
- `scripts/booking-confirmation.js` - guard malformed session storage and stale confirmation state.
- `booking/booking.html` - set minimum check-in date and improve date constraints.
- `server.js` - add HTTPS/TLS guidance or proxy integration, security headers, past-date validation, audit logging, production session protections, distributed throttling, and a production datastore.
- `scripts/create-admin.js` - mask the password prompt.
- `.gitignore` - optionally preserve a deployment-safe data initialization strategy.
- `README.md` - add TLS, environment, backup, persistent storage, and hosting instructions.
