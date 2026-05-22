import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  getProject,
  uploadModel,
  deleteModel,
  deleteProject,
  runProject,
} from '../api/projects';
import Navbar from '../components/Navbar';
import { ALLOWED_MODEL_TYPES } from '../config'; // EDIT HERE — change in config.js
import './ProjectView.css';

const ACCEPT_ATTR = ALLOWED_MODEL_TYPES.join(',');

export default function ProjectView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [project,          setProject]          = useState(null);
  const [loading,          setLoading]          = useState(true);
  const [loadError,        setLoadError]        = useState('');
  const [uploading,        setUploading]        = useState(false);
  const [uploadError,      setUploadError]      = useState('');
  const [deletingModel,    setDeletingModel]    = useState(false);
  const [deletingProject,  setDeletingProject]  = useState(false);
  const [selectedFile,     setSelectedFile]     = useState(null);

  // ── State for the Run button ───────────────────────────────────────────────
  // running       — true while the API request is in flight.
  // runMessage    — green confirmation string shown after a successful Run.
  // runError      — red error string shown when the Run request fails.
  const [running,    setRunning]    = useState(false);
  const [runMessage, setRunMessage] = useState('');
  const [runError,   setRunError]   = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const data = await getProject(id);
        if (!cancelled) setProject(data);
      } catch (err) {
        if (!cancelled) setLoadError(err.response?.data?.error || 'Failed to load project.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [id]);

  function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;

    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_MODEL_TYPES.includes(ext)) {
      setUploadError('Only .glb, .gltf, and .fbx files are allowed.');
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
    setUploadError('');
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setUploading(true);
    setUploadError('');
    try {
      const newModel = await uploadModel(id, selectedFile);
      setProject(prev => ({ ...prev, model: newModel }));
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setUploadError(err.response?.data?.error || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteModel() {
    if (!window.confirm('Delete the uploaded 3D model? This cannot be undone.')) return;
    setDeletingModel(true);
    try {
      await deleteModel(id);
      setProject(prev => ({ ...prev, model: null }));
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      window.alert(err.response?.data?.error || 'Failed to delete model.');
    } finally {
      setDeletingModel(false);
    }
  }

  async function handleDeleteProject() {
    if (!window.confirm('Delete this project? Its 3D model will also be deleted. This cannot be undone.')) return;
    setDeletingProject(true);
    try {
      await deleteProject(id);
      navigate('/dashboard');
    } catch (err) {
      window.alert(err.response?.data?.error || 'Failed to delete project.');
      setDeletingProject(false);
    }
  }

  // ── Run handler ────────────────────────────────────────────────────────────
  // POSTs to /api/projects/:id/run, which writes the row that the Quest's
  // Unity client is polling for. Within ~2 seconds the Quest app picks up the
  // change and starts loading the model.
  async function handleRun() {
    setRunning(true);
    setRunError('');
    setRunMessage('');
    try {
      const result = await runProject(id);
      setRunMessage(
        result.message ||
        'Project is now active on the Quest. Put on your headset.'
      );
    } catch (err) {
      setRunError(err.response?.data?.error || 'Run failed. Please try again.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <Navbar />
      <main className="project-view-main">
        <Link to="/dashboard" className="back-link">← Back</Link>

        {loading   && <div className="project-state">Loading project...</div>}
        {loadError && <div className="project-state project-error">{loadError}</div>}

        {!loading && !loadError && project && (
          <>
            <header className="project-header">
              <h1 className="project-title">{project.name}</h1>
              {project.description && (
                <p className="project-description">{project.description}</p>
              )}
              <p className="project-meta">
                ID: {project.id}
                {' · '}
                Created {new Date(project.created_at).toLocaleDateString('en-CA')}
                {' · '}
                Updated {new Date(project.updated_at).toLocaleDateString('en-CA')}
              </p>
            </header>

            <section className="model-section">
              <h2 className="section-label">3D Model</h2>

              {!project.model && (
                <div className="model-upload-area">
                  <p className="model-upload-help">
                    Upload a 3D model file (.glb, .gltf, or .fbx) to attach it to this project.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPT_ATTR}
                    onChange={handleFileChange}
                    disabled={uploading}
                    className="file-input"
                  />
                  {selectedFile && (
                    <div className="selected-file">
                      {selectedFile.name} &nbsp;({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                    </div>
                  )}
                  {uploadError && <div className="form-error">{uploadError}</div>}
                  <button
                    className="btn-primary"
                    onClick={handleUpload}
                    disabled={!selectedFile || uploading}
                  >
                    {uploading ? 'Uploading...' : 'Upload Model'}
                  </button>
                </div>
              )}

              {project.model && (
                <div className="model-info">
                  <div className="model-info-row">
                    <span className="model-info-label">Filename</span>
                    <span className="model-info-value">{project.model.original_filename}</span>
                  </div>
                  <div className="model-info-row">
                    <span className="model-info-label">Format</span>
                    <span className="model-info-value">{project.model.file_extension.toUpperCase()}</span>
                  </div>
                  <div className="model-info-row">
                    <span className="model-info-label">Size</span>
                    <span className="model-info-value">
                      {(project.model.file_size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                  <div className="model-info-row">
                    <span className="model-info-label">Uploaded</span>
                    <span className="model-info-value">
                      {new Date(project.model.uploaded_at).toLocaleString()}
                    </span>
                  </div>

                  <div className="model-actions">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPT_ATTR}
                      onChange={handleFileChange}
                      disabled={uploading || deletingModel}
                      className="file-input-hidden"
                      id="replace-model-input"
                    />
                    <label htmlFor="replace-model-input" className="btn-secondary as-label">
                      {selectedFile ? `Selected: ${selectedFile.name}` : 'Choose new file'}
                    </label>
                    {selectedFile && (
                      <button
                        className="btn-primary"
                        onClick={handleUpload}
                        disabled={uploading}
                      >
                        {uploading ? 'Replacing...' : 'Replace Model'}
                      </button>
                    )}
                    <button
                      className="btn-danger"
                      onClick={handleDeleteModel}
                      disabled={deletingModel || uploading}
                    >
                      {deletingModel ? 'Deleting...' : 'Delete Model'}
                    </button>
                  </div>

                  {uploadError && <div className="form-error">{uploadError}</div>}
                </div>
              )}
            </section>

            {/* ── Run on Quest section ─────────────────────────────────────── */}
            {/* Only shown when a model is uploaded — running an empty project
                would fail server-side anyway, so we hide the button entirely. */}
            {project.model && (
              <section className="run-section">
                <h2 className="section-label">Run on Quest</h2>
                <p className="run-help">
                  Send this project to the Quest 2. Make sure your headset is on,
                  the Unity app is launched, and you are logged into the website
                  with the same account configured in the Quest app.
                </p>
                <button
                  className="btn-primary"
                  onClick={handleRun}
                  disabled={running}
                >
                  {running ? 'Sending to Quest...' : '▶ Run on Quest'}
                </button>
                {runMessage && <div className="run-success">{runMessage}</div>}
                {runError   && <div className="form-error">{runError}</div>}
              </section>
            )}

            <section className="danger-zone">
              <h2 className="section-label">Danger Zone</h2>
              <p className="danger-help">
                Deleting this project will also delete its 3D model. This cannot be undone.
              </p>
              <button
                className="btn-danger"
                onClick={handleDeleteProject}
                disabled={deletingProject}
              >
                {deletingProject ? 'Deleting...' : 'Delete Project'}
              </button>
            </section>
          </>
        )}
      </main>
    </>
  );
}
