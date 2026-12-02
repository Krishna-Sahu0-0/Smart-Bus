import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from '../utils/constants';

const SESSION_KEY = 'smartbus.conductor.session';

function authenticationError(message) {
  const error = new Error(message);
  error.isAuthError = true;
  return error;
}

export async function login(staffId, pin) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: staffId.trim(), pin }),
    });
  } catch (error) {
    if (error.name === 'TypeError') throw new Error('Unable to connect to SmartBus server.');
    throw error;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.message || `Sign in failed (${response.status}).`);
  }

  const session = { ...data.user, token: data.token };
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return session;
}

export async function getSession() {
  const saved = await SecureStore.getItemAsync(SESSION_KEY);
  if (!saved) return null;

  let session;
  try {
    session = JSON.parse(saved);
  } catch {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    return null;
  }

  if (!session || typeof session.token !== 'string' || !session.token || !session.staffId || !session.role) {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    return null;
  }
  return session;
}

export async function getAccessToken() {
  const session = await getSession();
  if (!session) throw authenticationError('Authentication required. Please sign in again.');
  return session.token;
}

export async function clearSessionIfCurrent(token) {
  const session = await getSession();
  if (session?.token === token) await SecureStore.deleteItemAsync(SESSION_KEY);
}

export function logout() {
  return SecureStore.deleteItemAsync(SESSION_KEY);
}
