const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    loginStatus.textContent = "";

    try {
        const { user } = await apiRequest("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email: loginForm.elements.email.value,
                password: loginForm.elements.password.value
            })
        });
        const dashboards = {
            admin: "/admin/dashboard.html",
            staff: "/staff/dashboard.html",
            customer: "/customer/dashboard.html"
        };
        window.location.href = dashboards[user.role] || "/login.html";
    } catch (error) {
        showMessage(loginStatus, error.message, true);
        button.disabled = false;
    }
});
