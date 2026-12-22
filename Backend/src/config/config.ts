import dotenv from 'dotenv'

dotenv.config({ override: true })

// A key is one word: anything after it on the line (a note, a label) is not part of it
const key = (value: string | undefined) => (value ?? '').trim().split(/\s+/)[0] ?? ''

const config = {
    COHERE_API_KEY: key(process.env.COHERE_API_KEY),
    GROQ_API_KEY: key(process.env.GROQ_API_KEY),
    OPENROUTER_API_KEY: key(process.env.OPENROUTER_API_KEY),
}

export default config
