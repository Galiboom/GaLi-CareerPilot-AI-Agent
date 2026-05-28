import asyncio
import json
import time
from collections.abc import AsyncGenerator
from difflib import SequenceMatcher
from typing import Any

from pydantic import ValidationError
from sqlmodel import Session

from ..config import get_settings
from ..models import (
    AgentLog,
    AgentResult,
    GapAnalysis,
    JDParse,
    MatchReport,
    MatchScore,
    OutreachPack,
    ResumeParse,
    ScoreBreakdown,
    User,
)
from ..utils import now_iso_summary
from .llm import call_openai_compatible_json


settings = get_settings()

SKILL_BANK = [
    "React",
    "Next.js",
    "TypeScript",
    "JavaScript",
    "Tailwind CSS",
    "FastAPI",
    "Python",
    "SQLite",
    "Pydantic",
    "SSE",
    "DeepSeek",
    "OpenAI",
    "Prompt",
    "结构化输出",
    "Agent",
    "RAG",
    "MCP",
    "LangGraph",
    "Zustand",
    "Vercel",
    "Git",
    "Docker",
]


def _contains(text: str, term: str) -> bool:
    return term.lower() in text.lower()


def parse_resume(markdown: str) -> ResumeParse:
    skills = [skill for skill in SKILL_BANK if _contains(markdown, skill)]
    lines = [line.strip("#- 　") for line in markdown.splitlines() if line.strip()]
    projects: list[dict[str, Any]] = []
    current_project: dict[str, Any] | None = None
    honors: list[str] = []
    for line in lines:
        if any(marker in line for marker in ["项目", "Agent", "AI-", "Player", "CareerPilot", "CardCrafter"]):
            if line.startswith("AI") or "项目" in line or "Player" in line or "CareerPilot" in line:
                current_project = {"name": line[:80], "bullets": []}
                projects.append(current_project)
        if current_project and len(line) > 12:
            current_project["bullets"].append(line[:220])
        if "一等奖" in line or "二等奖" in line or "三等奖" in line or "CET" in line:
            honors.append(line)
    education = [line for line in lines if "学院" in line or "本科" in line or "大学" in line]
    name = lines[0].replace("前端工程师", "").replace("AI Agent", "").strip()[:40] if lines else ""
    return ResumeParse(
        name=name,
        education=education[:4],
        skills=skills,
        projects=projects[:8],
        honors=honors[:8],
        evidence=lines[:12],
    )


def parse_jd(jd: str, fallback_title: str = "AI Agent 实习生") -> JDParse:
    skills = [skill for skill in SKILL_BANK if _contains(jd, skill)]
    required = skills[:10]
    bonus = [skill for skill in ["RAG", "MCP", "LangGraph", "Docker", "Python"] if _contains(jd, skill)]
    city = ""
    for candidate in ["北京", "石家庄", "上海", "深圳", "广州", "杭州", "远程", "河北"]:
        if candidate in jd:
            city = candidate
            break
    title = fallback_title
    for line in jd.splitlines():
        cleaned = line.strip("#- ：: ")
        if 4 <= len(cleaned) <= 80 and any(word in cleaned for word in ["实习", "Agent", "大模型", "前端", "AI"]):
            title = cleaned
            break
    responsibilities = [
        line.strip("- ")
        for line in jd.splitlines()
        if len(line.strip()) > 10 and any(word in line for word in ["负责", "参与", "开发", "实现", "优化"])
    ][:8]
    constraints = [
        line.strip("- ")
        for line in jd.splitlines()
        if any(word in line for word in ["每周", "到岗", "实习", "本科", "硕士", "经验"])
    ][:6]
    direction = "AI Agent" if "Agent" in jd or "智能体" in jd else "AI 应用开发"
    return JDParse(
        title=title,
        city=city,
        direction=direction,
        required_skills=required,
        bonus_skills=bonus,
        responsibilities=responsibilities,
        constraints=constraints,
    )


def score_match(resume: ResumeParse, jd: JDParse) -> MatchScore:
    resume_skills = {skill.lower() for skill in resume.skills}
    required = {skill.lower() for skill in jd.required_skills}
    bonus = {skill.lower() for skill in jd.bonus_skills}
    skill_overlap = len(resume_skills & required)
    skill_match = int(100 * skill_overlap / max(len(required), 1)) if required else 75
    project_blob = json.dumps(resume.projects, ensure_ascii=False)
    project_need = " ".join(jd.responsibilities + jd.required_skills + [jd.direction])
    project_match = int(SequenceMatcher(None, project_blob.lower(), project_need.lower()).ratio() * 100)
    if "Agent" in project_blob or "AI" in project_blob:
        project_match = max(project_match, 72)
    education_grade_match = 82
    city_availability_match = 80 if not jd.city or jd.city in ["北京", "石家庄", "河北", "远程"] else 55
    bonus_match = int(100 * len(resume_skills & bonus) / max(len(bonus), 1)) if bonus else 70
    breakdown = ScoreBreakdown(
        skill_match=min(skill_match, 100),
        project_match=min(project_match, 100),
        education_grade_match=education_grade_match,
        city_availability_match=city_availability_match,
        bonus_match=min(bonus_match, 100),
    )
    overall = int(
        breakdown.skill_match * 0.3
        + breakdown.project_match * 0.3
        + breakdown.education_grade_match * 0.15
        + breakdown.city_availability_match * 0.1
        + breakdown.bonus_match * 0.15
    )
    satisfied = [
        {"requirement": skill, "evidence": f"简历技能或项目中出现 {skill}"}
        for skill in jd.required_skills
        if skill.lower() in resume_skills or _contains(project_blob, skill)
    ]
    reasons = [
        f"技能匹配覆盖 {skill_overlap}/{max(len(required), 1)} 个核心关键词。",
        "已有 AI Web 应用项目，可支撑 AI Agent 实习岗位的应用开发要求。",
        "前端工程能力与岗位中的交互、工具台、工作流页面高度相关。",
    ]
    return MatchScore(overall=overall, breakdown=breakdown, reasons=reasons, satisfied=satisfied)


def analyze_gaps(resume: ResumeParse, jd: JDParse, score: MatchScore) -> GapAnalysis:
    resume_blob = " ".join(resume.skills).lower() + json.dumps(resume.projects, ensure_ascii=False).lower()
    gaps = []
    for skill in jd.required_skills + jd.bonus_skills:
        if skill.lower() not in resume_blob:
            gaps.append(
                {
                    "gap": skill,
                    "impact": "岗位关键词缺失，会降低 AI Agent 方向匹配度。",
                    "action": f"补一个包含 {skill} 的小功能或在现有项目中真实接入后再写入简历。",
                }
            )
    if score.breakdown.project_match < 80:
        gaps.append(
            {
                "gap": "真实 Agent 工具调用证据不足",
                "impact": "项目容易被面试官判断为普通 AI 应用。",
                "action": "实现简历解析、JD 解析、匹配评分、缺口分析、改写、话术生成六个工具并保留日志。",
            }
        )
    recommendations = [
        "优先把 GaLi CareerPilot 作为第一项目，突出多工具 Agent 工作流和 Pydantic 校验。",
        "准备 3 个真实岗位 JD 的演示数据，面试时现场跑完整链路。",
        "简历中使用保守表达，写已实现功能，未实现的 RAG/MCP 只放在学习计划或后续方向。",
    ]
    project_boosters = [
        "给 Agent 分析过程加阶段进度条和 JSON 证据面板。",
        "增加失败重试入口，用一次模型失败证明系统有工程边界处理。",
        "在后台展示 Prompt、模型配置和调用日志，证明不是一次性聊天接口。",
    ]
    return GapAnalysis(gaps=gaps[:8], recommendations=recommendations, project_boosters=project_boosters)


def rewrite_resume(resume_markdown: str, jd: JDParse, score: MatchScore, gaps: GapAnalysis) -> str:
    lines = [
        "# 定制版简历摘要",
        "",
        f"目标岗位：{jd.title}",
        f"匹配分：{score.overall}/100",
        "",
        "## 推荐改写方向",
        "- 将 AI 项目放在第一位，优先描述自然语言输入、结构化输出、SSE 流式展示和工具化工作流。",
        "- 强化 React / TypeScript / FastAPI / Pydantic / DeepSeek API 的完整链路，而不是只写页面实现。",
        "- 保留真实经历边界，不写未实际完成的 RAG、MCP、LangGraph 生产经验。",
        "",
        "## 可替换到简历的项目描述",
        "GaLi CareerPilot AI 求职投递 Agent 平台：基于 Next.js、TypeScript、FastAPI、SQLite、DeepSeek API、SSE 构建的 AI Agent 求职系统，支持岗位搜索、JD 解析、简历匹配评分、能力缺口分析、定制简历改写、投递话术生成和投递状态管理。通过多工具 Agent 工作流将简历解析、岗位理解、匹配评估和内容生成拆分为可追踪步骤，并使用 Pydantic 对模型结构化输出进行校验，提升 AI 结果稳定性与可解释性。",
        "",
        "## 原简历保留依据",
        resume_markdown[:4000],
    ]
    if gaps.gaps:
        lines.insert(8, f"- 当前最大缺口：{gaps.gaps[0]['gap']}，建议先补真实功能再写入简历。")
    return "\n".join(lines)


def write_outreach(jd: JDParse, score: MatchScore, resume: ResumeParse) -> OutreachPack:
    name = resume.name or "薛晓帆"
    short = (
        f"您好，我是{name}，本科在读，方向是前端工程与 AI Agent 应用开发。"
        f"我做过 React/TypeScript + FastAPI + DeepSeek API 的 AI 应用项目，和贵司 {jd.title} 岗位匹配度约 {score.overall}/100。"
        "想投递实习岗位，方便的话希望获得一次沟通机会。"
    )
    email = (
        f"您好，我是{name}。\n\n"
        f"我关注到贵司 {jd.title} 岗位，岗位方向与我的 AI Web 应用和 Agent 工具流实践较匹配。"
        "我熟悉 React、TypeScript、Next.js，并实践过 FastAPI、Pydantic、DeepSeek API、SSE 流式响应和结构化输出。"
        "近期正在完成 GaLi CareerPilot AI 求职投递 Agent，包含简历解析、JD 解析、匹配评分、缺口分析、简历改写和投递话术生成等工具。\n\n"
        "附件为我的简历，期待有机会参与实习。谢谢！"
    )
    follow = (
        "您好，想跟进一下我投递的实习岗位。我的项目重点是前端工程与 AI Agent 工作流结合，"
        "可以现场演示岗位 JD 分析、匹配评分和简历改写流程。如方便，期待进一步沟通。"
    )
    return OutreachPack(short_message=short, email_body=email, follow_up_message=follow)


async def run_agent_stream(
    session: Session,
    user: User,
    resume_id: int,
    job_id: int,
    force_fail: bool = False,
) -> AsyncGenerator[str, None]:
    from ..models import Job, Resume

    started = time.perf_counter()
    resume = session.get(Resume, resume_id)
    job = session.get(Job, job_id)
    if not resume or resume.user_id != user.id:
        yield _event("error", {"message": "简历不存在或无权访问", "retryable": False})
        return
    if not job or job.user_id != user.id:
        yield _event("error", {"message": "岗位不存在或无权访问", "retryable": False})
        return
    if force_fail:
        log = AgentLog(
            user_id=user.id,
            call_type="analyze",
            model_name=settings.openai_compatible_model,
            input_summary=f"resume={resume_id}, job={job_id}",
            duration_ms=int((time.perf_counter() - started) * 1000),
            success=False,
            error="演示用强制失败",
        )
        session.add(log)
        session.commit()
        yield _event("error", {"message": "AI 调用失败演示：请点击重试恢复。", "retryable": True})
        return

    try:
        yield _event("stage", {"key": "resume_parser", "label": "解析 Markdown 简历"})
        llm_resume = await call_openai_compatible_json(
            "你是简历解析工具，只输出 JSON，不编造简历外信息。",
            f"解析这份 Markdown 简历，字段包含 name, education, skills, projects, honors, evidence:\n{resume.markdown[:settings.max_resume_chars]}",
            "ResumeParse",
        )
        resume_parse = ResumeParse.model_validate(llm_resume) if llm_resume else parse_resume(resume.markdown)
        resume.parsed_json = resume_parse.model_dump()
        yield _event("tool_result", {"tool": "ResumeParserTool", "json": resume_parse.model_dump()})
        await asyncio.sleep(0.15)

        yield _event("stage", {"key": "jd_parser", "label": "解析岗位 JD"})
        llm_jd = await call_openai_compatible_json(
            "你是岗位 JD 解析工具，只输出 JSON，缺失字段用空字符串或空数组。",
            f"解析这份岗位 JD，字段包含 title, company, city, salary, direction, required_skills, bonus_skills, responsibilities, constraints, link:\n{job.jd[:settings.max_jd_chars]}",
            "JDParse",
        )
        jd_parse = JDParse.model_validate(llm_jd) if llm_jd else parse_jd(job.jd, job.title)
        job.parsed_json = jd_parse.model_dump()
        yield _event("tool_result", {"tool": "JDParserTool", "json": jd_parse.model_dump()})
        await asyncio.sleep(0.15)

        yield _event("stage", {"key": "match_scorer", "label": "计算五维匹配分"})
        match_score = score_match(resume_parse, jd_parse)
        yield _event("tool_result", {"tool": "MatchScorerTool", "json": match_score.model_dump()})
        await asyncio.sleep(0.15)

        yield _event("stage", {"key": "gap_analyzer", "label": "分析能力缺口"})
        gap_analysis = analyze_gaps(resume_parse, jd_parse, match_score)
        yield _event("tool_result", {"tool": "GapAnalyzerTool", "json": gap_analysis.model_dump()})
        await asyncio.sleep(0.15)

        yield _event("stage", {"key": "resume_rewrite", "label": "生成定制简历"})
        rewritten = rewrite_resume(resume.markdown, jd_parse, match_score, gap_analysis)
        if not rewritten.strip():
            raise ValidationError("rewritten_resume is empty")
        yield _event("tool_result", {"tool": "ResumeRewriteTool", "json": {"markdown": rewritten}})
        await asyncio.sleep(0.15)

        yield _event("stage", {"key": "outreach_writer", "label": "生成投递话术"})
        outreach = write_outreach(jd_parse, match_score, resume_parse)
        yield _event("tool_result", {"tool": "OutreachWriterTool", "json": outreach.model_dump()})

        agent_result = AgentResult(
            resume_parse=resume_parse,
            jd_parse=jd_parse,
            match_score=match_score,
            gap_analysis=gap_analysis,
            rewritten_resume=rewritten,
            outreach=outreach,
        )
        report = MatchReport(
            user_id=user.id,
            resume_id=resume.id or resume_id,
            job_id=job.id or job_id,
            score=match_score.overall,
            score_breakdown=match_score.breakdown.model_dump(),
            satisfied=match_score.satisfied,
            gaps=gap_analysis.gaps,
            recommendations=gap_analysis.recommendations,
            rewritten_resume=rewritten,
            outreach=outreach.model_dump(),
            raw_output=agent_result.model_dump(),
        )
        user.call_count += 1
        duration_ms = int((time.perf_counter() - started) * 1000)
        log = AgentLog(
            user_id=user.id,
            call_type="analyze",
            model_name=settings.openai_compatible_model,
            input_summary=f"{resume.title} -> {job.title}",
            output_summary=f"score={match_score.overall}",
            duration_ms=duration_ms,
            success=True,
            token_estimate=(len(resume.markdown) + len(job.jd) + len(rewritten)) // 4,
        )
        session.add(report)
        session.add(log)
        session.add(resume)
        session.add(job)
        session.add(user)
        session.commit()
        session.refresh(report)
        yield _event("complete", {"report_id": report.id, "result": agent_result.model_dump()})
    except Exception as exc:
        duration_ms = int((time.perf_counter() - started) * 1000)
        log = AgentLog(
            user_id=user.id,
            call_type="analyze",
            model_name=settings.openai_compatible_model,
            input_summary=now_iso_summary(f"resume={resume_id}, job={job_id}"),
            duration_ms=duration_ms,
            success=False,
            error=str(exc),
        )
        session.add(log)
        session.commit()
        yield _event("error", {"message": "AI 分析失败，请稍后重试", "detail": str(exc), "retryable": True})


def _event(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
