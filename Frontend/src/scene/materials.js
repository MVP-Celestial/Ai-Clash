import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useTheme } from '../app/theme'
import { noiseTexture } from './noise'

// Adds surface wear to a standard material. The noise is projected from the side
// each face points to, in object space, so no mesh needs its own UVs or textures.
function weathered(material, key, { color, roughness = '', metalness = '', glow = '' }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: noiseTexture }
    shader.vertexShader = `varying vec3 vObj; varying vec3 vObjN;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vObj = position; vObjN = normal;',
    )
    shader.fragmentShader = `varying vec3 vObj; varying vec3 vObjN; uniform sampler2D uNoise;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vObjN);
        vec2 flat_ = an.z > max(an.x, an.y) ? vObj.xy : (an.x > an.y ? vObj.zy : vObj.xz);
        ${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${roughness}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metalness}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
  }
  material.customProgramCacheKey = () => key
  return material
}

// Painted steel with chips, grime and streaks
export function painted(color, { wear = 0.5, roughness = 0.5, seed = 0 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.3 })
  const edge = (0.66 - wear * 0.1).toFixed(3)
  return weathered(material, `painted-${wear}-${seed}`, {
    color: `
      vec2 at = flat_ + ${(seed * 0.37).toFixed(2)};
      float big = texture2D(uNoise, at * 0.31).r;
      float fine = texture2D(uNoise, at * 0.83).g;
      float streak = texture2D(uNoise, vec2(at.x * 0.9, at.y * 0.07)).b;
      float chip = smoothstep(${edge}, ${edge} + 0.025, big * 0.6 + fine * 0.5);
      float grime = smoothstep(0.42, 0.75, streak) * 0.5 + big * 0.35;
      diffuseColor.rgb *= 1.0 - grime * 0.7;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.155, 0.14), chip);`,
    roughness: 'roughnessFactor = clamp(roughnessFactor + (fine - 0.5) * 0.7 + grime * 0.2 - chip * 0.15, 0.14, 1.0);',
    metalness: 'metalnessFactor = mix(metalnessFactor, 0.95, chip);',
  })
}

// Cast wall panels with seams, tie holes and water stains
export function concrete(color) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 })
  return weathered(material, 'concrete', {
    color: `
      float blotch = texture2D(uNoise, flat_ * 0.09).r;
      float pores = texture2D(uNoise, flat_ * 0.7).g;
      float stain = texture2D(uNoise, vec2(flat_.x * 0.23, flat_.y * 0.03)).b;
      vec2 panel = abs(fract(flat_ / vec2(2.6, 2.1)) - 0.5);
      float seam = smoothstep(0.492, 0.497, max(panel.x, panel.y));
      vec2 hole = (fract(flat_ / vec2(1.3, 1.05) + 0.25) - 0.5) * vec2(1.3, 1.05);
      float bolt = smoothstep(0.05, 0.035, length(hole));
      diffuseColor.rgb *= (0.35 + blotch * 1.1) * (0.7 + pores * 0.6) * (1.0 - smoothstep(0.45, 0.75, stain) * 0.65);
      diffuseColor.rgb *= 1.0 - 0.75 * max(seam, bolt);`,
  })
}

const glsl = (hex) => {
  const { r, g, b } = new THREE.Color(hex)
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`
}

// Glossy cabinet laminate with a band of racing stripes. Merged parts share the
// machine's space, so the stripes run on from one panel to the next.
function laminate(color, stripes, { at = 0, slant = 0.7 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.26, metalness: 0.15 })
  const bands = stripes.map((hex, i) => `
    { float k = smoothstep(0.066, 0.058, abs(lane - ${(i * 0.16).toFixed(3)})); print = mix(print, ${glsl(hex)}, k); ink = max(ink, k); }`).join('')
  return weathered(material, `laminate-${stripes.join()}-${at}-${slant}`, {
    color: `
      float lane = vObj.x * ${slant.toFixed(2)} + vObj.y - ${at.toFixed(2)};
      vec3 print = vec3(0.0); float ink = 0.0;${bands}
      diffuseColor.rgb = mix(diffuseColor.rgb, print, ink);`,
    roughness: 'roughnessFactor = clamp(roughnessFactor + (texture2D(uNoise, flat_ * 0.5).g - 0.5) * 0.12, 0.1, 1.0);',
    glow: 'totalEmissiveRadiance += print * ink * 0.22;',
  })
}

// A dark wall with a huge painted chevron, as if lit by blacklight
export function mural() {
  const material = new THREE.MeshStandardMaterial({ color: '#1a1236', roughness: 0.75, metalness: 0 })
  return weathered(material, 'mural', {
    color: `
      float v = vObj.y - abs(vObj.x) * 0.55;
      float b1 = smoothstep(0.02, 0.0, abs(v + 1.1) - 0.5), b2 = smoothstep(0.02, 0.0, abs(v - 0.15) - 0.3), b3 = smoothstep(0.02, 0.0, abs(v - 0.95) - 0.14);
      vec3 coat = ${glsl('#8a1f66')} * b1 + ${glsl('#26409c')} * b2 + ${glsl('#1b8fa8')} * b3;
      diffuseColor.rgb = mix(diffuseColor.rgb, coat, max(b1, max(b2, b3))) * (0.75 + 0.4 * texture2D(uNoise, flat_ * 0.12).r);`,
  })
}

export const steel = new THREE.MeshStandardMaterial({ color: '#8c8f92', roughness: 0.34, metalness: 0.95 })
export const darkSteel = painted('#34363a', { wear: 0.35, seed: 4 })
export const rubber = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.55, metalness: 0 })
export const black = new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.9, metalness: 0 })
export const brass = new THREE.MeshStandardMaterial({ color: '#b98a45', roughness: 0.35, metalness: 1 })
// the glass in front of a tube: only its reflections show
export const glass = new THREE.MeshStandardMaterial({
  color: '#000000', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.14, envMapIntensity: 4, depthWrite: false,
})

const KITS = {
  workshop: {
    steel, darkSteel, rubber, black, brass,
    body: {
      gemini: painted('#4a5166', { wear: 0.62, seed: 1 }),
      mistral: painted('#70301e', { wear: 0.7, seed: 7 }),
      cohere: painted('#3f5c50', { wear: 0.6, seed: 13 }),
    },
    plate: { font: '800 {}px "Saira Variable"', size: 0.74, glow: 0.16 },
    terminal: { font: '"Martian Mono Variable", monospace', scale: 1, failed: 'No signal' },
  },
  arcade: {
    steel: new THREE.MeshStandardMaterial({ color: '#c9cbe0', roughness: 0.14, metalness: 1 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#16122b', roughness: 0.3, metalness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#120f20', roughness: 0.42, metalness: 0 }),
    black,
    brass: new THREE.MeshStandardMaterial({ color: '#ffc93d', roughness: 0.2, metalness: 1 }),
    body: {
      gemini: laminate('#2b2f9c', ['#ff3d8b', '#ffffff', '#8593ff'], { at: 0.75, slant: 0.5 }),
      mistral: laminate('#a31f10', ['#ff2e5c', '#ff8a1f', '#ffd91a'], { at: 0.35, slant: 1 }),
      cohere: laminate('#0a6a56', ['#b6ff3c', '#19c8ff', '#3cf0b4'], { at: 0.5, slant: -0.6 }),
    },
    plate: { font: '400 {}px Bungee', size: 0.68, glow: 0.5 },
    terminal: { font: 'VT323, monospace', scale: 1.42, failed: 'Out of order' },
  },
}

export const useKit = () => KITS[useTheme((s) => s.theme)]

// Neon trim, one material per machine so its brightness can follow that machine
export const neon = Object.fromEntries(IDS.map((id) => [id, new THREE.MeshBasicMaterial({ color: MODELS[id].color })]))
