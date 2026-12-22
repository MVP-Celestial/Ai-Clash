// A small chiptune synth. Every sound is generated, so there are no audio files.
// It takes any audio context, which also lets a test render it without speakers.

const NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
// 'a4' -> 440, 'c#5' -> 554.37
const hz = (name) => {
  const [, letter, sharp, octave] = name.match(/^([a-g])(#?)(\d)$/)
  return 440 * 2 ** ((NOTES[letter] + (sharp ? 1 : 0) - 9) / 12 + Number(octave) - 4)
}

export const VOICES = {
  gemini: { pan: -0.55, root: 'e5' },
  mistral: { pan: 0, root: 'a3' },
  cohere: { pan: 0.55, root: 'c5' },
}

export function createSynth(ctx) {
  const master = ctx.createGain()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.ratio.value = 8
  limiter.attack.value = 0.002
  limiter.release.value = 0.12
  master.gain.value = 0.95
  master.connect(limiter).connect(ctx.destination)

  // a short echo, like a room full of machines
  const echo = ctx.createDelay(0.5)
  const again = ctx.createGain()
  const wet = ctx.createGain()
  echo.delayTime.value = 0.13
  again.gain.value = 0.3
  wet.gain.value = 0.22
  echo.connect(again).connect(echo)
  echo.connect(wet).connect(master)

  // the thin and the hollow square wave of 8-bit consoles
  const pulse = (duty) => {
    const real = new Float32Array(32)
    for (let n = 1; n < 32; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty)
    return ctx.createPeriodicWave(real, new Float32Array(32))
  }
  const waves = { thin: pulse(0.125), hollow: pulse(0.25) }
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  hiss.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1 })

  // Sounds of one phase share a bus, so a new phase can cut off what is still queued.
  let bus
  const cut = () => {
    if (bus) {
      const old = bus
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
      setTimeout(() => old.disconnect(), 200)
    }
    bus = ctx.createGain()
    bus.connect(master)
    bus.connect(echo)
  }
  cut()

  // effects sit in front, music behind them
  const EFFECTS = 1.8
  const MUSIC = 1 // the loops further down are written about half as loud as the effects
  let mix = EFFECTS

  function out(at, length, loudness, pan) {
    const level = loudness * mix
    const gain = ctx.createGain()
    const side = ctx.createStereoPanner()
    side.pan.value = pan
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.005)
    gain.gain.setValueAtTime(level, at + Math.max(0.006, length * 0.35))
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(side).connect(bus)
    return gain
  }

  function tone(note, { after = 0, length = 0.1, to, wave = 'hollow', level = 0.12, pan = 0, wobble = 0 } = {}) {
    const at = ctx.currentTime + after
    const osc = ctx.createOscillator()
    if (waves[wave]) osc.setPeriodicWave(waves[wave])
    else osc.type = wave
    const from = typeof note === 'number' ? note : hz(note)
    osc.frequency.setValueAtTime(from, at)
    if (to) osc.frequency.exponentialRampToValueAtTime(typeof to === 'number' ? to : hz(to), at + length)
    if (wobble) {
      const lfo = ctx.createOscillator()
      const depth = ctx.createGain()
      lfo.frequency.value = wobble
      depth.gain.value = from * 0.03
      lfo.connect(depth).connect(osc.frequency)
      lfo.start(at)
      lfo.stop(at + length)
    }
    osc.connect(out(at, length, level, pan))
    osc.start(at)
    osc.stop(at + length + 0.02)
  }

  function noise({ after = 0, length = 0.1, from = 4000, to = from, level = 0.1, pan = 0, type = 'bandpass' } = {}) {
    const at = ctx.currentTime + after
    const source = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    source.buffer = hiss
    source.loop = true
    filter.type = type
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(to, at + length)
    source.connect(filter).connect(out(at, length, level, pan))
    source.start(at, Math.random() * 0.5)
    source.stop(at + length + 0.02)
  }

  const run = (notes, step, options) => notes.forEach((n, i) => n && tone(n, { ...options, after: (options.after ?? 0) + i * step }))
  const thud = (after, level = 0.3) => {
    tone(150, { after, to: 45, length: 0.16, wave: 'sine', level })
    noise({ after, length: 0.05, from: 900, to: 300, level: level * 0.4 })
  }

  // ---------- effects

  const sounds = {
    // each mascot says hello in its own way
    voice(id) {
      const { pan } = VOICES[id]
      if (id === 'gemini') {
        // twins: the second one answers the first
        run(['e5', 'b5'], 0.07, { length: 0.08, pan: -0.75, level: 0.11 })
        run(['g#5', 'e6'], 0.07, { after: 0.17, length: 0.09, pan: -0.35, level: 0.11 })
      } else if (id === 'mistral') {
        tone('a3', { to: 'e4', length: 0.14, wave: 'sawtooth', level: 0.09, pan })
        tone('e4', { after: 0.13, to: 'a3', length: 0.2, wave: 'sawtooth', level: 0.09, pan })
        noise({ length: 0.34, from: 600, to: 3200, level: 0.06, pan })
      } else {
        for (const [i, n] of ['c5', 'g5', 'd5', 'a5', 'e6'].entries()) tone(n, { after: i * 0.055, to: hz(n) * 1.3, length: 0.08, wave: 'sine', level: 0.17, pan: pan + (i - 2) * 0.12 })
      }
    },
    // a push button: a short click with a note of its own, `which` is 'gemini:button2'
    press(which) {
      const [id, name] = which.split(':')
      const { pan } = VOICES[id]
      const i = Number(name.replace(/\D/g, '')) || 0
      noise({ length: 0.025, from: 4200, to: 1800, level: 0.05, pan })
      tone(['c6', 'e6', 'g6', 'b6'][i % 4], { after: 0.012, length: 0.06, wave: 'thin', level: 0.06, pan })
    },
    // a joystick knocked over: the clack of the switch, then the spring
    stick(id) {
      const { pan } = VOICES[id]
      noise({ length: 0.04, from: 2400, to: 900, level: 0.06, pan })
      tone('e4', { after: 0.03, to: 'b4', length: 0.12, wave: 'hollow', level: 0.045, pan, wobble: 14 })
    },
    coin() {
      tone('b5', { length: 0.08, level: 0.13 })
      tone('e6', { after: 0.075, length: 0.42, level: 0.13 })
    },
    // the question reaches the machines
    fight() {
      thud(0, 0.4)
      run(['a3', 'a3', 'e4', 'a4'], 0.075, { length: 0.11, wave: 'hollow', level: 0.12 })
      noise({ length: 0.3, from: 7000, to: 1200, level: 0.07 })
    },
    type(id) {
      const { root, pan } = VOICES[id]
      const steps = [0, 3, 5, 7, 10]
      const note = hz(root) * 2 ** (steps[Math.floor(Math.random() * steps.length)] / 12)
      tone(note, { length: 0.03, wave: 'thin', level: 0.075, pan })
    },
    done(id) {
      const { pan } = VOICES[id]
      run(['g5', 'c6', 'e6'], 0.06, { length: 0.1, level: 0.1, pan })
    },
    failed(id) {
      const { pan } = VOICES[id]
      tone('a4', { to: 'a1', length: 0.55, wave: 'sawtooth', level: 0.1, pan, wobble: 18 })
      noise({ after: 0.1, length: 0.5, from: 3000, to: 250, level: 0.08, pan })
    },
    scan() {
      tone(70, { to: 130, length: 0.7, wave: 'sawtooth', level: 0.07 })
      tone('a5', { after: 0.1, to: 'e4', length: 0.5, wave: 'sine', level: 0.08, wobble: 9 })
    },
    // Timed to match toVerdict() in scene/fx.js: lights drop, scores count up,
    // the winner surges at 1.6 s, the crown lands at 2.5 s and bounces twice.
    win(id, instant) {
      const start = instant ? 0 : 1.6
      if (!instant) {
        tone('a3', { to: 55, length: 0.4, wave: 'triangle', level: 0.3 })
        for (let i = 0; i < 18; i++) tone(330 * 2 ** (i / 18), { after: 0.7 + 0.85 * (i / 18) ** 0.8, length: 0.03, wave: 'thin', level: 0.06 })
        thud(2.5, 0.3)
        thud(2.9, 0.16)
        thud(3.1, 0.08)
      }
      const { pan } = VOICES[id]
      const tune = [['c5', 0], ['c5', 0.12], ['c5', 0.24], ['e5', 0.36], ['g5', 0.6], ['e5', 0.78], ['c6', 0.9]]
      tune.forEach(([n, t], i) => {
        const last = i === tune.length - 1
        const at = { after: start + t, length: last ? 0.9 : 0.13, pan: pan * 0.4 }
        tone(n, { ...at, level: 0.13, wobble: last ? 6 : 0 })
        tone(hz(n) * 0.75, { ...at, wave: 'thin', level: 0.07 })
      })
      for (const [n, t] of [['c3', 0], ['g2', 0.36], ['c3', 0.6], ['c3', 0.9]]) tone(n, { after: start + t, length: 0.24, wave: 'triangle', level: 0.24 })
      noise({ after: start, length: 0.5, from: 9000, to: 2500, level: 0.07 })
      // confetti sparkle
      for (let i = 0; i < 10; i++) tone(['c7', 'e7', 'g7', 'a6'][i % 4], { after: start + 1.15 + i * 0.07, length: 0.06, wave: 'sine', level: 0.05, pan: Math.sin(i * 2.4) * 0.8 })
    },
    draw() {
      run(['e4', 'e4', 'd#4'], 0.2, { after: 0.7, length: 0.22, level: 0.12 })
    },
    error() {
      run(['d#3', 'd#3'], 0.16, { length: 0.13, wave: 'sawtooth', level: 0.12 })
    },
    stop() {
      tone('e5', { to: 'e3', length: 0.28, level: 0.1 })
    },
    close() {
      tone('e5', { to: 'a4', length: 0.07, level: 0.09 })
    },
    powerUp() {
      tone(60, { to: 880, length: 0.55, wave: 'sawtooth', level: 0.07 })
      run(['a4', 'c#5', 'e5', 'a5'], 0.07, { after: 0.4, length: 0.12, level: 0.1 })
    },
    powerDown() {
      tone(700, { to: 50, length: 0.4, wave: 'sawtooth', level: 0.07 })
    },
  }

  // ---------- loops, one sixteenth note at a time

  // Kept light on purpose: the round can last a while, and the effects carry the action.
  // Everything sits above 200 Hz, since laptop and phone speakers drop the low end.
  const CHORDS = [
    { bass: 'a3', arp: ['a4', 'c5', 'e5', 'c5'] },
    { bass: 'f3', arp: ['f4', 'a4', 'c5', 'a4'] },
    { bass: 'c4', arp: ['c5', 'e5', 'g5', 'e5'] },
    { bass: 'g3', arp: ['g4', 'b4', 'd5', 'b4'] },
  ]
  const loops = {
    answering: {
      step: 60 / 104 / 4,
      play(i, after) {
        const { bass, arp } = CHORDS[Math.floor(i / 16) % 4]
        const beat = i % 16
        if (beat === 0 || beat === 6 || beat === 8) tone(bass, { after, length: 0.2, wave: 'triangle', level: beat ? 0.12 : 0.15 })
        if (beat % 2 === 0) tone(arp[(beat / 2) % 4], { after, length: 0.09, wave: 'hollow', level: 0.035, pan: beat % 4 ? 0.25 : -0.25 })
        if (beat === 4 || beat === 12) noise({ after, length: 0.03, from: 8000, level: 0.03, type: 'highpass' })
      },
    },
    // suspense: a heartbeat and a slow rising note
    judging: {
      step: 0.16,
      play(i, after) {
        const beat = i % 8
        if (beat === 0 || beat === 2) {
          tone(220, { after, to: 90, length: 0.12, wave: 'sine', level: beat ? 0.12 : 0.17 })
          noise({ after, length: 0.025, from: 1400, to: 500, level: beat ? 0.03 : 0.045 })
        }
        if (beat === 4) tone(['a4', 'a#4', 'b4', 'c5', 'c#5', 'd5'][Math.floor(i / 8) % 6], { after, length: 0.5, wave: 'triangle', level: 0.08, wobble: 5 })
      },
    },
  }

  const playStep = (name, i, after) => {
    mix = MUSIC
    loops[name].play(i, after)
    mix = EFFECTS
  }

  let loop = null
  const stopLoop = () => {
    clearInterval(loop?.timer)
    loop = null
  }
  // Timers are too uneven for rhythm, so notes are queued slightly ahead of time.
  const startLoop = (name, delay = 0) => {
    stopLoop()
    const { step } = loops[name]
    const mine = { next: ctx.currentTime + delay, i: 0 }
    const fill = () => {
      // after a pause, carry on from now instead of rushing through missed notes
      if (mine.next < ctx.currentTime) mine.next = ctx.currentTime
      while (mine.next < ctx.currentTime + 0.18) {
        playStep(name, mine.i, mine.next - ctx.currentTime)
        mine.i += 1
        mine.next += step
      }
    }
    mine.timer = setInterval(fill, 50)
    loop = mine
    fill()
  }

  return {
    ctx, loops, master, startLoop, playStep,
    // plays a sound, optionally later
    play: (name, ...args) => sounds[name](...args),
    cut: () => { stopLoop(); cut() },
  }
}
