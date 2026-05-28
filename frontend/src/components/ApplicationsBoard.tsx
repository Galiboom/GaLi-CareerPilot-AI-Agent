"use client";

import { useEffect, useState } from "react";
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

export default function ApplicationsBoard() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");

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
    <main className="min-h-screen bg-[oklch(0.965_0.006_220)] px-5 py-5 text-[oklch(0.18_0.018_230)]">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[oklch(0.45_0.075_185)]">Applications</p>
            <h1 className="text-2xl font-semibold">投递看板</h1>
          </div>
          <Link className="nav-link" href="/">返回工作台</Link>
        </div>
        {error && <div className="mb-4 rounded-md border border-[oklch(0.75_0.13_25)] bg-[oklch(0.96_0.025_25)] p-3 text-sm">{error}</div>}
        <section className="grid gap-3 overflow-x-auto xl:grid-cols-7">
          {statuses.map((status) => (
            <div
              key={status}
              className="min-h-[560px] min-w-[220px] rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-3"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                const id = Number(event.dataTransfer.getData("application-id"));
                const app = applications.find((item) => item.id === id);
                if (app) move(app, status);
              }}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-medium">{labels[status]}</h2>
                <span className="status-pill">{applications.filter((item) => item.status === status).length}</span>
              </div>
              <div className="space-y-2">
                {applications.filter((item) => item.status === status).map((application) => {
                  const job = jobOf(application.job_id);
                  return (
                    <article
                      key={application.id}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("application-id", String(application.id))}
                      className="rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3 text-sm"
                    >
                      <p className="font-medium">{job?.title ?? `岗位 #${application.job_id}`}</p>
                      <p className="mt-1 text-xs text-[oklch(0.48_0.025_230)]">{job?.company || "未知公司"} · {job?.city || "未知城市"}</p>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {statuses.filter((next) => next !== status).slice(0, 3).map((next) => (
                          <button key={next} className="rounded border px-2 py-1 text-xs" onClick={() => move(application, next)}>
                            {labels[next]}
                          </button>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
