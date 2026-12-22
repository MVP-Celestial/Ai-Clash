import { ChatCohere } from "@langchain/cohere"
import { ChatGroq } from "@langchain/groq"
import { ChatOpenRouter } from "@langchain/openrouter"
import type { BaseChatModel } from "@langchain/core/language_models/chat_models"
import config from "../config/config.js"

// the model each provider runs, also sent to the frontend so it shows the real name
export const MODEL_NAMES = {
    aya: "c4ai-aya-expanse-32b",
    qwen: "qwen/qwen3.8-27b",
    cohere: "command-a-03-2025",
    judge: "openai/gpt-oss-120b",
} as const

// a safety stop well above the length the brief asks for
const MAX_TOKENS = 1500

type Model = { name: string, make: () => BaseChatModel }

// Free open-weight models. Qwen and Aya are contestants; the others stand in when a contestant's own model fails.
// Groq is fast with a generous free tier; OpenRouter's ":free" models are often rate-limited,
// so they come last and do not retry.
const groq = (name: string, extra: object = {}): Model => ({
    name,
    make: () => new ChatGroq({ model: name, apiKey: config.GROQ_API_KEY, maxRetries: 1, maxTokens: MAX_TOKENS, ...extra }),
})
const openRouter = (name: string): Model => ({
    name: name.replace(/:free$/, ""),
    make: () => new ChatOpenRouter({ model: name, apiKey: config.OPENROUTER_API_KEY, maxRetries: 0, maxTokens: MAX_TOKENS }) as unknown as BaseChatModel,
})
const QWEN = groq(MODEL_NAMES.qwen, { reasoningEffort: "none" })
const GEMMA = openRouter("google/gemma-4-31b-it:free")
const GEMMA_SMALL = openRouter("google/gemma-4-26b-a4b-it:free")
const NEMOTRON = openRouter("nvidia/nemotron-3.5-super-vl:free")
// Aya Expanse has open weights; Cohere serves it on the same key as Command A
const AYA: Model = { name: MODEL_NAMES.aya, make: () => new ChatCohere({ model: MODEL_NAMES.aya, apiKey: config.COHERE_API_KEY, maxRetries: 1 }) }

// Each contestant tries its models in order, and none falls back to another contestant's model. The first is its own; the rest stand in when
// it fails before writing anything. Models are created on first use, so a missing key only
// takes down that one model. Cohere does not retry: a stand-in answers sooner.
export const contestants: Record<"aya" | "qwen" | "cohere", Model[]> = {
    aya: [AYA, NEMOTRON, GEMMA],
    qwen: [QWEN, NEMOTRON, GEMMA_SMALL],
    cohere: [
        { name: MODEL_NAMES.cohere, make: () => new ChatCohere({ model: MODEL_NAMES.cohere, apiKey: config.COHERE_API_KEY, maxRetries: 0 }) },
        GEMMA_SMALL, NEMOTRON,
    ],
}

// The judge never competes. Its backup is the smaller model of the same family, which has a
// free limit of its own. No contestant falls back to that family, so it never scores its own kind.
const judge = (model: string, maxRetries: number) => () => new ChatGroq({
    model,
    apiKey: config.GROQ_API_KEY,
    temperature: 0,
    maxRetries,
})
export const judgeModels = [judge(MODEL_NAMES.judge, 0), judge("openai/gpt-oss-20b", 2)]

export type ContestantId = keyof typeof contestants
export const CONTESTANT_IDS = Object.keys(contestants) as ContestantId[]
