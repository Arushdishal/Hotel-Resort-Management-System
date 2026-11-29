import path from "node:path";
import serverModule from "../../server.js";

const { createInitialAdmin, createServer } = serverModule;

// The project root, where the protected admin/staff/customer pages live.
// Files listed in `includedFiles` below are deployed relative to this entry file.
const rootDir = path.resolve(import.meta.dirname, "../..");

// Optional one-time setup: create the first administrator from environment
// variables. Nothing happens once an administrator exists. The password is
// never logged.
async function ensureInitialAdmin() {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
        return;
    }
    try {
        const admin = await createInitialAdmin({
            name: process.env.ADMIN_NAME || "Hotel Administrator",
            email,
            password
        });
        console.log(`Created the initial administrator account for ${admin.email}.`);
    } catch (error) {
        if (error.statusCode === 409) {
            return;
        }
        // Never block the site from starting because of setup values.
        console.error(`Could not create the initial administrator: ${error.message}`);
    }
}

await ensureInitialAdmin();

// Reuse the existing Node.js backend. Do not call listen(); Netlify manages the server.
const server = createServer({
    rootDir,
    // Netlify always serves the site over HTTPS, except under `netlify dev`.
    secureCookies: !process.env.NETLIFY_DEV
});

export default server;

export const config = {
    // Protected pages are not published as static files, so every request for
    // them reaches the server, which checks the session and role first.
    includedFiles: [
        "../../admin/**/*.html",
        "../../staff/**/*.html",
        "../../customer/**/*.html"
    ]
};
