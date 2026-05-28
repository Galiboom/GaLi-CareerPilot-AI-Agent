export type UserRole = "user" | "admin";
export type ApplicationStatus =
  | "backlog"
  | "analyzing"
  | "ready"
  | "applied"
  | "follow_up"
  | "interviewing"
  | "rejected"
  | "closed";

export type User = {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  status: "active" | "disabled";
  call_count: number;
  call_limit_daily: number;
};

export type Resume = {
  id: number;
  title: string;
  markdown: string;
  parsed_json: Record<string, unknown>;
  version: number;
  updated_at: string;
};

export type Job = {
  id: number;
  title: string;
  company: string;
  city: string;
  direction: string;
  salary: string;
  jd: string;
  source: string;
  link: string;
  parsed_json: Record<string, unknown>;
  duplicate_of_id?: number | null;
  updated_at: string;
};

export type AgentToolEvent = {
  tool: string;
  json: Record<string, unknown>;
};

export type MatchReport = {
  id: number;
  resume_id: number;
  job_id: number;
  score: number;
  score_breakdown: Record<string, number>;
  satisfied: Array<Record<string, string>>;
  gaps: Array<Record<string, string>>;
  recommendations: string[];
  rewritten_resume: string;
  outreach: {
    short_message?: string;
    email_body?: string;
    follow_up_message?: string;
  };
  raw_output: Record<string, unknown>;
  created_at: string;
};

export type Application = {
  id: number;
  job_id: number;
  resume_id?: number;
  report_id?: number;
  status: ApplicationStatus;
  notes: string;
  updated_at: string;
};

export type AdminStats = {
  users: number;
  jobs: number;
  resumes: number;
  agent_calls: number;
  average_match_score: number;
  application_status_distribution: Record<string, number>;
};
