import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProjects } from '../api/projects';
import Navbar from '../components/Navbar';
import './Profile.css';

export default function Profile() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    getProjects()
      .then(data => setProjects(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const initials    = user?.username?.slice(0, 2).toUpperCase() || '??';
  const withModel   = projects.filter(p => p.has_model).length;
  const withoutModel = projects.filter(p => !p.has_model).length;
  const recent      = projects.slice(0, 4); // already sorted by updated_at desc

  return (
    <>
      <Navbar />
      <main className="profile-main">

        {/* ── User card ── */}
        <section className="profile-hero">
          <div className="profile-avatar">{initials}</div>
          <div className="profile-identity">
            <h1 className="profile-username">{user?.username}</h1>
            <p className="profile-email">{user?.email}</p>
            <p className="profile-uid">ID #{user?.id}</p>
          </div>
        </section>

        {/* ── Stats ── */}
        <section className="profile-stats">
          <div className="pstat-card pstat-card--total">
            <span className="pstat-value">{projects.length}</span>
            <span className="pstat-label">Total Projects</span>
          </div>
          <div className="pstat-card pstat-card--model">
            <span className="pstat-value pstat-value--model">{withModel}</span>
            <span className="pstat-label">With 3D Model</span>
          </div>
          <div className="pstat-card pstat-card--empty">
            <span className="pstat-value pstat-value--empty">{withoutModel}</span>
            <span className="pstat-label">No Model Yet</span>
          </div>
        </section>

        {/* ── Recent projects ── */}
        <section className="profile-recent">
          <p className="section-label">Recent Projects</p>

          {loading && <div className="profile-state">Loading...</div>}

          {!loading && projects.length === 0 && (
            <div className="profile-empty">
              No projects yet. <Link to="/dashboard">Create one</Link>.
            </div>
          )}

          {!loading && recent.length > 0 && (
            <div className="profile-project-list">
              {recent.map(p => (
                <Link key={p.id} to={`/projects/${p.id}`} className="profile-project-row">
                  <div className="ppr-left">
                    <span className="ppr-dot" />
                    <span className="ppr-name">{p.name}</span>
                  </div>
                  <div className="ppr-right">
                    <span className={`ppr-badge ${p.has_model ? 'has' : 'no'}`}>
                      {p.has_model ? '3D model' : 'no model'}
                    </span>
                    <span className="ppr-date">
                      {new Date(p.updated_at).toLocaleDateString('en-CA')}
                    </span>
                  </div>
                </Link>
              ))}
              {projects.length > 4 && (
                <Link to="/dashboard" className="profile-view-all">
                  View all {projects.length} projects →
                </Link>
              )}
            </div>
          )}
        </section>

      </main>
    </>
  );
}
