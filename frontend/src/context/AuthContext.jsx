/*
 * AuthContext — global authentication state.
 *
 * Stores the JWT and user object in React state and localStorage.
 * On page reload, restores auth state from localStorage so the user
 * stays logged in across browser refreshes.
 * Components consume this via the useAuth() hook.
 *
 * login() and signup() return { success, error } so calling components
 * can display errors without try/catch in the component body.
 */

import { createContext, useContext, useState, useEffect } from 'react';
import { loginRequest, signupRequest } from '../api/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authToken, setAuthToken]     = useState(null);
  // loading stays true until we finish reading localStorage on mount.
  // This prevents ProtectedRoute from redirecting to /login before we
  // know whether the user is actually logged in.
  const [loading, setLoading]         = useState(true);

  // On first mount, restore any saved auth state from localStorage
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser  = localStorage.getItem('user');

    if (savedToken && savedUser) {
      setAuthToken(savedToken);
      setCurrentUser(JSON.parse(savedUser));
    }

    setLoading(false); // Done reading localStorage — safe to render routes
  }, []); // Empty array means this runs once when the component mounts

  async function login(email, password) {
    try {
      const data = await loginRequest(email, password);
      // Persist to localStorage so auth survives a page refresh
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setAuthToken(data.token);
      setCurrentUser(data.user);
      return { success: true };
    } catch (err) {
      // Return the error message from the backend so the form can display it
      const message = err.response?.data?.error || 'Login failed. Please try again.';
      return { success: false, error: message };
    }
  }

  async function signup(username, email, password) {
    try {
      const data = await signupRequest(username, email, password);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setAuthToken(data.token);
      setCurrentUser(data.user);
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.error || 'Signup failed. Please try again.';
      return { success: false, error: message };
    }
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setAuthToken(null);
    setCurrentUser(null);
  }

  const value = {
    user: currentUser,
    token: authToken,
    loading,
    login,
    signup,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Custom hook so components can write `const { user } = useAuth()`
// instead of importing AuthContext and calling useContext manually
export function useAuth() {
  return useContext(AuthContext);
}
