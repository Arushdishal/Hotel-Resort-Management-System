const form = document.querySelector("#booking-form");
const statusMessage = document.querySelector("#form-status");
const roomSelect = form.elements.room;
const guestInput = form.elements.guests;
const checkinInput = form.elements.checkin;
const checkoutInput = form.elements.checkout;
const roomCapacities = {
    "Standard Room": 2,
    "Deluxe Room": 2,
    "Suite Room": 4
};

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function updateRoomCapacity() {
    const capacity = roomCapacities[roomSelect.value] || 4;
    guestInput.max = String(capacity);
    if (Number(guestInput.value) > capacity) guestInput.value = "";
}

checkinInput.min = localDateString(new Date());
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
checkoutInput.min = localDateString(tomorrow);
checkinInput.addEventListener("change", () => {
    if (checkinInput.value) {
        const firstValidCheckout = new Date(`${checkinInput.value}T00:00:00`);
        firstValidCheckout.setDate(firstValidCheckout.getDate() + 1);
        checkoutInput.min = localDateString(firstValidCheckout);
    } else {
        checkoutInput.min = localDateString(tomorrow);
    }
    if (checkoutInput.value && checkoutInput.value < checkoutInput.min) {
        checkoutInput.value = "";
    }
});
roomSelect.addEventListener("change", updateRoomCapacity);

const requestedRoom = new URLSearchParams(window.location.search).get("room");
const roomNames = {
    standard: "Standard Room",
    deluxe: "Deluxe Room",
    suite: "Suite Room"
};
if (roomNames[requestedRoom]) {
    roomSelect.value = roomNames[requestedRoom];
    updateRoomCapacity();
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusMessage.textContent = "";
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
        const result = await apiRequest("/api/bookings", {
            method: "POST",
            body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });

        sessionStorage.setItem("hotelBookingConfirmation", JSON.stringify(result));
        window.location.href = "booking-confirmation.html";
    } catch (error) {
        statusMessage.textContent = error.message || "Unable to reach the booking service.";
        submitButton.disabled = false;
    }
});
