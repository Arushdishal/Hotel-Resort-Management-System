async function loadCustomerBookings() {
    const status = document.querySelector("#page-status");
    try {
        const bookings = await apiRequest("/api/my/bookings");
        const body = document.querySelector("#customer-bookings tbody");
        body.replaceChildren();
        for (const booking of bookings) {
            const row = document.createElement("tr");
            addCell(row, booking.id);
            addCell(row, `${booking.room} (${booking.roomId})`);
            addCell(row, booking.checkin);
            addCell(row, booking.checkout);
            addCell(row, booking.guests);
            addCell(row, booking.status.replace("_", " "));
            body.append(row);
        }
        document.querySelector("#no-bookings").hidden = bookings.length > 0;
        document.querySelector("#customer-bookings").hidden = bookings.length === 0;
    } catch (error) {
        showMessage(status, error.message, true);
    }
}

async function startCustomerDashboard() {
    const user = await requireRoles(["customer"]);
    if (!user) return;
    await loadCustomerBookings();
}

startCustomerDashboard().catch((error) => {
    showMessage(document.querySelector("#page-status"), error.message, true);
});
