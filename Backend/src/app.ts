import express from "express"
import z from "zod"
import runGraph, { streamGraph } from "./ai/graph.ai.js"
import { MODEL_NAMES } from "./ai/model.ai.js"

const app = express()

app.use(express.json({ limit: "32kb" }))

app.get('/', async (req, res)=> {

    const result = await runGraph("write a program to calculate a factorial of a number")

    res.json(result);
    console.log(result)

})

const clashBody = z.object({ question: z.string().trim().min(1).max(4000) })

// Streams one JSON object per line while the round is running
app.post('/api/clash', async (req, res) => {
    const body = clashBody.safeParse(req.body)
    if (!body.success) {
        res.status(400).json({ error: "Send a question between 1 and 4,000 characters." })
        return
    }

    // stop paying for tokens when the visitor leaves or cancels
    const abort = new AbortController()
    res.on("close", () => abort.abort())

    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    const send = (event: object) => { res.write(JSON.stringify(event) + "\n") }

    send({ type: "start", models: MODEL_NAMES })
    try {
        for await (const event of streamGraph(body.data.question, abort.signal)) send(event)
        send({ type: "end" })
    } catch (error) {
        if (abort.signal.aborted) return
        console.error("round failed:", (error as Error)?.message)
        send({ type: "error", message: "The judge could not score this round. The answers are still here to read." })
    }
    res.end()
})

export default app
