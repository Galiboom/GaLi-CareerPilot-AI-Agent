"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Application, ApplicationStatus, Job } from "@/lib/types";

const statuses: ApplicationStatus[] = ["backlog", "ready", "applied", "follow_up", "interviewing", "rejected", "closed"];

const labels: Record<ApplicationStatus, string> = {
  backlog: "待分析",
  analyzing: "分析中",
  ready: "待投递",
  applied: "已投递",
  follow_up: "待跟进",
  interviewing: "面试中",
  rejected: "已拒绝",
  closed: "已结束",
};

const hints: Record<ApplicationStatus, string> = {
  backlog: "先跑 Agent 匹配",
  analyzing: "系统处理中",
  ready: "准备投递材料",
  applied: "记录投递结果",
  follow_up: "等待 HR 反馈",
  interviewing: "推进面试流程",
  rejected: "复盘原因",
  closed: "归档机会",
};

export default function ApplicationsBoard() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");

  const totalActive = useMemo(
    () => applications.filter((item) => !["rejected", "closed"].includes(item.status)).length,
    [applications],
  );

  async function refresh() {
    try {
      const [nextApplications, nextJobs] = await Promise.all([api.listApplications() as Promise<Application[]>, api.listJobs()]);
      setApplications(nextApplications);
      setJobs(nextJobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function move(application: Application, status: ApplicationStatus) {
    await api.updateApplicationStatus(application.id, status, application.notes);
    await refresh();
  }

  function jobOf(id: number) {
    return jobs.find((job) => job.id === id);
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[oklch(0.996_0.003_214/0.86)] px-4 py-5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase text-[var(--muted)]">Applications</p>
            <h1 className="mt-1 text-2xl font-semibold">投递看板</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">拖拽卡片或点击快捷按钮，跟踪每个岗位从分析到面试的状态。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="status-pill">{totalActive} 个进行中</span>
            <Link className="nav-link" href="/">
              返回工作台
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1560px] px-4 py-5 sm:px-6">
        {error && <div className="mb-4 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">{error}</div>}

        <section className="grid gap-3 overflow-x-auto xl:grid-cols-7">
          {statuses.map((status) => {
            const items = applications.filter((item) => item.status === status);
            return (
              <div
                key={status}
                className="surface-panel min-h-[600px] min-w-[230px] p-3"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  const id = Number(event.dataTransfer.getData("application-id"));
                  const app = applications.find((item) => item.id === id);
                  if (app) void move(app, status);
                }}
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{labels[status]}</h2>
                    <p className="mt-1 text-xs text-[var(--muted)]">{hints[status]}</p>
                  </div>
                  <span className="status-pill">{items.length}</span>
                </div>

                <div className="space-y-2">
                  {items.length === 0 && <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-xs text-[var(--muted)]">暂无岗位</div>}
                  {items.map((application) => {
                    const job = jobOf(application.job_id);
                    return (
                      <article
                        key={application.id}
                        draggable
                        onDragStart={(event) => event.dataTransfer.setData("application-id", String(application.id))}
                        className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm shadow-sm"
                      >
                        <p className="line-clamp-2 font-semibold">{cleanText(job?.title, `岗位 #${application.job_id}`)}</p>
                        <p className="mt-1 truncate text-xs text-[var(--muted)]">
                          {cleanText(job?.company, "未知公司")} · {cleanText(job?.city, "未知城市")}
                        </p>
                        <p className="mt-2 truncate text-xs text-[var(--muted)]">更新：{formatDate(application.updated_at)}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {nextStatuses(status).map((next) => (
                            <button key={next} className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs hover:bg-[var(--surface-muted)]" onClick={() => move(application, next)}>
                              {labels[next]}
                            </button>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

function nextStatuses(current: ApplicationStatus) {
  return statuses.filter((next) => next !== current).slice(0, 3);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知";
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function cleanText(value: string | null | undefined, fallback: string) {
  if (!value || value.includes("�")) return fallback;
  return value;
}
