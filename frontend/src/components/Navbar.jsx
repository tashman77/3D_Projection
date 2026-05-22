import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { APP_BRAND } from '../config'; // EDIT HERE — change APP_BRAND in config.js
import './Navbar.css';

function HexLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <polygon points="11,1.5 20,6.5 20,15.5 11,20.5 2,15.5 2,6.5" stroke="#723fe9" strokeWidth="1.4" fill="none"/>
      <polygon points="11,5.5 16.5,8.5 16.5,14.5 11,17.5 5.5,14.5 5.5,8.5" stroke="rgba(114,63,233,0.35)" strokeWidth="1" fill="none"/>
      <circle cx="11" cy="11" r="2" fill="#723fe9"/>
    </svg>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const saved = localStorage.getItem('theme') || 'dark';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        <Link to="/dashboard" className="navbar-brand">
          <HexLogo />
          <span className="navbar-brand-text">{APP_BRAND}</span>
        </Link>
        <div className="navbar-user">
          <Link to="/profile" className="navbar-user-info">
            <span className="navbar-online-dot" aria-hidden="true" />
            <span className="navbar-username">{user?.username}</span>
          </Link>
          <button className="navbar-theme-toggle" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? '☀' : '☽'}
          </button>
          <button className="navbar-logout" onClick={handleLogout}>Logout</button>
        </div>
      </div>
    </nav>
  );
}
