/*
 * api/auth.js — API helpers for authentication endpoints.
 * These functions are called by AuthContext.login() and AuthContext.signup().
 * Each returns the response data object on success, or throws on HTTP error.
 */

import client from './client';

export async function signupRequest(username, email, password) {
  const res = await client.post('/auth/signup', { username, email, password });
  return res.data; // { token, user: { id, username, email } }
}

export async function loginRequest(email, password) {
  const res = await client.post('/auth/login', { email, password });
  return res.data; // { token, user: { id, username, email } }
}
