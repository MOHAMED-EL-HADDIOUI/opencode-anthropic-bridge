/**
 * Analytics & Metrics Module
 * 
 * Provides comprehensive analytics tracking for:
 * - Request metrics
 * - Token usage
 * - Session activity
 * - Error tracking
 * - Rate limiting
 */

class Analytics {
  constructor(options = {}) {
    this.options = {
      maxErrors: 100,
      maxHourlyData: 168, // 7 days of hourly data
      ...options
    };
    
    this.data = {
      startTime: Date.now(),
      totalRequests: 0,
      totalTokens: { input: 0, output: 0 },
      sessions: new Map(),
      requestsByModel: new Map(),
      requestsByHour: new Map(),
      errors: [],
      responseTimes: []
    };
  }

  // ─── Request Tracking ─────────────────────────────────────────────────────

  trackRequest({
    sessionKey,
    model,
    inputTokens = 0,
    outputTokens = 0,
    responseTime = 0,
    error = null,
    metadata = {}
  }) {
    const timestamp = Date.now();
    const hour = new Date().toISOString().slice(0, 13);

    // Update totals
    this.data.totalRequests++;
    this.data.totalTokens.input += inputTokens;
    this.data.totalTokens.output += outputTokens;

    // Track response time
    if (responseTime > 0) {
      this.data.responseTimes.push(responseTime);
      // Keep only last 1000 response times
      if (this.data.responseTimes.length > 1000) {
        this.data.responseTimes.shift();
      }
    }

    // Track by model
    const modelData = this.data.requestsByModel.get(model) || { count: 0, tokens: { input: 0, output: 0 } };
    modelData.count++;
    modelData.tokens.input += inputTokens;
    modelData.tokens.output += outputTokens;
    this.data.requestsByModel.set(model, modelData);

    // Track by hour
    const hourData = this.data.requestsByHour.get(hour) || { count: 0, tokens: { input: 0, output: 0 } };
    hourData.count++;
    hourData.tokens.input += inputTokens;
    hourData.tokens.output += outputTokens;
    this.data.requestsByHour.set(hour, hourData);

    // Cleanup old hourly data
    this.cleanupHourlyData();

    // Track session
    this.trackSession(sessionKey, inputTokens, outputTokens, timestamp);

    // Track error
    if (error) {
      this.trackError({
        timestamp,
        sessionKey,
        model,
        error: error.message || error,
        stack: error.stack,
        metadata
      });
    }

    return this.getMetrics();
  }

  // ─── Session Tracking ─────────────────────────────────────────────────────

  trackSession(sessionKey, inputTokens, outputTokens, timestamp) {
    if (!this.data.sessions.has(sessionKey)) {
      this.data.sessions.set(sessionKey, {
        requests: 0,
        tokens: { input: 0, output: 0 },
        firstSeen: timestamp,
        lastSeen: timestamp,
        hourlyActivity: new Map()
      });
    }

    const session = this.data.sessions.get(sessionKey);
    session.requests++;
    session.tokens.input += inputTokens;
    session.tokens.output += outputTokens;
    session.lastSeen = timestamp;

    // Track hourly activity
    const hour = new Date(timestamp).toISOString().slice(0, 13);
    const currentHour = session.hourlyActivity.get(hour) || 0;
    session.hourlyActivity.set(hour, currentHour + 1);
  }

  getSessionMetrics(sessionKey) {
    const session = this.data.sessions.get(sessionKey);
    if (!session) return null;

    return {
      key: sessionKey,
      requests: session.requests,
      tokens: session.tokens,
      firstSeen: new Date(session.firstSeen).toISOString(),
      lastSeen: new Date(session.lastSeen).toISOString(),
      duration: session.lastSeen - session.firstSeen,
      hourlyActivity: Object.fromEntries(session.hourlyActivity)
    };
  }

  // ─── Error Tracking ───────────────────────────────────────────────────────

  trackError({ timestamp, sessionKey, model, error, stack, metadata }) {
    this.data.errors.push({
      timestamp,
      sessionKey: sessionKey?.slice(0, 8) + '...',
      model,
      error,
      stack: stack?.split('\n').slice(0, 3).join('\n'),
      metadata
    });

    // Keep only last N errors
    if (this.data.errors.length > this.options.maxErrors) {
      this.data.errors.shift();
    }
  }

  getErrorStats() {
    const errorsByType = new Map();
    const errorsByHour = new Map();

    for (const error of this.data.errors) {
      // By type
      const errorType = error.error?.split(':')[0] || 'Unknown';
      errorsByType.set(errorType, (errorsByType.get(errorType) || 0) + 1);

      // By hour
      const hour = new Date(error.timestamp).toISOString().slice(0, 13);
      errorsByHour.set(hour, (errorsByHour.get(hour) || 0) + 1);
    }

    return {
      total: this.data.errors.length,
      recent: this.data.errors.slice(-10),
      byType: Object.fromEntries(errorsByType),
      byHour: Object.fromEntries(errorsByHour)
    };
  }

  // ─── Performance Metrics ──────────────────────────────────────────────────

  getPerformanceMetrics() {
    const times = this.data.responseTimes;
    if (times.length === 0) {
      return { avg: 0, min: 0, max: 0, p95: 0, p99: 0 };
    }

    const sorted = [...times].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);

    return {
      avg: Math.round(sum / sorted.length),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)]
    };
  }

  // ─── Rate Limiting ────────────────────────────────────────────────────────

  createRateLimiter(windowMs = 60000, maxRequests = 100) {
    const requests = new Map();

    return (key) => {
      const now = Date.now();
      const windowStart = now - windowMs;

      if (!requests.has(key)) {
        requests.set(key, []);
      }

      const keyRequests = requests.get(key);
      
      // Remove old requests
      while (keyRequests.length > 0 && keyRequests[0] < windowStart) {
        keyRequests.shift();
      }

      // Check limit
      if (keyRequests.length >= maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          reset: keyRequests[0] + windowMs,
          limit: maxRequests
        };
      }

      // Add request
      keyRequests.push(now);

      return {
        allowed: true,
        remaining: maxRequests - keyRequests.length,
        reset: now + windowMs,
        limit: maxRequests
      };
    };
  }

  // ─── Data Cleanup ─────────────────────────────────────────────────────────

  cleanupHourlyData() {
    if (this.data.requestsByHour.size > this.options.maxHourlyData) {
      const sorted = Array.from(this.data.requestsByHour.entries())
        .sort((a, b) => a[0].localeCompare(b[0]));
      
      const toDelete = sorted.length - this.options.maxHourlyData;
      for (let i = 0; i < toDelete; i++) {
        this.data.requestsByHour.delete(sorted[i][0]);
      }
    }
  }

  // ─── Export/Import ────────────────────────────────────────────────────────

  export() {
    return {
      startTime: this.data.startTime,
      totalRequests: this.data.totalRequests,
      totalTokens: this.data.totalTokens,
      requestsByModel: Object.fromEntries(this.data.requestsByModel),
      requestsByHour: Object.fromEntries(this.data.requestsByHour),
      errors: this.data.errors,
      performance: this.getPerformanceMetrics()
    };
  }

  import(data) {
    this.data.startTime = data.startTime || Date.now();
    this.data.totalRequests = data.totalRequests || 0;
    this.data.totalTokens = data.totalTokens || { input: 0, output: 0 };
    this.data.requestsByModel = new Map(Object.entries(data.requestsByModel || {}));
    this.data.requestsByHour = new Map(Object.entries(data.requestsByHour || {}));
    this.data.errors = data.errors || [];
  }

  // ─── Get All Metrics ──────────────────────────────────────────────────────

  getMetrics() {
    const now = Date.now();
    const uptime = now - this.data.startTime;

    return {
      uptime,
      uptimeFormatted: this.formatDuration(uptime),
      totalRequests: this.data.totalRequests,
      totalTokens: this.data.totalTokens,
      activeSessions: this.data.sessions.size,
      requestsByModel: Object.fromEntries(
        Array.from(this.data.requestsByModel.entries()).map(([k, v]) => [k, v.count])
      ),
      requestsByHour: Object.fromEntries(
        Array.from(this.data.requestsByHour.entries()).map(([k, v]) => [k, v.count])
      ),
      performance: this.getPerformanceMetrics(),
      errors: this.getErrorStats(),
      sessions: Array.from(this.data.sessions.entries()).map(([key, data]) => ({
        key: key.slice(0, 8) + '...',
        requests: data.requests,
        tokens: data.tokens,
        lastSeen: new Date(data.lastSeen).toISOString()
      }))
    };
  }

  formatDuration(ms) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
    if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  }

  reset() {
    this.data = {
      startTime: Date.now(),
      totalRequests: 0,
      totalTokens: { input: 0, output: 0 },
      sessions: new Map(),
      requestsByModel: new Map(),
      requestsByHour: new Map(),
      errors: [],
      responseTimes: []
    };
  }
}

export { Analytics };
export default Analytics;
