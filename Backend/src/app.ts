import path from "node:path"
import express, { type ErrorRequestHandler } from "express"
import z from "zod"
import { streamGraph } from "./ai/graph.ai.js"
import { MODEL_NAMES } from "./ai/model.ai.js"
import { limitRounds } from "./limits.js"

const app = express()

app.disable("x-powered-by")
// how many proxies the host puts in front, so req.ip is the visitor and not the proxy
app.set("trust proxy", Number(process.env.TRUST_PROXY) || 0)

app.use(express.json({ limit: "32kb" }))

const clashBody = z.object({ question: z.string().trim().min(1).max(4000) })

// Streams one JSON object per line while the round is running
app.post('/api/clash', (req, res, next) => {
    const body = clashBody.safeParse(req.body)
    if (!body.success) {
        res.status(400).json({ error: "Send a question between 1 and 4,000 characters." })
        return
    }
    res.locals.question = body.data.question
    next()
}, limitRounds, async (_req, res) => {
    const question: string = res.locals.question

    // stop paying for tokens when the visitor leaves or cancels
    const abort = new AbortController()
    res.on("close", () => abort.abort())

    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    const send = (event: object) => { res.write(JSON.stringify(event) + "\n") }

    send({ type: "start", models: MODEL_NAMES })
    try {
        for await (const event of streamGraph(question, abort.signal)) send(event)
        send({ type: "end" })
    } catch (error) {
        if (abort.signal.aborted) return
        console.error("round failed:", (error as Error)?.message)
        send({ type: "error", message: "The judge could not score this round. The answers are still here to read." })
    }
    res.end()
})

// The built frontend, served from the same address so the page can reach /api.
// npm runs this from the Backend folder. In development Vite serves the page instead.
app.use(express.static(path.resolve("../Frontend/dist"), {
    setHeaders: (res, file) => {
        // files in assets/ have a hash in their name, so they never change
        const forever = path.basename(path.dirname(file)) === "assets"
        res.setHeader("Cache-Control", forever ? "public, max-age=31536000, immutable" : "no-cache")
    },
}))

// bad requests get a short answer instead of Express's page with file paths in it
const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error)
    const status = error?.status >= 400 && error?.status < 500 ? error.status : 500
    if (status === 500) console.error("request failed:", error?.message)
    res.status(status).json({ error: status === 500 ? "Something went wrong on the server." : "That request could not be read." })
}
app.use(onError)

export default app
