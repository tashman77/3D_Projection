/*
 * api/client.js — configured axios instance used by all API helper modules.
 *
 * baseURL is '/api' because the Vite dev server proxies /api/* to
 * http://localhost:5000, so we never hardcode the backend URL.
 * In production, the frontend and backend would be served from the same origin.
 *
 * Request interceptor: reads the token from localStorage on every request
 * so we always send the most up-to-date token even if it changed since the
 * page loaded (e.g. after a login).
 *
 * Response interceptor: if the backend returns 401 (token expired or invalid),
 * we clear localStorage and do a hard redirect to /login. A hard redirect
 * (window.location.href) fully resets React state, which is the simplest and
 * safest way to handle a forced logout.
 */

import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
});

// Attach the JWT to every outgoing request
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// Handle expired or invalid tokens globally
client.interceptors.response.use(
  (response) => response, // Pass successful responses through unchanged
  (error) => {
    if (error.response?.status === 401) {
      // Token is missing, expired, or invalid — clear everything and
      // send the user back to the login page
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error); // Still reject so callers can handle other errors
  }
);

export default client;
