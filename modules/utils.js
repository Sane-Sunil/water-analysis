// Utility Functions

// ─── Toast Notification ──────────────────────────────────────────────────────
// Creates a Bootstrap toast container on first call, then shows a message.
function showNotification(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
        container.style.zIndex = '1100';
        document.body.appendChild(container);
    }

    const bgMap = { success: 'bg-success', error: 'bg-danger', warning: 'bg-warning', info: 'bg-info' };
    const bg = bgMap[type] || 'bg-secondary';

    const toastEl = document.createElement('div');
    toastEl.className = `toast align-items-center text-white ${bg} border-0`;
    toastEl.setAttribute('role', 'alert');
    toastEl.setAttribute('aria-live', 'assertive');
    toastEl.setAttribute('aria-atomic', 'true');
    toastEl.innerHTML = `
        <div class="d-flex">
            <div class="toast-body">${message}</div>
            <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
        </div>`;
    container.appendChild(toastEl);

    const toast = new bootstrap.Toast(toastEl, { delay: 3500 });
    toast.show();

    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

// ─── Refresh ──────────────────────────────────────────────────────────────────
async function refreshData() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Refreshing...';
    button.disabled = true;

    try {
        if (typeof loadViewData === 'function') {
            await loadViewData(window.currentView || 'dashboard');
        }
    } catch (error) {
        console.error('Failed to refresh data:', error);
    } finally {
        setTimeout(() => {
            button.innerHTML = originalHTML;
            button.disabled = false;
        }, 800);
    }
}

// ─── Device Toggle ────────────────────────────────────────────────────────────
async function toggleDevice(deviceId) {
    if (!espControlModule) {
        showNotification('ESP Control Module not loaded', 'error');
        return;
    }

    try {
        const result = await espControlModule.toggleDevice(deviceId);
        if (result.success) {
            showNotification('Device toggled successfully', 'success');
            await loadViewData(window.currentView || 'dashboard');
        } else {
            showNotification('Failed to toggle device: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Failed to toggle device:', error);
        showNotification('Error toggling device: ' + error.message, 'error');
    }
}

// ─── Status / Timestamp helpers (for non-module scripts) ─────────────────────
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
    const diffMins = Math.floor((Date.now() - date) / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
}

// ─── Window Exports ───────────────────────────────────────────────────────────
window.showNotification = showNotification;
window.refreshData = refreshData;
window.toggleDevice = toggleDevice;
window.getStatusClass = getStatusClass;
window.formatTimestamp = formatTimestamp;
