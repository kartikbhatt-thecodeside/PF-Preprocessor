import axios from 'axios';
import {
  ClientConfig,
  SessionSummary,
  ReviewUpdateItem,
  AuditReport,
  SystemSettingsInfo,
  AiTestResponse,
} from '../types';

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

function extractFilenameFromHeader(headerValue?: string): string | null {
  if (!headerValue) return null;
  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // fall through to standard match
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || null;
}

export interface ExportOutcome {
  auditStatus: string;
  aiWarning: string | null;
  downloadedFileName: string;
}

export async function exportExcel(
  sessionId: string,
  force = false,
  fallbackBaseFileName?: string | null
): Promise<ExportOutcome> {
  const res = await api.get(`/export/${sessionId}?force=${force}`, { responseType: 'blob' });
  const headerName = extractFilenameFromHeader(res.headers['content-disposition']);
  let downloadName = headerName;
  if (!downloadName && fallbackBaseFileName) {
    const clean = fallbackBaseFileName.replace(/^.*[\\/]/, '').trim();
    const stem = clean.replace(/\.[^.]+$/, '');
    downloadName = stem ? `${stem}.xlsx` : null;
  }
  if (!downloadName) {
    downloadName = `updated_base_${sessionId.substring(0, 8)}.xlsx`;
  }

  const url = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', downloadName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return {
    auditStatus: String(res.headers['x-audit-status'] || 'DETERMINISTIC_ONLY'),
    aiWarning: res.headers['x-ai-audit-warning'] ? String(res.headers['x-ai-audit-warning']) : null,
    downloadedFileName: downloadName,
  };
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

export async function getSystemSettings(): Promise<SystemSettingsInfo> {
  const res = await api.get('/settings/system');
  return res.data;
}

export async function saveAiKey(apiKey: string): Promise<SystemSettingsInfo> {
  const res = await api.put('/settings/ai-key', { api_key: apiKey });
  return res.data;
}

export async function clearAiKey(): Promise<SystemSettingsInfo> {
  const res = await api.delete('/settings/ai-key');
  return res.data;
}

export async function testAiConnection(): Promise<AiTestResponse> {
  const res = await api.post('/settings/test-ai');
  return res.data;
}
