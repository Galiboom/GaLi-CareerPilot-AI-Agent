"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, clearToken, hasToken, runAnalyzeStream, setToken } from "@/lib/api";
import type { AgentToolEvent, Application, ApplicationStatus, Job, MatchReport, Resume, User } from "@/lib/types";

const demoResume = `# GaLi 大人
前端工程师 / AI 应用开发 / AI Agent 方向

岭南师范学院 | 信息与计算科学 | 本科 | 2023.09 - 2027.06

## 个人简介
熟悉 React、Next.js、TypeScript、Tailwind CSS 与 FastAPI，持续实践 AI Web 应用和 AI Agent 项目。具备 OpenAI Compatible API 接入、Prompt 约束、结构化输出、SSE 流式响应和前后端数据契约设计经验。

## 项目经历
### AI-CardCrafter 智能营销卡片生成器
- 基于 FastAPI 封装 OpenAI Compatible API，接入 DeepSeek API，并使用 Pydantic 定义前后端统一数据契约。
- 实现 SSE 流式通信和前端渐进式渲染，提升生成过程的可见性。
- 使用 Zustand 管理卡片数据、模板状态、生成状态和导出状态。

## 技能
React、Next.js、TypeScript、Vite、Tailwind CSS、FastAPI、Pydantic、SQLite、SSE、DeepSeek API、Vercel、Git`;

const demoJd = `美图 AI Agent 研发实习生
北京 | 150-300/天

参与 AI Agent 研发，要求 Python / JavaScript / TypeScript，熟悉 Tool Calling、RAG、Prompt Engineering、Agent 框架，有前端产品化经验加分。`;

const applicationStatusLabels: Record<ApplicationStatus, string> = {
  backlog: "待分析",
  analyzing: "分析中",
  ready: "待投递",
  applied: "已投递",
  follow_up: "待跟进",
  interviewing: "面试中",
  rejected: "已拒绝",
  closed: "已结束",
};

const toolLabels: Record<string, string> = {
  ResumeParserTool: "简历解析",
  JDParserTool: "JD 解析",
  MatchScorerTool: "匹配评分",
  GapAnalyzerTool: "差距分析",
  ResumeRewriteTool: "简历改写",
  OutreachWriterTool: "话术生成",
};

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
  const [resumeTitle, setResumeTitle] = useState("GaLi 大人 AI Agent 方向简历");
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

  const readyCount = useMemo(() => applications.filter((item) => item.status === "ready").length, [applications]);
  const bestScore = useMemo(() => reports.reduce((best, item) => Math.max(best, item.score), 0), [reports]);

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
      setSuccess("已保存搜索结果，可进入统一 JD 分析流程");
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
      await refreshAll();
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
      <main className="min-h-screen bg-[var(--background)] px-4 py-6 text-[var(--foreground)] sm:px-6 lg:px-8">
        <section className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="surface-panel flex min-h-[620px] flex-col justify-between overflow-hidden p-6 sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="status-pill">AI 求职 Agent</span>
                <span className="status-pill is-muted">SSE 工作流</span>
              </div>
              <p className="mt-10 font-mono text-xs uppercase text-[var(--muted)]">GaLi CareerPilot</p>
              <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-[1.08] text-[var(--foreground)] sm:text-5xl">
                一个专门为 AI 岗位准备的投递驾驶舱
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[var(--muted)] sm:text-lg">
                从岗位发现、简历匹配、Agent 分析到投递跟进，整条链路都能演示。它看起来像作品，也像真实公司会用的内部工具。
              </p>
            </div>
            <div className="mt-10 grid gap-3 text-sm sm:grid-cols-3">
              <FeatureTile title="六工具 Agent" text="拆分解析、评分、改写与话术生成。" />
              <FeatureTile title="结构化结果" text="Pydantic 校验，前后端契约稳定。" />
              <FeatureTile title="投递闭环" text="从岗位发现到状态跟进可演示。" />
            </div>
          </div>

          <div className="surface-panel p-5 sm:p-6">
            <div className="mb-6">
              <p className="text-sm font-semibold text-[var(--muted)]">Demo access</p>
              <h2 className="mt-1 text-2xl font-semibold">进入工作台</h2>
            </div>
            <div className="flex rounded-lg bg-[var(--surface-muted)] p-1">
              <button className={tabClass(authMode === "login")} onClick={() => setAuthMode("login")}>
                登录
              </button>
              <button className={tabClass(authMode === "register")} onClick={() => setAuthMode("register")}>
                注册
              </button>
            </div>
            <div className="mt-6 space-y-4">
              {authMode === "register" && <TextInput label="姓名" value={name} onChange={setName} />}
              <TextInput label="邮箱" value={email} onChange={setEmail} type="email" />
              <TextInput label="密码" value={password} onChange={setPassword} type="password" />
              {error && <Notice tone="error">{error}</Notice>}
              {success && <Notice tone="success">{success}</Notice>}
              <button className="primary-button h-11 w-full" onClick={submitAuth} disabled={loading}>
                {loading ? "处理中..." : authMode === "login" ? "进入工作台" : "创建账号"}
              </button>
              <p className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--muted)]">
                演示账号：admin@gali.dev / gali123456
              </p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)] lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside
        className="p-4 lg:sticky lg:top-0 lg:h-screen lg:border-r"
        style={{
          background: "linear-gradient(180deg, oklch(0.24 0.032 232), oklch(0.208 0.026 232))",
          borderColor: "var(--sidebar-line)",
          color: "oklch(0.965 0.008 220)",
        }}
      >
        <div className="flex h-full flex-col">
          <div>
            <p className="font-mono text-xs uppercase" style={{ color: "var(--sidebar-muted)" }}>
              GaLi
            </p>
            <h1 className="mt-2 text-2xl font-semibold leading-tight">CareerPilot</h1>
            <p className="mt-2 text-sm leading-6" style={{ color: "var(--sidebar-muted)" }}>
              AI 求职投递 Agent 工作台
            </p>
          </div>

          <nav className="mt-8 space-y-1">
            <span className="flex items-center justify-between rounded-lg bg-[oklch(0.33_0.034_232)] px-3 py-2.5 text-sm font-semibold text-[oklch(0.98_0.006_220)]">
              工作台
              <span>01</span>
            </span>
            <Link className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-[oklch(0.72_0.022_224)] hover:bg-[oklch(0.33_0.034_232)] hover:text-[oklch(0.98_0.006_220)]" href="/applications">
              投递看板
              <span>{applications.length}</span>
            </Link>
            <Link className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-[oklch(0.72_0.022_224)] hover:bg-[oklch(0.33_0.034_232)] hover:text-[oklch(0.98_0.006_220)]" href="/admin">
              运营后台
              <span>Admin</span>
            </Link>
          </nav>

          <div className="mt-8 rounded-xl border border-[var(--sidebar-line)] bg-[oklch(0.29_0.03_232)] p-4">
            <p className="text-xs font-semibold uppercase text-[var(--sidebar-muted)]">Current user</p>
            <p className="mt-2 truncate font-semibold">{user.name}</p>
            <p className="mt-1 text-sm text-[var(--sidebar-muted)]">{user.email}</p>
          </div>

          <button
            className="mt-auto flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-[oklch(0.72_0.022_224)] hover:bg-[oklch(0.33_0.034_232)] hover:text-[oklch(0.98_0.006_220)]"
            onClick={() => {
              clearToken();
              setUser(null);
            }}
          >
            退出
            <span>Esc</span>
          </button>
        </div>
      </aside>

      <section className="min-w-0">
        <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[oklch(0.996_0.003_214/0.86)] px-4 py-4 backdrop-blur-xl sm:px-6">
          <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase text-[var(--muted)]">Workspace</p>
              <h2 className="mt-1 text-2xl font-semibold">今日投递作战台</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="status-pill">{stage}</span>
              <button className="primary-button" onClick={() => analyze(false)} disabled={loading}>
                运行 Agent
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1560px] px-4 py-5 sm:px-6">
          <section className="mb-4 grid gap-3 md:grid-cols-3">
            <MetricTile label="岗位池" value={jobs.length} suffix="个" />
            <MetricTile label="待投递" value={readyCount} suffix="个" />
            <MetricTile label="最高匹配" value={bestScore} suffix="分" />
          </section>

          <section className="grid gap-4 xl:grid-cols-[0.92fr_1fr_1.08fr]">
            <Panel
              title="简历中心"
              eyebrow="Resume"
              action={
                <button
                  className="small-button"
                  onClick={() => {
                    setSelectedResumeId(null);
                    setResumeTitle("GaLi 大人 AI Agent 方向简历");
                    setResumeMarkdown(demoResume);
                  }}
                >
                  新建
                </button>
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <SelectBox
                  label="选择简历"
                  value={selectedResumeId ?? ""}
                  onChange={(value) => {
                    const resume = resumes.find((item) => item.id === Number(value));
                    setSelectedResumeId(Number(value));
                    if (resume) {
                      setResumeTitle(resume.title);
                      setResumeMarkdown(resume.markdown);
                    }
                  }}
                >
                  <option value="">选择一份简历</option>
                  {resumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.title}
                    </option>
                  ))}
                </SelectBox>
                <TextInput label="简历标题" value={resumeTitle} onChange={setResumeTitle} />
              </div>
              <textarea className="field mt-3 min-h-[330px] font-mono text-xs leading-5" value={resumeMarkdown} onChange={(event) => setResumeMarkdown(event.target.value)} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="primary-button" onClick={saveResume} disabled={loading}>
                  保存 Markdown 简历
                </button>
                {selectedResume && (
                  <button className="secondary-button" onClick={() => api.deleteResume(selectedResume.id).then(refreshAll)}>
                    删除
                  </button>
                )}
              </div>
            </Panel>

            <Panel title="岗位中心" eyebrow="Jobs" action={<span className="status-pill">{jobs.length} 个岗位</span>}>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInput label="岗位名称" value={jobTitle} onChange={setJobTitle} />
                <TextInput label="公司" value={jobCompany} onChange={setJobCompany} />
                <TextInput label="城市" value={jobCity} onChange={setJobCity} />
                <TextInput label="投递链接" value={jobLink} onChange={setJobLink} />
              </div>
              <textarea className="field mt-3 min-h-[150px] text-sm leading-6" value={jobJd} onChange={(event) => setJobJd(event.target.value)} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="primary-button" onClick={saveJob} disabled={loading}>
                  保存 JD
                </button>
                {selectedJob && (
                  <button className="secondary-button" onClick={() => api.deleteJob(selectedJob.id).then(refreshAll)}>
                    删除岗位
                  </button>
                )}
                <label className="secondary-button cursor-pointer">
                  导入 CSV/XLSX
                  <input className="hidden" type="file" accept=".csv,.xlsx" onChange={(event) => importJobs(event.target.files?.[0] ?? null)} />
                </label>
              </div>

              <div className="sub-panel mt-4 p-3">
                <p className="mb-2 text-xs font-semibold uppercase text-[var(--muted)]">联网搜索入口</p>
                <div className="grid gap-2 sm:grid-cols-[1fr_0.7fr_auto]">
                  <input className="field" aria-label="搜索关键词" value={searchKeyword} onChange={(event) => setSearchKeyword(event.target.value)} />
                  <input className="field" aria-label="搜索城市" value={searchCity} onChange={(event) => setSearchCity(event.target.value)} />
                  <button className="secondary-button" onClick={searchJobs}>
                    搜索岗位
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-4">
                <input className="field" placeholder="城市筛选" value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} />
                <input className="field" placeholder="方向筛选" value={directionFilter} onChange={(event) => setDirectionFilter(event.target.value)} />
                <select className="field" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as ApplicationStatus | "")}>
                  <option value="">全部状态</option>
                  {Object.entries(applicationStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <input className="field" type="number" min="0" max="100" placeholder="最低匹配分" value={scoreFilter} onChange={(event) => setScoreFilter(event.target.value)} />
              </div>

              <div className="mt-4 max-h-[280px] space-y-2 overflow-auto pr-1">
                {jobs.length === 0 && <Empty text="还没有岗位，先粘贴 JD 或导入文件。" />}
                {jobs.length > 0 && filteredJobs.length === 0 && <Empty text="没有符合当前筛选条件的岗位。" />}
                {filteredJobs.map((job) => {
                  const report = reports.find((item) => item.job_id === job.id);
                  const application = applications.find((item) => item.job_id === job.id);
                  return (
                    <button key={job.id} className={`list-row text-left ${selectedJobId === job.id ? "is-active" : ""}`} onClick={() => setSelectedJobId(job.id)}>
                      <span className="block truncate font-semibold">{cleanText(job.title, `岗位 #${job.id}`)}</span>
                      <span className="mt-1 block truncate text-xs text-[var(--muted)]">
                        {cleanText(job.company, "未填写公司")} · {cleanText(job.city, "城市未知")} · {job.source}
                        {report ? ` · ${report.score} 分` : ""}
                        {application ? ` · ${applicationStatusLabels[application.status]}` : ""}
                        {job.duplicate_of_id ? " · 疑似重复" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Agent 分析" eyebrow="Workflow" action={<span className="status-pill">{stage}</span>}>
              <div className="sub-panel p-3 text-sm">
                <p className="font-semibold">当前选择</p>
                <p className="mt-1 text-[var(--muted)]">
                  {selectedResume?.title ?? "未选择简历"} {"->"} {selectedJob?.title ?? "未选择岗位"}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="primary-button" onClick={() => analyze(false)} disabled={loading}>
                  运行六工具 Agent
                </button>
                <button className="secondary-button" onClick={() => analyze(true)} disabled={loading}>
                  演示失败恢复
                </button>
                <button className="secondary-button" onClick={() => addToBoard("ready")}>
                  加入看板
                </button>
              </div>
              {error && (
                <Notice tone="error">
                  {error}
                  <button className="ml-3 underline" onClick={() => analyze(false)}>
                    重试
                  </button>
                </Notice>
              )}
              {success && <Notice tone="success">{success}</Notice>}

              <div className="mt-4 grid gap-3">
                {toolEvents.map((item, index) => (
                  <details key={`${item.tool}-${index}`} className="sub-panel p-3" open={index === toolEvents.length - 1}>
                    <summary className="font-mono text-xs font-semibold">
                      {index + 1}. {toolLabels[item.tool] ?? item.tool}
                    </summary>
                    <pre className="mt-3 max-h-[190px] overflow-auto rounded-lg bg-[oklch(0.93_0.012_220)] p-3 text-xs leading-5">{JSON.stringify(item.json, null, 2)}</pre>
                  </details>
                ))}
              </div>

              {activeReport && (
                <div className="mt-4 space-y-3">
                  <div className="score-box">
                    <div>
                      <p className="text-sm text-[var(--muted)]">匹配分</p>
                      <p className="font-mono text-4xl font-semibold">{activeReport.score}</p>
                    </div>
                    <div className="grid flex-1 gap-2 sm:grid-cols-2">
                      {Object.entries(activeReport.score_breakdown).map(([key, value]) => (
                        <Metric key={key} label={scoreLabel(key)} value={value} />
                      ))}
                    </div>
                  </div>
                  <ResultBlock title="能力缺口" items={activeReport.gaps.map((gap) => `${gap.gap}: ${gap.action}`)} />
                  <ResultBlock title="已满足能力" items={activeReport.satisfied.map((item) => `${item.requirement}: ${item.evidence}`)} />
                  <ResultBlock title="优化建议" items={activeReport.recommendations} />
                  <ResultBlock title="投递话术" items={[activeReport.outreach.short_message ?? "", activeReport.outreach.email_body ?? "", activeReport.outreach.follow_up_message ?? ""]} />
                  <details className="sub-panel p-3">
                    <summary className="font-semibold">定制简历预览</summary>
                    <pre className="mt-3 max-h-[260px] overflow-auto whitespace-pre-wrap rounded-lg bg-[oklch(0.93_0.012_220)] p-3 text-xs leading-5">
                      {activeReport.rewritten_resume}
                    </pre>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    <button className="secondary-button" onClick={() => exportMarkdown("careerpilot-resume.md", activeReport.rewritten_resume)}>
                      导出定制简历
                    </button>
                    <button
                      className="secondary-button"
                      onClick={() => exportMarkdown("careerpilot-report.md", `# 岗位分析报告\n\n匹配分：${activeReport.score}\n\n${JSON.stringify(activeReport.raw_output, null, 2)}`)}
                    >
                      导出分析报告
                    </button>
                  </div>
                </div>
              )}
            </Panel>
          </section>
        </div>
      </section>
    </main>
  );
}

function Panel({ title, eyebrow, action, children }: { title: string; eyebrow?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          {eyebrow && <p className="font-mono text-xs uppercase text-[var(--muted)]">{eyebrow}</p>}
          <h2 className="mt-1 text-base font-semibold">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function TextInput({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">{label}</span>
      <input className="field" type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SelectBox({ label, value, onChange, children }: { label: string; value: number | string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  const toneClass =
    tone === "error"
      ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
      : "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]";
  return <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${toneClass}`}>{children}</div>;
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-[var(--line-strong)] p-4 text-sm text-[var(--muted)]">{text}</div>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate text-[var(--muted)]">{label}</span>
        <span className="font-mono font-semibold">{value}</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-[oklch(0.86_0.013_220)]">
        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  );
}

function MetricTile({ label, value, suffix = "" }: { label: string; value: number; suffix?: string }) {
  return (
    <div className="sub-panel px-3 py-2">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold">
        {value}
        <span className="text-sm text-[var(--muted)]">{suffix}</span>
      </p>
    </div>
  );
}

function FeatureTile({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-2 leading-6 text-[var(--muted)]">{text}</p>
    </div>
  );
}

function ResultBlock({ title, items }: { title: string; items: string[] }) {
  const visible = items.filter(Boolean);
  return (
    <div className="sub-panel p-3">
      <p className="font-semibold">{title}</p>
      <div className="mt-2 space-y-2 text-sm leading-6 text-[oklch(0.36_0.025_228)]">
        {visible.length === 0 && <p className="text-[var(--muted)]">暂无内容</p>}
        {visible.map((item, index) => (
          <p key={index}>{item}</p>
        ))}
      </div>
    </div>
  );
}

function tabClass(active: boolean) {
  return `flex-1 rounded-md px-4 py-2 text-sm font-semibold ${active ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`;
}

function scoreLabel(key: string) {
  const labels: Record<string, string> = {
    skill_match: "技能匹配",
    project_match: "项目匹配",
    education_grade_match: "学历年级",
    city_availability_match: "城市匹配",
    bonus_match: "加分项",
  };
  return labels[key] ?? key;
}

function cleanText(value: string | null | undefined, fallback: string) {
  if (!value || value.includes("�")) return fallback;
  return value;
}
