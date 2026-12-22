import * as THREE from 'three'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// One shader draws every screen. STYLE picks how the face behaves while it thinks:
// 0 twins merge, 1 wind blows it into lines, 2 it breaks into cells, 3 is a single eye.
// uPix turns the drawing from smooth shapes (0) into square pixels (1).
const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 uHalf;
  uniform float uCorner, uTime, uPower, uType, uThink, uHappy, uSad, uSmug, uTalk, uGlitch, uLost, uBlink, uPoke, uSide, uSeam, uInvert, uPix, uGrid;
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
  vec2 snap(vec2 v) { return uPix > 0.5 ? floor(v * uGrid + 0.5) / uGrid : v; }

  // signed distance to eyes and mouth: below 0 is inside
  float face(vec2 q) {
    vec2 shift = snap(uLook * vec2(0.24, 0.16));
    float d = 1e3;
    float happy = smoothstep(0.35, 0.65, uHappy);
    for (float s = -1.0; s < 2.0; s += 2.0) {
      // the eye on the far side gets a little smaller, as if the face were a ball
      float near = uPix > 0.5 ? 1.0 : 1.0 + s * uLook.x * 0.1;
      vec2 e = (q - snap(vec2(s * uEyeGap, 0.16)) - shift) / near;
      float open = max(0.07, 1.0 - uBlink);
      vec2 b = uEye.xy * vec2(1.0 + uPoke * 0.12 + uBlink * 0.1, open * (1.0 + uPoke * 0.25));
      float eye = box(e, b, min(b.x, b.y) * uEye.z * (uPix > 0.5 ? 0.45 : 1.0));
      float slope = mix(uSlope, -0.5, uSad) + uSmug * 0.25;
      float lid = uLid * (1.0 - uSad) + uSad * 0.16 + uSmug * 0.16 - uPoke * 0.3;
      eye = max(eye, e.y - (uEye.y * (1.0 - 2.0 * max(lid, -0.2)) + slope * e.x * s));
      vec2 a = e + vec2(0.0, uEye.x * 0.6);
      float arch = max(abs(length(a) - uEye.x * 1.35) - 0.07, -a.y + uEye.x * 0.25);
      d = min(d, mix(eye, arch, happy));
    }
    vec2 m = q - snap(vec2(uSmug * 0.1, -0.42)) - snap(shift * 0.8);
    float w = uMouthW * (1.0 + 0.3 * uHappy) * (uPix > 0.5 ? 1.2 : 1.0);
    float curve = mix(uSmile + uSmug * 0.5, 1.0, uHappy) - uSad * (uSmile + 0.9);
    float k = clamp(m.x / w, -1.0, 1.0);
    float bend = uPix > 0.5 ? mix(1.5, 0.75, max(happy, uSad)) : 0.7;
    float y = m.y - curve * w * (k * k - 0.5) * bend - uSmug * m.x * 0.35;
    float beat = 0.35 + 0.65 * noise(vec2(uTime * 11.0, uSide * 7.0));
    float open = (uTalk * beat * 0.15 + uHappy * 0.12 + uPoke * 0.14) * (1.0 - k * k);
    // round the ends of the line
    float line = length(vec2(max(abs(m.x) - w + 0.04, 0.0), max(abs(y) - open, 0.0))) - 0.042;
    return min(d, line);
  }

  float single(vec2 q) {
    vec2 e = q - uLook * 0.16;
    float open = max(0.07, 1.0 - max(uBlink, uSad * 0.6));
    float ball = length(e / vec2(1.0, open)) - 0.56;
    float pupil = length(e - uLook * 0.24) - 0.24 * (1.0 - uPoke * 0.4);
    float arch = max(abs(length(q + vec2(0.0, 0.25)) - 0.5) - 0.09, -q.y);
    return mix(max(ball, -pupil), arch, smoothstep(0.4, 0.6, uHappy));
  }

  #if STYLE == 3
    #define shape single
  #else
    #define shape face
  #endif

  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uHalf;
    float rim = box(p, uHalf, uCorner);
    float inside = smoothstep(0.0, -fwidth(rim) * 1.5, rim);
    if (inside <= 0.0) discard;

    // switching on: the picture opens from a line
    float openY = smoothstep(0.0, 0.75, uPower);
    vec2 q = vec2(p.x, p.y / max(openY, 0.004));
    float on = step(abs(q.y), uHalf.y) * step(0.001, uPower);

    float tear = step(1.0 - uGlitch * 0.55 * uPix, hash(vec2(floor(q.y * 9.0), floor(uTime * 16.0))));
    q.x += tear * (hash(vec2(floor(uTime * 16.0), floor(q.y * 9.0))) - 0.5) * 0.7;

    // the face shrinks into a corner when the answer is being typed
    vec3 placed = mix(uFaceA, uFaceB, uType);
    vec2 fq = (q - placed.xy) / max(placed.z, 0.001);
    float soft = fwidth(fq.y) * 0.9;

    #if STYLE == 0
      // thinking: each screen shows half of one shared face
      fq.x += uSide * uSeam * uThink;
      fq /= 1.0 + 0.35 * uThink;
    #endif

    vec2 id = floor(fq * uGrid);
    vec2 c = uPix > 0.5 ? (id + 0.5) / uGrid : fq;
    float f;
    #if STYLE == 1
      float rows = uPix > 0.5 ? uGrid : 17.0;
      float row = floor(c.y * rows);
      float gust = uThink * 1.5 + uPoke * 0.6;
      float push = (noise(vec2(row * 0.37, uTime * 2.6)) - 0.5) * 0.7 * gust;
      f = smoothstep(soft, -soft, shape(c + snap(vec2(push, 0.0))));
      float tail = 0.0;
      for (float i = 1.0; i < 6.0; i++) tail = max(tail, smoothstep(soft, -soft, shape(c + snap(vec2(push + i * 0.13 * gust, 0.0)))) * (1.0 - i / 6.0));
      f = max(f, tail * 0.55 * step(0.01, gust));
      float line = smoothstep(0.5, 0.34, abs(fract(c.y * rows) - 0.5));
      if (uPix < 0.5) f *= mix(1.0, line, smoothstep(0.0, 0.5, uThink));
    #elif STYLE == 2
      vec2 drift = vec2(noise(c * 2.6 + uTime * 0.7), noise(c * 2.6 - uTime * 0.6 + 9.0)) - 0.5;
      f = smoothstep(soft, -soft, shape(c + snap(drift * uPoke * 0.3)));
      if (uPix > 0.5) f = step(0.5, smoothstep(soft, -soft, shape(c + snap(drift * uThink * 1.5))));
      else if (uThink > 0.001) {
        float s = 11.0;
        vec2 r = vec2(1.0, 1.7320508), h = r * 0.5, g = fq * s;
        vec2 ca = mod(g, r) - h, cb = mod(g - h, r) - h;
        vec2 l = dot(ca, ca) < dot(cb, cb) ? ca : cb;
        vec2 cell = (g - l) / s;
        float wave = 0.5 + 0.5 * sin(length(cell) * 7.0 - uTime * 5.0);
        float size = 0.06 + 0.3 * wave * smoothstep(1.0, 0.2, length(cell));
        f = mix(f, smoothstep(size + soft * s, size - soft * s, length(l)), uThink);
      }
    #else
      f = smoothstep(soft, -soft, shape(c));
    #endif

    vec3 ink = mix(vec3(0.92, 0.94, 1.0), uColor * 1.7 + 0.22, uPix);
    vec3 back = mix(vec3(0.006, 0.007, 0.01), uColor * 0.035, uPix);
    float flip = uInvert * (1.0 - uThink);
    vec3 col = mix(mix(back, ink, f), mix(mix(ink * 0.9, uColor * 0.8, uPix), vec3(0.008), f), flip);
    if (uPix > 0.5) {
      f = step(0.5, f);
      col = mix(mix(back, ink, f), mix(uColor * 0.75, back, f), flip);
      // a hairline between pixels, which fades when they get tiny
      vec2 l = abs(fract(fq * uGrid) - 0.5);
      float aa = fwidth(fq.y) * uGrid;
      col *= mix(1.0, 0.45 + 0.55 * smoothstep(0.5, 0.5 - aa * 1.4, max(l.x, l.y)), smoothstep(0.4, 0.2, aa));
    }
    float present = step(0.02, placed.z) * (1.0 - uLost);
    col = mix(back, col, present);

    // typed answer: red is text, green marks code and the cursor
    vec2 t = (q / uHalf * 0.5 + 0.5 - uTextRect.xy) / uTextRect.zw;
    if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) {
      vec2 letters = texture2D(uText, t).rg;
      col = mix(col, mix(mix(vec3(0.86, 0.88, 0.93), uColor + 0.35, uPix), uColor * 1.2 + 0.12, letters.g), letters.r * uType);
    }
    float snow = hash(floor(q * 50.0) + floor(uTime * 16.0));
    col += uColor * snow * (0.1 * uLost + 0.2 * uGlitch) * uPix;

    // arcade: the finish of a tube monitor, fine scanlines and darker corners
    vec2 v = p / uHalf;
    // the line count follows the screen's size; lines fade out before they get fine enough to shimmer
    float lines = vUv.y * uGrid * 9.0;
    float scan = 1.0 - 0.16 * smoothstep(0.55, 0.25, fwidth(lines)) * (0.5 + 0.5 * sin(lines * 6.28318));
    float vignette = 1.0 - 0.32 * pow(dot(v * v, vec2(0.5)), 1.5);
    col *= mix(1.0, scan * vignette, uPix);

    col *= on * (0.3 + 0.7 * uPower) * inside;
    col += (1.0 - openY) * step(0.001, uPower) * on * 0.8;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
blank.needsUpdate = true

export function createFace({ style, half, corner, color, text, grid, ...look }) {
  const u = {
    uHalf: new THREE.Vector2(...half),
    uCorner: corner,
    uTime: 0, uPower: 0, uType: 0, uThink: 0, uHappy: 0, uSad: 0, uSmug: 0, uTalk: 0,
    uGlitch: 0, uLost: 0, uBlink: 0, uPoke: 0, uPix: 0,
    uGrid: grid,
    uLook: new THREE.Vector2(),
    uColor: new THREE.Color(color),
    uSide: look.side ?? 0,
    uSeam: look.seam ?? 0,
    uInvert: look.invert ?? 0,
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
    defines: { STYLE: style },
    uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
    vertexShader,
    fragmentShader,
  })
}
