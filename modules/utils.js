function showNotification(message, type = 'info') {
    alert(message); // or your toast implementation
}

async function refreshData() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Refreshing...';
    button.disabled = true;

    try {
        // Reload current view data
        if (typeof loadViewData === 'function') {
            await loadViewData(window.currentView || 'dashboard');
        }
        setTimeout(() => {
            button.innerHTML = originalHTML;
            button.disabled = false;
        }, 1000);
    } catch (error) {
        button.innerHTML = originalHTML;
        button.disabled = false;
        console.error('Failed to refresh data:', error);
    }
}

async function toggleDevice(deviceId) {
    if (!espControlModule) {
        showNotification('ESP Control Module not loaded', 'error');
        return;
    }

    try {
        showNotification(`Toggling device ${deviceId}...`, 'info');
        const result = await espControlModule.toggleDevice(deviceId);

        if (result.success) {
            showNotification('Device toggled successfully', 'success');
            await refreshData();
        } else {
            showNotification('Failed to toggle device: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Failed to toggle device:', error);
        showNotification('Error toggling device: ' + error.message, 'error');
    }
}

// function editDevice(deviceId) {
//     // Implementation for editing device
//     console.log(`Edit device ${deviceId}`);
// }

function saveDeviceChanges() {
    // Implementation for saving device changes
    console.log('Save device changes');
}

// Missing viewDeviceDetails function
function viewDeviceDetails(deviceId) {
    console.log('View device details:', deviceId);
    // TODO: Implement device details modal
    alert(`Device details for ${deviceId} - Feature coming soon!`);
}

function getStatusClass(status) {
    switch (status) {
        case 'healthy':
        case 'good':
            return 'status-healthy';
        case 'warning':
        case 'acceptable':
            return 'status-warning';
        case 'critical':
        case 'poor':
            return 'status-critical';
        default:
            return 'status-offline';
    }
}

function formatTimestamp(timestamp) {
    if (!timestamp) return 'Never';

    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
}

// Export all functions to window for global access
window.showNotification = showNotification;
window.refreshData = refreshData;
window.toggleDevice = toggleDevice;
window.editDevice = editDevice;
window.saveDeviceChanges = saveDeviceChanges;
window.viewDeviceDetails = viewDeviceDetails;
window.getStatusClass = getStatusClass;
window.formatTimestamp = formatTimestamp;
