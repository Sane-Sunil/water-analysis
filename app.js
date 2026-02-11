// Water Analysis Dashboard JavaScript
// Note: Firebase modules will be loaded dynamically

// Global variables
let firebaseCore;
let authModule;
export let dataVizModule;
let deviceModule;
let permissionModule;
let superadminModule;
let adminModule;
// let deviceFlasherModule;
let espControlModule;

let currentUser = null;
let charts = {};


import {
    showAuth,
    // showView, 
    showDashboard,
    showLoginForm,
    showRegisterForm,
    login,
    register,
    logout,
    showAuthError,
    hideAuthError
} from './modules/auth-app.js';

import {
    loadUserData,
    getUserRole,
    loadDashboardData,
    updateDashboardStats,
    renderDeviceCards,
    createDeviceCard,
    getStatusClass,
    formatTimestamp
} from './modules/dashboard-app.js';

// Functions from view-management.js are loaded as window globals

import {
    initializeCharts,
    initializeAnalyticsCharts,
    loadChartData,
    updateTrendsChart,
    updateStatusChart,
    loadAnalyticsData,
    updateAnalyticsCharts
} from './modules/charts.js';

// Functions from utils.js and view-management.js are loaded as window globals

import {
    loadSuperAdminData,
    loadSuperAdminStats,
    loadAdminsTable,
    loadUsersTable,
    showCreateAdminModal,
    createNewAdmin,
    toggleAdmin,
    deleteAdmin,
    setupAdminTableListeners,
    filterAdmins,
    toggleAllAdminCheckboxes,
    updateBulkActions,
    bulkEnableAdmins,
    bulkDisableAdmins,
    bulkDeleteAdmins,
    refreshAdmins,
    showAdminDetail,
    loadAdminStats,
    loadAdminUsers,
    loadAdminDevices,
    loadAdminActivity,
    getActivityIcon,
    getActivityColor,
    logAdminActivity,
    showAssignUserModal,
    loadAvailableDevicesCheckboxes,
    assignUserToAdmin,
    revokeUserFromAdmin,
    editAdminInfo,
    saveAdminInfoEdit,
    toggleAdminStatus,
    saveAdminChanges,
    showNotification,
    viewAdmin,
    viewUser,
    assignUserToAdminFromTable,
    performUserAssignment
} from './modules/superadmin.js';

// user-device-management.js functions are loaded as window globals from regular script

// Device management functions are loaded as global window functions from device-management.js script

// Firebase configuration - Replace with your actual config
const firebaseConfig = {
    apiKey: "AIzaSyCpMdyCXZ4SPGCzQEnGrHPLU92mjsYB3UM",
    authDomain: "water-analysis-6e4af.firebaseapp.com",
    databaseURL: "https://water-analysis-6e4af-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "water-analysis-6e4af",
    storageBucket: "water-analysis-6e4af.firebasestorage.app",
    messagingSenderId: "208459059031",
    appId: "1:208459059031:web:2c6dd9f6219f0f4c9ef812",
    measurementId: "G-M35QSFEHNQ"
};

// Export firebaseConfig to window for access from other modules
window.firebaseConfig = firebaseConfig;

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', function () {
    initializeApp();
});

async function initializeApp() {
    try {
        // Initialize Firebase (Check if already initialized)
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        } else {
            console.log("Firebase already initialized, skipping duplicate init.");
        }

        // Check if modules are available, otherwise create fallback implementations
        if (typeof FirebaseCore !== 'undefined') {
            firebaseCore = new FirebaseCore(firebaseConfig);
            firebaseCore.init();
        } else {
            firebaseCore = firebase.database(); // Fallback to direct Firebase
        }

        if (typeof AuthModule !== 'undefined') {
            authModule = new AuthModule(firebaseCore);
        } else {
            authModule = createFallbackAuthModule();
        }

        if (typeof PermissionModule !== 'undefined') {
            permissionModule = new PermissionModule(firebaseCore, authModule);
        } else {
            permissionModule = createFallbackPermissionModule();
        }

        if (typeof DeviceManagementModule !== 'undefined') {
            deviceModule = new DeviceManagementModule(firebaseCore, authModule, permissionModule);
        } else {
            deviceModule = createFallbackDeviceModule();
        }

        if (typeof DataVisualizationModule !== 'undefined') {
            dataVizModule = new DataVisualizationModule(firebaseCore, authModule, permissionModule);
        } else {
            dataVizModule = createFallbackDataVizModule();
        }

        if (typeof SuperAdminModule !== 'undefined') {
            superadminModule = new SuperAdminModule(firebaseCore, authModule, permissionModule);
        } else {
            superadminModule = createFallbackSuperAdminModule();
        }

        if (typeof AdminModule !== 'undefined') {
            adminModule = new AdminModule(firebaseCore, authModule, permissionModule);
        }

        // if (typeof DeviceFlasherModule !== 'undefined') {
        //     deviceFlasherModule = new DeviceFlasherModule();
        // }

        if (typeof ESPControlModule !== 'undefined') {
            espControlModule = new ESPControlModule(firebaseCore, authModule, permissionModule);
        }

        // Export modules to window for global access
        window.espControlModule = espControlModule;
        window.deviceModule = deviceModule;
        window.dataVizModule = dataVizModule;
        window.adminModule = adminModule;
        window.authModule = authModule;
        window.permissionModule = permissionModule;

        // Set up auth state listener
        firebase.auth().onAuthStateChanged(handleAuthStateChange);

    } catch (error) {
        console.error('App initialization failed:', error);
        showAuthError('Failed to initialize application');
    }
}

async function handleAuthStateChange(user) {
    currentUser = user;

    // Sync AuthModule state for permission checks
    if (authModule) {
        await authModule.syncState(user);
    }

    if (user) {
        showDashboard();
        loadUserData().then(() => {
            // Log user info for debugging after role is determined
            getUserRole().then(role => {
                console.log('=== USER INFO ===');
                console.log('User UID:', user.uid);
                console.log('Email:', user.email);
                console.log('Display Name:', user.displayName);
                console.log('Role:', role);
                console.log('Sync Role in AuthModule:', authModule.getUserRole());
                console.log('================');
            });
        });
    } else {
        showAuth();
    }
}

// The order in which code can be pasted from modules if i like to do so is given below

// Authentication functions

// Dashboard functions

// View management

// Device management

// Charts initialization

// Utility functions

// function showAddDeviceModal() {
//     // Implementation for adding new device
//     console.log('Show add device modal');
// }


// SuperAdmin Functions


// Auto-refresh functionality
let autoRefreshInterval;
function startAutoRefresh() {
    autoRefreshInterval = setInterval(() => {
        if (document.getElementById('dashboard-view').style.display !== 'none') {
            loadDashboardData();
        }
    }, 30000); // Refresh every 30 seconds
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    stopAutoRefresh();
});

// Fallback implementations for when modules are not available
function createFallbackAuthModule() {
    return {
        getCurrentUser: () => firebase.auth().currentUser,
        getUserRole: async () => {
            try {
                const uid = firebase.auth().currentUser?.uid;
                if (!uid) return 'user';
                const snapshot = await firebase.database().ref(`/users/${uid}`).once('value');
                const userData = snapshot.val();
                return userData?.role || 'user';
            } catch (error) {
                return 'user';
            }
        },
        login: async (email, password) => {
            return await firebase.auth().signInWithEmailAndPassword(email, password);
        },
        register: async (email, password, name) => {
            const result = await firebase.auth().createUserWithEmailAndPassword(email, password);
            await result.user.updateProfile({ displayName: name });
            return result;
        }
    };
}

function createFallbackPermissionModule() {
    return {
        canViewDeviceData: async () => true,
        getAccessibleDevices: async () => ['demo-device-1', 'demo-device-2']
    };
}

function createFallbackDeviceModule() {
    return {
        getDeviceData: async (deviceId) => {
            return {
                ph: 7.2,
                tds: 450,
                turbidity: 2.1,
                timestamp: Date.now()
            };
        }
    };
}

function createFallbackDataVizModule() {
    return {
        getAllDevicesOverview: async () => {
            return {
                success: true,
                overview: {
                    totalDevices: 3,
                    activeDevices: 2,
                    healthyDevices: 2,
                    criticalDevices: 0,
                    deviceSummaries: [
                        {
                            deviceId: 'demo-device-1',
                            name: 'Water Sensor 1',
                            status: 'healthy',
                            isActive: true,
                            lastUpdate: Date.now(),
                            currentData: { ph: 7.2, tds: 450, turbidity: 2.1 }
                        },
                        {
                            deviceId: 'demo-device-2',
                            name: 'Water Sensor 2',
                            status: 'warning',
                            isActive: true,
                            lastUpdate: Date.now() - 300000,
                            currentData: { ph: 8.8, tds: 1200, turbidity: 4.5 }
                        },
                        {
                            deviceId: 'demo-device-3',
                            name: 'Water Sensor 3',
                            status: 'offline',
                            isActive: false,
                            lastUpdate: Date.now() - 3600000,
                            currentData: null
                        }
                    ]
                }
            };
        },
        getDeviceChartData: async (deviceId, timeRange) => {
            const labels = [];
            const phData = [];
            const tdsData = [];
            const turbidityData = [];

            for (let i = 0; i < 24; i++) {
                labels.push(`${i}:00`);
                phData.push(7 + Math.random() * 1.5);
                tdsData.push(300 + Math.random() * 400);
                turbidityData.push(1 + Math.random() * 4);
            }

            return {
                success: true,
                data: {
                    labels,
                    datasets: [
                        { label: 'pH', data: phData },
                        { label: 'TDS', data: tdsData },
                        { label: 'Turbidity', data: turbidityData }
                    ]
                }
            };
        },
        getDeviceDashboard: async (deviceId) => {
            return {
                success: true,
                dashboard: {
                    deviceId,
                    name: `Device ${deviceId}`,
                    status: 'healthy',
                    lastUpdate: Date.now(),
                    currentData: { ph: 7.2, tds: 450, turbidity: 2.1 },
                    alerts: []
                }
            };
        }
    };
}

function createFallbackSuperAdminModule() {
    return {
        createAdmin: async (adminId, name) => ({ success: true, adminId }),
        removeAdmin: async (adminId) => ({ success: true }),
        enableAdmin: async (adminId) => ({ success: true }),
        disableAdmin: async (adminId) => ({ success: true }),
        getAllAdmins: async () => ({
            success: true,
            admins: {}
        })
    };
}

// Export functions for global access
window.login = login;
window.register = register;
window.logout = logout;
window.showLoginForm = showLoginForm;
window.showRegisterForm = showRegisterForm;
// showView, refreshData, toggleDevice, editDevice, saveDeviceChanges are loaded from regular scripts


// Superadmin functions
window.loadSuperAdminData = loadSuperAdminData;
window.showCreateAdminModal = showCreateAdminModal;
window.createNewAdmin = createNewAdmin;
window.toggleAdmin = toggleAdmin;
window.deleteAdmin = deleteAdmin;
window.viewAdmin = viewAdmin;
window.viewUser = viewUser;
window.assignUserToAdmin = assignUserToAdmin;

/* Admin Dashboard Functions */


// Export Admin Functions
// window.loadAdminUsersView = loadAdminUsersView;
// window.showCreateUserModal = showCreateUserModal;
// window.performCreateUser = performCreateUser;
// window.performToggleUserStatus = performToggleUserStatus;
// window.performDeleteUser = performDeleteUser;
// window.performEditUserPrompt = performEditUserPrompt;
window.viewUser = viewUser;
window.assignUserToAdminFromTable = assignUserToAdminFromTable;
window.performUserAssignment = performUserAssignment;

// user-device-management functions are loaded from regular script with their own window exports

/* User Device Management */


/* Device Management */
// Device management functions are now loaded via window from device-management.js
