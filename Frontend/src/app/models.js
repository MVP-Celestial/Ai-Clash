// The three contestants. `x` is where each machine stands; `text` is the part of
// the screen that answers are typed into, in 0..1 screen coordinates.
export const MODELS = {
  gemini: {
    name: 'Gemini',
    color: '#8593ff',
    x: -3.5,
    z: 0.5,
    turn: 0.3,
  },
  mistral: {
    name: 'Mistral',
    color: '#ff5a26',
    x: 0,
    z: -0.35,
    turn: 0,
  },
  cohere: {
    name: 'Cohere',
    color: '#3cf0b4',
    x: 3.5,
    z: 0.5,
    turn: -0.3,
  },
}

export const IDS = Object.keys(MODELS)
