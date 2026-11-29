// Copies the public website into dist/, the folder Netlify publishes as static files.
//
// Only public pages and browser assets are copied. The admin/, staff/ and
// customer/ pages are deliberately left out: they are served by the Node.js
// server (netlify/server/index.mjs), which checks the sign-in session and role
// before returning them. Server code, tests, data and docs are never published.

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "dist");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

function copy(relativePath) {
    fs.cpSync(path.join(root, relativePath), path.join(outDir, relativePath), { recursive: true });
}

// Public pages in the project root.
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".html")) {
        copy(entry.name);
    }
}

// Public room and booking pages.
for (const name of fs.readdirSync(path.join(root, "booking"))) {
    if (name.endsWith(".html")) copy(path.join("booking", name));
}

// Stylesheets.
for (const name of fs.readdirSync(path.join(root, "css"))) {
    if (name.endsWith(".css")) copy(path.join("css", name));
}

// Browser scripts. create-admin.js is a command-line tool, not a browser script.
for (const name of fs.readdirSync(path.join(root, "scripts"))) {
    if (name.endsWith(".js") && name !== "create-admin.js") copy(path.join("scripts", name));
}

console.log(`Public site copied to ${path.relative(root, outDir)}/`);
