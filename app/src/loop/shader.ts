// The mark as light. Its outer edge grows from 1.28 to 2 times the inner
// radius in one turn, so a copy at twice the size continues exactly where this
// one ends. Echoes use that: each is the same outline, always growing into the
// next size up.

export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

export const FRAGMENT = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;     // canvas, device px
uniform vec2 uCenter;   // device px, y up
uniform float uRadius;  // inner radius, device px
uniform float uTime;    // laps
uniform float uEcho;    // strength of the copies around the ring
uniform float uGrain;
uniform float uDpr;
uniform float uBoost;   // 0 idle, 1 while an owner is running
uniform float uAlpha;   // 1: transparent background

const float TAU = 6.28318530718;
const float SEAM = 0.6112;            // angle of the step, radians
const float START = 1.278;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// x: distance to the outline, y: +1 in the body, z: turn position 0..1
vec3 mark(vec2 p) {
  float r = length(p);
  float t = fract((SEAM - atan(p.y, p.x)) / TAU);
  float outer = mix(START, 2.0, t);
  vec2 dir = vec2(cos(SEAM), sin(SEAM));
  float d = min(abs(r - outer) * 0.993, abs(r - 1.0));
  d = min(d, segment(p, dir * START, dir * 2.0));
  return vec3(d, (r > 1.0 && r < outer) ? 1.0 : -1.0, t);
}

// Cold where a lap begins, white-hot where it closes.
vec3 heat(float h) {
  vec3 c = mix(vec3(0.05, 0.07, 0.42), vec3(0.16, 0.30, 1.0), smoothstep(0.0, 0.42, h));
  c = mix(c, vec3(0.62, 0.72, 1.0), smoothstep(0.35, 0.72, h));
  c = mix(c, vec3(1.0, 0.86, 0.74), smoothstep(0.68, 0.88, h));
  return mix(c, vec3(1.0, 0.42, 0.16), smoothstep(0.88, 1.02, h));
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
  float r = length(p);
  float px = 1.0 / uRadius;
  float lap = fract(uTime);
  vec3 m = mark(p);
  float d = m.x, t = m.z;

  // The light runs one lap and speeds up as it goes. Everything that depends on
  // the angle is continuous all the way round, or the glow shows a hard wedge.
  float head = lap * lap * (1.6 - 0.6 * lap);
  float behind = fract(head - t);
  float trail = exp(-behind * 4.2) * smoothstep(0.0, 0.05, behind);
  float flash = exp(-lap * 5.0) * smoothstep(0.0, 0.03, lap) + smoothstep(0.93, 1.0, lap);
  vec2 dir = vec2(cos(SEAM), sin(SEAM));
  vec2 toSeam = p - dir * 1.66;
  float atSeam = exp(-dot(toSeam, toSeam) * 1.1);
  float facing = 0.5 + 0.5 * dot(p / max(r, 0.001), vec2(cos(SEAM + 0.45), sin(SEAM + 0.45)));

  float warm = clamp(atSeam * (0.78 + 0.35 * flash), 0.0, 1.0);
  float h = clamp(0.24 + 0.34 * facing * facing + 0.2 * trail * smoothstep(0.4, 1.0, r), 0.0, 0.7);
  vec3 tint = mix(heat(h), vec3(1.0, 0.36, 0.10), smoothstep(0.12, 0.85, warm));
  float lit = 0.34 + 0.5 * facing + (0.7 + 0.5 * uBoost) * trail + atSeam * (0.85 + 1.5 * flash);

  // Rim: a hard line, a tight halo, and a wide spill that is weaker inside.
  float line = smoothstep(1.7 * px * uDpr + 0.004, 0.0, d - 0.007);
  float halo = exp(-d * 13.0) * 0.62;
  float inside = m.y > 0.0 ? 1.0 : 0.0;
  float spill = 0.052 / (d + 0.085) * exp(-d * 1.05) * mix(1.0, 0.5, inside * smoothstep(0.0, 0.1, d));
  vec3 col = tint * lit * (halo + spill);
  col += mix(tint, vec3(1.0), 0.78) * line * min(0.35 + lit, 1.7);
  // The hole is the darkest place, like the middle of an eclipse.
  col *= mix(0.32, 1.0, smoothstep(0.35, 0.98, r));

  for (int k = -3; k <= 2; k++) {
    float size = exp2(float(k) + lap);
    vec3 e = mark(p / size);
    float ed = e.x * size;
    float level = float(k) + lap;               // 0 is the ring itself
    float near = level < 0.0 ? exp(level * 0.95) : exp(-level * 0.85);
    float born = smoothstep(-3.0, -1.4, level) * smoothstep(3.0, 1.8, level);
    float w = 0.75 * px * uDpr + 0.0028 * size;
    float g = exp(-ed / w) * 0.75 + 0.02 * size / (ed + 0.06 * size) * exp(-ed * 2.0 / size);
    vec3 echo = mix(heat(0.30 + 0.25 * facing), vec3(1.0, 0.45, 0.18), smoothstep(0.55, 1.0, facing) * 0.75);
    col += echo * g * near * born * uEcho * (0.16 + 0.75 * facing * facing);
  }

  float grain = hash(floor(gl_FragCoord.xy / max(1.0, uDpr * 0.6)) + floor(uTime * 90.0) * 17.0) - 0.5;
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  col *= 1.0 + grain * uGrain * 0.95;
  col += grain * uGrain * 0.07 * smoothstep(0.0, 0.05, lum);
  col = 1.0 - exp(-max(col, 0.0) * 1.35);

  vec2 uv = gl_FragCoord.xy / uSize;
  float a = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  if (uAlpha > 0.5) color = vec4(col, a);
  else color = vec4(vec3(0.027, 0.028, 0.036) * (1.0 - a) + col, 1.0);
}`;


/** The method spiral: the same doubling per lap, drawn as far as `uProgress`. */
export const SPIRAL = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;
uniform vec2 uCenter;
uniform float uRadius;     // radius where the spiral starts, device px
uniform float uTime;       // seconds
uniform float uDpr;
uniform float uProgress;   // turns drawn so far
uniform float uTotal;      // turns in the whole spiral
uniform float uStep;       // turns between two changes
uniform float uArrive;     // seconds since the light reached the current change
uniform float uSeg[24];    // 1 kept, 0 reverted, for the stretch before each node

const float TAU = 6.28318530718;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 at(float turn) {
  float a = 2.1 - turn * TAU;
  return exp2(turn) * vec2(cos(a), sin(a));
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
  float r = length(p);
  float px = uDpr / uRadius;
  float base = fract((2.1 - atan(p.y, p.x)) / TAU);
  vec2 headAt = at(uProgress);
  float toHead = length(p - headAt);
  vec3 col = vec3(0.0);

  for (int k = 0; k < 5; k++) {
    float turn = base + float(k);
    if (turn > uTotal + 1.0) break;
    float rk = exp2(turn);
    float d = abs(r - rk) * 0.994;
    // Past either end, fade out instead of cutting the glow.
    float over = max(turn - uProgress, 0.0) * TAU * rk;
    float full = max(turn - uTotal, 0.0) * TAU * rk;
    float dd = length(vec2(d, over));

    // The road ahead: barely there.
    col += vec3(0.20, 0.24, 0.42) * smoothstep(1.3 * px, 0.0, length(vec2(d, full))) * 0.5;

    int seg = int(clamp(floor(turn / uStep), 0.0, 23.0));
    float kept = mix(0.25, 1.0, uSeg[seg]);
    // The line changes at the node; its glow has to ease across, or it shows a wedge.
    float along = turn / uStep;
    int nearest = int(clamp(floor(along + 0.5), 1.0, 23.0));
    float ease = smoothstep(-0.5, 0.5, along - float(nearest));
    float keptGlow = mix(0.25, 1.0, mix(uSeg[nearest - 1], uSeg[nearest], ease));
    float age = clamp(turn / max(uProgress, 0.001), 0.0, 1.0);
    vec3 tint = mix(vec3(0.12, 0.22, 1.0), vec3(0.62, 0.74, 1.0), smoothstep(0.1, 0.85, age));
    tint = mix(tint, vec3(1.0, 0.42, 0.13), smoothstep(uProgress - 0.30, uProgress, turn));
    float flow = 0.72 + 0.28 * sin((turn * 5.0 - uTime * 0.9) * TAU * 0.5);
    // Glow is measured in screen pixels so the small inner laps shine as well.
    float q = dd / px;
    float size = mix(0.65, 1.25, age);
    float glow = exp(-q / (7.0 * size)) * 0.62 + 5.0 * size / (q + 9.0) * exp(-q / (46.0 * size)) * 0.62;
    float lineCore = smoothstep(1.9 * size + 0.5, 0.5 * size, q);
    col += tint * glow * keptGlow * flow * (0.42 + 0.75 * age);
    col += mix(tint, vec3(1.0), 0.75) * lineCore * kept * (0.6 + 0.8 * age);
  }

  float q = toHead / px;
  float pulse = 0.85 + 0.15 * sin(uTime * 2.6);
  col += vec3(1.0, 0.36, 0.10) * (15.0 / (q + 13.0)) * exp(-q / 62.0) * pulse;
  // A change has just landed: one wave runs out from it.
  float wave = abs(q - 210.0 * (1.0 - exp(-uArrive * 1.9)));
  float fade = exp(-uArrive * 2.4) * smoothstep(0.0, 0.08, uArrive);
  col += vec3(1.0, 0.52, 0.26) * fade * (exp(-wave / 2.2) * 0.9 + exp(-wave / 16.0) * 0.35);

  float grain = hash(floor(gl_FragCoord.xy / max(1.0, uDpr * 0.6)) + floor(uTime * 14.0) * 17.0) - 0.5;
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  col *= 1.0 + grain * 0.95;
  col += grain * 0.05 * smoothstep(0.0, 0.05, lum);
  col = 1.0 - exp(-max(col, 0.0) * 1.35);
  color = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
}`;
