import * as THREE from 'three'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// One shader draws every screen. STYLE picks how the face is made:
// 0 twins, 1 wind streaks, 2 cells, 3 a single eye.
const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 uHalf;
  uniform float uCorner, uTime, uPower, uType, uThink, uHappy, uSad, uSmug, uTalk, uGlitch, uLost, uBlink, uPoke, uSide, uSeam, uInvert, uShow;
  uniform vec2 uLook;
  uniform vec3 uColor, uEye, uFaceA, uFaceB;
  uniform float uEyeGap, uSlope, uLid, uMouthW, uSmile;
  uniform sampler2D uText;
  uniform vec4 uTextRect;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

  // pixel faces move in whole pixels, so eyes and mouth keep their shape
  #ifdef PIXEL
    vec2 snap(vec2 v) { return floor(v * float(PIXEL) + 0.5) / float(PIXEL); }
    #define BEND 1.5
    #define GAZE 0.3
  #else
    #define snap(v) (v)
    #define BEND 0.7
    #define GAZE 0.5
  #endif

  // the face as a shape: > 0 inside eyes and mouth
  float face(vec2 q, float soft) {
    vec2 shift = snap(uLook * vec2(0.17, 0.12));
    float d = 1e3;
    float happy = smoothstep(0.35, 0.65, uHappy);
    for (float s = -1.0; s < 2.0; s += 2.0) {
      vec2 e = q - vec2(s * uEyeGap, 0.2) - shift;
      float open = max(0.05, 1.0 - uBlink);
      vec2 b = uEye.xy * vec2(1.0 + uPoke * 0.12, open * (1.0 + uPoke * 0.3));
      float eye = box(e, b, min(b.x, b.y) * uEye.z);
      float slope = mix(uSlope, -0.55, uSad) + uSmug * 0.25;
      float lid = uLid * (1.0 - uSad) + uSad * 0.13 + uSmug * 0.14 - uPoke * 0.3;
      eye = max(eye, e.y - (uEye.y * (1.0 - 2.0 * max(lid, -0.2)) + slope * e.x * s));
      vec2 pupil = e - snap(uLook * uEye.xy * GAZE);
      eye = max(eye, -(length(pupil) - min(uEye.x, uEye.y) * 0.4 * open));
      #ifndef PIXEL
      vec2 glint = pupil - min(uEye.x, uEye.y) * vec2(0.12, 0.14);
      eye = min(eye, length(glint) - min(uEye.x, uEye.y) * 0.13 * open);
      #endif
      vec2 a = e + vec2(0.0, uEye.x * 0.55);
      float arch = max(abs(length(a) - uEye.x * 1.15) - 0.06, -a.y + uEye.x * 0.25);
      d = min(d, mix(eye, arch, happy));
    }
    vec2 m = q - vec2(uSmug * 0.1, -0.47) - snap(shift * 0.7);
    float w = uMouthW * (1.0 + 0.25 * uHappy);
    float curve = mix(uSmile + uSmug * 0.5, 1.0, uHappy) - uSad * (uSmile + 0.9);
    float k = clamp(m.x / w, -1.0, 1.0);
    float tilt = uSmug * m.x * 0.35;
    float y = m.y - curve * w * (k * k - 0.5) * BEND - tilt;
    float beat = 0.35 + 0.65 * noise(vec2(uTime * 11.0, uSide * 7.0));
    float open = (uTalk * beat * 0.15 + uHappy * 0.1 + uPoke * 0.14) * (1.0 - k * k);
    d = min(d, max(abs(y) - (0.042 + open), abs(m.x) - w));
    return smoothstep(soft, -soft, d);
  }

  vec3 twins(vec2 q) {
    // thinking: each screen shows half of one shared face
    q.x += uSide * uSeam * uThink;
    q /= 1.0 + 0.35 * uThink;
    float f = face(q, 0.012);
    float edge = face(q * 0.97, 0.05) - f;
    float body = mix(f, (1.0 - f) * 0.62, uInvert * (1.0 - uThink));
    return uColor * body * 1.9 + vec3(1.0) * f * 0.25 * (1.0 - uInvert) + uColor * max(edge, 0.0) * 0.25;
  }

  vec3 wind(vec2 q) {
    float rows = 21.0;
    float row = floor(q.y * rows);
    float line = smoothstep(0.5, 0.28, abs(fract(q.y * rows) - 0.5));
    float gust = 0.25 + uThink * 2.6 + uTalk * 0.35 + uPoke * 2.0;
    float n = noise(vec2(row * 0.37, uTime * 2.4));
    vec2 c = vec2(q.x + (n - 0.5) * 0.11 * gust, (row + 0.5) / rows);
    float f = face(c, 0.02), tail = 0.0;
    for (float i = 1.0; i < 7.0; i++) tail = max(tail, face(c + vec2(i * (0.035 + 0.05 * n) * gust, 0.0), 0.03) * (1.0 - i / 7.0));
    float stream = smoothstep(0.66, 0.95, noise(vec2(q.x * 1.3 + uTime * (1.2 + 5.0 * uThink) * (0.5 + hash(vec2(row, 3.0))), row * 9.1)));
    return uColor * line * (f * 1.9 + tail * 0.8 + stream * (0.16 + 0.5 * uThink)) + vec3(1.0, 0.75, 0.5) * f * line * 0.3;
  }

  vec3 cells(vec2 q) {
    float s = 13.5;
    vec2 r = vec2(1.0, 1.7320508), h = r * 0.5, g = q * s;
    vec2 a = mod(g, r) - h, b = mod(g - h, r) - h;
    vec2 l = dot(a, a) < dot(b, b) ? a : b;
    vec2 id = (g - l) / s;
    float n = hash(floor(id * 40.0 + 0.5));
    vec2 scatter = vec2(noise(id * 3.0 + uTime * 0.7), noise(id * 3.0 - uTime * 0.6 + 9.0)) - 0.5;
    float f = face(id + scatter * (uThink * 1.5 + uPoke * 0.5), 0.05);
    float idle = 0.10 + 0.07 * sin(uTime * 1.3 + n * 6.28 + length(id) * 4.0) + uThink * 0.14 * n;
    float radius = mix(idle, 0.46, f);
    float dot_ = smoothstep(radius + 0.05, radius - 0.05, length(l));
    return mix(uColor * 0.45, uColor * 1.8 + 0.22, f) * dot_ * (0.75 + 0.35 * n);
  }

  vec3 single(vec2 q) {
    vec2 e = q - uLook * 0.3;
    float open = max(0.06, 1.0 - max(uBlink, uSad * 0.6));
    float ball = length(e / vec2(1.0, open)) - 0.5;
    float iris = length(e - uLook * 0.22) - 0.22 * (1.0 - uPoke * 0.4);
    float f = smoothstep(0.03, -0.03, max(ball, -iris));
    float arch = max(abs(length(q + vec2(0.0, 0.25)) - 0.5) - 0.08, -q.y);
    return uColor * mix(f, smoothstep(0.03, -0.03, arch), smoothstep(0.4, 0.6, uHappy)) * 1.4;
  }

  // Arcade faces: the same expressions, drawn in square pixels
  #ifdef PIXEL
  vec3 sprite(vec2 q) {
    #if STYLE == 0
      q.x += uSide * uSeam * uThink;
      q /= 1.0 + 0.35 * uThink;
    #endif
    float n = float(PIXEL);
    vec2 id = floor(q * n), c = (id + 0.5) / n;
    vec2 l = abs(fract(q * n) - 0.5);
    float aa = fwidth(q.y) * n;
    // the gap between tiles is about one screen pixel, and fades when tiles get tiny
    float tile = mix(1.0, 0.5 + 0.5 * smoothstep(0.5, 0.5 - aa * 1.4, max(l.x, l.y)), smoothstep(0.4, 0.2, aa));
    float rnd = hash(id);
    vec3 cheer = 0.5 + 0.5 * cos(6.28318 * (id.y * 0.045 - uTime * 0.7 + vec3(0.0, 0.33, 0.67)));
    vec3 col;
    #if STYLE == 0
      float f = step(0.5, face(c, 0.01));
      float flip = uInvert * (1.0 - uThink);
      float spark = step(0.965, fract(rnd + floor(uTime * 2.0 + rnd * 9.0) * 0.137)) * (1.0 - f);
      col = mix(uColor * (f * 2.0 + spark * 0.8) + f * 0.3, uColor * (1.0 - f) * 0.72, flip);
      col = mix(col, cheer * (1.0 - f) * 0.7, uHappy * flip);
      col += cheer * (1.0 - f) * uHappy * 0.3 * (1.0 - flip);
    #elif STYLE == 1
      // pixels blow off the face and cool from yellow to red
      float gust = 0.2 + uThink * 2.4 + uTalk * 0.4 + uPoke * 2.0;
      float row = hash(vec2(id.y, floor(uTime * 9.0)));
      float f = step(0.5, face(c + vec2(floor((row - 0.5) * gust * 1.6 + 0.5) / n, 0.0), 0.01)), tail = 0.0;
      for (float i = 1.0; i < 7.0; i++) tail = max(tail, step(0.5, face(c + vec2(i * (1.0 + floor(gust)) / n, 0.0), 0.01)) * (1.0 - i / 7.0) * step(i / 7.0, row * gust));
      float stream = step(0.93 - uThink * 0.14, noise(vec2(id.x * 0.22 + uTime * (3.0 + 14.0 * uThink) * (0.5 + hash(vec2(id.y, 3.0))), id.y * 9.1)));
      vec3 hot = mix(uColor, vec3(1.0, 0.72, 0.1), tail);
      col = mix(hot * tail * 1.1 + uColor * stream * 0.4, vec3(1.0, 0.82, 0.32) * 1.9, f);
      col += cheer * (1.0 - f) * uHappy * 0.4;
    #elif STYLE == 2
      // pixels drift apart while it thinks, then gather into the face
      vec2 scatter = vec2(noise(c * 3.0 + uTime * 0.7), noise(c * 3.0 - uTime * 0.6 + 9.0)) - 0.5;
      float f = step(0.5, face(c + floor(scatter * (uThink * 1.5 + uPoke * 0.5) * n) / n, 0.01));
      float ring = step(0.8, sin(length(floor(c * n)) * 0.55 - uTime * (1.6 + uThink * 5.0)));
      col = mix(uColor * (0.07 + ring * (0.13 + uThink * 0.3) + rnd * 0.05), uColor * 1.9 + 0.25, f);
      col += cheer * (1.0 - f) * uHappy * 0.45;
    #else
      col = single(c) * 1.2 + cheer * uHappy * 0.2;
    #endif
    return col * tile;
  }
  #endif

  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uHalf;
    float rim = box(p, uHalf, uCorner);
    if (rim > 0.0) discard;

    // tube warm-up: the picture opens from a bright line
    float openY = smoothstep(0.0, 0.7, uPower);
    vec2 q = vec2(p.x, p.y / max(openY, 0.004));
    float on = step(abs(q.y), uHalf.y) * step(0.001, uPower);
    float flash = (1.0 - openY) * step(0.001, uPower) * 2.5;

    float tear = step(1.0 - uGlitch * 0.55, hash(vec2(floor(q.y * 9.0), floor(uTime * 16.0))));
    q.x += tear * (hash(vec2(floor(uTime * 16.0), floor(q.y * 9.0))) - 0.5) * 0.7;

    vec3 placed = mix(uFaceA, uFaceB, uType);
    vec2 fq = (q - placed.xy) / max(placed.z, 0.001);
    vec3 col = vec3(0.0);
    #ifdef PIXEL
      col = sprite(fq);
    #elif STYLE == 0
      col = twins(fq);
    #elif STYLE == 1
      col = wind(fq);
    #elif STYLE == 2
      col = cells(fq);
    #else
      col = single(fq);
    #endif
    col *= step(0.02, placed.z) * uShow * (1.0 - uLost);

    // typed answer: red is text, green marks code
    vec2 t = (q / uHalf * 0.5 + 0.5 - uTextRect.xy) / uTextRect.zw;
    if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) {
      vec2 ink = texture2D(uText, t).rg;
      vec3 tint = mix(mix(uColor, vec3(1.0), 0.45), uColor * 1.35, ink.g);
      col = mix(col, tint * 1.15, ink.r * uType);
    }

    float snow = hash(floor(q * 70.0) + floor(uTime * 20.0));
    col += uColor * snow * 0.16 * uLost + uColor * snow * uGlitch * 0.22;

    float edge = smoothstep(0.0, -0.45, rim);
    col += uColor * (0.028 + 0.05 * edge);
    float px = fwidth(p.y) * 90.0;
    col *= 1.0 - 0.2 * (0.5 + 0.5 * sin(p.y * 280.0)) * (1.0 - smoothstep(0.6, 2.0, px * 3.0));
    col *= 1.0 + 0.07 * smoothstep(0.75, 1.0, sin(p.y * 1.6 + uTime * 1.1));
    col *= 0.45 + 0.55 * edge;
    col = col * on * (0.35 + 0.65 * uPower) + uColor * flash * on;

    gl_FragColor = vec4(col + vec3(0.004, 0.005, 0.006), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
blank.needsUpdate = true

export function createFace({ style, half, corner, color, text, pixels, ...look }) {
  const u = {
    uHalf: new THREE.Vector2(...half),
    uCorner: corner,
    uTime: 0, uPower: 0, uType: 0, uThink: 0, uHappy: 0, uSad: 0, uSmug: 0, uTalk: 0,
    uGlitch: 0, uLost: 0, uBlink: 0, uPoke: 0,
    uLook: new THREE.Vector2(),
    uColor: new THREE.Color(color),
    uSide: look.side ?? 0,
    uSeam: look.seam ?? 0,
    uInvert: look.invert ?? 0,
    uShow: 1,
    uEye: new THREE.Vector3(...(look.eye ?? [0.2, 0.3, 1])),
    uEyeGap: look.gap ?? 0.4,
    uSlope: look.slope ?? 0,
    uLid: look.lid ?? 0,
    uMouthW: look.mouth ?? 0.25,
    uSmile: look.smile ?? 0.3,
    uFaceA: new THREE.Vector3(...(look.faceA ?? [0, 0, 1])),
    uFaceB: new THREE.Vector3(...(look.faceB ?? look.faceA ?? [0, 0, 1])),
    uText: text?.texture ?? blank,
    uTextRect: new THREE.Vector4(...(look.textRect ?? [2, 2, 1, 1])),
  }
  return new THREE.ShaderMaterial({
    defines: pixels ? { STYLE: style, PIXEL: pixels } : { STYLE: style },
    uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
    vertexShader,
    fragmentShader,
  })
}
