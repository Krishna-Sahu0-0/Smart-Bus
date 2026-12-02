import { API_BASE_URL } from '../utils/constants';
import { createClientTransactionId } from '../utils/transactionId';
import { clearSessionIfCurrent, getAccessToken } from './authService';
import { notifyApiSuccess } from './syncService';

const REQUEST_TIMEOUT_MS = 8000;
let authErrorHandler = null;

function notifyAuthenticationError(error) {
  if (authErrorHandler) authErrorHandler(error);
}

function withClientTransactionId(payload) {
  return {
    ...payload,
    clientTransactionId: payload.clientTransactionId || createClientTransactionId(),
  };
}

async function request(path, options = {}, requiresAuth = false) {
  let token = null;
  if (requiresAuth) {
    try {
      token = await getAccessToken();
    } catch (error) {
      if (error.isAuthError) notifyAuthenticationError(error);
      throw error;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      const error = new Error(data.message || `Request failed (${response.status})`);
      if (requiresAuth && response.status === 401) {
        error.isAuthError = true;
        await clearSessionIfCurrent(token);
        notifyAuthenticationError(error);
      }
      throw error;
    }
    notifyApiSuccess();
    return data;
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TypeError') {
      const networkError = new Error('Unable to connect to SmartBus server.');
      networkError.isNetworkError = true;
      throw networkError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const apiService = {
  setAuthErrorHandler: (handler) => { authErrorHandler = handler; },
  get: (path) => request(path),
  post: (path, body) => request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, true),
  getBus: (busId) => request(`/buses/${busId}`),
  getOccupancy: (busId) => request(`/buses/${busId}/occupancy`),
  getStages: (routeId) => request(`/stages/${routeId}`),
  createTicket: (payload) => request('/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(withClientTransactionId(payload)) }, true),
  createQuickPassCount: (payload) => request('/passes/quick-count', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(withClientTransactionId(payload)) }, true),
  scanPass: (payload) => request('/passes/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(withClientTransactionId(payload)) }, true),
  reportSos: (payload) => request('/incidents/sos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, true),
  sendTelemetry: (payload) => request('/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, true),
  getEta: (busId) => request(`/buses/${busId}/eta`),
};