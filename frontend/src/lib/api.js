import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API, timeout: 120000 });

export const fetchModels = () => api.get("/models").then(r => r.data.models);
export const fetchStructure = () => api.get("/bible/structure").then(r => r.data);
export const createSession = (name, model) => api.post("/sessions", { name, model }).then(r => r.data);
export const listSessions = () => api.get("/sessions").then(r => r.data);
export const getSession = (id, opts = {}) => {
  const params = new URLSearchParams();
  if (opts.limit) params.set("limit", opts.limit);
  if (opts.before_chapter != null) params.set("before_chapter", opts.before_chapter);
  const q = params.toString();
  return api.get(`/sessions/${id}${q ? `?${q}` : ""}`).then(r => r.data);
};
export const loadOlderAxioms = (id, beforeIdx, limit = 200) =>
  api.get(`/sessions/${id}/axioms`, { params: { before_chapter_index: beforeIdx, limit } }).then(r => r.data);
export const loadOlderLog = (id, beforeIdx, limit = 200) =>
  api.get(`/sessions/${id}/log`, { params: { before_chapter_index: beforeIdx, limit } }).then(r => r.data);
export const deleteSession = (id) => api.delete(`/sessions/${id}`).then(r => r.data);
export const processNext = (id) => api.post(`/sessions/${id}/process-next`).then(r => r.data);
export const queryAgent = (id, question) => api.post(`/sessions/${id}/query`, { question }).then(r => r.data);
export const listQueries = (id) => api.get(`/sessions/${id}/queries`).then(r => r.data);
export const fetchChapter = (book, chapter) =>
  api.get(`/bible/chapter/${encodeURIComponent(book)}/${chapter}`).then(r => r.data);
