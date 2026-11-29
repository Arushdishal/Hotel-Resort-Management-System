const roomDetails = {
    standard: {
        name: "Standard Room",
        description: "Simple and comfortable accommodation for a short stay.",
        price: "₹2,000 / night",
        capacity: 2,
        image: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80",
        features: ["Queen-size bed", "Air conditioning", "Television", "Wi-Fi", "Attached bathroom"]
    },
    deluxe: {
        name: "Deluxe Room",
        description: "A comfortable room with modern facilities for a relaxing stay.",
        price: "₹3,000 / night",
        capacity: 2,
        image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80",
        features: ["King-size bed", "Air conditioning", "Television", "Wi-Fi", "Attached bathroom"]
    },
    suite: {
        name: "Suite Room",
        description: "A spacious room suitable for families and longer stays.",
        price: "₹5,000 / night",
        capacity: 4,
        image: "https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1000&q=80",
        features: ["King-size bed", "Separate sitting area", "Air conditioning", "Television", "Wi-Fi", "Attached bathroom"]
    }
};

const roomKey = new URLSearchParams(window.location.search).get("room") || "deluxe";
const room = roomDetails[roomKey] || roomDetails.deluxe;
const features = document.querySelector(".room-features");

document.title = `${room.name} Details - Hotel Paradise`;
document.querySelector("#room-title").textContent = room.name;
document.querySelector("#room-heading").textContent = room.name;
document.querySelector("#room-description").textContent = room.description;
document.querySelector("#room-price").textContent = room.price;
document.querySelector("#room-capacity").textContent = `Suitable for up to ${room.capacity} guests.`;
document.querySelector("#room-image").src = room.image;
document.querySelector("#room-image").alt = room.name;
features.replaceChildren(...room.features.map((feature) => {
    const item = document.createElement("li");
    item.textContent = feature;
    return item;
}));
document.querySelector("#book-room").href = `booking.html?room=${encodeURIComponent(roomKey)}`;
