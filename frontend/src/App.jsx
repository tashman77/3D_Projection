/*
 * App — the root component.
 *
 * Wraps the router in AuthProvider so every page can access auth state.
 * Public routes: /login, /signup.
 * Protected routes (require login): /dashboard, /projects/:id.
 * Unknown URLs redirect to /dashboard (which then redirects to /login
 * if the user is not authenticated).
 */

import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import ProjectView from './pages/ProjectView';
import Profile from './pages/Profile';

function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Redirect the root URL to /dashboard */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* Public pages — no auth required */}
        <Route path="/login"  element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Protected pages — ProtectedRoute redirects to /login if not authenticated */}
        <Route path="/dashboard" element={
          <ProtectedRoute><Dashboard /></ProtectedRoute>
        } />
        <Route path="/projects/:id" element={
          <ProtectedRoute><ProjectView /></ProtectedRoute>
        } />
        <Route path="/profile" element={
          <ProtectedRoute><Profile /></ProtectedRoute>
        } />

        {/* Catch-all — redirect unknown URLs to /dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;
