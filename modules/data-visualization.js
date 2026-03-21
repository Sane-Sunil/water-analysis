// Data Visualization Module (Firebase RTDB + Firestore)
// Purpose: Charts and analytics for water quality data
// Latest data from RTDB, historical data from Firestore

// Firebase RTDB paths used:
// - /devices/{deviceId}/sensor_data - latest pH, TDS, turbidity, timestamp

// Firestore collections used:
// - /sensor_data/{deviceId}/readings - historical sensor data documents
// - /devices/{deviceId} - device metadata

class DataVisualizationModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;

    try {
      // Only attempt Firestore initialization if it appears to be enabled in Firebase
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        this.firestore = firebase.firestore();
        // Optional: test a simple call to verify database existence
        // but that might be overkill and cause more logs.
      } else {
        this.firestore = null;
      }
    } catch (e) {
      console.log("[DataViz] Firestore not available or not configured:", e.message);
      this.firestore = null;
    }
  }

  // Default thresholds for water quality
  static DEFAULT_THRESHOLDS = {
    phMin: 6.5,
    phMax: 8.5,
    tdsMax: 1000,
    turbidityMax: 5.0,
    emailNotifications: true,
    smsNotifications: false,
    alertThresholds: true
  };

  async getUserSettings() {
    try {
      const currentUser = this.auth.getCurrentUser();
      if (!currentUser) {
        return DataVisualizationModule.DEFAULT_THRESHOLDS;
      }

      const uid = currentUser.uid;
      const snapshot = await this.db.read(`/settings/${uid}`);
      
      if (snapshot.exists()) {
        return { ...DataVisualizationModule.DEFAULT_THRESHOLDS, ...snapshot.val() };
      }
      
      return DataVisualizationModule.DEFAULT_THRESHOLDS;
    } catch (error) {
      console.error('Failed to fetch user settings:', error);
      return DataVisualizationModule.DEFAULT_THRESHOLDS;
    }
  }

  async getDeviceChartData(deviceId, timeRange = '24h') {
    const canView = await this.permissions.canViewDeviceData(deviceId);
    if (!canView) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const latestData = await this.getLatestSensorData(deviceId);
      const historicalData = await this.getHistoricalData(deviceId, timeRange);

      const allData = this.mergeLatestAndHistorical(latestData, historicalData);
      const chartData = this.formatChartData(allData, timeRange);

      return {
        success: true,
        data: chartData,
        metadata: {
          deviceId,
          timeRange,
          dataPoints: chartData.datasets[0].data.length,
          lastUpdate: latestData?.timestamp || 0
        }
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getMultiDeviceComparison(deviceIds) {
    const results = [];

    for (const deviceId of deviceIds) {
      const canView = await this.permissions.canViewDeviceData(deviceId);
      if (!canView) {
        results.push({ deviceId, error: 'Insufficient permissions' });
        continue;
      }

      try {
        const latestData = await this.getLatestSensorData(deviceId);
        if (latestData) {
          results.push({ deviceId, data: latestData });
        } else {
          results.push({ deviceId, data: null });
        }
      } catch (error) {
        results.push({ deviceId, error: error.message });
      }
    }

    const comparisonData = this.formatComparisonData(results);
    return { success: true, data: comparisonData };
  }

  async getWaterQualityTrends(deviceId, metric = 'ph', timeRange = '24h') {
    const canView = await this.permissions.canViewDeviceData(deviceId);
    if (!canView) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const [historicalData, settings] = await Promise.all([
        this.getHistoricalData(deviceId, timeRange),
        this.getUserSettings()
      ]);
      
      const trendData = this.calculateTrend(historicalData, metric, timeRange, settings);

      return {
        success: true,
        data: trendData,
        metadata: {
          deviceId,
          metric,
          timeRange,
          dataPoints: historicalData.length
        }
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getDeviceDashboard(deviceId) {
    const canView = await this.permissions.canViewDeviceData(deviceId);
    if (!canView) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const [latestData, controlData, deviceMetadata, settings] = await Promise.all([
        this.getLatestSensorData(deviceId),
        this.getControlData(deviceId),
        this.getDeviceMetadata(deviceId),
        this.getUserSettings()
      ]);

      const recentTrends = await this.getRecentTrends(deviceId, '1h');

      const dashboard = {
        deviceId,
        name: deviceMetadata?.nickname || 'Unknown Device',
        isActive: controlData?.esp_send === true,
        lastUpdate: latestData?.timestamp || 0,
        currentData: latestData ? {
          ph: latestData.ph || 0,
          tds: latestData.tds || 0,
          turbidity: latestData.turbidity || 0
        } : {},
        status: latestData ? this.getOverallStatus(latestData, settings) : 'unknown',
        alerts: latestData ? this.generateAlerts(latestData, settings) : [],
        charts: latestData ? this.generateDashboardCharts(latestData, recentTrends, settings) : {}
      };

      return { success: true, dashboard };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getAllDevicesOverview() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || !userRole) {
      return { success: false, error: 'Not authenticated' };
    }

    try {
      const [accessibleDevices, settings] = await Promise.all([
        this.permissions.getAccessibleDevices(),
        this.getUserSettings()
      ]);
      
      const overview = {
        totalDevices: accessibleDevices.length,
        activeDevices: 0,
        healthyDevices: 0,
        warningDevices: 0,
        criticalDevices: 0,
        deviceSummaries: []
      };

      for (const deviceId of accessibleDevices) {
        const canView = await this.permissions.canViewDeviceData(deviceId);
        if (!canView) continue;

        try {
          const [latestData, controlData, deviceMetadata] = await Promise.all([
            this.getLatestSensorData(deviceId),
            this.getControlData(deviceId),
            this.getDeviceMetadata(deviceId)
          ]);

          const summary = {
            deviceId,
            name: deviceMetadata?.details?.nickname || deviceMetadata?.nickname || deviceId,
            isActive: controlData?.esp_send === true,
            status: latestData ? this.getOverallStatus(latestData, settings) : 'unknown',
            lastUpdate: latestData?.timestamp || 0,
            currentData: latestData ? {
              ph: latestData.ph || 0,
              tds: latestData.tds || 0,
              turbidity: latestData.turbidity || 0
            } : {}
          };

          if (summary.isActive) overview.activeDevices++;

          if (summary.status === 'healthy' || summary.status === 'good') {
            overview.healthyDevices++;
          } else if (summary.status === 'warning') {
            overview.warningDevices++;
          } else if (summary.status === 'critical') {
            overview.criticalDevices++;
          }

          overview.deviceSummaries.push(summary);
        } catch (error) {
          overview.deviceSummaries.push({
            deviceId,
            name: deviceId,
            error: error.message
          });
        }
      }

      return { success: true, overview };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getLatestSensorData(deviceId) {
    try {
      const snapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
      return snapshot.exists() ? snapshot.val() : null;
    } catch (error) {
      throw new Error(`Failed to fetch latest sensor data: ${error.message}`);
    }
  }

  async getHistoricalData(deviceId, timeRange) {
    try {
      const endTime = new Date();
      const startTime = this.getStartTime(timeRange, endTime);

      // Check if firestore is initialized and reachable
      if (!this.firestore) {
        console.warn('Firestore not initialized, historical data unavailable');
        return [];
      }

      const query = this.firestore
        .collection('sensor_data')
        .doc(deviceId)
        .collection('readings')
        .where('timestamp', '>=', startTime)
        .where('timestamp', '<=', endTime)
        .orderBy('timestamp', 'desc')
        .limit(1000);

      const snapshot = await query.get().catch(err => {
        console.warn('Firestore fetch failed (likely no DB):', err.message);
        return { docs: [] };
      });
      return snapshot.docs.map(doc => doc.data());
    } catch (error) {
      console.warn(`Failed to fetch historical data: ${error.message}`);
      return [];
    }
  }

  async getControlData(deviceId) {
    try {
      const snapshot = await this.db.read(`/devices/${deviceId}/control`);
      return snapshot.exists() ? snapshot.val() : null;
    } catch (error) {
      throw new Error(`Failed to fetch control data: ${error.message}`);
    }
  }

  async getDeviceMetadata(deviceId) {
    try {
      // First try Realtime Database (Preferred for this project structure)
      const snapshot = await this.db.read(`/devices/${deviceId}`);
      if (snapshot.exists()) {
        return snapshot.val();
      }

      // Fallback to Firestore if it exists
      if (this.firestore) {
        const doc = await this.firestore.collection('devices').doc(deviceId).get().catch(() => null);
        if (doc && doc.exists) {
          return doc.data();
        }
      }

      return null;
    } catch (error) {
      console.warn(`Failed to fetch device metadata for ${deviceId}: ${error.message}`);
      return null;
    }
  }

  async getRecentTrends(deviceId, timeRange = '1h') {
    try {
      if (!this.firestore) return [];

      const endTime = new Date();
      const startTime = this.getStartTime(timeRange, endTime);

      const query = this.firestore
        .collection('sensor_data')
        .doc(deviceId)
        .collection('readings')
        .where('timestamp', '>=', startTime)
        .where('timestamp', '<=', endTime)
        .orderBy('timestamp', 'desc')
        .limit(10);

      const snapshot = await query.get().catch(() => ({ docs: [] }));
      return snapshot.docs.map(doc => doc.data());
    } catch (error) {
      return [];
    }
  }

  getStartTime(timeRange, endTime) {
    const startTime = new Date(endTime);

    switch (timeRange) {
      case '1h':
        startTime.setHours(startTime.getHours() - 1);
        break;
      case '24h':
        startTime.setDate(startTime.getDate() - 1);
        break;
      case '7d':
        startTime.setDate(startTime.getDate() - 7);
        break;
      case '30d':
        startTime.setDate(startTime.getDate() - 30);
        break;
      default:
        startTime.setDate(startTime.getDate() - 1);
    }

    return startTime;
  }

  mergeLatestAndHistorical(latestData, historicalData) {
    const allData = [...historicalData];

    if (latestData && !historicalData.some(data => data.timestamp === latestData.timestamp)) {
      allData.push(latestData);
    }

    return allData.sort((a, b) => a.timestamp - b.timestamp);
  }

  formatChartData(data, timeRange) {
    const labels = [];
    const phData = [];
    const tdsData = [];
    const turbidityData = [];

    data.forEach(point => {
      const timestamp = point.timestamp || Date.now();
      const date = new Date(timestamp);
      labels.push(date.toLocaleTimeString());
      phData.push(point.ph || 0);
      tdsData.push(point.tds || 0);
      turbidityData.push(point.turbidity || 0);
    });

    return {
      labels,
      datasets: [
        {
          label: 'pH Level',
          data: phData,
          borderColor: '#FF6384',
          backgroundColor: 'rgba(255, 99, 132, 0.2)',
          yAxisID: 'y-ph'
        },
        {
          label: 'TDS (ppm)',
          data: tdsData,
          borderColor: '#36A2EB',
          backgroundColor: 'rgba(54, 162, 235, 0.2)',
          yAxisID: 'y-tds'
        },
        {
          label: 'Turbidity (NTU)',
          data: turbidityData,
          borderColor: '#FFCE56',
          backgroundColor: 'rgba(255, 206, 86, 0.2)',
          yAxisID: 'y-turbidity'
        }
      ]
    };
  }

  formatComparisonData(results) {
    const comparison = {
      devices: [],
      metrics: {
        ph: { min: 14, max: 0, avg: 0, data: [] },
        tds: { min: 2000, max: 0, avg: 0, data: [] },
        turbidity: { min: 100, max: 0, avg: 0, data: [] }
      }
    };

    results.forEach(result => {
      if (result.data) {
        const data = result.data;
        comparison.devices.push({
          deviceId: result.deviceId,
          ph: data.ph || 0,
          tds: data.tds || 0,
          turbidity: data.turbidity || 0
        });

        comparison.metrics.ph.data.push(data.ph || 0);
        comparison.metrics.tds.data.push(data.tds || 0);
        comparison.metrics.turbidity.data.push(data.turbidity || 0);
      }
    });

    Object.keys(comparison.metrics).forEach(metric => {
      const data = comparison.metrics[metric].data;
      if (data.length > 0) {
        comparison.metrics[metric].min = Math.min(...data);
        comparison.metrics[metric].max = Math.max(...data);
        comparison.metrics[metric].avg = data.reduce((a, b) => a + b, 0) / data.length;
      }
    });

    return comparison;
  }

  calculateTrend(data, metric, timeRange, settings = null) {
    if (data.length === 0) {
      return {
        metric,
        currentValue: 0,
        trend: 'unknown',
        status: 'unknown',
        timestamp: Date.now(),
        recommendations: []
      };
    }

    const latest = data[0][metric] || 0;
    const values = data.map(d => d[metric] || 0);
    const trend = this.calculateTrendDirection(values);

    return {
      metric,
      currentValue: latest,
      trend,
      status: this.getMetricStatus(latest, metric, settings),
      timestamp: data[0].timestamp || Date.now(),
      recommendations: this.getMetricRecommendations(latest, metric, settings),
      dataPoints: data.length
    };
  }

  calculateTrendDirection(values) {
    if (values.length < 2) return 'stable';

    const firstHalf = values.slice(Math.floor(values.length / 2));
    const secondHalf = values.slice(0, Math.floor(values.length / 2));

    const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

    const change = (firstAvg - secondAvg) / secondAvg;

    if (Math.abs(change) < 0.05) return 'stable';
    return change > 0 ? 'increasing' : 'decreasing';
  }

  getMetricStatus(value, metric, settings = null) {
    // Use provided settings or default thresholds
    const thresholds = {
      ph: { 
        optimal: [settings?.phMin ?? 6.5, settings?.phMax ?? 8.5], 
        good: [6.0, 9.0] 
      },
      tds: { 
        optimal: [0, settings?.tdsMax ?? 1000], 
        good: [0, 1500] 
      },
      turbidity: { 
        optimal: [0, (settings?.turbidityMax ?? 5.0) / 5], 
        good: [0, settings?.turbidityMax ?? 5.0] 
      }
    };

    const threshold = thresholds[metric];
    if (!threshold) return 'unknown';

    if (value >= threshold.optimal[0] && value <= threshold.optimal[1]) {
      return 'optimal';
    } else if (value >= threshold.good[0] && value <= threshold.good[1]) {
      return 'acceptable';
    } else if (metric === 'ph' && value < (settings?.phMin ?? 6.5) - 0.5) {
      return 'too_acidic';
    } else if (metric === 'ph' && value > (settings?.phMax ?? 8.5) + 0.5) {
      return 'too_basic';
    } else {
      return 'poor';
    }
  }

  getMetricRecommendations(value, metric, settings = null) {
    const recommendations = [];

    if (metric === 'ph') {
      const phMin = settings?.phMin ?? 6.5;
      const phMax = settings?.phMax ?? 8.5;
      if (value < phMin) recommendations.push('Consider adding alkalinity agents');
      if (value > phMax) recommendations.push('Consider adding pH reducers');
    } else if (metric === 'tds') {
      const tdsMax = settings?.tdsMax ?? 1000;
      if (value > tdsMax) recommendations.push('Consider water filtration');
    } else if (metric === 'turbidity') {
      const turbidityMax = settings?.turbidityMax ?? 5.0;
      if (value > turbidityMax) recommendations.push('Check filtration system');
    }

    return recommendations;
  }

  getOverallStatus(data, settings = null) {
    const ph = data.ph || 0;
    const tds = data.tds || 0;
    const turbidity = data.turbidity || 0;

    const phStatus = this.getMetricStatus(ph, 'ph', settings);
    const tdsStatus = this.getMetricStatus(tds, 'tds', settings);
    const turbidityStatus = this.getMetricStatus(turbidity, 'turbidity', settings);

    if (phStatus === 'too_acidic' || phStatus === 'too_basic' ||
      tdsStatus === 'poor' || turbidityStatus === 'poor') {
      return 'critical';
    } else if (phStatus === 'acceptable' || tdsStatus === 'acceptable' || turbidityStatus === 'acceptable') {
      return 'warning';
    } else {
      return 'healthy';
    }
  }

  generateAlerts(data, settings = null) {
    const alerts = [];
    const ph = data.ph || 0;
    const tds = data.tds || 0;
    const turbidity = data.turbidity || 0;

    const phMin = settings?.phMin ?? 6.5;
    const phMax = settings?.phMax ?? 8.5;
    const tdsMax = settings?.tdsMax ?? 1000;
    const turbidityMax = settings?.turbidityMax ?? 5.0;

    // pH Alert - use user settings with a wider range for alerts
    if (ph < phMin - 0.5 || ph > phMax + 0.5) {
      alerts.push({
        type: 'ph',
        severity: 'high',
        message: `pH level ${ph.toFixed(2)} is outside acceptable range`,
        timestamp: data.timestamp
      });
    }

    // TDS Alert
    if (tds > tdsMax) {
      alerts.push({
        type: 'tds',
        severity: 'medium',
        message: `TDS level ${tds} ppm is high`,
        timestamp: data.timestamp
      });
    }

    // Turbidity Alert
    if (turbidity > turbidityMax) {
      alerts.push({
        type: 'turbidity',
        severity: 'high',
        message: `Turbidity ${turbidity.toFixed(2)} NTU is too high`,
        timestamp: data.timestamp
      });
    }

    return alerts;
  }

  generateDashboardCharts(latestData, recentTrends, settings = null) {
    return {
      currentValues: {
        ph: latestData.ph || 0,
        tds: latestData.tds || 0,
        turbidity: latestData.turbidity || 0
      },
      statusIndicators: {
        ph: this.getMetricStatus(latestData.ph || 0, 'ph', settings),
        tds: this.getMetricStatus(latestData.tds || 0, 'tds', settings),
        turbidity: this.getMetricStatus(latestData.turbidity || 0, 'turbidity', settings)
      },
      trends: recentTrends.length > 0 ? {
        ph: this.calculateTrendDirection(recentTrends.map(d => d.ph || 0)),
        tds: this.calculateTrendDirection(recentTrends.map(d => d.tds || 0)),
        turbidity: this.calculateTrendDirection(recentTrends.map(d => d.turbidity || 0))
      } : null,
      thresholds: {
        ph: { min: settings?.phMin ?? 6.5, max: settings?.phMax ?? 8.5 },
        tds: { max: settings?.tdsMax ?? 1000 },
        turbidity: { max: settings?.turbidityMax ?? 5.0 }
      }
    };
  }
}

// Security considerations:
// - All operations require permission verification before data access
// - RTDB reads for latest data, Firestore reads for historical data
// - Permission checks applied to both RTDB and Firestore access
// - Firestore queries optimized with proper indexing and limits
// - Data access limited to authenticated users with appropriate device permissions
// - Firebase Security Rules and Firestore Security Rules required for comprehensive protection

/*
Firestore Data Structure:

Collection: devices
Document: deviceId (e.g., "ESP_7A3F2C91")
Fields:
  - nickname: string
  - type: string
  - location: string
  - created: timestamp
  - createdBy: string (uid)

Collection: sensor_data
Document: deviceId (e.g., "ESP_7A3F2C91")
Subcollection: readings
Documents: autoId
Fields:
  - ph: number
  - tds: number
  - turbidity: number
  - timestamp: timestamp
  - deviceId: string

Example Document:
{
  "_id": "autoGenerated123",
  "ph": 7.2,
  "tds": 450,
  "turbidity": 2.1,
  "timestamp": "2024-01-25T10:30:00Z",
  "deviceId": "ESP_7A3F2C91"
}

Firestore Security Rules:
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /devices/{deviceId} {
      allow read, write: if request.auth!= null && 
        (root.child('superadmins').child(request.auth.uid).exists() ||
         root.child('admins').child(request.auth.uid).exists());
    }
    
    match /sensor_data/{deviceId}/readings/{readingId} {
      allow read: if request.auth!= null && 
        (root.child('users').child(request.auth.uid).child('devices').child(deviceId).exists() ||
         root.child('admins').child(request.auth.uid).child('users').child(
           root.child('devices').child(deviceId).child('users').val()
         ).exists() ||
         root.child('superadmins').child(request.auth.uid).exists());
      
      allow write: if request.auth!= null && 
        (root.child('superadmins').child(request.auth.uid).exists() ||
         root.child('admins').child(request.auth.uid).exists());
    }
  }
}
*/

window.DataVisualizationModule = DataVisualizationModule;