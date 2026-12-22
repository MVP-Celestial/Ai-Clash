import { ChatMistralAI } from "@langchain/mistralai"
import { ChatCohere } from "@langchain/cohere"
import { ChatGroq } from "@langchain/groq"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"
import config from "../config/config.js"

// the model each provider runs, also sent to the frontend so it shows the real name
export const MODEL_NAMES = {
    gemini: "gemini-flash-latest",
    mistral: "mistral-small-latest",
    cohere: "command-a-03-2025",
    judge: "openai/gpt-oss-20b",
} as const

// Models are created on first use: some constructors throw when their API key is
// missing, and one missing key should only take down that contestant.

const geminiModel = () => new ChatGoogleGenerativeAI({
    model: MODEL_NAMES.gemini,
    apiKey: config.GOOGLE_API_KEY,
    maxRetries: 1,
})

const mistralModel = () => new ChatMistralAI({
    model: MODEL_NAMES.mistral,
    apiKey: config.MISTRAL_API_KEY,
    maxRetries: 1,
})

const cohereModel = () => new ChatCohere({
    model: MODEL_NAMES.cohere,
    apiKey: config.COHERE_API_KEY,
    maxRetries: 1,
})

// the judge never competes, and it is one fixed model so scores stay comparable
export const judgeModel = () => new ChatGroq({
    model: MODEL_NAMES.judge,
    apiKey: config.GROQ_API_KEY,
    temperature: 0,
    maxRetries: 2,
})

export const contestants = {
    gemini: geminiModel,
    mistral: mistralModel,
    cohere: cohereModel,
}

export type ContestantId = keyof typeof contestants
export const CONTESTANT_IDS = Object.keys(contestants) as ContestantId[]
