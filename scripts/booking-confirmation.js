const details = sessionStorage.getItem("hotelBookingConfirmation");
const summary = document.querySelector("#booking-summary");
const missingMessage = document.querySelector("#booking-missing");

let booking;
try {
    booking = details ? JSON.parse(details) : null;
} catch {
    booking = null;
}

if (booking && typeof booking === "object" &&
    typeof booking.id === "string" &&
    typeof booking.room === "string" &&
    typeof booking.checkin === "string" &&
    typeof booking.checkout === "string") {
    document.querySelector("#booking-id").textContent = booking.id;
    document.querySelector("#booking-room").textContent = booking.room;
    document.querySelector("#booking-checkin").textContent = booking.checkin;
    document.querySelector("#booking-checkout").textContent = booking.checkout;
    summary.hidden = false;
} else {
    sessionStorage.removeItem("hotelBookingConfirmation");
    missingMessage.hidden = false;
}
