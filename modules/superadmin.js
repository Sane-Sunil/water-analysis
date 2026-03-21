// superAdminModule.js
// Purpose: SuperAdmin admin management using RTDB metadata only

class SuperAdminModule {
    constructor(firebaseCore, authModule, permissionModule) {
        this.db = firebaseCore;
        this.auth = authModule;
        this.permissions = permissionModule;
    }

    async createUser(userData) {
        if (!await this.permissions.canCreateUser()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        try {
            const user = await this.auth.createUserWithoutLogin(userData.email, userData.password);
            const userId = user.uid;

            const payload = {
                name: userData.name,
                email: userData.email,
                role: 'user',
                enabled: true,
                createdAt: firebase.database.ServerValue.TIMESTAMP,
                devices: {}
            };

            await this.db.write(`/users/${userId}`, payload);

            return { success: true, userId };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async createAdmin(adminId, name) {
        if (!await this.permissions.canCreateAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const payload = {
            name,
            enabled: true,
            users: {}
        };

        await this.db.write(`/admins/${adminId}`, payload);
        return { success: true, adminId };
    }

    async removeAdmin(adminId) {
        if (!await this.permissions.canDeleteAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        await this.db.remove(`/admins/${adminId}`);
        return { success: true };
    }

    async enableAdmin(adminId) {
        if (!await this.permissions.canAccessAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        await this.db.update(`/admins/${adminId}`, { enabled: true });
        return { success: true };
    }

    async disableAdmin(adminId) {
        if (!await this.permissions.canAccessAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        await this.db.update(`/admins/${adminId}`, { enabled: false });
        return { success: true };
    }

    async assignUserToAdmin(adminId, userId) {
        if (!await this.permissions.canAssignUserToAdmin(adminId, userId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        await this.db.write(`/admins/${adminId}/users/${userId}`, true);
        return { success: true };
    }

    async revokeUserFromAdmin(adminId, userId) {
        if (!await this.permissions.canAccessAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        await this.db.remove(`/admins/${adminId}/users/${userId}`);
        return { success: true };
    }

    async getAllAdmins() {
        if (!await this.permissions.canAccessAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const snap = await this.db.read('/admins');
        return { success: true, admins: snap.exists() ? snap.val() : {} };
    }

    async getAllUsers() {
        if (!await this.permissions.canAccessAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const snap = await this.db.read('/users');
        return { success: true, users: snap.exists() ? snap.val() : {} };
    }

    async getAllDevices() {
        if (!await this.permissions.canAccessAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const snap = await this.db.read('/devices');
        return { success: true, devices: snap.exists() ? snap.val() : {} };
    }

    async getAdminDetails(adminId) {
        if (!await this.permissions.canAccessAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const snap = await this.db.read(`/admins/${adminId}`);
        return snap.exists()
            ? { success: true, admin: snap.val() }
            : { success: false, error: 'Admin not found' };
    }

    async assignDeviceToUser(userId, deviceId) {
        // SuperAdmin can assign devices to any user
        if (!await this.permissions.canAccessAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        // Verify user exists
        const userSnap = await this.db.read(`/users/${userId}`);
        if (!userSnap.exists()) {
            return { success: false, error: 'User not found' };
        }

        // Verify device exists
        const deviceSnap = await this.db.read(`/devices/${deviceId}`);
        if (!deviceSnap.exists()) {
            return { success: false, error: 'Device not found' };
        }

        try {
            await this.db.write(`/users/${userId}/devices/${deviceId}`, true);
            await this.db.write(`/devices/${deviceId}/users/${userId}`, true);
            
            // Log activity
            const userData = userSnap.val();
            const deviceData = deviceSnap.val();
            await this.logAdminActivity(
                'system', 
                'device_assigned', 
                `Device assigned to user`, 
                `Device ${deviceData.details?.nickname || deviceId} assigned to user ${userData.name}`
            );
            
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async getAdminUsers(adminId) {
        if (!await this.permissions.canAccessAdmin(adminId)) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const snap = await this.db.read(`/admins/${adminId}/users`);
        if (!snap.exists()) return { success: true, users: {} };

        const userIds = Object.keys(snap.val());
        const users = {};

        for (const userId of userIds) {
            const userSnap = await this.db.read(`/users/${userId}`);
            if (userSnap.exists()) users[userId] = userSnap.val();
        }

        return { success: true, users };
    }

    async getSystemStats() {
        if (!await this.permissions.canAccessAdmin()) {
            return { success: false, error: 'Insufficient permissions' };
        }

        const [adminsSnap, usersSnap, devicesSnap] = await Promise.all([
            this.db.read('/admins'),
            this.db.read('/users'),
            this.db.read('/devices')
        ]);

        const stats = {
            totalAdmins: adminsSnap.exists() ? Object.keys(adminsSnap.val()).length : 0,
            totalUsers: usersSnap.exists() ? Object.keys(usersSnap.val()).length : 0,
            totalDevices: devicesSnap.exists() ? Object.keys(devicesSnap.val()).length : 0,
            enabledAdmins: 0,
            enabledUsers: 0
        };

        if (adminsSnap.exists()) {
            stats.enabledAdmins = Object.values(adminsSnap.val())
                .filter(a => a.enabled !== false).length;
        }

        if (usersSnap.exists()) {
            stats.enabledUsers = Object.values(usersSnap.val())
                .filter(u => u.enabled !== false).length;
        }

        return { success: true, stats };
    }
}

export async function loadSuperAdminData() {
    try {
        await loadSuperAdminStats();
        await loadAdminsTable();
        await loadUsersTable();
    } catch (error) {
        console.error('Failed to load superadmin data:', error);
    }
}

export async function loadSuperAdminStats() {
    try {
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const usersSnapshot = await firebase.database().ref('/users').once('value');
        const devicesSnapshot = await firebase.database().ref('/devices').once('value');

        const admins = adminsSnapshot.val() || {};
        const users = usersSnapshot.val() || {};
        const devices = devicesSnapshot.val() || {};

        const activeAdmins = Object.values(admins).filter(admin => admin.enabled).length;
        const adminCount = Object.keys(admins).length;
        const userCount = Object.keys(users).filter(uid => users[uid].role === 'user').length;
        const deviceCount = Object.keys(devices).length;

        document.getElementById('total-admins').textContent = adminCount;
        document.getElementById('active-admins').textContent = activeAdmins;
        document.getElementById('total-users').textContent = userCount;
        document.getElementById('sa-total-devices').textContent = deviceCount;
    } catch (error) {
        console.error('Failed to load stats:', error);
    }
}

export async function loadAdminsTable() {
    try {
        const snapshot = await firebase.database().ref('/admins').once('value');
        const admins = snapshot.val() || {};

        const tbody = document.getElementById('admins-table');
        tbody.innerHTML = '';

        // Store admins data for search/filter functionality
        window.currentAdmins = admins;

        for (const adminId in admins) {
            const admin = admins[adminId];
            const usersCount = Object.keys(admin.users || {}).length;
            const createdDate = admin.createdAt ? new Date(admin.createdAt).toLocaleDateString() : 'Unknown';
            const lastActive = admin.lastActive ? formatTimestamp(admin.lastActive) : 'Never';
            const statusClass = admin.enabled ? 'success' : 'secondary';
            const statusText = admin.enabled ? 'Active' : 'Disabled';

            // Calculate device count
            let deviceCount = 0;
            if (admin.users) {
                for (const userId in admin.users) {
                    const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
                    const userDevices = userSnapshot.val() || {};
                    deviceCount += Object.keys(userDevices).length;
                }
            }

            const row = `
                <tr>
                    <td>
                        <input type="checkbox" class="form-check-input admin-checkbox" data-admin-id="${adminId}">
                    </td>
                    <td><code>${adminId}</code></td>
                    <td>${admin.name}</td>
                    <td>${admin.email}</td>
                    <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                    <td>${usersCount}</td>
                    <td>${deviceCount}</td>
                    <td>${lastActive}</td>
                    <td>
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-${admin.enabled ? 'warning' : 'success'}" 
                                    onclick="toggleAdmin('${adminId}', ${!admin.enabled})">
                                <i class="fas fa-${admin.enabled ? 'ban' : 'check'}"></i>
                            </button>
                            <button class="btn btn-outline-danger" onclick="deleteAdmin('${adminId}')">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        }

        // Setup event listeners for checkboxes and search/filter
        setupAdminTableListeners();
    } catch (error) {
        console.error('Failed to load admins table:', error);
    }
}

export async function loadUsersTable() {
    try {
        const snapshot = await firebase.database().ref('/users').once('value');
        const users = snapshot.val() || {};
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};

        const tbody = document.getElementById('users-table');
        tbody.innerHTML = '';

        for (const userId in users) {
            const user = users[userId];

            if (user.role === 'user') {
                // Find which admin this user belongs to
                let assignedAdmin = 'Unassigned';
                for (const adminId in admins) {
                    if (admins[adminId].users && admins[adminId].users[userId]) {
                        assignedAdmin = admins[adminId].name;
                        break;
                    }
                }

                const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
                const createdDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown';
                const userStatusClass = user.enabled !== false ? 'success' : 'secondary';
                const userStatusText = user.enabled !== false ? 'Active' : 'Disabled';

                const row = `
                    <tr>
                        <td><code>${userId}</code></td>
                        <td>${user.name}</td>
                        <td>${user.email}</td>
                        <td><span class="badge bg-${userStatusClass}">${userStatusText}</span></td>
                        <td>${assignedAdmin}</td>
                        <td>${devicesCount}</td>
                        <td>${createdDate}</td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-success" onclick="showUserDevicesModal('${userId}', '${user.name}')" title="Manage Devices">
                                    <i class="fas fa-microchip"></i>
                                </button>
                                <button class="btn btn-outline-secondary" onclick="assignUserToAdminFromTable('${userId}')">
                                    <i class="fas fa-user-cog"></i>
                                </button>
                                <button class="btn btn-outline-${user.enabled !== false ? 'warning' : 'success'}" 
                                        onclick="toggleUser('${userId}', ${user.enabled === false})">
                                    <i class="fas fa-${user.enabled === false ? 'check' : 'ban'}"></i>
                                </button>
                                <button class="btn btn-outline-danger" onclick="deleteUser('${userId}')">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }
        }
    } catch (error) {
        console.error('Failed to load users table:', error);
    }
}

export function showCreateAdminModal() {
    const modal = new bootstrap.Modal(document.getElementById('createAdminModal'));
    modal.show();
}

export async function createNewAdmin() {
    const name = document.getElementById('admin-create-name').value.trim();
    const email = document.getElementById('admin-create-email').value.trim();
    const password = document.getElementById('admin-create-password').value;
    const role = document.getElementById('admin-create-role').value;

    if (!name || !email || !password) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    // Helper to create admin data in DB
    const setupAdminData = async (uid) => {
        // Create admin record in database
        await firebase.database().ref(`/admins/${uid}`).set({
            name: name,
            email: email,
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            enabled: true,
            users: {}
        });

        // Also create user record
        await firebase.database().ref(`/users/${uid}`).set({
            name: name,
            email: email,
            role: 'admin',
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            devices: {}
        });

        // Log activity
        await logAdminActivity(uid, 'admin_created', 'Admin account created/restored', `Admin ${name} was created or restored`);
    };

    try {
        // Try creating standard new user
        // We use a secondary app instance so we don't log out the SuperAdmin!
        const secondaryApp = firebase.initializeApp(firebaseConfig, "Secondary");

        try {
            const result = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
            const newUser = result.user;
            await newUser.updateProfile({ displayName: name });

            // Setup DB data using the new UID
            await setupAdminData(newUser.uid);

            showNotification('Admin created successfully!', 'success');
        } catch (createError) {
            if (createError.code === 'auth/email-already-in-use') {
                // Account exists! Try to "login" to verify ownership and restore
                try {
                    const loginResult = await secondaryApp.auth().signInWithEmailAndPassword(email, password);
                    const existingUser = loginResult.user;

                    // Success! We found the old account. Restore its data.
                    await setupAdminData(existingUser.uid);

                    showNotification('Existing account restored successfully!', 'success');
                } catch (loginError) {
                    console.error('Login to existing account failed:', loginError);
                    if (loginError.code === 'auth/wrong-password') {
                        showNotification('Email exists! The password you entered does not match the old account.', 'error');
                    } else {
                        showNotification('Email exists but could not restore: ' + loginError.message, 'error');
                    }
                    // Clean up and exit
                    await secondaryApp.delete();
                    return;
                }
            } else {
                throw createError; // Rethrow other errors
            }
        }

        // Clean up secondary app
        await secondaryApp.delete();

        // Close modal and refresh data
        bootstrap.Modal.getInstance(document.getElementById('createAdminModal')).hide();
        document.getElementById('createAdminForm').reset();
        await loadSuperAdminData();

    } catch (error) {
        console.error('Error creating admin:', error);
        showNotification('Failed to create admin: ' + error.message, 'error');
    }
}

export async function toggleAdmin(adminId, enable) {
    if (!confirm(`Are you sure you want to ${enable ? 'enable' : 'disable'} this admin?`)) {
        return;
    }

    try {
        await firebase.database().ref(`/admins/${adminId}`).update({ enabled: enable });

        // Log activity
        await logAdminActivity(adminId, 'status_changed', `Admin ${enable ? 'enabled' : 'disabled'}`, `Admin status changed to ${enable ? 'active' : 'disabled'}`);

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification(`Admin ${enable ? 'enabled' : 'disabled'} successfully`, 'success');
    } catch (error) {
        showNotification('Failed to toggle admin: ' + error.message, 'error');
    }
}

export async function deleteAdmin(adminId) {
    if (!confirm('Are you sure you want to delete this admin? This action cannot be undone.')) {
        return;
    }

    try {
        // Get admin name before deleting
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const adminName = adminSnapshot.val()?.name || 'Unknown';

        await firebase.database().ref(`/admins/${adminId}`).remove();
        await firebase.database().ref(`/users/${adminId}`).remove();

        await loadSuperAdminData();
        showNotification(`Admin ${adminName} deleted successfully`, 'success');
    } catch (error) {
        showNotification('Failed to delete admin: ' + error.message, 'error');
    }
}

export async function toggleUser(userId, enable) {
    if (!confirm(`Are you sure you want to ${enable ? 'enable' : 'disable'} this user?`)) {
        return;
    }

    try {
        await firebase.database().ref(`/users/${userId}`).update({ enabled: enable });
        await loadUsersTable();
        await loadSuperAdminStats();
        showNotification(`User ${enable ? 'enabled' : 'disabled'} successfully`, 'success');
    } catch (error) {
        showNotification('Failed to toggle user: ' + error.message, 'error');
    }
}

export async function deleteUser(userId) {
    if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
        return;
    }

    try {
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown';

        const userDevicesSnap = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        if (userDevicesSnap.exists()) {
            const deviceIds = Object.keys(userDevicesSnap.val());
            for (const deviceId of deviceIds) {
                await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).remove();
            }
        }

        await firebase.database().ref(`/users/${userId}`).remove();

        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};
        for (const adminId in admins) {
            if (admins[adminId].users && admins[adminId].users[userId]) {
                await firebase.database().ref(`/admins/${adminId}/users/${userId}`).remove();
                break;
            }
        }

        await loadUsersTable();
        await loadSuperAdminStats();
        showNotification(`User ${userName} deleted successfully`, 'success');
    } catch (error) {
        showNotification('Failed to delete user: ' + error.message, 'error');
    }
}

export function setupAdminTableListeners() {
    // Search functionality
    const searchInput = document.getElementById('admin-search');
    if (searchInput) {
        searchInput.addEventListener('input', filterAdmins);
    }

    // Filter functionality
    const filterSelect = document.getElementById('admin-filter');
    if (filterSelect) {
        filterSelect.addEventListener('change', filterAdmins);
    }

    // Select all checkbox
    const selectAllCheckbox = document.getElementById('select-all-admins');
    if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', toggleAllAdminCheckboxes);
    }

    // Individual admin checkboxes
    document.querySelectorAll('.admin-checkbox').forEach(checkbox => {
        checkbox.addEventListener('change', updateBulkActions);
    });
}

export function filterAdmins() {
    const searchTerm = document.getElementById('admin-search').value.toLowerCase();
    const filterValue = document.getElementById('admin-filter').value;
    const rows = document.querySelectorAll('#admins-table tr');

    rows.forEach(row => {
        const adminId = row.cells[1]?.textContent.toLowerCase() || '';
        const name = row.cells[2]?.textContent.toLowerCase() || '';
        const email = row.cells[3]?.textContent.toLowerCase() || '';
        const status = row.cells[4]?.textContent.toLowerCase() || '';

        const matchesSearch = adminId.includes(searchTerm) ||
            name.includes(searchTerm) ||
            email.includes(searchTerm);

        let matchesFilter = true;
        if (filterValue === 'enabled') {
            matchesFilter = status.includes('active');
        } else if (filterValue === 'disabled') {
            matchesFilter = status.includes('disabled');
        }

        row.style.display = matchesSearch && matchesFilter ? '' : 'none';
    });
}

export function toggleAllAdminCheckboxes() {
    const selectAll = document.getElementById('select-all-admins');
    const checkboxes = document.querySelectorAll('.admin-checkbox');

    checkboxes.forEach(checkbox => {
        checkbox.checked = selectAll.checked;
    });

    updateBulkActions();
}

export function updateBulkActions() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');
    const bulkActions = document.getElementById('bulk-admin-actions');
    const countSpan = document.getElementById('selected-admins-count');

    if (checkedBoxes.length > 0) {
        bulkActions.classList.remove('d-none');
        countSpan.textContent = `${checkedBoxes.length} admin${checkedBoxes.length > 1 ? 's' : ''} selected`;
    } else {
        bulkActions.classList.add('d-none');
    }
}

export async function bulkEnableAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to enable ${checkedBoxes.length} admin(s)?`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            await firebase.database().ref(`/admins/${adminId}`).update({ enabled: true });
            await logAdminActivity(adminId, 'status_changed', 'Admin enabled (bulk)', 'Admin status changed to active via bulk action');
        }

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification('Admins enabled successfully', 'success');
    } catch (error) {
        showNotification('Failed to enable admins: ' + error.message, 'error');
    }
}

export async function bulkDisableAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to disable ${checkedBoxes.length} admin(s)?`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            await firebase.database().ref(`/admins/${adminId}`).update({ enabled: false });
            await logAdminActivity(adminId, 'status_changed', 'Admin disabled (bulk)', 'Admin status changed to disabled via bulk action');
        }

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification('Admins disabled successfully', 'success');
    } catch (error) {
        showNotification('Failed to disable admins: ' + error.message, 'error');
    }
}

export async function bulkDeleteAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to delete ${checkedBoxes.length} admin(s)? This action cannot be undone.`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            // Get admin name before deleting
            const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
            const adminName = adminSnapshot.val()?.name || 'Unknown';

            await firebase.database().ref(`/admins/${adminId}`).remove();
            await firebase.database().ref(`/users/${adminId}`).remove();
            await logAdminActivity(adminId, 'admin_deleted', 'Admin deleted (bulk)', `Admin ${adminName} deleted via bulk action`);
        }

        await loadSuperAdminData();
        showNotification('Admins deleted successfully', 'success');
    } catch (error) {
        showNotification('Failed to delete admins: ' + error.message, 'error');
    }
}

export async function refreshAdmins() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    button.disabled = true;

    try {
        await loadAdminsTable();
        setTimeout(() => {
            button.innerHTML = originalHTML;
            button.disabled = false;
        }, 1000);
    } catch (error) {
        button.innerHTML = originalHTML;
        button.disabled = false;
        console.error('Failed to refresh admins:', error);
    }
}

export async function showAdminDetail(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        if (!admin) {
            showNotification('Admin not found', 'error');
            return;
        }

        // Update modal with admin details
        document.getElementById('admin-detail-name').textContent = admin.name;
        document.getElementById('admin-detail-id').textContent = adminId;

        const statusBadge = document.getElementById('admin-detail-status');
        if (admin.enabled) {
            statusBadge.className = 'badge bg-success';
            statusBadge.textContent = 'Active';
        } else {
            statusBadge.className = 'badge bg-secondary';
            statusBadge.textContent = 'Disabled';
        }

        // Load admin statistics
        await loadAdminStats(adminId);

        // Load admin users
        await loadAdminUsers(adminId);

        // Load admin devices
        await loadAdminDevices(adminId);

        // Load admin activity
        await loadAdminActivity(adminId);

        // Store current admin ID for other functions
        window.currentAdminId = adminId;

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('adminDetailModal'));
        modal.show();

    } catch (error) {
        console.error('Failed to load admin details:', error);
        showNotification('Failed to load admin details', 'error');
    }
}

export async function loadAdminStats(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        const usersCount = Object.keys(admin.users || {}).length;

        // Calculate device count
        let deviceCount = 0;
        if (admin.users) {
            for (const userId in admin.users) {
                const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
                const userDevices = userSnapshot.val() || {};
                deviceCount += Object.keys(userDevices).length;
            }
        }

        document.getElementById('admin-users-count').textContent = usersCount;
        document.getElementById('admin-devices-count').textContent = deviceCount;

    } catch (error) {
        console.error('Failed to load admin stats:', error);
    }
}

export async function loadAdminUsers(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();
        const tbody = document.getElementById('admin-users-table');
        tbody.innerHTML = '';

        if (!admin.users || Object.keys(admin.users).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No users assigned to this admin</td></tr>';
            return;
        }

        for (const userId in admin.users) {
            const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
            const user = userSnapshot.val();

            if (user) {
                const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
                const statusClass = user.enabled !== false ? 'success' : 'secondary';
                const statusText = user.enabled !== false ? 'Active' : 'Disabled';

                const row = `
                    <tr>
                        <td><code>${userId}</code></td>
                        <td>${user.name}</td>
                        <td>${devicesCount}</td>
                        <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" onclick="showAssignDeviceToUserModal('${userId}')">
                                    <i class="fas fa-microchip"></i> Manage Devices
                                </button>
                                <button class="btn btn-outline-success" onclick="showAddDeviceModal('${userId}')">
                                    <i class="fas fa-microchip"></i> New Device
                                </button>
                                <button class="btn btn-outline-danger" onclick="revokeUserFromAdmin('${userId}')">
                                    <i class="fas fa-user-minus"></i> Revoke
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }
        }

    } catch (error) {
        console.error('Failed to load admin users:', error);
    }
}

export async function loadAdminDevices(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();
        const tbody = document.getElementById('admin-devices-table');
        tbody.innerHTML = '';

        if (!admin.users || Object.keys(admin.users).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No devices under this admin</td></tr>';
            return;
        }

        const allDevices = {};

        // Collect all devices from all users
        for (const userId in admin.users) {
            const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
            const user = userSnapshot.val();

            if (user && user.devices) {
                for (const deviceId in user.devices) {
                    const deviceSnapshot = await firebase.database().ref(`/devices/${deviceId}`).once('value');
                    const device = deviceSnapshot.val();

                    if (device) {
                        allDevices[deviceId] = {
                            ...device,
                            userName: user.name,
                            userId: userId
                        };
                    }
                }
            }
        }

        if (Object.keys(allDevices).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No devices under this admin</td></tr>';
            return;
        }

        for (const deviceId in allDevices) {
            const device = allDevices[deviceId];
            const statusClass = device.enabled !== false ? 'success' : 'secondary';
            const statusText = device.enabled !== false ? 'Active' : 'Inactive';
            const lastUpdate = device.lastUpdate ? formatTimestamp(device.lastUpdate) : 'Never';

            const row = `
                <tr>
                    <td><code>${deviceId}</code></td>
                    <td>${device.name || 'Unnamed Device'}</td>
                    <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                    <td>${lastUpdate}</td>
                    <td>${device.userName}</td>
                </tr>
            `;
            tbody.innerHTML += row;
        }

    } catch (error) {
        console.error('Failed to load admin devices:', error);
    }
}

export async function loadAdminActivity(adminId) {
    try {
        const activitySnapshot = await firebase.database().ref(`/admins/${adminId}/activity`).orderByChild('timestamp').limitToLast(20).once('value');
        const container = document.getElementById('admin-activity-log');
        container.innerHTML = '';

        if (!activitySnapshot.exists()) {
            container.innerHTML = '<div class="text-center text-muted py-4">No activity recorded yet</div>';
            return;
        }

        const activities = [];
        activitySnapshot.forEach(snap => {
            activities.push({ id: snap.key, ...snap.val() });
        });

        // Reverse to show newest first
        activities.reverse();

        activities.forEach(activity => {
            const activityItem = document.createElement('div');
            activityItem.className = 'activity-item border-bottom pb-3 mb-3';

            const icon = getActivityIcon(activity.type);
            const color = getActivityColor(activity.type);
            const timestamp = activity.timestamp ? formatTimestamp(activity.timestamp) : 'Unknown time';

            activityItem.innerHTML = `
                <div class="d-flex align-items-start">
                    <div class="activity-icon me-3">
                        <i class="fas ${icon} text-${color}"></i>
                    </div>
                    <div class="flex-grow-1">
                        <div class="fw-bold">${activity.action}</div>
                        <div class="text-muted small">${activity.details || ''}</div>
                        <div class="text-muted small mt-1">
                            <i class="fas fa-clock"></i> ${timestamp}
                        </div>
                    </div>
                </div>
            `;

            container.appendChild(activityItem);
        });

    } catch (error) {
        console.error('Failed to load admin activity:', error);
        const container = document.getElementById('admin-activity-log');
        container.innerHTML = '<div class="text-center text-danger py-4">Failed to load activity log</div>';
    }
}

export function getActivityIcon(type) {
    const icons = {
        'user_assigned': 'fa-user-plus',
        'user_revoked': 'fa-user-minus',
        'status_changed': 'fa-toggle-on',
        'info_updated': 'fa-edit',
        'admin_created': 'fa-user-shield',
        'admin_deleted': 'fa-trash',
        'device_assigned': 'fa-microchip'
    };
    return icons[type] || 'fa-info-circle';
}

export function getActivityColor(type) {
    const colors = {
        'user_assigned': 'success',
        'user_revoked': 'warning',
        'status_changed': 'info',
        'info_updated': 'primary',
        'admin_created': 'success',
        'admin_deleted': 'danger',
        'device_assigned': 'info'
    };
    return colors[type] || 'secondary';
}

export async function logAdminActivity(adminId, type, action, details = '') {
    try {
        const activityRef = firebase.database().ref(`/admins/${adminId}/activity`).push();
        await activityRef.set({
            type: type,
            action: action,
            details: details,
            timestamp: firebase.database.ServerValue.TIMESTAMP,
            performedBy: firebase.auth().currentUser?.uid || 'system'
        });
    } catch (error) {
        console.error('Failed to log activity:', error);
    }
}

export async function showAssignUserModal() {
    try {
        const adminId = window.currentAdminId;
        if (!adminId) {
            showNotification('No admin selected', 'error');
            return;
        }

        // Get unassigned users
        const usersSnapshot = await firebase.database().ref('/users').once('value');
        const users = usersSnapshot.val() || {};
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        const assignedUserIds = Object.keys(admin.users || {});
        const unassignedUsers = [];

        for (const userId in users) {
            const user = users[userId];
            if (user.role === 'user' && !assignedUserIds.includes(userId)) {
                unassignedUsers.push({ id: userId, ...user });
            }
        }

        const selectElement = document.getElementById('unassigned-users-select');
        selectElement.innerHTML = '<option value="">Select a user...</option>';

        unassignedUsers.forEach(user => {
            const option = document.createElement('option');
            option.value = user.id;
            option.textContent = `${user.name} (${user.email})`;
            selectElement.appendChild(option);
        });

        // Load available devices
        await loadAvailableDevicesCheckboxes();

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('assignUserModal'));
        modal.show();

    } catch (error) {
        console.error('Failed to load assign user modal:', error);
        showNotification('Failed to load users', 'error');
    }
}

export async function showAssignDeviceToUserModal(userId) {
    try {
        if (!userId) {
            showNotification('No user selected', 'error');
            return;
        }

        // Get user details
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const user = userSnapshot.val();
        
        if (!user) {
            showNotification('User not found', 'error');
            return;
        }

        // Update modal title and user info
        const modalTitle = document.querySelector('#assignDeviceToUserModal .modal-title');
        if (modalTitle) {
            modalTitle.innerHTML = `<i class="fas fa-user-cog"></i> Manage Devices for ${user.name}`;
        }
        document.getElementById('assign-device-user-name').textContent = user.name;
        document.getElementById('assign-device-user-email').textContent = user.email;
        document.getElementById('assign-device-user-id').textContent = userId;

        // Get all devices in the system
        const allDevicesSnapshot = await firebase.database().ref('/devices').once('value');
        const allDevices = allDevicesSnapshot.val() || {};
        
        // Get devices currently assigned to this user
        const userDevicesSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        const userDevices = userDevicesSnapshot.exists() ? Object.keys(userDevicesSnapshot.val()) : [];

        // Populate devices checkboxes
        const devicesContainer = document.getElementById('available-devices-for-assignment');
        devicesContainer.innerHTML = '';

        if (Object.keys(allDevices).length === 0) {
            devicesContainer.innerHTML = '<p class="text-muted">No devices found in system</p>';
        } else {
            for (const deviceId in allDevices) {
                const device = allDevices[deviceId];
                const isAssigned = userDevices.includes(deviceId);
                const checkboxDiv = document.createElement('div');
                checkboxDiv.className = 'form-check';
                checkboxDiv.innerHTML = `
                    <input class="form-check-input device-checkbox" type="checkbox" value="${deviceId}" id="device-checkbox-${deviceId}" ${isAssigned ? 'checked' : ''}>
                    <label class="form-check-label" for="device-checkbox-${deviceId}">
                        ${device.details?.nickname || deviceId} (${device.enabled !== false ? 'Active' : 'Inactive'})
                    </label>
                `;
                devicesContainer.appendChild(checkboxDiv);
            }
        }

        // Store userId for assignment function
        window.deviceAssignmentUserId = userId;

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('assignDeviceToUserModal'));
        modal.show();

    } catch (error) {
        console.error('Failed to load assign device modal:', error);
        showNotification('Failed to load devices', 'error');
    }
}

export async function assignDeviceToUser() {
    try {
        const userId = window.deviceAssignmentUserId;
        if (!userId) {
            showNotification('No user selected for device assignment', 'error');
            return;
        }

        // Get selected devices (checked checkboxes)
        const selectedDevices = [];
        document.querySelectorAll('#available-devices-for-assignment input.device-checkbox:checked').forEach(checkbox => {
            selectedDevices.push(checkbox.value);
        });

        // Get currently assigned devices for this user
        const userDevicesSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        const currentAssignedDevices = userDevicesSnapshot.exists() ? Object.keys(userDevicesSnapshot.val()) : [];

        // Compare to find devices to add and remove
        const devicesToAdd = selectedDevices.filter(deviceId => !currentAssignedDevices.includes(deviceId));
        const devicesToRemove = currentAssignedDevices.filter(deviceId => !selectedDevices.includes(deviceId));

        if (devicesToAdd.length === 0 && devicesToRemove.length === 0) {
            showNotification('No changes to device assignments', 'info');
            return;
        }

        // Get user name for logging
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown User';

        // Assign new devices
        for (const deviceId of devicesToAdd) {
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).set(true);
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).set(true);
            
            const deviceSnapshot = await firebase.database().ref(`/devices/${deviceId}`).once('value');
            const deviceName = deviceSnapshot.val()?.details?.nickname || deviceId;
            await logAdminActivity(userId, 'device_assigned', `Device ${deviceName} assigned to user`, `Device ${deviceName} assigned to user ${userName}`);
        }

        // Unassign removed devices
        for (const deviceId of devicesToRemove) {
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).remove();
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).remove();
            
            const deviceSnapshot = await firebase.database().ref(`/devices/${deviceId}`).once('value');
            const deviceName = deviceSnapshot.val()?.details?.nickname || deviceId;
            await logAdminActivity(userId, 'device_unassigned', `Device ${deviceName} unassigned from user`, `Device ${deviceName} unassigned from user ${userName}`);
        }

        // Close modal and refresh
        bootstrap.Modal.getInstance(document.getElementById('assignDeviceToUserModal')).hide();
        await loadAdminUsers(window.currentAdminId);
        await loadAdminStats(window.currentAdminId);

        const totalChanges = devicesToAdd.length + devicesToRemove.length;
        showNotification(`${totalChanges} device assignment(s) updated successfully`, 'success');

    } catch (error) {
        console.error('Failed to update device assignments:', error);
        showNotification('Failed to update device assignments: ' + error.message, 'error');
    }
}

export async function loadAvailableDevicesCheckboxes() {
    try {
        const devicesSnapshot = await firebase.database().ref('/devices').once('value');
        const devices = devicesSnapshot.val() || {};
        const container = document.getElementById('available-devices-checkboxes');
        container.innerHTML = '';

        for (const deviceId in devices) {
            const device = devices[deviceId];
            const checkboxDiv = document.createElement('div');
            checkboxDiv.className = 'form-check';
            checkboxDiv.innerHTML = `
                <input class="form-check-input" type="checkbox" value="${deviceId}" id="device-${deviceId}">
                <label class="form-check-label" for="device-${deviceId}">
                    ${device.name || deviceId} (${device.enabled !== false ? 'Active' : 'Inactive'})
                </label>
            `;
            container.appendChild(checkboxDiv);
        }

    } catch (error) {
        console.error('Failed to load available devices:', error);
    }
}

export async function assignUserToAdmin() {
    try {
        const adminId = window.currentAdminId;
        const userId = document.getElementById('unassigned-users-select').value;

        if (!userId) {
            showNotification('Please select a user', 'error');
            return;
        }

        // Get selected devices
        const selectedDevices = [];
        document.querySelectorAll('#available-devices-checkboxes input:checked').forEach(checkbox => {
            selectedDevices.push(checkbox.value);
        });

        // Assign user to admin
        await firebase.database().ref(`/admins/${adminId}/users/${userId}`).set(true);

        // Assign devices to user if any selected
        for (const deviceId of selectedDevices) {
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).set(true);
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).set(true);
        }

        // Log activity
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown User';
        await logAdminActivity(adminId, 'user_assigned', `User ${userName} assigned`, `User ${userName} (ID: ${userId}) assigned to this admin. ${selectedDevices.length} devices assigned.`);

        // Close modal and refresh
        bootstrap.Modal.getInstance(document.getElementById('assignUserModal')).hide();
        await loadAdminUsers(adminId);
        await loadAdminStats(adminId);

        showNotification('User assigned successfully', 'success');

    } catch (error) {
        console.error('Failed to assign user:', error);
        showNotification('Failed to assign user: ' + error.message, 'error');
    }
}

export async function revokeUserFromAdmin(userId) {
    if (!confirm('Are you sure you want to revoke this user from the admin?')) {
        return;
    }

    try {
        const adminId = window.currentAdminId;

        // Get user's devices before revoking
        const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        const userDevices = userSnapshot.val() || {};

        // Remove user from admin
        await firebase.database().ref(`/admins/${adminId}/users/${userId}`).remove();

        // Remove device assignments
        for (const deviceId in userDevices) {
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).remove();
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).remove();
        }

        // Log activity
        const revokedUserSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const revokedUserName = revokedUserSnapshot.val()?.name || 'Unknown User';
        await logAdminActivity(adminId, 'user_revoked', `User ${revokedUserName} revoked`, `User ${revokedUserName} (ID: ${userId}) revoked from this admin. All their devices unassigned.`);

        // Refresh admin users and stats
        await loadAdminUsers(adminId);
        await loadAdminStats(adminId);

        showNotification('User revoked successfully', 'success');

    } catch (error) {
        console.error('Failed to revoke user:', error);
        showNotification('Failed to revoke user: ' + error.message, 'error');
    }
}

export function editAdminInfo() {
    const adminId = window.currentAdminId;
    if (!adminId) {
        showNotification('No admin selected', 'error');
        return;
    }

    // Get current admin info
    firebase.database().ref(`/admins/${adminId}`).once('value')
        .then(snapshot => {
            const admin = snapshot.val();
            if (!admin) {
                showNotification('Admin not found', 'error');
                return;
            }

            // Create edit form modal
            const modal = document.createElement('div');
            modal.className = 'modal fade';
            modal.innerHTML = `
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Edit Admin Info</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <form id="editAdminForm">
                                <div class="mb-3">
                                    <label class="form-label">Name</label>
                                    <input type="text" id="edit-admin-name" class="form-control" value="${admin.name}" required>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Email</label>
                                    <input type="email" id="edit-admin-email" class="form-control" value="${admin.email}" required>
                                </div>
                            </form>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" onclick="saveAdminInfoEdit()">Save Changes</button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            const bsModal = new bootstrap.Modal(modal);
            bsModal.show();

            // Clean up modal after hidden
            modal.addEventListener('hidden.bs.modal', () => {
                document.body.removeChild(modal);
            });
        })
        .catch(error => {
            console.error('Failed to load admin info:', error);
            showNotification('Failed to load admin info', 'error');
        });
}

export async function saveAdminInfoEdit() {
    const adminId = window.currentAdminId;
    const name = document.getElementById('edit-admin-name').value.trim();
    const email = document.getElementById('edit-admin-email').value.trim();

    if (!name || !email) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    // Check if user is trying to make the SuperAdmin an admin
    try {
        const superadminSnapshot = await firebase.database().ref('/superadmin').once('value');
        const superadminData = superadminSnapshot.val();
        if (superadminData && superadminData.email === email) {
            showNotification('This email is the SuperAdmin account! Use a DIFFERENT email for the Admin account.', 'error');
            return;
        }
    } catch (e) {
        console.error('Error checking superadmin email', e);
    }

    try {
        // Update admin record
        await firebase.database().ref(`/admins/${adminId}`).update({ name, email });

        // Also update user record
        await firebase.database().ref(`/users/${adminId}`).update({ name, email });

        // Log activity
        await logAdminActivity(adminId, 'info_updated', 'Admin information updated', `Name and email updated`);

        showNotification('Admin info updated successfully', 'success');
        bootstrap.Modal.getInstance(document.querySelector('.modal.show')).hide();
        await loadAdminsTable(); // Refresh the table
        if (window.currentAdminId === adminId) {
            await showAdminDetail(adminId); // Refresh detail view if open
        }
    } catch (error) {
        console.error('Failed to update admin:', error);
        showNotification('Failed to update admin: ' + error.message, 'error');
    }
}

export async function toggleAdminStatus() {
    const adminId = window.currentAdminId;
    if (!adminId) {
        showNotification('No admin selected', 'error');
        return;
    }

    try {
        const snapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = snapshot.val();
        const newStatus = !admin.enabled;
        const actionText = newStatus ? 'enable' : 'disable';

        if (!confirm(`Are you sure you want to ${actionText} this admin?`)) {
            return;
        }

        await firebase.database().ref(`/admins/${adminId}`).update({ enabled: newStatus });

        // Log activity
        await logAdminActivity(adminId, 'status_changed', `Admin ${actionText}d`, `Admin status changed to ${newStatus ? 'active' : 'disabled'}`);

        showNotification('Admin status updated successfully', 'success');
        await loadAdminsTable(); // Refresh the table
        await loadSuperAdminStats();
        await showAdminDetail(adminId); // Refresh detail view
    } catch (error) {
        console.error('Failed to toggle admin status:', error);
        showNotification('Failed to update admin status: ' + error.message, 'error');
    }
}

export function saveAdminChanges() {
    // This function is for saving changes from the admin detail modal
    // For now, just close the modal and refresh data
    const modal = document.getElementById('adminDetailModal');
    if (modal) {
        bootstrap.Modal.getInstance(modal).hide();
    }

    // Refresh data
    if (window.currentAdminId) {
        showAdminDetail(window.currentAdminId);
    }

    loadAdminsTable();
    showNotification('Changes saved successfully', 'success');
}

export function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `alert alert-${type === 'error' ? 'danger' : type} alert-dismissible fade show position-fixed`;
    notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
    notification.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;

    document.body.appendChild(notification);

    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 5000);
}

export function viewAdmin(adminId) {
    showAdminDetail(adminId);
}

export async function viewUser(userId) {
    try {
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const user = userSnapshot.val();

        if (!user) {
            showNotification('User not found', 'error');
            return;
        }

        // Find which admin this user belongs to
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};
        let assignedAdmin = 'Unassigned';
        let assignedAdminId = null;

        for (const adminId in admins) {
            if (admins[adminId].users && admins[adminId].users[userId]) {
                assignedAdmin = admins[adminId].name;
                assignedAdminId = adminId;
                break;
            }
        }

        // Get user's devices
        const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
        const createdDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown';

        // Create user detail modal
        const modalHTML = `
            <div class="modal fade" id="userDetailModal" tabindex="-1">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">
                                <i class="fas fa-user text-primary"></i> User Details
                            </h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="row">
                                <div class="col-md-6">
                                    <div class="mb-3">
                                        <label class="text-muted small">User ID</label>
                                        <div><code>${userId}</code></div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Name</label>
                                        <div class="fw-bold">${user.name}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Email</label>
                                        <div>${user.email}</div>
                                    </div>
                                </div>
                                <div class="col-md-6">
                                    <div class="mb-3">
                                        <label class="text-muted small">Assigned Admin</label>
                                        <div>${assignedAdmin}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Devices Count</label>
                                        <div>${devicesCount}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Created</label>
                                        <div>${createdDate}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                            ${assignedAdminId ? `<button type="button" class="btn btn-primary" onclick="showAdminDetail('${assignedAdminId}')">View Admin</button>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Remove existing modal if any
        const existingModal = document.getElementById('userDetailModal');
        if (existingModal) {
            existingModal.remove();
        }

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('userDetailModal'));
        modal.show();

        // Clean up modal after hidden
        document.getElementById('userDetailModal').addEventListener('hidden.bs.modal', function () {
            this.remove();
        });

    } catch (error) {
        console.error('Failed to view user:', error);
        showNotification('Failed to load user details', 'error');
    }
}

export async function assignUserToAdminFromTable(userId) {
    try {
        // Get all admins
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};

        // Find which admin this user currently belongs to
        let currentAdminId = null;
        for (const adminId in admins) {
            if (admins[adminId].users && admins[adminId].users[userId]) {
                currentAdminId = adminId;
                break;
            }
        }

        // Create admin selection modal
        const modalHTML = `
            <div class="modal fade" id="assignAdminModal" tabindex="-1">
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Assign User to Admin</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="mb-3">
                                <label class="form-label">Select Admin</label>
                                <select id="admin-select-for-user" class="form-select">
                                    <option value="">-- No Admin --</option>
                                    ${Object.entries(admins).map(([adminId, admin]) =>
            `<option value="${adminId}" ${currentAdminId === adminId ? 'selected' : ''}>${admin.name} (${admin.email})</option>`
        ).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" onclick="performUserAssignment('${userId}')">Save</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Remove existing modal if any
        const existingModal = document.getElementById('assignAdminModal');
        if (existingModal) {
            existingModal.remove();
        }

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('assignAdminModal'));
        modal.show();

        // Clean up modal after hidden
        document.getElementById('assignAdminModal').addEventListener('hidden.bs.modal', function () {
            this.remove();
        });

    } catch (error) {
        console.error('Failed to show assign admin modal:', error);
        showNotification('Failed to load admins', 'error');
    }
}

export async function performUserAssignment(userId) {
    try {
        const adminId = document.getElementById('admin-select-for-user').value;
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown User';

        // Get all admins to find current assignment
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};
        let currentAdminId = null;
        for (const admId in admins) {
            if (admins[admId].users && admins[admId].users[userId]) {
                currentAdminId = admId;
                break;
            }
        }

        // If no admin selected, unassign from current admin
        if (!adminId && currentAdminId) {
            await firebase.database().ref(`/admins/${currentAdminId}/users/${userId}`).remove();
            bootstrap.Modal.getInstance(document.getElementById('assignAdminModal')).hide();
            await loadUsersTable();
            showNotification('User unassigned from admin', 'success');
            return;
        }

        // If same admin selected, do nothing
        if (adminId === currentAdminId) {
            bootstrap.Modal.getInstance(document.getElementById('assignAdminModal')).hide();
            showNotification('User is already assigned to this admin', 'info');
            return;
        }

        // If no admin was previously assigned and now selecting one
        if (!currentAdminId && adminId) {
            await firebase.database().ref(`/admins/${adminId}/users/${userId}`).set(true);
            await logAdminActivity(adminId, 'user_assigned', `User ${userName} assigned`, `User ${userName} (ID: ${userId}) assigned to this admin from users table.`);
        }

        // If changing from one admin to another
        if (currentAdminId && adminId && currentAdminId !== adminId) {
            await firebase.database().ref(`/admins/${currentAdminId}/users/${userId}`).remove();
            await firebase.database().ref(`/admins/${adminId}/users/${userId}`).set(true);
            await logAdminActivity(adminId, 'user_assigned', `User ${userName} reassigned`, `User ${userName} reassigned from previous admin to this admin.`);
        }

        // Close modal
        bootstrap.Modal.getInstance(document.getElementById('assignAdminModal')).hide();

        // Refresh users table
        await loadUsersTable();

        showNotification('User assigned successfully', 'success');

    } catch (error) {
        console.error('Failed to assign user:', error);
        showNotification('Failed to assign user: ' + error.message, 'error');
    }
}

export function showCreateUserModalSuperadmin() {
    document.getElementById('user-create-name').value = '';
    document.getElementById('user-create-email').value = '';
    document.getElementById('user-create-password').value = '';
    
    document.querySelector('#createUserModal .btn-primary').onclick = createUserFromSuperadmin;
    
    const modal = new bootstrap.Modal(document.getElementById('createUserModal'));
    modal.show();
}

export async function createUserFromSuperadmin() {
    const name = document.getElementById('user-create-name').value.trim();
    const email = document.getElementById('user-create-email').value.trim();
    const password = document.getElementById('user-create-password').value;

    if (!name || !email || !password) {
        showNotification('Please fill in all fields', 'error');
        return;
    }

    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    const btn = event.target;
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    btn.disabled = true;

    try {
        const result = await window.superadminModule.createUser({ name, email, password });

        if (result.success) {
            showNotification('User created successfully!', 'success');
            
            const modal = bootstrap.Modal.getInstance(document.getElementById('createUserModal'));
            modal.hide();
            
            await loadUsersTable();
            await loadSuperAdminStats();
        } else {
            showNotification('Failed to create user: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error creating user:', error);
        showNotification('Error: ' + error.message, 'error');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

window.SuperAdminModule = SuperAdminModule;
window.showCreateUserModalSuperadmin = showCreateUserModalSuperadmin;
window.createUserFromSuperadmin = createUserFromSuperadmin;
window.showAdminDetail = showAdminDetail;
window.loadAdminsTable = loadAdminsTable;
window.loadUsersTable = loadUsersTable;
window.createNewAdmin = createNewAdmin;
window.toggleAdmin = toggleAdmin;
window.deleteAdmin = deleteAdmin;
window.viewUser = viewUser;
window.assignUserToAdminFromTable = assignUserToAdminFromTable;
window.performUserAssignment = performUserAssignment;
window.editAdminInfo = editAdminInfo;
window.saveAdminInfoEdit = saveAdminInfoEdit;
window.toggleAdminStatus = toggleAdminStatus;
window.revokeUserFromAdmin = revokeUserFromAdmin;
window.refreshAdmins = refreshAdmins;
window.toggleUser = toggleUser;
window.deleteUser = deleteUser;
window.showAssignDeviceToUserModal = showAssignDeviceToUserModal;
window.assignDeviceToUser = assignDeviceToUser;
