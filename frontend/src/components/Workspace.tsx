"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, clearToken, hasToken, runAnalyzeStream, setToken } from "@/lib/api";
import type { AgentToolEvent, Application, ApplicationStatus, Job, MatchReport, Resume, User } from "@/lib/types";

const demoResume = `# 薛晓帆 前端工程师 / AI 应用开发 / AI Agent 方向

岭南师范学院 | 信息与计算科学 | 本科 | 2023.09 - 2027.06

## 介绍
具备 React、Next.js、TypeScript、Tailwind CSS 等现代前端开发经验，持续实践 AI Web 应用与 AI Agent 方向项目，具备 DeepSeek / OpenAI Compatible API 接入、Prompt 约束、结构化输出、SSE 流式响应与前后端数据契约设计经验。

## 项目经历
### AI-CardCrafter 智能营销卡片生成器
- 基于 FastAPI 封装 OpenAI Compatible API，接入 DeepSeek API，并使用 Pydantic 定义前后端统一的数据契约。
- 实现 SSE 流式通信与前端渐进式渲染。
- 使用 Zustand 管理卡片数据、模板状态、生成状态和导出状态。

## 技能特长
- React、Next.js、TypeScript、Vite、Tailwind CSS、FastAPI、Pydantic、SQLite、SSE、DeepSeek API、Vercel、Git`;

const demoJd = `美图 AI Agent 研发实习生
北京 150-300/天
参与 AI Agent 研发，要求 Python/JavaScript/TypeScript，熟悉 Tool Calling、RAG、Prompt Engineering、Agent 框架，有前端产品化经验加分。`;

export default function Workspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("admin@gali.dev");
  const [name, setName] = useState("GaLi Admin");
  const [password, setPassword] = useState("gali123456");
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [reports, setReports] = useState<MatchReport[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [resumeTitle, setResumeTitle] = useState("薛晓帆 AI Agent 方向简历");
  const [resumeMarkdown, setResumeMarkdown] = useState(demoResume);
  const [jobTitle, setJobTitle] = useState("美图 AI Agent 研发实习生");
  const [jobCompany, setJobCompany] = useState("美图");
  const [jobCity, setJobCity] = useState("北京");
  const [jobLink, setJobLink] = useState("https://cn.linkedin.com/jobs/view/ai-agent");
  const [jobJd, setJobJd] = useState(demoJd);
  const [searchKeyword, setSearchKeyword] = useState("AI Agent");
  const [searchCity, setSearchCity] = useState("北京");
  const [cityFilter, setCityFilter] = useState("");
  const [directionFilter, setDirectionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "">("");
  const [scoreFilter, setScoreFilter] = useState("0");
  const [stage, setStage] = useState("等待开始");
  const [toolEvents, setToolEvents] = useState<AgentToolEvent[]>([]);
  const [activeReport, setActiveReport] = useState<MatchReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedResume = useMemo(() => resumes.find((item) => item.id === selectedResumeId), [resumes, selectedResumeId]);
  const selectedJob = useMemo(() => jobs.find((item) => item.id === selectedJobId), [jobs, selectedJobId]);
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const report = reports.find((item) => item.job_id === job.id);
      const application = applications.find((item) => item.job_id === job.id);
      const score = report?.score ?? 0;
      return (
        (!cityFilter || job.city.includes(cityFilter)) &&
        (!directionFilter || job.direction.includes(directionFilter)) &&
        (!statusFilter || application?.status === statusFilter) &&
        score >= Number(scoreFilter || 0)
      );
    });
  }, [applications, cityFilter, directionFilter, jobs, reports, scoreFilter, statusFilter]);

  useEffect(() => {
    if (!hasToken()) return;
    api
      .me()
      .then((me) => {
        setUser(me);
        return refreshAll();
      })
      .catch(() => undefined);
  }, []);

  async function refreshAll() {
    const [nextResumes, nextJobs, nextReports, nextApplications] = await Promise.all([
      api.listResumes(),
      api.listJobs(),
      api.listReports(),
      api.listApplications(),
    ]);
    setResumes(nextResumes);
    setJobs(nextJobs);
    setReports(nextReports);
    setApplications(nextApplications);
    setSelectedResumeId((current) => current ?? nextResumes[0]?.id ?? null);
    setSelectedJobId((current) => current ?? nextJobs[0]?.id ?? null);
    setActiveReport(nextReports[0] ?? null);
  }

  async function submitAuth() {
    setLoading(true);
    setError("");
    try {
      const result =
        authMode === "login"
          ? await api.login({ email, password })
          : await api.register({ email, name, password });
      setToken(result.access_token);
      setUser(result.user);
      await refreshAll();
      setSuccess("已登录，工作台数据已加载");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  async function saveResume() {
    setLoading(true);
    setError("");
    try {
      const saved = selectedResumeId
        ? await api.updateResume(selectedResumeId, { title: resumeTitle, markdown: resumeMarkdown })
        : await api.createResume({ title: resumeTitle, markdown: resumeMarkdown });
      await refreshAll();
      setSelectedResumeId(saved.id);
      setSuccess("简历已保存");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存简历失败");
    } finally {
      setLoading(false);
    }
  }

  async function saveJob() {
    setLoading(true);
    setError("");
    try {
      const saved = await api.createJob({
        title: jobTitle,
        company: jobCompany,
        city: jobCity,
        direction: "AI Agent",
        salary: "",
        jd: jobJd,
        source: "manual",
        link: jobLink,
      });
      await refreshAll();
      setSelectedJobId(saved.id);
      setSuccess(saved.duplicate_of_id ? "岗位已保存，系统发现它疑似重复" : "岗位已保存");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存岗位失败");
    } finally {
      setLoading(false);
    }
  }

  async function searchJobs() {
    setLoading(true);
    setError("");
    try {
      await api.searchJobs({ keyword: searchKeyword, city: searchCity });
      await refreshAll();
      setSuccess("已保存搜索结果，可进入统一 JD 解析流程");
    } catch (err) {
      setError(err instanceof Error ? err.message : "搜索失败");
    } finally {
      setLoading(false);
    }
  }

  async function importJobs(file: File | null) {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      await api.importJobs(file);
      await refreshAll();
      setSuccess("岗位文件已导入");
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
    } finally {
      setLoading(false);
    }
  }

  async function analyze(forceFail = false) {
    if (!selectedResumeId || !selectedJobId) {
      setError("请先选择简历和岗位");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    setToolEvents([]);
    setActiveReport(null);
    try {
      await runAnalyzeStream({ resume_id: selectedResumeId, job_id: selectedJobId, force_fail: forceFail }, (event, data) => {
        if (event === "stage") setStage(String(data.label));
        if (event === "tool_result") setToolEvents((items) => [...items, data as AgentToolEvent]);
        if (event === "error") {
          setError(String(data.message));
          setStage("分析失败，可重试");
        }
        if (event === "complete") {
          const result = data.result as Record<string, unknown>;
          const reportId = Number(data.report_id);
          const score = result.match_score as { overall: number; breakdown: Record<string, number>; satisfied: Array<Record<string, string>> };
          const gaps = result.gap_analysis as { gaps: Array<Record<string, string>>; recommendations: string[] };
          const report: MatchReport = {
            id: reportId,
            resume_id: selectedResumeId,
            job_id: selectedJobId,
            score: score.overall,
            score_breakdown: score.breakdown,
            satisfied: score.satisfied,
            gaps: gaps.gaps,
            recommendations: gaps.recommendations,
            rewritten_resume: String(result.rewritten_resume),
            outreach: result.outreach as MatchReport["outreach"],
            raw_output: result,
            created_at: new Date().toISOString(),
          };
          setActiveReport(report);
          setStage("分析完成");
          setSuccess("Agent 已完成六工具工作流");
        }
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "分析失败");
    } finally {
      setLoading(false);
    }
  }

  async function addToBoard(status: ApplicationStatus = "ready") {
    if (!selectedJobId) return;
    setLoading(true);
    try {
      await api.addApplication({
        job_id: selectedJobId,
        resume_id: selectedResumeId ?? undefined,
        report_id: activeReport?.id,
        status,
      });
      setSuccess("已加入投递看板");
    } catch (err) {
      setError(err instanceof Error ? err.message : "加入看板失败");
    } finally {
      setLoading(false);
    }
  }

  function exportMarkdown(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[oklch(0.97_0.006_220)] px-5 py-8 text-[oklch(0.19_0.02_230)]">
        <section className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="flex min-h-[560px] flex-col justify-between rounded-md border border-[oklch(0.83_0.025_220)] bg-[oklch(0.99_0.004_220)] p-8">
            <div>
              <p className="font-mono text-sm text-[oklch(0.46_0.07_180)]">GaLi CareerPilot</p>
              <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight">
                AI 求职投递 Agent 工作台
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[oklch(0.42_0.025_230)]">
                岗位搜索、JD 解析、简历匹配评分、能力缺口分析、定制简历改写、投递话术生成和投递状态管理集中在一个真实工具里。
              </p>
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              {["六工具 Agent", "Pydantic 校验", "SSE 阶段输出"].map((item) => (
                <div key={item} className="rounded-md border border-[oklch(0.84_0.022_220)] bg-[oklch(0.95_0.01_220)] p-4">
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-md border border-[oklch(0.83_0.025_220)] bg-[oklch(0.99_0.004_220)] p-6">
            <div className="flex gap-2">
              <button className={tabClass(authMode === "login")} onClick={() => setAuthMode("login")}>登录</button>
              <button className={tabClass(authMode === "register")} onClick={() => setAuthMode("register")}>注册</button>
            </div>
            <div className="mt-6 space-y-4">
              {authMode === "register" && <TextInput label="姓名" value={name} onChange={setName} />}
              <TextInput label="邮箱" value={email} onChange={setEmail} type="email" />
              <TextInput label="密码" value={password} onChange={setPassword} type="password" />
              {error && <Notice tone="error">{error}</Notice>}
              <button className="h-11 w-full rounded-md bg-[oklch(0.32_0.09_210)] px-4 font-medium text-white" onClick={submitAuth} disabled={loading}>
                {loading ? "处理中..." : authMode === "login" ? "进入工作台" : "创建账号"}
              </button>
              <p className="text-sm text-[oklch(0.48_0.025_230)]">演示账号：admin@gali.dev / gali123456</p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[oklch(0.965_0.006_220)] text-[oklch(0.18_0.018_230)]">
      <header className="sticky top-0 z-10 border-b border-[oklch(0.84_0.02_220)] bg-[oklch(0.99_0.004_220)]/95 px-5 py-3">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[oklch(0.45_0.075_185)]">GaLi CareerPilot</p>
            <h1 className="text-xl font-semibold">AI 求职投递 Agent 工作台</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link className="nav-link" href="/applications">投递看板</Link>
            <Link className="nav-link" href="/admin">管理后台</Link>
            <span className="rounded-md border px-3 py-2">{user.name} · {user.role}</span>
            <button className="nav-link" onClick={() => { clearToken(); setUser(null); }}>退出</button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-[1500px] gap-4 px-5 py-5 xl:grid-cols-[0.95fr_1fr_1.05fr]">
        <Panel title="简历中心" action={<button className="small-button" onClick={() => { setSelectedResumeId(null); setResumeMarkdown(demoResume); }}>新建</button>}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <SelectBox label="选择简历" value={selectedResumeId ?? ""} onChange={(value) => {
              const resume = resumes.find((item) => item.id === Number(value));
              setSelectedResumeId(Number(value));
              if (resume) {
                setResumeTitle(resume.title);
                setResumeMarkdown(resume.markdown);
              }
            }}>
              {resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.title}</option>)}
            </SelectBox>
            <TextInput label="简历标题" value={resumeTitle} onChange={setResumeTitle} />
          </div>
          <textarea className="field mt-3 min-h-[290px] font-mono text-xs leading-5" value={resumeMarkdown} onChange={(event) => setResumeMarkdown(event.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="primary-button" onClick={saveResume} disabled={loading}>保存 Markdown 简历</button>
            {selectedResume && <button className="secondary-button" onClick={() => api.deleteResume(selectedResume.id).then(refreshAll)}>删除</button>}
          </div>
        </Panel>

        <Panel title="岗位中心" action={<span className="status-pill">{jobs.length} 个岗位</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput label="岗位名称" value={jobTitle} onChange={setJobTitle} />
            <TextInput label="公司" value={jobCompany} onChange={setJobCompany} />
            <TextInput label="城市" value={jobCity} onChange={setJobCity} />
            <TextInput label="投递链接" value={jobLink} onChange={setJobLink} />
          </div>
          <textarea className="field mt-3 min-h-[145px] text-sm leading-6" value={jobJd} onChange={(event) => setJobJd(event.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="primary-button" onClick={saveJob} disabled={loading}>保存 JD</button>
            {selectedJob && <button className="secondary-button" onClick={() => api.deleteJob(selectedJob.id).then(refreshAll)}>删除岗位</button>}
            <label className="secondary-button cursor-pointer">
              导入 CSV/XLSX
              <input className="hidden" type="file" accept=".csv,.xlsx" onChange={(event) => importJobs(event.target.files?.[0] ?? null)} />
            </label>
          </div>
          <div className="mt-4 rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.975_0.006_220)] p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_0.7fr_auto]">
              <input className="field" value={searchKeyword} onChange={(event) => setSearchKeyword(event.target.value)} />
              <input className="field" value={searchCity} onChange={(event) => setSearchCity(event.target.value)} />
              <button className="secondary-button" onClick={searchJobs}>联网搜索</button>
            </div>
          </div>
          <div className="mt-4 grid gap-2 rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3 sm:grid-cols-4">
            <input className="field" placeholder="城市筛选" value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} />
            <input className="field" placeholder="方向筛选" value={directionFilter} onChange={(event) => setDirectionFilter(event.target.value)} />
            <select className="field" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as ApplicationStatus | "")}>
              <option value="">全部状态</option>
              <option value="ready">待投递</option>
              <option value="applied">已投递</option>
              <option value="follow_up">待跟进</option>
              <option value="interviewing">面试中</option>
              <option value="rejected">已拒绝</option>
            </select>
            <input className="field" type="number" min="0" max="100" placeholder="最低匹配分" value={scoreFilter} onChange={(event) => setScoreFilter(event.target.value)} />
          </div>
          <div className="mt-4 max-h-[240px] space-y-2 overflow-auto pr-1">
            {jobs.length === 0 && <Empty text="还没有岗位，先粘贴 JD 或导入文件。" />}
            {jobs.length > 0 && filteredJobs.length === 0 && <Empty text="没有符合当前筛选条件的岗位。" />}
            {filteredJobs.map((job) => {
              const report = reports.find((item) => item.job_id === job.id);
              const application = applications.find((item) => item.job_id === job.id);
              return (
              <button key={job.id} className={`list-row text-left ${selectedJobId === job.id ? "is-active" : ""}`} onClick={() => setSelectedJobId(job.id)}>
                <span className="block truncate font-medium">{job.title}</span>
                <span className="text-xs text-[oklch(0.48_0.025_230)]">
                  {job.company || "未填写公司"} · {job.city || "城市未知"} · {job.source}
                  {report ? ` · ${report.score} 分` : ""}{application ? ` · ${application.status}` : ""}{job.duplicate_of_id ? " · 疑似重复" : ""}
                </span>
              </button>
              );
            })}
          </div>
        </Panel>

        <Panel title="Agent 分析" action={<span className="status-pill">{stage}</span>}>
          <div className="rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3 text-sm">
            <p className="font-medium">当前选择</p>
            <p className="mt-1 text-[oklch(0.45_0.025_230)]">
              {selectedResume?.title ?? "未选择简历"} {"->"} {selectedJob?.title ?? "未选择岗位"}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="primary-button" onClick={() => analyze(false)} disabled={loading}>运行六工具 Agent</button>
            <button className="secondary-button" onClick={() => analyze(true)} disabled={loading}>演示失败恢复</button>
            <button className="secondary-button" onClick={() => addToBoard("ready")}>加入看板</button>
          </div>
          {error && <Notice tone="error">{error}<button className="ml-3 underline" onClick={() => analyze(false)}>重试</button></Notice>}
          {success && <Notice tone="success">{success}</Notice>}
          <div className="mt-4 grid gap-3">
            {toolEvents.map((item, index) => (
              <details key={`${item.tool}-${index}`} className="rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3" open={index === toolEvents.length - 1}>
                <summary className="cursor-pointer font-mono text-xs font-semibold">{index + 1}. {item.tool}</summary>
                <pre className="mt-3 max-h-[190px] overflow-auto rounded bg-[oklch(0.94_0.012_220)] p-3 text-xs leading-5">{JSON.stringify(item.json, null, 2)}</pre>
              </details>
            ))}
          </div>
          {activeReport && (
            <div className="mt-4 space-y-3">
              <div className="score-box">
                <div>
                  <p className="text-sm text-[oklch(0.48_0.025_230)]">匹配分</p>
                  <p className="text-4xl font-semibold">{activeReport.score}</p>
                </div>
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  {Object.entries(activeReport.score_breakdown).map(([key, value]) => <Metric key={key} label={key} value={value} />)}
                </div>
              </div>
              <ResultBlock title="能力缺口" items={activeReport.gaps.map((gap) => `${gap.gap}: ${gap.action}`)} />
              <ResultBlock title="已满足能力" items={activeReport.satisfied.map((item) => `${item.requirement}: ${item.evidence}`)} />
              <ResultBlock title="优化建议" items={activeReport.recommendations} />
              <ResultBlock title="投递话术" items={[activeReport.outreach.short_message ?? "", activeReport.outreach.email_body ?? "", activeReport.outreach.follow_up_message ?? ""]} />
              <details className="rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3">
                <summary className="cursor-pointer font-medium">定制简历预览</summary>
                <pre className="mt-3 max-h-[260px] overflow-auto whitespace-pre-wrap rounded bg-[oklch(0.94_0.012_220)] p-3 text-xs leading-5">
                  {activeReport.rewritten_resume}
                </pre>
              </details>
              <div className="flex flex-wrap gap-2">
                <button className="secondary-button" onClick={() => exportMarkdown("careerpilot-resume.md", activeReport.rewritten_resume)}>导出定制简历</button>
                <button className="secondary-button" onClick={() => exportMarkdown("careerpilot-report.md", `# 岗位分析报告\n\n匹配分：${activeReport.score}\n\n${JSON.stringify(activeReport.raw_output, null, 2)}`)}>导出分析报告</button>
              </div>
            </div>
          )}
        </Panel>
      </section>
    </main>
  );
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-[oklch(0.83_0.02_220)] bg-[oklch(0.995_0.003_220)] p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function TextInput({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[oklch(0.42_0.025_230)]">{label}</span>
      <input className="field" type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SelectBox({ label, value, onChange, children }: { label: string; value: number | string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[oklch(0.42_0.025_230)]">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    </label>
  );
}

function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return <div className={`mt-3 rounded-md border px-3 py-2 text-sm ${tone === "error" ? "border-[oklch(0.75_0.13_25)] bg-[oklch(0.96_0.025_25)] text-[oklch(0.38_0.12_25)]" : "border-[oklch(0.76_0.09_165)] bg-[oklch(0.95_0.025_165)] text-[oklch(0.32_0.08_165)]"}`}>{children}</div>;
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed border-[oklch(0.78_0.025_220)] p-4 text-sm text-[oklch(0.48_0.025_230)]">{text}</div>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-[oklch(0.82_0.02_220)] bg-[oklch(0.985_0.004_220)] p-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate">{label}</span>
        <span className="font-mono">{value}</span>
      </div>
      <div className="mt-2 h-1.5 rounded bg-[oklch(0.88_0.015_220)]">
        <div className="h-full rounded bg-[oklch(0.48_0.11_185)]" style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  );
}

function ResultBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-md border border-[oklch(0.84_0.02_220)] bg-[oklch(0.985_0.004_220)] p-3">
      <p className="font-medium">{title}</p>
      <div className="mt-2 space-y-2 text-sm leading-6 text-[oklch(0.38_0.025_230)]">
        {items.filter(Boolean).map((item, index) => <p key={index}>{item}</p>)}
      </div>
    </div>
  );
}

function tabClass(active: boolean) {
  return `h-10 rounded-md px-4 text-sm font-medium ${active ? "bg-[oklch(0.32_0.09_210)] text-white" : "border border-[oklch(0.84_0.02_220)]"}`;
}
