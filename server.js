const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { promisify } = require("node:util");
const {
    createHash,
    randomBytes,
    randomUUID,
    scrypt,
    timingSafeEqual
} = require("node:crypto");
const { createDatabaseStore, databaseConfigured } = require("./database-store");

const ROOT = __dirname;
const MAX_BODY_BYTES = 1024 * 1024;
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const SESSION_COOKIE = "hotel_session";
const ROOM_TYPES = new Set(["Standard Room", "Deluxe Room", "Suite Room"]);
const ROOM_PRICES = { "Standard Room": 2000, "Deluxe Room": 3000, "Suite Room": 5000 };
const ROOM_CAPACITIES = { "Standard Room": 2, "Deluxe Room": 2, "Suite Room": 4 };
const ACTIVE_BOOKING_STATUSES = new Set(["pending", "confirmed", "checked_in"]);
const CONTENT_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8"
};
const scryptAsync = promisify(scrypt);

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function badRequest(message) {
    return httpError(400, message);
}

function createStore(dataDir) {
    let queue = Promise.resolve();

    async function readUnlocked(collection) {
        try {
            const records = JSON.parse(await fs.readFile(path.join(dataDir, `${collection}.json`), "utf8"));
            if (!Array.isArray(records)) {
                throw new Error(`Stored data in ${collection}.json must be an array.`);
            }
            return records;
        } catch (error) {
            if (error.code === "ENOENT") {
                return [];
            }
            throw error;
        }
    }

    async function writeUnlocked(collection, records) {
        await fs.mkdir(dataDir, { recursive: true });
        const filePath = path.join(dataDir, `${collection}.json`);
        const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
        await fs.writeFile(temporaryPath, `${JSON.stringify(records, null, 2)}\n`, "utf8");
        await fs.rename(temporaryPath, filePath);
    }

    function mutate(action) {
        const operation = queue.then(() => action({
            read: readUnlocked,
            write: writeUnlocked
        }));
        queue = operation.catch(() => {});
        return operation;
    }

    return {
        mutate,
        async read(collection) {
            await queue;
            return readUnlocked(collection);
        }
    };
}

// Uses the JSON file store when a data directory is given (local runs and tests)
// or when no Netlify Database is available; otherwise uses Netlify Database.
function openStore(options = {}) {
    if (!options.dataDir && databaseConfigured()) {
        return createDatabaseStore();
    }
    return createStore(options.dataDir || process.env.DATA_DIR || path.join(ROOT, "data"));
}

function normalizeEmail(value) {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function requiredText(value, field, maxLength) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
        throw badRequest(`${field} is required and must be at most ${maxLength} characters.`);
    }
    return value.trim();
}

function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readCookies(request) {
    const cookies = {};
    for (const part of (request.headers.cookie || "").split(";")) {
        const separator = part.indexOf("=");
        if (separator < 0) continue;
        const key = part.slice(0, separator).trim();
        try {
            cookies[key] = decodeURIComponent(part.slice(separator + 1).trim());
        } catch {
            continue;
        }
    }
    return cookies;
}

function tokenHash(token) {
    return createHash("sha256").update(token).digest("hex");
}

function publicUser(user) {
    return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function sendJson(response, statusCode, payload, headers = {}) {
    response.writeHead(statusCode, {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        ...headers
    });
    response.end(JSON.stringify(payload));
}

async function readJson(request) {
    let body = "";
    for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
            throw httpError(413, "Request body is too large.");
        }
    }

    let value;
    try {
        value = JSON.parse(body);
    } catch {
        throw badRequest("Request body must be valid JSON.");
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw badRequest("Request body must be a JSON object.");
    }
    return value;
}

async function passwordHash(password, salt = randomBytes(16).toString("hex")) {
    const hash = await scryptAsync(password, salt, 64);
    return { salt, passwordHash: hash.toString("hex") };
}

async function verifyPassword(password, user) {
    const candidate = await scryptAsync(password, user.salt, 64);
    const stored = Buffer.from(user.passwordHash, "hex");
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

function validateBooking(input) {
    const name = requiredText(input.name, "Name", 100);
    const email = normalizeEmail(input.email);
    const phone = requiredText(input.phone, "Phone", 30);
    const room = requiredText(input.room, "Room type", 50);
    const checkin = input.checkin;
    const checkout = input.checkout;
    const guests = Number(input.guests);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        throw badRequest("Enter a valid email address.");
    }
    if (!/^[+0-9()\-\s]{7,30}$/.test(phone)) {
        throw badRequest("Enter a valid phone number.");
    }
    if (!ROOM_TYPES.has(room)) {
        throw badRequest("Choose a valid room type.");
    }
    if (!validDate(checkin) || !validDate(checkout) || checkout <= checkin) {
        throw badRequest("Enter valid dates with check-out after check-in.");
    }
    if (checkin < new Date().toISOString().slice(0, 10)) {
        throw badRequest("Check-in date cannot be in the past.");
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > ROOM_CAPACITIES[room]) {
        throw badRequest(`Number of guests must be between 1 and ${ROOM_CAPACITIES[room]} for this room type.`);
    }
    return { name, email, phone, room, checkin, checkout, guests };
}

function validateContact(input) {
    const name = requiredText(input.name, "Name", 100);
    const email = normalizeEmail(input.email);
    const message = requiredText(input.message, "Message", 5000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        throw badRequest("Enter a valid email address.");
    }
    return { name, email, message };
}

function seedRooms() {
    const types = [
        ...Array(10).fill("Standard Room"),
        ...Array(12).fill("Deluxe Room"),
        ...Array(8).fill("Suite Room")
    ];
    return types.map((type, index) => ({
        id: String(101 + index),
        type,
        nightlyRate: ROOM_PRICES[type],
        status: "available"
    }));
}

async function createInitialAdmin(options) {
    const email = normalizeEmail(options.email);
    const name = requiredText(options.name || "Hotel Administrator", "Name", 100);
    const password = options.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw badRequest("Enter a valid administrator email address.");
    }
    if (typeof password !== "string" || password.length < 12 || password.length > 200) {
        throw badRequest("Administrator password must be between 12 and 200 characters.");
    }

    const store = openStore(options);
    return store.mutate(async ({ read, write }) => {
        const users = await read("users");
        if (users.some((user) => user.role === "admin")) {
            throw httpError(409, "An administrator already exists.");
        }
        if (users.some((user) => user.email === email)) {
            throw httpError(409, "That email address already has an account.");
        }
        const credentials = await passwordHash(password);
        const user = {
            id: randomUUID(),
            name,
            email,
            role: "admin",
            ...credentials,
            createdAt: new Date().toISOString()
        };
        users.push(user);
        await write("users", users);
        return publicUser(user);
    });
}

function roomsWithStatus(rooms, bookings) {
    return rooms.map((room) => {
        const activeBookings = bookings.filter((booking) =>
            booking.roomId === room.id && ACTIVE_BOOKING_STATUSES.has(booking.status)
        );
        const checkedIn = activeBookings.some((booking) => booking.status === "checked_in");
        return {
            ...room,
            displayStatus: room.status === "maintenance"
                ? "maintenance"
                : checkedIn
                    ? "occupied"
                    : activeBookings.length
                        ? "reserved"
                        : "available"
        };
    });
}

function countNights(checkin, checkout) {
    return Math.max(1, Math.round((Date.parse(`${checkout}T00:00:00Z`) - Date.parse(`${checkin}T00:00:00Z`)) / 86400000));
}

function createServer(options = {}) {
    const store = openStore(options);
    const rootDir = options.rootDir ? path.resolve(options.rootDir) : ROOT;
    const failedLogins = new Map();

    async function currentUser(request) {
        const token = readCookies(request)[SESSION_COOKIE];
        if (!token) {
            return null;
        }
        const hash = tokenHash(token);
        const sessions = await store.read("sessions");
        const session = sessions.find((item) => item.tokenHash === hash && Date.parse(item.expiresAt) > Date.now());
        if (!session) {
            return null;
        }
        const users = await store.read("users");
        return users.find((user) => user.id === session.userId) || null;
    }

    async function authorize(request, response, roles) {
        const user = await currentUser(request);
        if (!user) {
            sendJson(response, 401, { error: "Please sign in to continue." });
            return null;
        }
        if (roles && !roles.includes(user.role)) {
            sendJson(response, 403, { error: "You do not have permission to access this resource." });
            return null;
        }
        return user;
    }

    async function ensureRooms() {
        const rooms = await store.read("rooms");
        if (rooms.length) {
            return rooms;
        }
        return store.mutate(async ({ read, write }) => {
            const currentRooms = await read("rooms");
            if (currentRooms.length) {
                return currentRooms;
            }
            const defaults = seedRooms();
            await write("rooms", defaults);
            return defaults;
        });
    }

    function sessionCookie(token, request, maxAge = Math.floor(SESSION_MAX_AGE_MS / 1000)) {
        const secure = options.secureCookies === true ||
            process.env.NODE_ENV === "production" ||
            Boolean(request.socket.encrypted) ||
            request.headers["x-forwarded-proto"] === "https";
        return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
    }

    async function issueSession(user, request) {
        const token = randomBytes(32).toString("base64url");
        const now = Date.now();
        const expiresAt = new Date(now + SESSION_MAX_AGE_MS).toISOString();
        await store.mutate(async ({ read, write }) => {
            const sessions = await read("sessions");
            const keptSessions = sessions.filter((session) => Date.parse(session.expiresAt) > now);
            keptSessions.push({ tokenHash: tokenHash(token), userId: user.id, expiresAt });
            await write("sessions", keptSessions);
        });
        return { "Set-Cookie": sessionCookie(token, request) };
    }

    async function login(request, response) {
        const input = await readJson(request);
        const email = normalizeEmail(input.email);
        const password = input.password;
        const address = request.socket.remoteAddress || "unknown";
        const now = Date.now();
        const attempts = failedLogins.get(address);
        if (attempts && attempts.expiresAt > now && attempts.count >= 10) {
            sendJson(response, 429, { error: "Too many sign-in attempts. Try again in 15 minutes." });
            return;
        }
        const users = await store.read("users");
        const user = users.find((item) => item.email === email);
        const passwordValid = typeof password === "string" && password.length <= 200 &&
            user && await verifyPassword(password, user);
        if (!passwordValid) {
            const current = attempts && attempts.expiresAt > now
                ? attempts
                : { count: 0, expiresAt: now + 15 * 60 * 1000 };
            current.count += 1;
            failedLogins.set(address, current);
            sendJson(response, 401, { error: "Email or password is incorrect." });
            return;
        }

        failedLogins.delete(address);
        const headers = await issueSession(user, request);
        sendJson(response, 200, { user: publicUser(user) }, headers);
    }

    async function signup(request, response) {
        const input = await readJson(request);
        const name = requiredText(input.name, "Name", 100);
        const email = normalizeEmail(input.email);
        const password = input.password;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
            throw badRequest("Enter a valid email address.");
        }
        if (typeof password !== "string" || password.length < 12 || password.length > 200) {
            throw badRequest("Password must be between 12 and 200 characters.");
        }

        const user = await store.mutate(async ({ read, write }) => {
            const users = await read("users");
            if (users.some((existing) => existing.email === email)) {
                throw httpError(409, "An account with that email already exists. Please sign in instead.");
            }
            const credentials = await passwordHash(password);
            const created = {
                id: randomUUID(),
                name,
                email,
                role: "customer",
                ...credentials,
                createdAt: new Date().toISOString()
            };
            users.push(created);
            await write("users", users);
            return created;
        });

        const headers = await issueSession(user, request);
        sendJson(response, 201, { user: publicUser(user) }, headers);
    }

    function requireSameOrigin(request) {
        const origin = request.headers.origin;
        if (origin) {
            try {
                if (new URL(origin).host !== request.headers.host) {
                    throw httpError(403, "Cross-origin requests are not allowed.");
                }
            } catch (error) {
                if (error.statusCode === 403) throw error;
                throw httpError(403, "Cross-origin requests are not allowed.");
            }
        }
    }

    return http.createServer(async (request, response) => {
        try {
            const url = new URL(request.url, "http://localhost");
            const pathname = url.pathname;
            const method = request.method;

            if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(method)) {
                requireSameOrigin(request);
            }

            if ((pathname === "/health" || pathname === "/api/health") && method === "GET") {
                sendJson(response, 200, { status: "ok" });
                return;
            }

            if (pathname === "/api/auth/login" && method === "POST") {
                await login(request, response);
                return;
            }
            if (pathname === "/api/auth/signup" && method === "POST") {
                await signup(request, response);
                return;
            }
            if (pathname === "/api/auth/me" && method === "GET") {
                const user = await currentUser(request);
                if (!user) {
                    sendJson(response, 401, { error: "Please sign in to continue." });
                    return;
                }
                sendJson(response, 200, { user: publicUser(user) });
                return;
            }
            if (pathname === "/api/auth/logout" && method === "POST") {
                const token = readCookies(request)[SESSION_COOKIE];
                if (token) {
                    const hash = tokenHash(token);
                    await store.mutate(async ({ read, write }) => {
                        const sessions = await read("sessions");
                        await write("sessions", sessions.filter((session) => session.tokenHash !== hash));
                    });
                }
                sendJson(response, 200, { message: "Signed out." }, {
                    "Set-Cookie": sessionCookie("", request, 0)
                });
                return;
            }

            if (pathname === "/api/bookings" && method === "POST") {
                const details = validateBooking(await readJson(request));
                const user = await currentUser(request);
                const customerId = user && user.role === "customer" ? user.id : null;
                const booking = await store.mutate(async ({ read, write }) => {
                    let rooms = await read("rooms");
                    if (!rooms.length) {
                        rooms = seedRooms();
                        await write("rooms", rooms);
                    }
                    const bookings = await read("bookings");
                    const room = rooms.find((item) =>
                        item.type === details.room &&
                        item.status !== "maintenance" &&
                        !bookings.some((existing) =>
                            existing.roomId === item.id &&
                            ACTIVE_BOOKING_STATUSES.has(existing.status) &&
                            details.checkin < existing.checkout &&
                            details.checkout > existing.checkin
                        )
                    );
                    if (!room) {
                        throw httpError(409, "No rooms of this type are available for those dates.");
                    }
                    const created = {
                        id: randomUUID(),
                        ...details,
                        roomId: room.id,
                        nightlyRate: room.nightlyRate,
                        ...(customerId ? { customerId } : {}),
                        status: "pending",
                        createdAt: new Date().toISOString()
                    };
                    bookings.push(created);
                    await write("bookings", bookings);
                    return created;
                });
                sendJson(response, 201, booking);
                return;
            }
            if (pathname === "/api/my/bookings" && method === "GET") {
                const user = await authorize(request, response, ["customer"]);
                if (!user) return;
                const bookings = await store.read("bookings");
                sendJson(response, 200, bookings.filter((booking) => booking.customerId === user.id));
                return;
            }
            if (pathname === "/api/contact" && method === "POST") {
                const details = validateContact(await readJson(request));
                const message = { id: randomUUID(), ...details, createdAt: new Date().toISOString() };
                await store.mutate(async ({ read, write }) => {
                    const messages = await read("messages");
                    messages.push(message);
                    await write("messages", messages);
                });
                sendJson(response, 201, { id: message.id, message: "Message received." });
                return;
            }

            if (pathname === "/api/bookings" && method === "GET") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                sendJson(response, 200, await store.read("bookings"));
                return;
            }
            const bookingMatch = pathname.match(/^\/api\/bookings\/([^/]+)$/);
            if (bookingMatch && method === "PATCH") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                const { status } = await readJson(request);
                const allowedTransitions = {
                    pending: ["confirmed", "cancelled"],
                    confirmed: ["cancelled", "checked_in"],
                    checked_in: ["checked_out"],
                    checked_out: [],
                    cancelled: []
                };
                const updated = await store.mutate(async ({ read, write }) => {
                    const bookings = await read("bookings");
                    const index = bookings.findIndex((booking) => booking.id === bookingMatch[1]);
                    if (index < 0) throw httpError(404, "Booking not found.");
                    const booking = bookings[index];
                    if (!allowedTransitions[booking.status]?.includes(status)) {
                        throw httpError(400, `Cannot change booking from ${booking.status} to ${status}.`);
                    }
                    booking.status = status;
                    booking.updatedAt = new Date().toISOString();
                    bookings[index] = booking;
                    await write("bookings", bookings);
                    if (status === "checked_out") {
                        const invoices = await read("invoices");
                        if (!invoices.some((invoice) => invoice.bookingId === booking.id)) {
                            const invoice = {
                                id: randomUUID(),
                                bookingId: booking.id,
                                guestName: booking.name,
                                room: booking.room,
                                roomId: booking.roomId,
                                nights: countNights(booking.checkin, booking.checkout),
                                amount: countNights(booking.checkin, booking.checkout) * booking.nightlyRate,
                                status: "pending",
                                createdAt: new Date().toISOString()
                            };
                            invoices.push(invoice);
                            await write("invoices", invoices);
                        }
                    }
                    return booking;
                });
                sendJson(response, 200, updated);
                return;
            }

            if (pathname === "/api/rooms" && method === "GET") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                const [rooms, bookings] = await Promise.all([ensureRooms(), store.read("bookings")]);
                sendJson(response, 200, roomsWithStatus(rooms, bookings));
                return;
            }
            const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
            if (roomMatch && method === "PATCH") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                const { status } = await readJson(request);
                if (!["available", "maintenance"].includes(status)) {
                    throw badRequest("Room status must be available or maintenance.");
                }
                const updated = await store.mutate(async ({ read, write }) => {
                    const rooms = await read("rooms");
                    const room = rooms.find((item) => item.id === roomMatch[1]);
                    if (!room) throw httpError(404, "Room not found.");
                    const bookings = await read("bookings");
                    const hasActiveBookings = bookings.some((booking) =>
                        booking.roomId === room.id && ACTIVE_BOOKING_STATUSES.has(booking.status)
                    );
                    if (status === "maintenance" && hasActiveBookings) {
                        throw httpError(409, "Cancel or complete active reservations before setting this room to maintenance.");
                    }
                    room.status = status;
                    await write("rooms", rooms);
                    return room;
                });
                sendJson(response, 200, updated);
                return;
            }

            if (pathname === "/api/guests" && method === "GET") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                const bookings = await store.read("bookings");
                const guests = new Map();
                for (const booking of bookings) {
                    const key = booking.email.toLowerCase();
                    const current = guests.get(key) || {
                        id: key,
                        name: booking.name,
                        email: booking.email,
                        phone: booking.phone,
                        bookings: 0,
                        latestBooking: booking
                    };
                    current.bookings += 1;
                    if (booking.createdAt > current.latestBooking.createdAt) {
                        current.latestBooking = booking;
                        current.name = booking.name;
                        current.phone = booking.phone;
                    }
                    guests.set(key, current);
                }
                sendJson(response, 200, [...guests.values()]);
                return;
            }

            if (pathname === "/api/dashboard/staff" && method === "GET") {
                if (!await authorize(request, response, ["admin", "staff"])) return;
                const [rooms, bookings] = await Promise.all([ensureRooms(), store.read("bookings")]);
                const displayedRooms = roomsWithStatus(rooms, bookings);
                sendJson(response, 200, {
                    totalRooms: displayedRooms.length,
                    occupied: displayedRooms.filter((room) => room.displayStatus === "occupied").length,
                    available: displayedRooms.filter((room) => room.displayStatus === "available").length,
                    reservations: bookings.filter((booking) => booking.status !== "cancelled").length,
                    recentBookings: bookings.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
                });
                return;
            }

            if (pathname === "/api/dashboard/admin" && method === "GET") {
                if (!await authorize(request, response, ["admin"])) return;
                const [bookings, rooms, invoices] = await Promise.all([
                    store.read("bookings"),
                    ensureRooms(),
                    store.read("invoices")
                ]);
                const guestEmails = new Set(bookings.map((booking) => booking.email.toLowerCase()));
                sendJson(response, 200, {
                    guests: guestEmails.size,
                    rooms: rooms.length,
                    bookings: bookings.length,
                    revenue: invoices.filter((invoice) => invoice.status === "paid")
                        .reduce((total, invoice) => total + invoice.amount, 0),
                    pendingInvoices: invoices.filter((invoice) => invoice.status === "pending").length
                });
                return;
            }

            if (pathname === "/api/users" && method === "GET") {
                if (!await authorize(request, response, ["admin"])) return;
                const users = await store.read("users");
                sendJson(response, 200, users.map(publicUser));
                return;
            }
            if (pathname === "/api/users" && method === "POST") {
                if (!await authorize(request, response, ["admin"])) return;
                const input = await readJson(request);
                const name = requiredText(input.name, "Name", 100);
                const email = normalizeEmail(input.email);
                const password = input.password;
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
                    throw badRequest("Enter a valid email address.");
                }
                if (typeof password !== "string" || password.length < 12 || password.length > 200) {
                    throw badRequest("Staff password must be between 12 and 200 characters.");
                }
                const created = await store.mutate(async ({ read, write }) => {
                    const users = await read("users");
                    if (users.some((user) => user.email === email)) {
                        throw httpError(409, "An account with that email already exists.");
                    }
                    const credentials = await passwordHash(password);
                    const user = {
                        id: randomUUID(), name, email, role: "staff",
                        ...credentials, createdAt: new Date().toISOString()
                    };
                    users.push(user);
                    await write("users", users);
                    return publicUser(user);
                });
                sendJson(response, 201, { user: created });
                return;
            }

            if (pathname === "/api/invoices" && method === "GET") {
                if (!await authorize(request, response, ["admin"])) return;
                sendJson(response, 200, await store.read("invoices"));
                return;
            }
            const invoiceMatch = pathname.match(/^\/api\/invoices\/([^/]+)$/);
            if (invoiceMatch && method === "PATCH") {
                if (!await authorize(request, response, ["admin"])) return;
                const { status } = await readJson(request);
                if (!["pending", "paid"].includes(status)) {
                    throw badRequest("Invoice status must be pending or paid.");
                }
                const updated = await store.mutate(async ({ read, write }) => {
                    const invoices = await read("invoices");
                    const invoice = invoices.find((item) => item.id === invoiceMatch[1]);
                    if (!invoice) throw httpError(404, "Invoice not found.");
                    invoice.status = status;
                    invoice.updatedAt = new Date().toISOString();
                    await write("invoices", invoices);
                    return invoice;
                });
                sendJson(response, 200, updated);
                return;
            }

            if (pathname === "/api/reports" && method === "GET") {
                if (!await authorize(request, response, ["admin"])) return;
                const [bookings, invoices] = await Promise.all([
                    store.read("bookings"),
                    store.read("invoices")
                ]);
                const months = new Map();
                for (const booking of bookings) {
                    const month = booking.checkin.slice(0, 7);
                    const report = months.get(month) || { month, bookings: 0, revenue: 0 };
                    report.bookings += 1;
                    months.set(month, report);
                }
                const invoiceByBooking = new Map(invoices.map((invoice) => [invoice.bookingId, invoice]));
                for (const booking of bookings) {
                    const invoice = invoiceByBooking.get(booking.id);
                    const report = months.get(booking.checkin.slice(0, 7));
                    if (invoice && invoice.status === "paid") report.revenue += invoice.amount;
                }
                sendJson(response, 200, [...months.values()].sort((a, b) => b.month.localeCompare(a.month)));
                return;
            }

            if (pathname.startsWith("/api/")) {
                sendJson(response, 404, { error: "API endpoint not found." });
                return;
            }

            let decodedPath;
            try {
                decodedPath = decodeURIComponent(pathname);
            } catch {
                sendJson(response, 400, { error: "Invalid URL path." });
                return;
            }
            if (decodedPath.startsWith("/admin/") ||
                decodedPath.startsWith("/staff/") ||
                decodedPath.startsWith("/customer/")) {
                const user = await currentUser(request);
                if (!user) {
                    response.writeHead(302, { Location: "/login.html" });
                    response.end();
                    return;
                }
                if (decodedPath.startsWith("/admin/") && user.role !== "admin") {
                    response.writeHead(302, {
                        Location: user.role === "customer" ? "/customer/dashboard.html" : "/staff/dashboard.html"
                    });
                    response.end();
                    return;
                }
                if (decodedPath.startsWith("/staff/") && !["admin", "staff"].includes(user.role)) {
                    response.writeHead(302, { Location: "/customer/dashboard.html" });
                    response.end();
                    return;
                }
                if (decodedPath.startsWith("/customer/") && user.role !== "customer") {
                    response.writeHead(302, {
                        Location: user.role === "admin" ? "/admin/dashboard.html" : "/staff/dashboard.html"
                    });
                    response.end();
                    return;
                }
            }

            if (method !== "GET" && method !== "HEAD") {
                sendJson(response, 405, { error: "Method not allowed." });
                return;
            }
            const relativePath = decodedPath === "/" ? "index.html" : decodedPath.slice(1);
            const filePath = path.resolve(rootDir, relativePath);
            if (!filePath.startsWith(`${rootDir}${path.sep}`)) {
                sendJson(response, 404, { error: "File not found." });
                return;
            }
            const extension = path.extname(filePath).toLowerCase();
            const isHtml = extension === ".html";
            const isCss = extension === ".css" && path.dirname(filePath) === path.join(rootDir, "css");
            const isClientScript = extension === ".js" &&
                path.dirname(filePath) === path.join(rootDir, "scripts") &&
                path.basename(filePath) !== "create-admin.js";
            if (!isHtml && !isCss && !isClientScript) {
                sendJson(response, 404, { error: "File not found." });
                return;
            }
            const content = await fs.readFile(filePath);
            response.writeHead(200, {
                "Cache-Control": "no-store",
                "Content-Type": CONTENT_TYPES[extension]
            });
            response.end(method === "HEAD" ? undefined : content);
        } catch (error) {
            if (response.headersSent) {
                response.destroy(error);
                return;
            }
            if (error.code === "ENOENT") {
                sendJson(response, 404, { error: "File not found." });
                return;
            }
            if (!error.statusCode) {
                console.error(error);
            }
            sendJson(response, error.statusCode || 500, {
                error: error.statusCode ? error.message : "Internal server error."
            });
        }
    });
}

if (require.main === module) {
    const port = Number(process.env.PORT) || 3000;
    createServer().listen(port, "0.0.0.0", () => {
        console.log(`Hotel Paradise is listening on port ${port}`);
    });
}

module.exports = { createInitialAdmin, createServer };
