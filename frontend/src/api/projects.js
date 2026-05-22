/*
 * api/projects.js — API helpers for projects and models.
 * Each function returns the response data on success, or throws on HTTP error.
 * These stubs are defined in Phase 5 so routing is testable; they will be
 * called by the real dashboard and project pages built in Phase 7.
 */

import client from './client';

export async function getProjects() {
  const res = await client.get('/projects');
  return res.data;
}

export async function getProject(id) {
  const res = await client.get(`/projects/${id}`);
  return res.data;
}

export async function createProject(name, description) {
  const res = await client.post('/projects', { name, description });
  return res.data;
}

export async function updateProject(id, name, description) {
  const res = await client.put(`/projects/${id}`, { name, description });
  return res.data;
}

export async function deleteProject(id) {
  const res = await client.delete(`/projects/${id}`);
  return res.data;
}

export async function uploadModel(projectId, file) {
  const formData = new FormData();
  formData.append('model', file);
  const res = await client.post(`/models/upload/${projectId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

export async function deleteModel(projectId) {
  const res = await client.delete(`/models/${projectId}`);
  return res.data;
}

/**
 * Mark a project as the "active" one to run on the Quest 2.
 *
 * The Unity app polls /api/state/active-project every ~2 seconds and reloads
 * its 3D model whenever the active project changes. Note that the Quest's
 * Unity client must be logged in as the SAME user as the website — active
 * projects are scoped per-user.
 *
 * The backend rejects this call (400) if the project has no uploaded model.
 */
export async function runProject(projectId) {
  const res = await client.post(`/projects/${projectId}/run`);
  return res.data;
}
