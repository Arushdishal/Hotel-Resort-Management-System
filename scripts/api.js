async function apiRequest(url, options = {}) {
    const startupHelp = "Start the backend with npm start, then open http://localhost:3000.";
    let response;
    try {
        response = await fetch(url, {
            ...options,
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...options.headers
            }
        });
    } catch {
        throw new Error(`Cannot reach the Hotel Paradise backend. ${startupHelp}`);
    }

    let result = {};
    if (response.status !== 204) {
        try {
            const body = await response.text();
            result = body ? JSON.parse(body) : null;
        } catch {
            throw new Error(`The server returned an unexpected response. ${startupHelp}`);
        }
    }
    if (result === null) {
        throw new Error(`The server returned an empty response. ${startupHelp}`);
    }
    if (!response.ok) {
        const error = new Error((result && result.error) || `The request failed with status ${response.status}.`);
        error.status = response.status;
        throw error;
    }
    return result;
}

function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.dataset.state = isError ? "error" : "success";
}

function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value == null ? "" : String(value);
    row.append(cell);
    return cell;
}

function addLogout(button) {
    button.addEventListener("click", async () => {
        try {
            await apiRequest("/api/auth/logout", { method: "POST" });
        } finally {
            window.location.href = "/login.html";
        }
    });
}

async function requireRoles(roles) {
    try {
        const { user } = await apiRequest("/api/auth/me");
        if (!roles.includes(user.role)) {
            window.location.href = user.role === "admin" ? "/admin/dashboard.html" : "/staff/dashboard.html";
            return null;
        }
        document.querySelectorAll("[data-user-name]").forEach((element) => {
            element.textContent = user.name;
        });
        document.querySelectorAll("[data-logout]").forEach(addLogout);
        return user;
    } catch (error) {
        if (error.status === 401) {
            window.location.href = "/login.html";
            return null;
        }
        throw error;
    }
}
