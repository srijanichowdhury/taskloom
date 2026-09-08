# Taskloom — AI Agent Task Runner Platform

> A production-grade AI agent platform where you describe a goal in plain English, and an autonomous AI agent plans, uses real tools, and shows you a live trace of its reasoning — step by step.

---

## What It Does

- **Describe any goal** — write it in plain English
- **Agent plans & acts** — ReAct loop: Thought → Action → Observation → Reflection
- **Real tools**: Web search (Serper/Tavily), sandboxed code execution (Docker), HTTP calls
- **Live streaming** — every step appears in real-time via Socket.IO
- **Dual LLM support** — OpenAI + Gemini with automatic failover on rate limits
- **Cost tracking** — token usage and USD cost per step and per run
- **Run history dashboard** — all your runs, searchable and paginated

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 14 App Router + TypeScript + Tailwind CSS |
| Backend | Node.js + Express + Socket.IO |
| Agent | Custom ReAct state machine (TypeScript) |
| Code Sandbox | Docker container (isolated, resource-limited) |
| Database | PostgreSQL (pg connection pool) / Supabase |
| LLM | OpenAI GPT-4o / Google Gemini (auto-failover) |
| Search | Serper.dev / Tavily |
| Deployment | Vercel (frontend) + Railway / Docker (backend) |

---

## Architecture

```
Browser → Next.js UI
            ├─ HTTP POST /api/runs → Express → Agent Loop (background)
            └─ WebSocket subscribe_run → Socket.IO → live step events
                                                         ↑
                                          Agent → DB (PostgreSQL) + Socket.IO emit
                                             │
                                        ┌────┴─────┐
                                      LLM       Tools
                                   (OpenAI/    (Docker,
                                    Gemini)   Search, HTTP)
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- Docker (for PostgreSQL & code execution sandbox)
- API keys (see below)

### 1. Clone and Install

```bash
git clone https://github.com/srijanichowdhury/taskloom.git
cd taskloom
npm install
```

### 2. Set Up Database

Run local PostgreSQL using Docker Compose or use any PostgreSQL instance (Neon, AWS RDS, Supabase):
```bash
docker compose -f docker/docker-compose.yml up -d postgres
```
Or execute `supabase/schema.sql` directly on your PostgreSQL database.

### 3. Configure Environment

```bash
# Agent server
cp apps/agent/.env.example apps/agent/.env
# Edit apps/agent/.env and fill in required keys

# Frontend
cp apps/web/.env.local.example apps/web/.env.local
# Edit apps/web/.env.local
```

### 4. Build the Sandbox Docker Image

```bash
docker build -t taskloom-sandbox ./docker/sandbox
```

### 5. Start Development Servers

**Terminal 1 — Agent Server:**
```bash
cd apps/agent
npm install
npm run dev
# → Running on http://localhost:3001
```

**Terminal 2 — Frontend:**
```bash
cd apps/web
npm run dev
# → Running on http://localhost:3000
```

Open http://localhost:3000 and submit your first goal! 🚀

---

## Project Structure

```
taskloom/
├── apps/
│   ├── web/                 # Next.js 14 frontend
│   │   ├── app/             # App Router pages
│   │   ├── components/      # React components
│   │   └── lib/             # API client + Socket.IO hook
│   └── agent/               # Node.js agent server
│       └── src/
│           ├── agent/       # ReAct state machine loop + planner
│           ├── llm/         # OpenAI + Gemini + auto-failover router
│           ├── tools/       # Code exec, web search, HTTP call
│           ├── db/          # Supabase client + typed queries
│           ├── socket/      # Socket.IO server (real-time streaming)
│           └── server.ts    # Express entrypoint
├── packages/
│   └── shared/              # Shared TypeScript types
├── docker/
│   ├── sandbox/             # Sandboxed code executor image
│   └── docker-compose.yml
└── supabase/
    └── schema.sql           # Full PostgreSQL schema
```

---

## Key Files to Read

| File | What it does |
|------|-------------|
| [agent/src/agent/loop.ts](apps/agent/src/agent/loop.ts) | Core ReAct state machine — the heart of the platform |
| [agent/src/agent/planner.ts](apps/agent/src/agent/planner.ts) | ReAct prompting + JSON response parsing |
| [agent/src/agent/llm/router.ts](apps/agent/src/llm/router.ts) | Auto-failover LLM router |
| [agent/src/tools/code_exec.ts](apps/agent/src/tools/code_exec.ts) | Docker sandbox executor |
| [supabase/schema.sql](supabase/schema.sql) | Full DB schema |

---

## Deployment

### Frontend (Vercel)
1. Push your code to GitHub.
2. Import your repository into [Vercel](https://vercel.com).
3. Set environment variable: `NEXT_PUBLIC_AGENT_URL` (pointing to your backend URL).

### Backend (Railway / Docker Container)
1. Deploy `apps/agent` to a container host like Railway, Render, or AWS.
2. Set environment variables specified in `apps/agent/.env.example`.
3. Build the sandbox Docker image from `docker/sandbox/Dockerfile`.

---

## Environment Variables

### Agent Server (`apps/agent/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL / Supabase connection URL |
| `OPENAI_API_KEY` | ✅* | OpenAI API key |
| `GOOGLE_GEMINI_API_KEY` | ✅* | Google AI Studio API key |
| `SERPER_API_KEY` | Recommended | Serper.dev for web search |
| `TAVILY_API_KEY` | Optional | Tavily as search fallback |
| `FRONTEND_URL` | ✅ | Frontend URL for CORS |

*At least one LLM provider is required.

---

## License

MIT
