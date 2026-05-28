import type { Application, ApplicationStatus, Job, MatchReport, Resume, User } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getToken() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem("careerpilot_token") ?? "";
}

export function hasToken() {
  return Boolean(getToken());
}

export function setToken(token: string) {
  window.localStorage.setItem("careerpilot_token", token);
}

export function clearToken() {
  window.localStorage.removeItem("careerpilot_token");
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    let message = response.statusText;
    try {
      const json = await response.json();
      message = json.detail ?? message;
    } catch {
      message = response.statusText;
    }
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export const api = {
  register: (payload: { email: string; name: string; password: string }) =>
    apiFetch<{ access_token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: () => apiFetch<User>("/auth/me"),
  listResumes: () => apiFetch<Resume[]>("/resumes"),
  createResume: (payload: { title: string; markdown: string }) =>
    apiFetch<Resume>("/resumes", { method: "POST", body: JSON.stringify(payload) }),
  updateResume: (id: number, payload: { title: string; markdown: string }) =>
    apiFetch<Resume>(`/resumes/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteResume: (id: number) => apiFetch<{ ok: boolean }>(`/resumes/${id}`, { method: "DELETE" }),
  listJobs: () => apiFetch<Job[]>("/jobs"),
  createJob: (payload: Partial<Job> & { title: string; jd: string }) =>
    apiFetch<Job>("/jobs", { method: "POST", body: JSON.stringify(payload) }),
  deleteJob: (id: number) => apiFetch<{ ok: boolean }>(`/jobs/${id}`, { method: "DELETE" }),
  searchJobs: (payload: { keyword: string; city: string }) =>
    apiFetch<Job[]>("/jobs/search", { method: "POST", body: JSON.stringify(payload) }),
  importJobs: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<Job[]>("/jobs/import", { method: "POST", body: form });
  },
  listReports: () => apiFetch<MatchReport[]>("/agent/reports"),
  addApplication: (payload: { job_id: number; resume_id?: number; report_id?: number; status?: ApplicationStatus }) =>
    apiFetch("/applications", { method: "POST", body: JSON.stringify(payload) }),
  listApplications: () => apiFetch<Application[]>("/applications"),
  updateApplicationStatus: (id: number, status: ApplicationStatus, notes = "") =>
    apiFetch(`/applications/${id}/status`, { method: "PUT", body: JSON.stringify({ status, notes }) }),
  adminStats: () => apiFetch("/admin/stats"),
  adminUsers: () => apiFetch("/admin/users"),
  adminJobs: () => apiFetch("/admin/jobs"),
  adminJobQuality: () => apiFetch("/admin/jobs/quality"),
  adminLogs: () => apiFetch("/admin/logs"),
  adminPrompts: () => apiFetch("/admin/prompts"),
  adminModels: () => apiFetch("/admin/models"),
  updatePrompt: (id: number, payload: { content: string; enabled: boolean }) =>
    apiFetch(`/admin/prompts/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  updateModel: (
    id: number,
    payload: { base_url: string; model: string; api_key?: string; temperature: number; max_tokens: number; enabled: boolean },
  ) => apiFetch(`/admin/models/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
};

export async function runAnalyzeStream(
  payload: { resume_id: number; job_id: number; force_fail?: boolean },
  onEvent: (event: string, data: Record<string, unknown>) => void,
) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/agent/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok || !response.body) {
    throw new ApiError(response.status, "Agent 分析请求失败");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const eventLine = chunk.split("\n").find((line) => line.startsWith("event:"));
      const dataLine = chunk.split("\n").find((line) => line.startsWith("data:"));
      if (!eventLine || !dataLine) continue;
      const event = eventLine.replace("event:", "").trim();
      const data = JSON.parse(dataLine.replace("data:", "").trim());
      onEvent(event, data);
    }
  }
}
