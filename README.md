# Kuchikomi AI

> Japanese review analysis AI system — sentiment analysis, Q&A with RAG, and reply suggestion powered by LLM.

## Overview

Kuchikomi AI is a full-stack AI system that analyzes Japanese restaurant reviews. It provides:

- **Sentiment Analysis** — Classify reviews as positive / negative / neutral / mixed with ratings
- **Q&A with RAG** — Answer questions about a store using review data as context
- **Reply Suggestions** — Generate store-side reply drafts based on sentiment
- **Statistics Dashboard** — Sentiment distribution, average ratings, and keyword extraction
- **Batch Ingestion** — Bulk import and analyze reviews via API

## Live Demo

**https://d2hzviw6lid15v.cloudfront.net**

## Tech Stack

| Layer | Technology |
|---|---|
| Language | TypeScript (strict) |
| Runtime | Node.js 22 |
| API Framework | Hono |
| AI SDK | Vercel AI SDK + OpenRouter |
| LLM | OWL Alpha / Nemotron / Laguna (via OpenRouter free tier) |
| Database | PostgreSQL 16 + pgVector |
| Frontend | Vue 3 + Vite + Tailwind CSS |
| Infrastructure | AWS ECS Fargel + RDS + ALB + CloudFront + ECR |
| IaC | Terraform |
| CI/CD | GitHub Actions + Promptfoo eval |
| Testing | Vitest (22 tests) |

## Architecture

```
Client → CloudFront (HTTPS) → ALB → ECS Fargate (Docker)
                                      ↓
                              PostgreSQL + pgVector (RDS)
                                      ↓
                              OpenRouter API (LLM)
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/analyze` | Analyze a single review |
| `POST` | `/api/qa` | Q&A with RAG |
| `GET` | `/api/reviews` | List reviews (filter by shopId) |
| `POST` | `/api/ingest` | Batch import reviews |

### Example: Sentiment Analysis

```bash
curl -X POST https://d2hzviw6lid15v.cloudfront.net/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"reviewText":"ラーメンが美味しかった！また来ます。","shopId":"store-001"}'
```

### Example: Q&A

```bash
curl -X POST https://d2hzviw6lid15v.cloudfront.net/api/qa \
  -H "Content-Type: application/json" \
  -d '{"question":"この店のラーメンは美味しいですか？","shopId":"store-001","topK":3}'
```

## Quick Start

### Prerequisites

- Node.js 22+
- Docker Desktop
- OpenRouter API key (free at https://openrouter.ai/keys)

### Local Development

```bash
# Clone
git clone https://github.com/your-username/kuchikomi-ai.git
cd kuchikomi-ai

# Environment
cp .env.example .env
# Edit .env with your OPENROUTER_API_KEY

# Install dependencies
npm install

# Start PostgreSQL + pgVector
docker compose up -d db

# Run development server
npm run dev
```

### Docker

```bash
docker compose up -d
```

### Run Tests

```bash
npm test
```

## Project Structure

```
src/
├── index.ts                    # App entry + DB init + seed
├── mastra/
│   ├── index.ts                # PostgreSQL pool + pgVector setup
│   ├── agents/
│   │   ├── analysis-agent.ts   # Sentiment analysis agent
│   │   └── kuchikomi-qa-agent.ts  # Q&A agent with RAG
│   ├── workflows/
│   │   └── kuchikomi-analysis-workflow.ts  # 5-step analysis pipeline
│   ├── tools/
│   │   └── vector-query.ts     # pgVector similarity search
│   └── evals/
│       └── kuchikomi-scorer.ts # LLM output evaluation
├── routes/
│   ├── api.ts                  # REST API routes
│   └── legacy-api.ts           # Rails-compatible API
├── services/
│   ├── llm-router.ts           # Multi-model routing with fallback
│   ├── ingest.ts               # Batch data ingestion
│   └── langfuse.ts             # Observability tracing
├── data/
│   └── seed-reviews.ts         # Sample review data
├── experiments/
│   ├── compare-llms.ts         # Multi-model comparison
│   └── ab-test-prompts.ts       # Prompt A/B testing
└── seed.ts                     # Database seeder

frontend/                       # Vue 3 frontend
terraform/                      # AWS infrastructure
tests/                          # Vitest test suites
```

## Design Decisions

- **Agent/Workflow Pattern** — Inspired by Mastra, built from scratch in TypeScript for full control
- **pgVector over dedicated vector DB** — PostgreSQL + pgVector avoids extra infrastructure
- **OpenRouter free tier** — Zero-cost multi-model access (OWL Alpha, Nemotron, Laguna)
- **SQL LIKE search for RAG** — More reliable than embedding similarity for Japanese short text
- **Terraform IaC** — Reproducible AWS infrastructure

## License

MIT
