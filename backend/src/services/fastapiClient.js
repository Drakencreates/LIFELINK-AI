const config = require('../config');

class FastAPIClient {
  constructor() {
    this.baseUrl = config.ML_SERVICE_URL;
    this.timeoutMs = config.ML_REQUEST_TIMEOUT_MS;
  }

  async _request(endpoint, options = {}, requestId) {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'X-Request-Id': requestId || 'system',
      ...(options.headers || {})
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type') || '';
      let data = {};
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = { message: text };
      }

      if (!response.ok) {
        const err = new Error(data.error?.message || data.detail || `ML Service returned status ${response.status}`);
        err.statusCode = response.status === 422 ? 422 : (response.status >= 500 ? 502 : response.status);
        err.code = data.error?.code || (response.status === 422 ? 'VALIDATION_ERROR' : 'ML_SERVICE_ERROR');
        err.details = data.error?.details || data.detail;
        err.requestId = requestId;
        throw err;
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);

      // Timeout error
      if (error.name === 'AbortError') {
        const timeoutErr = new Error(`ML prediction service timed out after ${this.timeoutMs}ms`);
        timeoutErr.statusCode = 504;
        timeoutErr.code = 'ML_SERVICE_TIMEOUT';
        timeoutErr.requestId = requestId;
        throw timeoutErr;
      }

      // Connection error / Service down
      if (error.cause?.code === 'ECONNREFUSED' || error.message.includes('fetch failed')) {
        const connErr = new Error('ML prediction service is currently unreachable or offline');
        connErr.statusCode = 503;
        connErr.code = 'ML_SERVICE_UNAVAILABLE';
        connErr.requestId = requestId;
        throw connErr;
      }

      // Preserve status code if already set
      if (!error.statusCode) {
        error.statusCode = 500;
        error.code = 'ML_SERVICE_COMMUNICATION_ERROR';
      }
      error.requestId = requestId;
      throw error;
    }
  }

  async predictDonorReturn(payload, requestId) {
    return this._request('/predict/donor-return', {
      method: 'POST',
      body: JSON.stringify(payload)
    }, requestId);
  }

  async predictDemand(payload, requestId) {
    return this._request('/predict/demand', {
      method: 'POST',
      body: JSON.stringify(payload)
    }, requestId);
  }

  async getHealth(requestId) {
    return this._request('/health', {
      method: 'GET'
    }, requestId);
  }

  async getModels(requestId) {
    return this._request('/models', {
      method: 'GET'
    }, requestId);
  }
}

module.exports = new FastAPIClient();
