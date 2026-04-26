/*
 * main.jsx — Application entry point
 * Mounts the React app into the #root div defined in index.html.
 * BrowserRouter is set up here at the top level so every component in the
 * tree can use React Router hooks (useNavigate, useParams, etc.) in later phases.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
