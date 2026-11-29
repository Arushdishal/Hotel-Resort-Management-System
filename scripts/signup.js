const signupForm = document.querySelector("#signup-form");
const signupStatus = document.querySelector("#signup-status");

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = signupForm.querySelector('button[type="submit"]');
    const password = signupForm.elements.password.value;
    if (password !== signupForm.elements.confirmPassword.value) {
        showMessage(signupStatus, "The passwords do not match.", true);
        return;
    }

    button.disabled = true;
    signupStatus.textContent = "";
    try {
        await apiRequest("/api/auth/signup", {
            method: "POST",
            body: JSON.stringify({
                name: signupForm.elements.name.value,
                email: signupForm.elements.email.value,
                password
            })
        });
        window.location.href = "/customer/dashboard.html";
    } catch (error) {
        showMessage(signupStatus, error.message, true);
        button.disabled = false;
    }
});
