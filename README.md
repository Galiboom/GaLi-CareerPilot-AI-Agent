# GaLi CareerPilot AI 求职投递 Agent

一个作品级 AI 求职投递 Agent 平台，支持岗位搜索、JD 解析、简历匹配评分、能力缺口分析、定制简历改写、投递话术生成、投递看板和运营后台。

## 技术栈

- Frontend: Next.js, TypeScript, Tailwind CSS
- Backend: FastAPI, Pydantic, SQLModel, SQLite
- Agent: 六工具工作流, 结构化 JSON, Pydantic 校验, SSE 分阶段输出
- AI Model: DeepSeek / OpenAI Compatible API, 当前版本提供本地可演示 fallback

## 快速启动

```powershell
cd C:\Users\薛\Desktop\GaLi-CareerPilot-AI-Agent

cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

另开一个终端：

```powershell
cd C:\Users\薛\Desktop\GaLi-CareerPilot-AI-Agent\frontend
npm install
npm run dev
```

访问：

- 用户端：http://localhost:3000
- 投递看板：http://localhost:3000/applications
- 管理后台：http://localhost:3000/admin
- 后端文档：http://127.0.0.1:8000/docs

演示账号：

- admin@gali.dev
- gali123456

## 当前验收覆盖

- 注册、登录、退出
- Markdown 简历创建、编辑、删除
- 粘贴 JD、导入 CSV/XLSX、保存岗位链接、关键词搜索
- 六工具 Agent 工作流：ResumeParserTool, JDParserTool, MatchScorerTool, GapAnalyzerTool, ResumeRewriteTool, OutreachWriterTool
- SSE 阶段输出、结构化 JSON 面板、失败演示和重试入口
- 匹配评分、满足项、能力缺口、简历改写、三类投递话术
- 投递看板拖拽或点击切换状态
- 管理后台：用户、岗位、Prompt、模型、日志、统计
- SQLite 落库和刷新保留

## 简历写法

GaLi CareerPilot AI 求职投递 Agent 平台：基于 Next.js、TypeScript、FastAPI、SQLite、DeepSeek API、SSE 构建的 AI Agent 求职系统，支持岗位搜索、JD 解析、简历匹配评分、能力缺口分析、定制简历改写、投递话术生成和投递状态管理。通过多工具 Agent 工作流将简历解析、岗位理解、匹配评估和内容生成拆分为可追踪步骤，并使用 Pydantic 对模型结构化输出进行校验，提升 AI 结果稳定性与可解释性。
