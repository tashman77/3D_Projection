/*
 * Login page — controlled form that authenticates against the backend.
 *
 * On submit, calls AuthContext.login(). On success, redirects to /dashboard.
 * On failure, displays the server's error message in a red error box.
 * Uses standard HTML5 form validation (required, type=email) plus
 * server-side validation for anything the browser can't catch.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { APP_SUBTITLE } from '../config'; // EDIT HERE — change APP_SUBTITLE in config.js
import './Login.css';

export default function Login() {
  const [email,      setEmail]      = useState('');
  const [password,   setPassword]   = useState('');
  const [error,      setError]      = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login }  = useAuth();
  const navigate   = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');        // Clear any previous error before trying again
    setSubmitting(true);

    try {
      const result = await login(email, password);

      if (result.success) {
        // Token stored in AuthContext + localStorage — go to the app
        navigate('/dashboard');
      } else {
        // Show the backend's error message (e.g. "Invalid email or password")
        setError(result.error || 'Login failed. Please try again.');
      }
    } finally {
      // Always re-enable the button, whether login succeeded or failed
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">Sign in</h1>
        <p className="auth-subtitle">{APP_SUBTITLE}</p>

        {error && <div className="auth-error">{error}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button className="auth-button" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="auth-footer">
          Don't have an account? <Link to="/signup">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
