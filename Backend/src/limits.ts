import type { Request, Response, NextFunction } from "express"

// Every round spends the owner's API quota, so rounds are counted per visitor and in total.
// The counts live in memory: they reset when the server restarts, and each server
// instance keeps its own, so run a single instance.
const number = (name: string, fallback: number) => {
    const value = Number(process.env[name])
    return Number.isFinite(value) && value > 0 ? value : fallback
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

// Free tiers behind the defaults: Groq allows 100 requests a day and 8,000 tokens a minute per model
const limits = () => ({
    visitor: [
        { window: MINUTE, max: number("VISITOR_ROUNDS_PER_MINUTE", 3), message: "That was quick. Wait a minute, then ask again." },
        { window: DAY, max: number("VISITOR_ROUNDS_PER_DAY", 20), message: "You have used today's rounds. Come back tomorrow, or play the sample round." },
    ],
    everyone: [
        { window: MINUTE, max: number("TOTAL_ROUNDS_PER_MINUTE", 4), message: "A lot of people are asking right now. Try again in a minute." },
        { window: DAY, max: number("TOTAL_ROUNDS_PER_DAY", 90), message: "Today's free rounds are used up. Come back tomorrow, or play the sample round." },
    ],
})

const visitors = new Map<string, number[]>()
let total: number[] = []

// one home or phone usually holds a whole /64 of IPv6 addresses, so count it as one visitor
const visitorKey = (ip = "unknown") => {
    if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip.replace("::ffff:", "")
    const [head = "", tail = ""] = ip.split("::")
    const left = head.split(":").filter(Boolean)
    const right = tail.split(":").filter(Boolean)
    const full = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    return full.slice(0, 4).join(":")
}

// Some hosts give the visitor's address in a header of their own that visitors cannot fake.
// Without that header everyone shares one limit, which is strict but safe, so say it in the log.
let warned = false
const visitorIp = (req: Request) => {
    const header = process.env.VISITOR_IP_HEADER
    if (!header) return req.ip
    const value = req.get(header)?.trim()
    if (!value && !warned) {
        warned = true
        console.warn(`The host did not send ${header}, so visitors cannot be told apart and share one round limit.`)
    }
    return value || req.ip
}

export function limitRounds(req: Request, res: Response, next: NextFunction) {
    const now = Date.now()
    const recent = (times: number[]) => times.filter((t) => now - t < DAY)
    total = recent(total)
    for (const [key, times] of visitors) if (now - (times.at(-1) ?? 0) >= DAY) visitors.delete(key)

    const key = visitorKey(visitorIp(req))
    const mine = recent(visitors.get(key) ?? [])
    const { visitor, everyone } = limits()
    for (const [times, rules] of [[mine, visitor], [total, everyone]] as const) {
        for (const { window, max, message } of rules) {
            const inside = times.filter((t) => now - t < window)
            if (inside.length < max) continue
            res.setHeader("Retry-After", Math.ceil((inside[0]! + window - now) / 1000))
            res.status(429).json({ error: message })
            return
        }
    }
    mine.push(now)
    visitors.set(key, mine)
    total.push(now)
    next()
}
