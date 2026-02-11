import { loadDashboardData } from './dashboard-app.js';

export function showAuth() {
    document.getElementById('auth-container').style.display = 'flex';
    document.getElementById('dashboard').style.display = 'none';
}

export const VIEWS = ['dashboard', 'devices', 'analytics', 'alerts', 'settings', 'superadmin'];

export function showView(viewName) {
    // Hide all views
    VIEWS.forEach(view => {
        const el = document.getElementById(view + '-view');
        if (el) el.style.display = 'none';
    });

    // Show selected view
    const selectedEl = document.getElementById(viewName + '-view');
    if (selectedEl) selectedEl.style.display = 'block';

    // Update nav active state
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('onclick')?.includes(`'${viewName}'`)) {
            link.classList.add('active');
        }
    });

    // Handle special view initialization
    if (viewName === 'superadmin') {
        loadSuperAdminData();
    } else if (viewName === 'dashboard') {
        loadDashboardData();
    }
}

// Make globally available
window.showView = showView;

export function showDashboard() {
    document.getElementById('auth-container').style.display = 'none';
    document.getElementById('dashboard').style.display = 'flex';

    // Always reset to dashboard view on login
    showView('dashboard');
}

export function showLoginForm() {
    document.getElementById('login-form').style.display = 'block';
    document.getElementById('register-form').style.display = 'none';
}

export function showRegisterForm() {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('register-form').style.display = 'block';
}

export async function login() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
        showAuthError('Please enter email and password');
        return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showAuthError('Please enter a valid email address');
        return;
    }

    try {
        await firebase.auth().signInWithEmailAndPassword(email, password);
        hideAuthError();
    } catch (error) {
        showAuthError(error.message);
    }
}

export async function register() {
    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const password = document.getElementById('register-password').value;

    if (!name || !email || !password) {
        showAuthError('Please fill all fields');
        return;
    }

    if (password.length < 6) {
        showAuthError('Password must be at least 6 characters');
        return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showAuthError('Please enter a valid email address');
        return;
    }

    try {
        const result = await firebase.auth().createUserWithEmailAndPassword(email, password);
        await result.user.updateProfile({ displayName: name });

        // Create user record in database
        await firebase.database().ref(`/users/${result.user.uid}`).set({
            name: name,
            email: email,
            role: 'user',
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            devices: []
        });

        hideAuthError();
    } catch (error) {
        showAuthError(error.message);
    }
}

export function logout() {
    firebase.auth().signOut()
        .then(() => {
            // Reset UI state
            document.getElementById('superadmin-nav').style.display = 'none';
            showView('dashboard'); // Reset to default view
            document.getElementById('user-name').textContent = 'User Name';
            document.getElementById('user-role').textContent = 'User';
            // currentUser will be updated via onAuthStateChanged in app.js
        });
}

export function showAuthError(message) {
    const errorDiv = document.getElementById('auth-error');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
}

export function hideAuthError() {
    document.getElementById('auth-error').style.display = 'none';
}

// Export auth functions to window for HTML onclick handlers
window.login = login;
window.register = register;
window.logout = logout;
window.showLoginForm = showLoginForm;
window.showRegisterForm = showRegisterForm;
