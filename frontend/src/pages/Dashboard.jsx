import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getProjects, createProject, updateProject, deleteProject } from '../api/projects';
import Navbar from '../components/Navbar';
import Modal from '../components/Modal';
import './Dashboard.css';

export default function Dashboard() {
  const [projects,       setProjects]       = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [loadError,      setLoadError]      = useState('');
  const [modalOpen,      setModalOpen]      = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [formName,       setFormName]       = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formError,      setFormError]      = useState('');
  const [submitting,     setSubmitting]     = useState(false);
  const [deletingId,     setDeletingId]     = useState(null);

  const navigate = useNavigate();

  useEffect(() => { loadProjects(); }, []);

  async function loadProjects() {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getProjects();
      setProjects(data);
    } catch (err) {
      setLoadError(err.response?.data?.error || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setFormName('');
    setFormDescription('');
    setFormError('');
    setEditingProject(null);
    setModalOpen(true);
  }

  function openEditModal(project) {
    setFormName(project.name);
    setFormDescription(project.description || '');
    setFormError('');
    setEditingProject(project);
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    closeModalForce();
  }

  function closeModalForce() {
    setModalOpen(false);
    setEditingProject(null);
    setFormName('');
    setFormDescription('');
    setFormError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    const duplicate = projects.some(
      p => p.name === formName && p.id !== editingProject?.id
    );
    if (duplicate) {
      setFormError(`A project named "${formName}" already exists.`);
      return;
    }

    setSubmitting(true);
    try {
      if (editingProject) {
        const updated = await updateProject(editingProject.id, formName, formDescription);
        setProjects(prev => prev.map(p =>
          p.id === editingProject.id
            ? { ...p, name: updated.name, description: updated.description, updated_at: updated.updated_at }
            : p
        ));
      } else {
        const created = await createProject(formName, formDescription);
        setProjects(prev => [created, ...prev]);
      }
      closeModalForce();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save project.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(project) {
    const confirmed = window.confirm(
      `Delete project "${project.name}"? This will also delete its 3D model. This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(project.id);
    try {
      await deleteProject(project.id);
      setProjects(prev => prev.filter(p => p.id !== project.id));
    } catch (err) {
      window.alert(err.response?.data?.error || 'Failed to delete project.');
    } finally {
      setDeletingId(null);
    }
  }

  const withModel    = projects.filter(p => p.has_model).length;
  const withoutModel = projects.filter(p => !p.has_model).length;

  return (
    <>
      <Navbar />
      <main className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <h1 className="dashboard-title">My Projects</h1>
            <p className="dashboard-subtitle">Manage your 3D projection mapping projects.</p>
          </div>
          <button className="dashboard-create-btn" onClick={openCreateModal}>+ New Project</button>
        </div>

        {!loading && !loadError && (
          <div className="stats-strip">
            <div className="stat-card stat-card--total">
              <span className="stat-value">{projects.length}</span>
              <span className="stat-divider" />
              <span className="stat-label">Total<br />Projects</span>
            </div>
            <div className="stat-card stat-card--model">
              <span className="stat-value">{withModel}</span>
              <span className="stat-divider" />
              <span className="stat-label">With<br />3D Model</span>
            </div>
            <div className="stat-card stat-card--empty">
              <span className="stat-value">{withoutModel}</span>
              <span className="stat-divider" />
              <span className="stat-label">No Model<br />Yet</span>
            </div>
          </div>
        )}

        {loading  && <div className="dashboard-state">Initializing...</div>}
        {loadError && <div className="dashboard-state dashboard-error">{loadError}</div>}

        {!loading && !loadError && projects.length === 0 && (
          <div className="dashboard-empty">
            <p>No projects yet.</p>
            <p>Click "New Project" to create your first one.</p>
          </div>
        )}

        {!loading && projects.length > 0 && (
          <>
            <p className="section-label">Projects</p>
            <div className="project-grid">
              {projects.map(project => (
                <article key={project.id} className="project-card">
                  <div className="project-card-body" onClick={() => navigate(`/projects/${project.id}`)}>
                    <h2 className="project-card-name">
                      <span className="project-card-dot" aria-hidden="true" />
                      {project.name}
                    </h2>
                    {project.description && (
                      <p className="project-card-description">{project.description}</p>
                    )}
                    <div className="project-card-meta">
                      <span className={`project-card-badge ${project.has_model ? 'has' : 'no'}`}>
                        {project.has_model ? '3D model uploaded' : 'No model yet'}
                      </span>
                      <span className="project-card-date">
                        {new Date(project.updated_at).toLocaleDateString('en-CA')}
                      </span>
                    </div>
                  </div>
                  <div className="project-card-actions">
                    <button
                      onClick={(e) => { e.stopPropagation(); openEditModal(project); }}
                      disabled={deletingId === project.id}
                    >
                      Edit
                    </button>
                    <button
                      className="danger"
                      onClick={(e) => { e.stopPropagation(); handleDelete(project); }}
                      disabled={deletingId === project.id}
                    >
                      {deletingId === project.id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>

      <Modal
        isOpen={modalOpen}
        title={editingProject ? 'Edit Project' : 'New Project'}
        onClose={closeModal}
      >
        <form className="project-form" onSubmit={handleSubmit}>
          {formError && <div className="form-error">{formError}</div>}
          <div className="form-field">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              type="text"
              required
              maxLength={100}
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="project-description">Description (optional)</label>
            <textarea
              id="project-description"
              maxLength={1000}
              rows={4}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={closeModal} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : (editingProject ? 'Save changes' : 'Create project')}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
