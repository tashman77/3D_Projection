/*
 * ProtectedRoute — wraps routes that require authentication.
 *
 * Waits for AuthContext to finish reading localStorage on mount,
 * then either redirects unauthenticated users to /login or renders
 * the protected page.
 *
 * The loading check is critical: without it, the component would redirect
 * to /login on every page refresh before localStorage has been read,
 * even for users who are already logged in.
 */

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  // Still reading localStorage — don't make a redirect decision yet
  if (loading) {
    return <div>Loading...</div>;
  }

  // No user in context means not authenticated — send to login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // User is authenticated — render the requested page
  return children;
}
