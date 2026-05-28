import re
from urllib.parse import quote_plus

import httpx

from ..schemas import JobIn, JobSearchIn


async def search_public_jobs(payload: JobSearchIn) -> list[JobIn]:
    query = f"{payload.city} {payload.keyword} 实习 招聘 AI Agent"
    url = f"https://www.bing.com/search?q={quote_plus(query)}"
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=True, headers={"User-Agent": "GaLiCareerPilot/1.0"}) as client:
            response = await client.get(url)
            response.raise_for_status()
        return _parse_bing_results(response.text, payload)
    except Exception:
        return []


def _parse_bing_results(html: str, payload: JobSearchIn) -> list[JobIn]:
    results: list[JobIn] = []
    blocks = re.findall(r"<li class=\"b_algo\".*?</li>", html, flags=re.S)
    for block in blocks[:8]:
        title_match = re.search(r"<h2.*?<a href=\"([^\"]+)\".*?>(.*?)</a>", block, flags=re.S)
        snippet_match = re.search(r"<p>(.*?)</p>", block, flags=re.S)
        if not title_match:
            continue
        link = title_match.group(1)
        title = _strip_tags(title_match.group(2))
        snippet = _strip_tags(snippet_match.group(1)) if snippet_match else title
        if not any(word.lower() in (title + snippet).lower() for word in [payload.keyword, "agent", "大模型", "智能体", "ai"]):
            continue
        results.append(
            JobIn(
                title=title[:150] or f"{payload.keyword} 实习岗位",
                company="公开搜索结果",
                city=payload.city,
                direction=payload.keyword,
                salary="",
                jd=f"{title}\n{snippet}",
                source="public_search",
                link=link,
            )
        )
    return results


def fallback_jobs(payload: JobSearchIn) -> list[JobIn]:
    city = payload.city or "北京"
    keyword = payload.keyword
    return [
        JobIn(
            title=f"{keyword} 实习生",
            company="美图 / Demo Source",
            city=city,
            direction="AI Agent",
            salary="150-300/天",
            jd=f"{city} {keyword} 实习岗位，参与 AI Agent 工具调用、Prompt 设计、SSE 流式交互、React/TypeScript 前端工作台开发。",
            source="search_fallback",
            link="https://github.com/Galiboom/GaLi-CareerPilot-AI-Agent",
        ),
        JobIn(
            title="大模型应用开发实习生",
            company="科大讯飞 / Demo Source",
            city="石家庄",
            direction="AI 应用开发",
            salary="100-150/天",
            jd="参与大模型应用与智能体相关工作，要求理解 Python、API 接入、Prompt 调优、文档整理和客户场景落地。",
            source="search_fallback",
            link="https://www.iflytek.com/",
        ),
    ]


def _strip_tags(value: str) -> str:
    text = re.sub(r"<.*?>", "", value)
    text = re.sub(r"\s+", " ", text)
    return text.strip()
