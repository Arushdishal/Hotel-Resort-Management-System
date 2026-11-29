function money(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(amount);
}

function makeAction(label, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
}

async function loadStaffDashboard() {
    const data = await apiRequest("/api/dashboard/staff");
    const [rooms, occupied, available, reservations] =
        document.querySelectorAll("[data-staff-stat]");
    rooms.textContent = data.totalRooms;
    occupied.textContent = data.occupied;
    available.textContent = data.available;
    reservations.textContent = data.reservations;

    const body = document.querySelector("#recent-bookings tbody");
    body.replaceChildren();
    for (const booking of data.recentBookings) {
        const row = document.createElement("tr");
        addCell(row, booking.name);
        addCell(row, `${booking.room} (${booking.roomId})`);
        addCell(row, booking.checkin);
        addCell(row, booking.status.replace("_", " "));
        body.append(row);
    }
}

async function loadReservations() {
    const bookings = await apiRequest("/api/bookings");
    const body = document.querySelector("#reservations-table tbody");
    body.replaceChildren();
    for (const booking of bookings) {
        const row = document.createElement("tr");
        addCell(row, booking.id);
        addCell(row, booking.name);
        addCell(row, booking.email);
        addCell(row, `${booking.room} (${booking.roomId})`);
        addCell(row, booking.checkin);
        addCell(row, booking.checkout);
        addCell(row, booking.status.replace("_", " "));
        const actions = document.createElement("td");
        const next = {
            pending: [["Confirm", "confirmed"], ["Cancel", "cancelled"]],
            confirmed: [["Check in", "checked_in"], ["Cancel", "cancelled"]],
            checked_in: [["Check out", "checked_out"]]
        }[booking.status] || [];
        for (const [label, status] of next) {
            actions.append(makeAction(label, async () => {
                try {
                    await apiRequest(`/api/bookings/${encodeURIComponent(booking.id)}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status })
                    });
                    await loadReservations();
                } catch (error) {
                    showMessage(document.querySelector("#page-status"), error.message, true);
                }
            }));
        }
        row.append(actions);
        body.append(row);
    }
}

async function loadRooms() {
    const rooms = await apiRequest("/api/rooms");
    const body = document.querySelector("#rooms-table tbody");
    body.replaceChildren();
    for (const room of rooms) {
        const row = document.createElement("tr");
        addCell(row, room.id);
        addCell(row, room.type);
        addCell(row, money(room.nightlyRate));
        addCell(row, room.displayStatus);
        const actionCell = document.createElement("td");
        if (["available", "maintenance"].includes(room.displayStatus)) {
            const nextStatus = room.displayStatus === "maintenance" ? "available" : "maintenance";
            actionCell.append(makeAction(
                nextStatus === "available" ? "Set available" : "Set maintenance",
                async () => {
                    try {
                        await apiRequest(`/api/rooms/${encodeURIComponent(room.id)}`, {
                            method: "PATCH",
                            body: JSON.stringify({ status: nextStatus })
                        });
                        await loadRooms();
                    } catch (error) {
                        showMessage(document.querySelector("#page-status"), error.message, true);
                    }
                }
            ));
        }
        row.append(actionCell);
        body.append(row);
    }
}

async function loadGuests() {
    const guests = await apiRequest("/api/guests");
    const body = document.querySelector("#guests-table tbody");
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

async function loadStayOptions(form) {
    const bookings = await apiRequest("/api/bookings");
    const select = form.elements.booking;
    select.replaceChildren(select.options[0]);
    const eligible = bookings.filter((booking) => ["confirmed", "checked_in"].includes(booking.status));
    for (const booking of eligible) {
        const option = document.createElement("option");
        option.value = booking.id;
        option.textContent = `${booking.name} — ${booking.roomId} — ${booking.status.replace("_", " ")}`;
        option.dataset.status = booking.status;
        select.append(option);
    }
}

async function setupStayForm() {
    const form = document.querySelector("#stay-form");
    await loadStayOptions(form);
    if (form.dataset.handlerAttached) return;
    form.dataset.handlerAttached = "true";
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = document.querySelector("#stay-action-status");
        const bookingId = form.elements.booking.value;
        const selected = form.elements.booking.selectedOptions[0];
        const nextStatus = form.elements.nextStatus.value;
        if (!bookingId) {
            showMessage(status, "There are no eligible reservations to update.", true);
            return;
        }
        if ((selected.dataset.status === "confirmed" && nextStatus !== "checked_in") ||
            (selected.dataset.status === "checked_in" && nextStatus !== "checked_out")) {
            showMessage(status, "Choose the action that matches this reservation's current status.", true);
            return;
        }
        try {
            await apiRequest(`/api/bookings/${encodeURIComponent(bookingId)}`, {
                method: "PATCH",
                body: JSON.stringify({ status: nextStatus })
            });
            showMessage(status, "Stay status updated.");
            await loadStayOptions(form);
        } catch (error) {
            showMessage(status, error.message, true);
        }
    });
}

async function startStaffPage() {
    const user = await requireRoles(["staff", "admin"]);
    if (!user) return;
    const status = document.querySelector("#page-status");
    try {
        if (location.pathname.endsWith("/dashboard.html")) await loadStaffDashboard();
        if (location.pathname.endsWith("/reservations.html")) await loadReservations();
        if (location.pathname.endsWith("/rooms.html")) await loadRooms();
        if (location.pathname.endsWith("/guests.html")) await loadGuests();
        if (location.pathname.endsWith("/checkin-checkout.html")) await setupStayForm();
    } catch (error) {
        showMessage(status, error.message, true);
    }
}

startStaffPage();
