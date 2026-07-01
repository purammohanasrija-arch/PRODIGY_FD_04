import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export const api = axios.create({ baseURL: `${API_BASE}/api` });

export function setAuthToken(token) {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
}

export const authApi = {
  register: (data) => api.post('/auth/register', data).then(r => r.data),
  login: (data) => api.post('/auth/login', data).then(r => r.data),
  me: () => api.get('/auth/me').then(r => r.data),
  updateProfile: (data) => api.patch('/auth/me', data).then(r => r.data),
  search: (q) => api.get('/auth/search', { params: { q } }).then(r => r.data),
};

export const roomsApi = {
  list: () => api.get('/rooms').then(r => r.data),
  create: (data) => api.post('/rooms', data).then(r => r.data),
  createDM: (userId) => api.post(`/rooms/dm/${userId}`).then(r => r.data),
  discover: () => api.get('/rooms/discover').then(r => r.data),
  join: (roomId) => api.post(`/rooms/${roomId}/join`).then(r => r.data),
  leave: (roomId) => api.post(`/rooms/${roomId}/leave`).then(r => r.data),
  members: (roomId) => api.get(`/rooms/${roomId}/members`).then(r => r.data),
  addMember: (roomId, userId) => api.post(`/rooms/${roomId}/members`, { userId }).then(r => r.data),
  removeMember: (roomId, userId) => api.delete(`/rooms/${roomId}/members/${userId}`).then(r => r.data),
  messages: (roomId, before) => api.get(`/rooms/${roomId}/messages`, { params: { before } }).then(r => r.data),
  markRead: (roomId, messageId) => api.post(`/rooms/${roomId}/read`, { messageId }).then(r => r.data),
};

export const notificationsApi = {
  list: () => api.get('/notifications').then(r => r.data),
  markRead: (id) => api.post(`/notifications/${id}/read`).then(r => r.data),
  markAllRead: () => api.post('/notifications/read-all').then(r => r.data),
};

export const uploadApi = {
  upload: (file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => onProgress && onProgress(Math.round((e.loaded / e.total) * 100)),
    }).then(r => r.data);
  },
};
