import axios from 'axios';
import { ClientConfig, SessionSummary, ReviewUpdateItem, AuditReport } from '../types';

const api = axios.create({ baseURL: '/api' });

export async function uploadFiles(baseFile: File, clientFile: File, clientId?: number): Promise<string> {
  const formData = new FormData();
  formData.append('base_file', baseFile);
  formData.append('client_file', clientFile);
  if (clientId) formData.append('client_id', String(clientId));
  const res = await api.post('/upload', formData);
  return res.data.session_id;
}

export async function processSession(sessionId: string): Promise<SessionSummary> {
  const res = await api.post(`/process/${sessionId}`);
  return res.data.summary;
}

export async function getSession(sessionId: string): Promise<SessionSummary> {
  const res = await api.get(`/session/${sessionId}`);
  return res.data;
}

export async function submitReview(sessionId: string, updates: ReviewUpdateItem[]): Promise<SessionSummary> {
  const res = await api.put(`/review/${sessionId}`, { session_id: sessionId, updates });
  return res.data;
}

export async function runAudit(sessionId: string, enableAi = true): Promise<AuditReport> {
  const res = await api.post(`/audit/${sessionId}?enable_ai=${enableAi}`);
  return res.data;
}

export async function exportExcel(sessionId: string, force = false): Promise<void> {
  const res = await api.get(`/export/${sessionId}?force=${force}`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `updated_base_${sessionId.substring(0, 8)}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function getClients(): Promise<ClientConfig[]> {
  const res = await api.get('/clients/');
  return res.data;
}

export async function createClient(config: ClientConfig): Promise<ClientConfig> {
  const res = await api.post('/clients/', config);
  return res.data;
}

export async function updateClient(id: number, config: ClientConfig): Promise<ClientConfig> {
  const res = await api.put(`/clients/${id}`, config);
  return res.data;
}

export async function deleteClient(id: number): Promise<void> {
  await api.delete(`/clients/${id}`);
}
