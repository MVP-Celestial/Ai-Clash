// The three contestants. `x`, `z` and `turn` place each machine on the set.
// `body` is its plastic, `glow` its light in the arcade. `day` and `night` are the two
// colours (centre, edge) the whole set turns to when this machine has the floor.
export const MODELS = {
  gemini: {
    name: 'Gemini', x: -3.45, z: 0.45, turn: 0.26,
    body: '#2340ff', dark: '#2336c8', glow: '#5f78ff',
    day: ['#dfe5ff', '#a9b8ff'], night: ['#1a1f5c', '#05061a'],
  },
  mistral: {
    name: 'Mistral', x: 0, z: -0.2, turn: 0,
    body: '#ff5a1c', dark: '#f0671c', glow: '#ff5a22',
    day: ['#ffe9dc', '#ffbd9c'], night: ['#5c210b', '#150502'],
  },
  cohere: {
    name: 'Cohere', x: 3.45, z: 0.45, turn: -0.26,
    body: '#00a36c', dark: '#0a9468', glow: '#1fe39b',
    day: ['#dcf7ea', '#94dfbd'], night: ['#0b4a35', '#02120d'],
  },
}

export const IDS = Object.keys(MODELS)
