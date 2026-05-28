from sqlmodel import Session, select

from .config import get_settings
from .models import Job, ModelConfig, PromptTemplate, Resume, User, UserRole
from .security import hash_password
from .utils import make_job_fingerprint


DEMO_RESUME = """# 薛晓帆 前端工程师 / AI 应用开发 / AI Agent 方向

岭南师范学院 | 信息与计算科学 | 本科 | 2023.09 - 2027.06

## 介绍
具备 React、Next.js、TypeScript、Tailwind CSS 等现代前端开发经验，持续实践 AI Web 应用与 AI Agent 方向项目，具备 DeepSeek / OpenAI Compatible API 接入、Prompt 约束、结构化输出、SSE 流式响应与前后端数据契约设计经验。

## 项目经历
### AI-CardCrafter 智能营销卡片生成器
- 基于 FastAPI 封装 OpenAI Compatible API，接入 DeepSeek API，并使用 Pydantic 定义前后端统一的数据契约。
- 实现 SSE 流式通信与前端渐进式渲染。
- 使用 Zustand 管理卡片数据、模板状态、生成状态和导出状态。

## 技能特长
- React、Next.js、TypeScript、Vite、Tailwind CSS、FastAPI、Pydantic、SQLite、SSE、DeepSeek API、Vercel、Git
"""


DEMO_JOBS = [
    {
        "title": "美图 AI Agent 研发实习生",
        "company": "美图",
        "city": "北京",
        "direction": "AI Agent",
        "salary": "150-300/天",
        "jd": "参与 AI Agent 研发，要求 Python/JavaScript/TypeScript，熟悉 Tool Calling、RAG、Prompt Engineering、Agent 框架，有前端产品化经验加分。",
        "link": "https://cn.linkedin.com/jobs/view/ai-agent",
    },
    {
        "title": "科大讯飞大模型应用开发实习生",
        "company": "科大讯飞",
        "city": "石家庄",
        "direction": "AI 应用开发",
        "salary": "100-150/天",
        "jd": "参与大模型应用和智能体相关工作，支持客户场景落地，要求理解 API 接入、Prompt 调优、Python，具备文档和沟通能力。",
        "link": "https://www.zhaopin.com/",
    },
    {
        "title": "可达智灵 AI Agent 前端研发工程师（实习）",
        "company": "可达智灵",
        "city": "北京",
        "direction": "AI Agent 前端",
        "salary": "面议",
        "jd": "负责企业级 AI Agent 产品前端开发，要求 React、TypeScript、状态管理、SSE/WebSocket、复杂工作台 UI，有 AI 应用经验优先。",
        "link": "https://www.aicoda.tech/career.html",
    },
    {
        "title": "微博 Agent 架构工程师实习生",
        "company": "微博",
        "city": "北京",
        "direction": "Agent 架构",
        "salary": "300-400/天",
        "jd": "参与搜索场景 Multi-Agent 架构，要求 Python、LangGraph/AutoGen/CrewAI、RAG、Prompt 优化和评测经验。",
        "link": "https://www.shixiseng.com/",
    },
    {
        "title": "华曼研究院 AI Agent 全栈开发实习生",
        "company": "华曼研究院",
        "city": "北京",
        "direction": "AI Agent 全栈",
        "salary": "面议",
        "jd": "参与 AI Agent MVP 开发，要求 React/Vue、Node/Python、AI API 接入、Prompt 设计，能够快速完成原型和交付。",
        "link": "https://www.deizao.net/",
    },
]


PROMPTS = {
    "resume_parser": "从 Markdown 简历中提取教育、技能、项目、荣誉和证据，输出结构化 JSON。",
    "jd_parser": "从岗位 JD 中提取职位、公司、城市、薪资、核心技能、加分项、职责和限制条件。",
    "match_scorer": "基于简历和 JD 计算五维匹配分，并解释评分原因。",
    "gap_analyzer": "指出能力缺口，给出可执行补强建议，不泛泛而谈。",
    "resume_rewriter": "只基于真实简历经历进行保守改写，不虚构项目、奖项和工作经历。",
    "outreach_writer": "生成短消息、邮件正文和 HR 跟进话术。",
}


def seed(session: Session) -> None:
    settings = get_settings()
    admin = session.exec(select(User).where(User.email == "admin@gali.dev")).first()
    if not admin:
        admin = User(
            email="admin@gali.dev",
            name="GaLi Admin",
            hashed_password=hash_password("gali123456"),
            role=UserRole.admin,
        )
        session.add(admin)
        session.commit()
        session.refresh(admin)
    if not session.exec(select(Resume).where(Resume.user_id == admin.id)).first():
        session.add(Resume(user_id=admin.id or 1, title="薛晓帆 AI Agent 方向简历", markdown=DEMO_RESUME))
    for job_data in DEMO_JOBS:
        fingerprint = make_job_fingerprint(job_data["title"], job_data["company"], job_data["city"], job_data["jd"], job_data["link"])
        if not session.exec(select(Job).where(Job.user_id == admin.id, Job.fingerprint == fingerprint)).first():
            session.add(Job(user_id=admin.id or 1, fingerprint=fingerprint, source="seed", **job_data))
    for key, content in PROMPTS.items():
        if not session.exec(select(PromptTemplate).where(PromptTemplate.key == key)).first():
            session.add(PromptTemplate(key=key, title=key.replace("_", " ").title(), content=content))
    if not session.exec(select(ModelConfig).where(ModelConfig.name == "default")).first():
        session.add(
            ModelConfig(
                name="default",
                base_url=settings.openai_compatible_base_url,
                model=settings.openai_compatible_model,
                api_key_mask="env:OPENAI_COMPATIBLE_API_KEY",
            )
        )
    session.commit()
