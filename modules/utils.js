function showNotification(message, type = 'info') {
  alert(message); // or your toast implementation
}

export async function refreshData() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Refreshing...';
    button.disabled = true;

    try {
        await loadDashboardData();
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

export async function toggleDevice(deviceId) {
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

export function editDevice(deviceId) {
    // Implementation for editing device
    console.log(`Edit device ${deviceId}`);
}

export function saveDeviceChanges() {
    // Implementation for saving device changes
    console.log('Save device changes');
}

window.showNotification = showNotification;
