# AI Clash

Ask one question. Three AI models answer at the same time, and a fourth scores them without knowing who wrote what.

**[Try it live](https://ai-clash-4jdj.onrender.com)** (it runs on a free server, so the first visit can take up to a minute to wake up)

![A finished round in Arcade mode: Aya wins with 9.0 out of 10](docs/verdict.webp)

## Features

- **Side-by-side answers.** Aya, Qwen and Cohere's Command A get the same prompt and stream their answers live.
- **A blind judge.** The judge sees "Answer A", "Answer B" and "Answer C" in a shuffled order, never the model names. It scores each one out of 10 and explains why.
- **A 3D stage.** Each model is a machine with its own face that reacts as the round plays out. Switch between a bright Studio and a neon Arcade.
- **Stand-ins.** If a model fails or doesn't start writing within 12 seconds, another model takes its place and the page shows its real name.
- **Round limits.** Rounds are capped per visitor and in total, so a public demo stays inside the free API quotas.

| Studio | A round in progress |
| --- | --- |
| ![Studio mode](docs/studio.webp) | ![Three models answering in Arcade mode](docs/round.webp) |

## How a round works

```mermaid
flowchart LR
    Q[Your question] --> A[Aya]
    Q --> B[Qwen]
    Q --> C[Command A]
    A --> J[Blind judge]
    B --> J
    C --> J
    J --> S[Scores and reasons]
```

The round is a [LangGraph](https://langchain-ai.github.io/langgraphjs/) graph: the three models run in parallel, and the judge waits for all of them. The server streams every event to the page as one JSON object per line, and stops the round if the visitor leaves.

| Role | Model | Provider |
| --- | --- | --- |
| Aya | `c4ai-aya-expanse-32b` | Cohere |
| Qwen | `qwen/qwen3.8-27b` | Groq |
| Cohere | `command-a-03-2025` | Cohere |
| Judge | `openai/gpt-oss-120b` | Groq |

## Built with

- **Frontend:** React, Three.js with React Three Fiber, GSAP, Zustand, Tailwind CSS, Vite
- **Backend:** Node.js, Express, TypeScript, LangGraph, Zod

## Run it locally

You need Node.js 22.12 or newer and free API keys from [Groq](https://console.groq.com/keys), [Cohere](https://dashboard.cohere.com/api-keys) and [OpenRouter](https://openrouter.ai/keys).

```bash
git clone https://github.com/MVP-Celestial/Ai-Clash.git
cd Ai-Clash
npm ci --prefix Backend
npm ci --prefix Frontend
```

Copy `Backend/.env.example` to `Backend/.env` and add your keys:

| Variable | Used for |
| --- | --- |
| `GROQ_API_KEY` | Qwen and the judge |
| `COHERE_API_KEY` | Aya and Command A |
| `OPENROUTER_API_KEY` | The stand-in models |

Then start each half in its own terminal:

```bash
npm run dev --prefix Backend
```

```bash
npm run dev --prefix Frontend
```

Open http://localhost:5173.

## Deploy

[`render.yaml`](render.yaml) sets up the whole site as one free [Render](https://render.com) service. In Render, choose **New > Blueprint**, pick this repository and enter the three API keys. The round limits can be changed with the variables listed in [`Backend/.env.example`](Backend/.env.example).

## Credits

The desk gear and PC case are adapted from models by Yolala3D, licensed under CC BY 4.0. Links and changes are in [`CREDITS.md`](Frontend/public/models/CREDITS.md).

Made by [Dhairya Patel](https://github.com/MVP-Celestial).
