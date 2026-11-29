const form = document.querySelector("#contact-form");
const statusMessage = document.querySelector("#form-status");

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusMessage.textContent = "";
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
        const result = await apiRequest("/api/contact", {
            method: "POST",
            body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });

        form.reset();
        statusMessage.textContent = result.message || "Your message has been received. Thank you for contacting us.";
    } catch (error) {
        statusMessage.textContent = error.message || "Unable to reach the contact service.";
    } finally {
        submitButton.disabled = false;
    }
});
