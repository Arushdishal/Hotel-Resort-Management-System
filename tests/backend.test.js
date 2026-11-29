const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialAdmin, createServer } = require("../server");

async function postJson(url, payload, cookie) {
    return fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(cookie ? { Cookie: cookie } : {})
        },
        body: JSON.stringify(payload)
    });
}

async function patchJson(url, payload, cookie) {
    return fetch(url, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            ...(cookie ? { Cookie: cookie } : {})
        },
        body: JSON.stringify(payload)
    });
}

function dateAfter(days) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

test("authentication and hotel management workflows persist and enforce roles", async (t) => {
    const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "hotel-paradise-"));
    await createInitialAdmin({
        dataDir,
        name: "Hotel Admin",
        email: "admin@example.com",
        password: "A-strong-admin-password"
    });
    const server = createServer({ dataDir });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(async () => {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
        await fs.rm(dataDir, { recursive: true, force: true });
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    assert.deepEqual(await healthResponse.json(), { status: "ok" });
    const deployHealthResponse = await fetch(`${baseUrl}/health`);
    assert.equal(deployHealthResponse.status, 200);
    assert.deepEqual(await deployHealthResponse.json(), { status: "ok" });

    const firstCheckin = dateAfter(10);
    const firstCheckout = dateAfter(12);
    const secondCheckin = dateAfter(15);
    const secondCheckout = dateAfter(17);

    const homepageResponse = await fetch(baseUrl);
    assert.equal(homepageResponse.status, 200);
    assert.match(await homepageResponse.text(), /Hotel Paradise/);

    const signupPage = await fetch(`${baseUrl}/signup.html`);
    assert.equal(signupPage.status, 200);

    const sourceResponse = await fetch(`${baseUrl}/server.js`);
    assert.equal(sourceResponse.status, 404);
    const setupSourceResponse = await fetch(`${baseUrl}/scripts/create-admin.js`);
    assert.equal(setupSourceResponse.status, 404);
    const protectedPage = await fetch(`${baseUrl}/admin/dashboard.html`, { redirect: "manual" });
    assert.equal(protectedPage.status, 302);
    assert.equal(protectedPage.headers.get("location"), "/login.html");
    const unauthorizedResponse = await fetch(`${baseUrl}/api/bookings`);
    assert.equal(unauthorizedResponse.status, 401);

    const badLogin = await postJson(`${baseUrl}/api/auth/login`, {
        email: "admin@example.com",
        password: "not-the-password"
    });
    assert.equal(badLogin.status, 401);
    const crossOriginRequest = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Origin: "http://untrusted.example" }
    });
    assert.equal(crossOriginRequest.status, 403);

    const adminLogin = await postJson(`${baseUrl}/api/auth/login`, {
        email: "admin@example.com",
        password: "A-strong-admin-password"
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get("set-cookie").split(";")[0];
    const adminPage = await fetch(`${baseUrl}/admin/dashboard.html`, {
        headers: { Cookie: adminCookie }
    });
    assert.equal(adminPage.status, 200);

    const roomResponse = await fetch(`${baseUrl}/api/rooms`, {
        headers: { Cookie: adminCookie }
    });
    assert.equal(roomResponse.status, 200);
    assert.equal((await roomResponse.json()).length, 30);

    const bookingResponse = await postJson(`${baseUrl}/api/bookings`, {
        name: "Alex Guest",
        email: "alex@example.com",
        phone: "+91 98765 43210",
        room: "Deluxe Room",
        checkin: firstCheckin,
        checkout: firstCheckout,
        guests: "2"
    });
    assert.equal(bookingResponse.status, 201);
    const booking = await bookingResponse.json();
    assert.equal(booking.status, "pending");
    assert.ok(booking.roomId);

    const invalidBookingResponse = await postJson(`${baseUrl}/api/bookings`, {
        name: "Alex Guest",
        email: "alex@example.com",
        phone: "123456789",
        room: "Deluxe Room",
        checkin: firstCheckout,
        checkout: firstCheckin,
        guests: 2
    });
    assert.equal(invalidBookingResponse.status, 400);
    assert.match((await invalidBookingResponse.json()).error, /valid dates/i);

    const pastBookingResponse = await postJson(`${baseUrl}/api/bookings`, {
        name: "Alex Guest",
        email: "alex@example.com",
        phone: "+91 98765 43210",
        room: "Deluxe Room",
        checkin: "2020-01-10",
        checkout: "2020-01-12",
        guests: 2
    });
    assert.equal(pastBookingResponse.status, 400);
    assert.match((await pastBookingResponse.json()).error, /cannot be in the past/i);

    for (const [room, guests, capacity] of [
        ["Standard Room", 3, 2],
        ["Deluxe Room", 3, 2],
        ["Suite Room", 5, 4]
    ]) {
        const overCapacityResponse = await postJson(`${baseUrl}/api/bookings`, {
            name: "Alex Guest",
            email: "alex@example.com",
            phone: "+91 98765 43210",
            room,
            checkin: firstCheckin,
            checkout: firstCheckout,
            guests
        });
        assert.equal(overCapacityResponse.status, 400);
        assert.match((await overCapacityResponse.json()).error, new RegExp(`between 1 and ${capacity}`));
    }

    const signupResponse = await postJson(`${baseUrl}/api/auth/signup`, {
        name: "Alex Guest",
        email: "alex@example.com",
        password: "A-strong-customer-password",
        role: "admin"
    });
    assert.equal(signupResponse.status, 201);
    const signupResult = await signupResponse.json();
    assert.equal(signupResult.user.role, "customer");
    const customerCookie = signupResponse.headers.get("set-cookie").split(";")[0];

    const customerPage = await fetch(`${baseUrl}/customer/dashboard.html`, {
        headers: { Cookie: customerCookie }
    });
    assert.equal(customerPage.status, 200);
    const deniedCustomerPage = await fetch(`${baseUrl}/admin/dashboard.html`, {
        headers: { Cookie: customerCookie },
        redirect: "manual"
    });
    assert.equal(deniedCustomerPage.status, 302);
    assert.equal(deniedCustomerPage.headers.get("location"), "/customer/dashboard.html");

    const priorReservations = await fetch(`${baseUrl}/api/my/bookings`, {
        headers: { Cookie: customerCookie }
    });
    assert.deepEqual(await priorReservations.json(), []);
    const deniedCustomerReservations = await fetch(`${baseUrl}/api/bookings`, {
        headers: { Cookie: customerCookie }
    });
    assert.equal(deniedCustomerReservations.status, 403);

    const linkedBookingResponse = await postJson(`${baseUrl}/api/bookings`, {
        name: "Alex Guest",
        email: "alex@example.com",
        phone: "+91 98765 43210",
        room: "Deluxe Room",
        checkin: secondCheckin,
        checkout: secondCheckout,
        guests: "2"
    }, customerCookie);
    assert.equal(linkedBookingResponse.status, 201);
    const linkedBooking = await linkedBookingResponse.json();
    assert.equal(linkedBooking.customerId, signupResult.user.id);
    const ownedReservations = await fetch(`${baseUrl}/api/my/bookings`, {
        headers: { Cookie: customerCookie }
    });
    const ownedRecords = await ownedReservations.json();
    assert.equal(ownedRecords.length, 1);
    assert.equal(ownedRecords[0].id, linkedBooking.id);

    const duplicateSignup = await postJson(`${baseUrl}/api/auth/signup`, {
        name: "Duplicate Guest",
        email: "alex@example.com",
        password: "Another-strong-password"
    });
    assert.equal(duplicateSignup.status, 409);

    const staffCreate = await postJson(`${baseUrl}/api/users`, {
        name: "Hotel Staff",
        email: "staff@example.com",
        password: "A-strong-staff-password"
    }, adminCookie);
    assert.equal(staffCreate.status, 201);
    assert.equal((await staffCreate.json()).user.role, "staff");

    const staffLogin = await postJson(`${baseUrl}/api/auth/login`, {
        email: "staff@example.com",
        password: "A-strong-staff-password"
    });
    assert.equal(staffLogin.status, 200);
    const staffCookie = staffLogin.headers.get("set-cookie").split(";")[0];

    const deniedUserCreate = await postJson(`${baseUrl}/api/users`, {
        name: "Another Staff",
        email: "another@example.com",
        password: "Another-strong-password"
    }, staffCookie);
    assert.equal(deniedUserCreate.status, 403);
    const deniedAdminPage = await fetch(`${baseUrl}/admin/dashboard.html`, {
        headers: { Cookie: staffCookie },
        redirect: "manual"
    });
    assert.equal(deniedAdminPage.status, 302);
    assert.equal(deniedAdminPage.headers.get("location"), "/staff/dashboard.html");

    const maintenanceResponse = await patchJson(`${baseUrl}/api/rooms/101`, {
        status: "maintenance"
    }, staffCookie);
    assert.equal(maintenanceResponse.status, 200);
    const availableResponse = await patchJson(`${baseUrl}/api/rooms/101`, {
        status: "available"
    }, staffCookie);
    assert.equal(availableResponse.status, 200);

    for (const status of ["confirmed", "checked_in", "checked_out"]) {
        const transition = await patchJson(`${baseUrl}/api/bookings/${booking.id}`, { status }, staffCookie);
        assert.equal(transition.status, 200);
        assert.equal((await transition.json()).status, status);
    }

    const guestsResponse = await fetch(`${baseUrl}/api/guests`, {
        headers: { Cookie: staffCookie }
    });
    assert.equal(guestsResponse.status, 200);
    assert.equal((await guestsResponse.json())[0].email, "alex@example.com");

    const invoiceResponse = await fetch(`${baseUrl}/api/invoices`, {
        headers: { Cookie: adminCookie }
    });
    assert.equal(invoiceResponse.status, 200);
    const [invoice] = await invoiceResponse.json();
    assert.equal(invoice.amount, 6000);
    const paidResponse = await patchJson(`${baseUrl}/api/invoices/${invoice.id}`, {
        status: "paid"
    }, adminCookie);
    assert.equal(paidResponse.status, 200);

    const reportResponse = await fetch(`${baseUrl}/api/reports`, {
        headers: { Cookie: adminCookie }
    });
    assert.equal(reportResponse.status, 200);
    assert.equal((await reportResponse.json())[0].revenue, 6000);

    const contactResponse = await postJson(`${baseUrl}/api/contact`, {
        name: "Alex Guest",
        email: "alex@example.com",
        message: "Please call me about a booking."
    });
    assert.equal(contactResponse.status, 201);

    const logoutResponse = await postJson(`${baseUrl}/api/auth/logout`, {}, staffCookie);
    assert.equal(logoutResponse.status, 200);
    const signedOutResponse = await fetch(`${baseUrl}/api/bookings`, {
        headers: { Cookie: staffCookie }
    });
    assert.equal(signedOutResponse.status, 401);

    const bookings = JSON.parse(await fs.readFile(path.join(dataDir, "bookings.json"), "utf8"));
    const messages = JSON.parse(await fs.readFile(path.join(dataDir, "messages.json"), "utf8"));
    const users = JSON.parse(await fs.readFile(path.join(dataDir, "users.json"), "utf8"));
    assert.equal(bookings.length, 2);
    assert.equal(messages.length, 1);
    assert.equal(users.length, 3);
    assert.notEqual(users[0].passwordHash, "A-strong-admin-password");
});
