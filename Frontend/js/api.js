const API_BASE_URL = 'https://marpresupuestario-api.onrender.com';
const TOKEN_KEY = 'presupuestario_token';
const USER_KEY = 'presupuestario_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiFetch(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && !endpoint.startsWith('/api/auth/')) {
    clearSession();
    window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  }

  if (!response.ok) {
    throw new Error(data.error || `Error HTTP ${response.status}`);
  }

  return data;
}

export function loginUser(credentials) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export function registerUser(payload) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchClients() {
  return apiFetch('/api/clients');
}

export function createClient(payload) {
  return apiFetch('/api/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteClient(id) {
  return apiFetch(`/api/clients/${id}`, {
    method: 'DELETE',
  });
}

export function fetchQuotes() {
  return apiFetch('/api/quotes');
}

export function fetchQuoteById(id) {
  return apiFetch(`/api/quotes/${id}`);
}

export function createQuote(payload) {
  return apiFetch('/api/quotes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteQuote(id) {
  return apiFetch(`/api/quotes/${id}`, {
    method: 'DELETE',
  });
}