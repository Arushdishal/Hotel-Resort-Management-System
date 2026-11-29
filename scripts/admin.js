function adminMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(amount);
}

function adminAction(label, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
}

async function loadAdminDashboard() {
    const data = await apiRequest("/api/dashboard/admin");
    const stats = document.querySelectorAll("[data-admin-stat]");
    [data.guests, data.rooms, data.bookings, adminMoney(data.revenue)].forEach((value, index) => {
        stats[index].textContent = value;
    });
    document.querySelector("#pending-invoices").textContent = data.pendingInvoices;

    const users = await apiRequest("/api/users");
    const body = document.querySelector("#staff-users tbody");
    body.replaceChildren();
    for (const user of users.filter((item) => item.role === "staff")) {
        const row = document.createElement("tr");
        addCell(row, user.name);
        addCell(row, user.email);
        addCell(row, user.role);
        body.append(row);
    }

    document.querySelector("#staff-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const status = document.querySelector("#staff-form-status");
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
            await apiRequest("/api/users", {
                method: "POST",
                body: JSON.stringify({
                    name: form.elements.name.value,
                    email: form.elements.email.value,
                    password: form.elements.password.value
                })
            });
            form.reset();
            showMessage(status, "Staff account created.");
            await loadStaffUsers();
        } catch (error) {
            showMessage(status, error.message, true);
        } finally {
            button.disabled = false;
        }
    });
}

async function loadStaffUsers() {
    const users = await apiRequest("/api/users");
    const body = document.querySelector("#staff-users tbody");
    body.replaceChildren();
    for (const user of users.filter((item) => item.role === "staff")) {
        const row = document.createElement("tr");
        addCell(row, user.name);
        addCell(row, user.email);
        addCell(row, user.role);
        body.append(row);
    }
}

async function loadAdminGuests() {
    const guests = await apiRequest("/api/guests");
    const body = document.querySelector("#admin-guests tbody");
    body.replaceChildren();
    for (const guest of guests) {
        const row = document.createElement("tr");
        addCell(row, guest.name);
        addCell(row, guest.email);
        addCell(row, guest.phone);
        addCell(row, `${guest.latestBooking.room} (${guest.latestBooking.roomId})`);
        addCell(row, guest.bookings);
        body.append(row);
    }
}

async function loadBilling() {
    const invoices = await apiRequest("/api/invoices");
    const body = document.querySelector("#billing-table tbody");
    body.replaceChildren();
    for (const invoice of invoices) {
        const row = document.createElement("tr");
        addCell(row, invoice.id);
        addCell(row, invoice.guestName);
        addCell(row, `${invoice.room} (${invoice.roomId})`);
        addCell(row, `${invoice.nights} × ${adminMoney(invoice.amount / invoice.nights)}`);
        addCell(row, adminMoney(invoice.amount));
        addCell(row, invoice.status);
        const actionCell = document.createElement("td");
        actionCell.append(adminAction(invoice.status === "paid" ? "Mark pending" : "Mark paid", async () => {
            try {
                await apiRequest(`/api/invoices/${encodeURIComponent(invoice.id)}`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: invoice.status === "paid" ? "pending" : "paid" })
                });
                await loadBilling();
            } catch (error) {
                showMessage(document.querySelector("#page-status"), error.message, true);
            }
        }));
        row.append(actionCell);
        body.append(row);
    }
}

async function loadReports() {
    const reports = await apiRequest("/api/reports");
    const body = document.querySelector("#reports-table tbody");
    body.replaceChildren();
    for (const report of reports) {
        const row = document.createElement("tr");
        addCell(row, report.month);
        addCell(row, report.bookings);
        addCell(row, adminMoney(report.revenue));
        body.append(row);
    }
}

async function startAdminPage() {
    const user = await requireRoles(["admin"]);
    if (!user) return;
    try {
        if (location.pathname.endsWith("/dashboard.html")) await loadAdminDashboard();
        if (location.pathname.endsWith("/guests.html")) await loadAdminGuests();
        if (location.pathname.endsWith("/billing.html")) await loadBilling();
        if (location.pathname.endsWith("/reports.html")) await loadReports();
    } catch (error) {
        showMessage(document.querySelector("#page-status"), error.message, true);
    }
}

startAdminPage();
