"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { AdminStats } from "@/lib/types";

type Row = Record<string, unknown>;

export default function AdminDashboard() {
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<Row[]>([]);
  const [jobs, setJobs] = useState<Row[]>([]);
  const [jobQuality, setJobQuality] = useState<Row | null>(null);
  const [logs, setLogs] = useState<Row[]>([]);
  const [prompts, setPrompts] = useState<Row[]>([]);
  const [models, setModels] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.me()
      .then((me) => {
        if (me.role !== "admin") {
          setIsAdmin(false);
          setCheckingAccess(false);
          return null;
        }
        setIsAdmin(true);
        return Promise.all([
          api.adminStats(),
          api.adminUsers(),
          api.adminJobs(),
          api.adminJobQuality(),
          api.adminLogs(),
          api.adminPrompts(),
          api.adminModels(),
        ]);
      })
      .then((result) => {
        if (!result) return;
        const [nextStats, nextUsers, nextJobs, nextJobQuality, nextLogs, nextPrompts, nextModels] = result;
        setStats(nextStats as AdminStats);
        setUsers(nextUsers as Row[]);
        setJobs(nextJobs as Row[]);
        setJobQuality(nextJobQuality as Row);
        setLogs(nextLogs as Row[]);
        setPrompts(nextPrompts as Row[]);
        setModels(nextModels as Row[]);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "后台加载失败"))
      .finally(() => setCheckingAccess(false));
  }, []);

  if (checkingAccess) {
    return (
      <main className="min-h-screen bg-[oklch(0.965_0.006_220)] px-5 py-5 text-[oklch(0.18_0.018_230)]">
        <div className="mx-auto max-w-[720px] rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-6">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[oklch(0.45_0.075_185)]">Admin</p>
          <h1 className="mt-2 text-2xl font-semibold">正在校验管理员权限</h1>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-[oklch(0.965_0.006_220)] px-5 py-5 text-[oklch(0.18_0.018_230)]">
        <div className="mx-auto max-w-[720px] rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-6">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[oklch(0.45_0.075_185)]">403</p>
          <h1 className="mt-2 text-2xl font-semibold">需要管理员权限</h1>
          <p className="mt-3 text-sm text-[oklch(0.45_0.025_230)]">普通用户无法访问运营后台页面和后台接口。</p>
          <Link className="nav-link mt-5" href="/">返回工作台</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[oklch(0.965_0.006_220)] px-5 py-5 text-[oklch(0.18_0.018_230)]">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[oklch(0.45_0.075_185)]">Admin</p>
            <h1 className="text-2xl font-semibold">运营后台</h1>
          </div>
          <Link className="nav-link" href="/">返回工作台</Link>
        </div>
        {error && <div className="rounded-md border border-[oklch(0.75_0.13_25)] bg-[oklch(0.96_0.025_25)] p-3 text-sm">{error}</div>}
        {message && <div className="rounded-md border border-[oklch(0.76_0.09_165)] bg-[oklch(0.95_0.025_165)] p-3 text-sm">{message}</div>}
        {stats && (
          <section className="grid gap-3 md:grid-cols-5">
            <Stat label="用户数" value={stats.users} />
            <Stat label="岗位数" value={stats.jobs} />
            <Stat label="简历数" value={stats.resumes} />
            <Stat label="AI 调用" value={stats.agent_calls} />
            <Stat label="平均匹配分" value={stats.average_match_score} />
          </section>
        )}
        <section className="mt-4 grid gap-4 xl:grid-cols-2">
          <TablePanel title="用户管理" rows={users} keys={["id", "email", "name", "role", "status", "call_count"]} />
          <TablePanel title="岗位管理" rows={jobs} keys={["id", "title", "company", "city", "duplicate_of_id", "source"]} />
          <QualityPanel quality={jobQuality} />
          <PromptEditor rows={prompts} onSaved={(text) => setMessage(text)} />
          <ModelEditor rows={models} onSaved={(text) => setMessage(text)} />
          <TablePanel title="Agent 调用日志" rows={logs} keys={["id", "call_type", "model_name", "success", "duration_ms", "error"]} wide />
        </section>
      </div>
    </main>
  );
}

function QualityPanel({ quality }: { quality: Row | null }) {
  const duplicates = (quality?.duplicates as Row[] | undefined) ?? [];
  const anomalies = (quality?.anomalies as Row[] | undefined) ?? [];
  return (
    <div className="rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">异常 / 重复岗位</h2>
        <span className="status-pill">{duplicates.length + anomalies.length}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-sm font-medium">重复岗位</p>
          <div className="mt-2 max-h-[180px] space-y-2 overflow-auto text-sm">
            {duplicates.length === 0 && <p className="text-[oklch(0.48_0.025_230)]">暂无重复</p>}
            {duplicates.map((job) => <p key={String(job.id)} className="truncate rounded border p-2">{String(job.title)}</p>)}
          </div>
        </div>
        <div>
          <p className="text-sm font-medium">异常岗位</p>
          <div className="mt-2 max-h-[180px] space-y-2 overflow-auto text-sm">
            {anomalies.length === 0 && <p className="text-[oklch(0.48_0.025_230)]">暂无异常</p>}
            {anomalies.map((job) => <p key={String(job.id)} className="truncate rounded border p-2">{String(job.title)}</p>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function PromptEditor({ rows, onSaved }: { rows: Row[]; onSaved: (message: string) => void }) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const active = rows.find((row) => Number(row.id) === activeId) ?? rows[0];

  return (
    <div className="rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Prompt 管理</h2>
        <select className="field max-w-[220px]" value={activeId ?? ""} onChange={(event) => setActiveId(Number(event.target.value))}>
          {rows.map((row) => <option key={String(row.id)} value={Number(row.id)}>{String(row.key)}</option>)}
        </select>
      </div>
      {active && <PromptForm key={String(active.id)} row={active} onSaved={onSaved} />}
    </div>
  );
}

function ModelEditor({ rows, onSaved }: { rows: Row[]; onSaved: (message: string) => void }) {
  const active = rows[0];

  return (
    <div className="rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">模型管理</h2>
        <span className="status-pill">{String(active?.name ?? "default")}</span>
      </div>
      {active && <ModelForm key={String(active.id)} row={active} onSaved={onSaved} />}
    </div>
  );
}

function PromptForm({ row, onSaved }: { row: Row; onSaved: (message: string) => void }) {
  const [content, setContent] = useState(String(row.content ?? ""));

  async function save() {
    await api.updatePrompt(Number(row.id), { content, enabled: Boolean(row.enabled) });
    onSaved("Prompt 已保存，下一次 Agent 调用会使用新版本");
  }

  return (
    <>
      <textarea className="field min-h-[180px] text-sm leading-6" value={content} onChange={(event) => setContent(event.target.value)} />
      <button className="primary-button mt-3" onClick={save}>保存 Prompt</button>
    </>
  );
}

function ModelForm({ row, onSaved }: { row: Row; onSaved: (message: string) => void }) {
  const [baseUrl, setBaseUrl] = useState(String(row.base_url ?? ""));
  const [model, setModel] = useState(String(row.model ?? ""));
  const [temperature, setTemperature] = useState(String(row.temperature ?? "0.2"));
  const [maxTokens, setMaxTokens] = useState(String(row.max_tokens ?? "3000"));

  async function save() {
    await api.updateModel(Number(row.id), {
      base_url: baseUrl,
      model,
      api_key: "",
      temperature: Number(temperature),
      max_tokens: Number(maxTokens),
      enabled: Boolean(row.enabled),
    });
    onSaved("模型配置已保存");
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <input className="field" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        <input className="field" value={model} onChange={(event) => setModel(event.target.value)} />
        <input className="field" value={temperature} onChange={(event) => setTemperature(event.target.value)} />
        <input className="field" value={maxTokens} onChange={(event) => setMaxTokens(event.target.value)} />
      </div>
      <button className="primary-button mt-3" onClick={save}>保存模型配置</button>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4">
      <p className="text-sm text-[oklch(0.48_0.025_230)]">{label}</p>
      <p className="mt-2 font-mono text-3xl font-semibold">{value}</p>
    </div>
  );
}

function TablePanel({ title, rows, keys, wide = false }: { title: string; rows: Row[]; keys: string[]; wide?: boolean }) {
  return (
    <div className={`rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4 ${wide ? "xl:col-span-2" : ""}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="status-pill">{rows.length}</span>
      </div>
      <div className="overflow-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b">
              {keys.map((key) => <th key={key} className="px-2 py-2 font-medium">{key}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-[oklch(0.9_0.012_220)]">
                {keys.map((key) => (
                  <td key={key} className="max-w-[260px] truncate px-2 py-2 text-[oklch(0.38_0.025_230)]">
                    {String(row[key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
