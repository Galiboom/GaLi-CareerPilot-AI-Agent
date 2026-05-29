"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { AdminStats } from "@/lib/types";

type Row = Record<string, unknown>;

const columnLabels: Record<string, string> = {
  id: "ID",
  email: "邮箱",
  name: "姓名",
  role: "角色",
  status: "状态",
  call_count: "调用次数",
  title: "标题",
  company: "公司",
  city: "城市",
  duplicate_of_id: "重复 ID",
  source: "来源",
  call_type: "调用类型",
  model_name: "模型",
  success: "成功",
  duration_ms: "耗时",
  error: "错误",
};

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
    api
      .me()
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
      <main className="min-h-screen bg-[var(--background)] px-4 py-8 text-[var(--foreground)] sm:px-6">
        <div className="surface-panel mx-auto max-w-[720px] p-6">
          <p className="font-mono text-xs uppercase text-[var(--muted)]">Admin</p>
          <h1 className="mt-2 text-2xl font-semibold">正在校验管理员权限</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">请稍候，系统正在检查当前账号是否可以访问运营后台。</p>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-[var(--background)] px-4 py-8 text-[var(--foreground)] sm:px-6">
        <div className="surface-panel mx-auto max-w-[720px] p-6">
          <p className="font-mono text-xs uppercase text-[var(--muted)]">403</p>
          <h1 className="mt-2 text-2xl font-semibold">需要管理员权限</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">普通用户无法访问运营后台页面和后台接口，请切换到管理员账号。</p>
          <Link className="nav-link mt-5" href="/">
            返回工作台
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[oklch(0.996_0.003_214/0.86)] px-4 py-5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase text-[var(--muted)]">Admin</p>
            <h1 className="mt-1 text-2xl font-semibold">运营后台</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">查看用户、岗位质量、Prompt、模型配置和 Agent 调用日志。</p>
          </div>
          <Link className="nav-link" href="/">
            返回工作台
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1560px] px-4 py-5 sm:px-6">
        {error && <Notice tone="error">{error}</Notice>}
        {message && <Notice tone="success">{message}</Notice>}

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
    <div className="surface-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="font-mono text-xs uppercase text-[var(--muted)]">Quality</p>
          <h2 className="mt-1 font-semibold">异常 / 重复岗位</h2>
        </div>
        <span className="status-pill">{duplicates.length + anomalies.length}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <QualityList title="重复岗位" empty="暂无重复" rows={duplicates} />
        <QualityList title="异常岗位" empty="暂无异常" rows={anomalies} />
      </div>
    </div>
  );
}

function QualityList({ title, empty, rows }: { title: string; empty: string; rows: Row[] }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-2 max-h-[180px] space-y-2 overflow-auto text-sm">
        {rows.length === 0 && <p className="rounded-lg border border-dashed border-[var(--line)] p-3 text-[var(--muted)]">{empty}</p>}
        {rows.map((job) => (
          <p key={String(job.id)} className="truncate rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] p-2">
            {displayValue(job.title)}
          </p>
        ))}
      </div>
    </div>
  );
}

function PromptEditor({ rows, onSaved }: { rows: Row[]; onSaved: (message: string) => void }) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const active = rows.find((row) => Number(row.id) === activeId) ?? rows[0];

  return (
    <div className="surface-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase text-[var(--muted)]">Prompt</p>
          <h2 className="mt-1 font-semibold">Prompt 管理</h2>
        </div>
        <select className="field max-w-[220px]" value={activeId ?? ""} onChange={(event) => setActiveId(Number(event.target.value))}>
          {rows.map((row) => (
            <option key={String(row.id)} value={Number(row.id)}>
              {String(row.key)}
            </option>
          ))}
        </select>
      </div>
      {active ? <PromptForm key={String(active.id)} row={active} onSaved={onSaved} /> : <EmptyState text="暂无 Prompt 模板。" />}
    </div>
  );
}

function ModelEditor({ rows, onSaved }: { rows: Row[]; onSaved: (message: string) => void }) {
  const active = rows[0];

  return (
    <div className="surface-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="font-mono text-xs uppercase text-[var(--muted)]">Model</p>
          <h2 className="mt-1 font-semibold">模型管理</h2>
        </div>
        <span className="status-pill">{String(active?.name ?? "default")}</span>
      </div>
      {active ? <ModelForm key={String(active.id)} row={active} onSaved={onSaved} /> : <EmptyState text="暂无模型配置。" />}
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
      <button className="primary-button mt-3" onClick={save}>
        保存 Prompt
      </button>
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
        <LabeledInput label="Base URL" value={baseUrl} onChange={setBaseUrl} />
        <LabeledInput label="模型名称" value={model} onChange={setModel} />
        <LabeledInput label="Temperature" value={temperature} onChange={setTemperature} />
        <LabeledInput label="Max tokens" value={maxTokens} onChange={setMaxTokens} />
      </div>
      <button className="primary-button mt-3" onClick={save}>
        保存模型配置
      </button>
    </>
  );
}

function LabeledInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">{label}</span>
      <input className="field" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="surface-panel p-4">
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p className="mt-2 font-mono text-3xl font-semibold">{value}</p>
    </div>
  );
}

function TablePanel({ title, rows, keys, wide = false }: { title: string; rows: Row[]; keys: string[]; wide?: boolean }) {
  return (
    <div className={`surface-panel p-4 ${wide ? "xl:col-span-2" : ""}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="status-pill">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState text="暂无数据。" />
      ) : (
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {keys.map((key) => (
                  <th key={key}>{columnLabels[key] ?? key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {keys.map((key) => (
                    <td key={key} className="max-w-[260px] truncate">
                      {displayValue(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  const toneClass =
    tone === "error"
      ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
      : "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]";
  return <div className={`mb-4 rounded-lg border px-3 py-2 text-sm ${toneClass}`}>{children}</div>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-[var(--line)] p-4 text-sm text-[var(--muted)]">{text}</div>;
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "未填写";
  if (typeof value === "boolean") return value ? "是" : "否";
  const text = String(value);
  if (text.includes("�")) return "数据待修正";
  return text;
}
