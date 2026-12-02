import{r as S,j as I}from"./vendor-react-GxMAwJfR.js";const C={viewportWidth:620,viewportHeight:620,size:.55,background:"#000000",center:"#1a4fe6",glass:"#4fa8ff",rim:"#92dcff",plasma:"#6fd0ff",accent:"#ff8fc8",energy:.4,swirl:0,glow:.55,speed:1,detail:"high",animate:!0,interactive:!0},z={high:{steps:36,maxSide:1100},balanced:{steps:22,maxSide:640}},W=`#version 300 es
in vec2 a; out vec2 vUv;
void main(){ vUv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`,j=`#version 300 es
precision highp float;
uniform float uZ, uN, uP;
out vec4 o;
vec3 grad(vec3 i, float s){
i = mod(i, uP);
vec3 h = fract(sin(vec3(dot(i, vec3(127.1, 311.7, 74.7)), dot(i, vec3(269.5, 183.3, 246.1)), dot(i, vec3(113.5, 271.9, 124.6))) + s * 17.31) * 43758.5453);
return normalize(h * 2.0 - 1.0 + 1e-5);
}
float pn(vec3 p, float s){
vec3 i = floor(p), f = fract(p);
vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
float n000 = dot(grad(i, s), f);
float n100 = dot(grad(i + vec3(1, 0, 0), s), f - vec3(1, 0, 0));
float n010 = dot(grad(i + vec3(0, 1, 0), s), f - vec3(0, 1, 0));
float n110 = dot(grad(i + vec3(1, 1, 0), s), f - vec3(1, 1, 0));
float n001 = dot(grad(i + vec3(0, 0, 1), s), f - vec3(0, 0, 1));
float n101 = dot(grad(i + vec3(1, 0, 1), s), f - vec3(1, 0, 1));
float n011 = dot(grad(i + vec3(0, 1, 1), s), f - vec3(0, 1, 1));
float n111 = dot(grad(i + vec3(1, 1, 1), s), f - vec3(1, 1, 1));
return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y), mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
void main(){
vec3 p = vec3(gl_FragCoord.xy, uZ + 0.5) / uN * uP;
o = clamp(vec4(pn(p, 0.0), pn(p, 1.0), pn(p, 2.0), pn(p, 3.0)) * 0.8 + 0.5, 0.0, 1.0);
}`,q=`#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec2 uRes;
uniform float uTime, uLevel, uEnergy, uWarm, uSwirl, uSpin, uSteps, uEnc, uS;
uniform float uDetail, uLineW, uCore;   // web scale, strand width and core weight; 1 = the full-size orb
uniform vec3 uDeep, uBody, uGlow, uPlasma, uAccent, uBg;
out vec4 o;

const float IOR = 1.45;
const float RI = 0.9;        // inner radius of the glass shell (outer radius is 1)
const float CAM = 4.0;       // camera distance

float T;
mat3 ROT;
vec3 cDeep, cBody, cGlow, cPlasma, cAccent, cHot;

vec4 nz(vec3 p){ return (texture(uNoise, p * (1.0 / 12.0)) - 0.5) * 2.5; }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
vec3 tint(vec3 c, vec3 w){ return mix(c, w, uWarm); }
vec3 sat(vec3 c, float k){ return max(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, k), 0.0); }

// Soft light filling the gas: the white-hot core, radial streaks and faint crackle.
vec3 plasma(vec3 p){
vec3 q = ROT * (p / RI);
float r = length(q);
vec3 dir = q / max(r, 1e-3);
vec4 c = nz(q * 4.0 + vec3(T * 0.11, T * 0.07, 0.0) + 3.7);
float fn = nz(dir * 11.0 * uDetail + vec3(0.0, 0.0, T * 0.12)).y;                          // radial streaks
float fib = exp(-fn * fn * 160.0 / (uLineW * uLineW)) * exp(-r * 3.0) * smoothstep(0.03, 0.12, r);
float haze = exp(-pow(r / 0.7, 2.0)) * (0.05 + 0.18 * exp(-abs(c.x) * 10.0));
float core = exp(-r * r * 90.0) * 3.5 + exp(-r * r * 16.0) * 0.3;
float drive = 1.0 + 0.9 * uEnergy + 1.8 * uLevel;
return cPlasma * haze * drive * uCore
     + mix(cPlasma, cHot, 0.35) * fib * 2.4 * drive
     + cHot * core * uCore * (0.8 + 0.5 * uEnergy + 1.4 * uLevel);
}

vec3 march(vec3 ro, vec3 rd, float len, float n, float jit){
float dt = len / n;
vec3 acc = vec3(0.0);
for (int i = 0; i < 128; i++) {
  if (float(i) >= n) break;
  acc += plasma(ro + rd * (dt * (float(i) + jit)));
}
return acc * dt;
}

// Anti-aliased line where a noise field crosses zero, plus a soft glow around it.
float line(float n, float w){ float fw = fwidth(n); return 1.0 - smoothstep(w, w + fw * 1.2 + 1e-4, abs(n)) + exp(-abs(n) * 9.0) * 0.12; }

// The electric web: crisp lines drawn on a thin shell. dir is the point on the shell.
float web(vec3 dir, float seed, float scale, float open){
vec3 x = dir * scale * uDetail + seed;
vec4 w = nz(x * 0.5 + vec3(0.0, T * 0.03, T * 0.02));
x += w.xyz * 0.45;
float n1 = nz(x + vec3(T * 0.05, 0.0, -T * 0.03)).x;
float n2 = nz(x * 2.2 + vec3(0.0, -T * 0.07, T * 0.04) + 7.1).y;
float n3 = nz(x * 5.0 + vec3(T * 0.1, T * 0.06, 0.0) + 3.7).z;
float l1 = line(n1, 0.035 * uLineW), l2 = line(n2, 0.03 * uLineW), l3 = line(n3, 0.03 * uLineW);
float lit = 0.35 + 1.3 * smoothstep(-0.3, 0.7, w.w);                             // some strands burn brighter
float holes = smoothstep(-0.05, 0.3, nz(x * 0.8 + 11.3).w + 0.5 - open);
return ((l1 + l2 * 0.7) * lit + l3 * 0.45 * (0.25 + l1 + l2) + 0.012) * holes;
}

// All shells crossed by the ray segment [ro, ro + rd * len]; front and back crossings both glow.
vec3 shells(vec3 ro, vec3 rd, float len){
vec3 acc = vec3(0.0);
for (int k = 0; k < 4; k++) {
  float fk = float(k);
  float R = 0.3 + 0.17 * fk + 0.045 * nz(rd * 2.3 + vec3(fk * 3.1, 0.0, T * 0.05)).x;   // wobble so no shell draws a perfect circle
  float b = dot(ro, rd), h = b * b - (dot(ro, ro) - R * R);
  if (h <= 0.0) continue;
  float sq = sqrt(h);
  float bright = (1.6 - 0.32 * fk) * (1.0 + 0.9 * uEnergy + 1.8 * uLevel);
  mat3 rot = ROT * rotY(fk * 1.7 + T * 0.02 * fk);
  for (int j = 0; j < 2; j++) {
    float t = j == 0 ? -b - sq : -b + sq;
    if (t < 0.0 || t > len) continue;
    vec3 n = (ro + rd * t) / R;
    float cv = abs(dot(rd, n));
    float slant = min(1.0 / max(cv, 0.08), 2.5) * smoothstep(0.0, 0.3 + 0.25 * (1.0 - fk / 3.0), cv);      // brighter when slanted, but fade the shell's own outline
    float e = web(rot * n, fk * 5.3, 1.6 + fk * 0.35, fk * 0.22) * bright * slant * 0.3 * (j == 0 ? 1.0 : 0.65);
    acc += mix(cPlasma, cHot, clamp(0.55 - fk * 0.18, 0.0, 1.0)) * e;
  }
}
return acc;
}

// A dark studio: a big softbox up-left, a thin strip light on the right, the orb's own glow below.
vec3 env(vec3 d){
vec3 c = vec3(0.0);
vec3 L = normalize(vec3(-0.55, 0.72, 0.45));
vec3 U = normalize(cross(L, vec3(0.0, 0.0, 1.0))), V = cross(U, L);
float k = dot(d, L);
vec2 sp = vec2(dot(d, U), dot(d, V)) / max(k, 1e-3);
c += vec3(0.95, 0.97, 1.0) * step(0.0, k) * (1.0 - smoothstep(0.3, 0.38, abs(sp.x))) * (1.0 - smoothstep(0.14, 0.2, abs(sp.y))) * 1.4;
vec3 L2 = normalize(vec3(0.92, -0.1, 0.38));
vec3 V2 = normalize(cross(L2, vec3(0.0, 1.0, 0.0)));
float k2 = dot(d, L2);
vec2 sp2 = vec2(d.y, dot(d, V2)) / max(k2, 1e-3);
c += mix(vec3(1.0), cGlow, 0.5) * step(0.0, k2) * (1.0 - smoothstep(0.5, 0.75, abs(sp2.x))) * (1.0 - smoothstep(0.025, 0.05, abs(sp2.y))) * 1.1;
c += cGlow * smoothstep(0.0, -0.8, d.y) * 0.18;
return c;
}

void main(){
vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
float px = 2.0 / uRes.y;
T = uTime;
ROT = rotY(T * 0.07 + uSpin * 2.0 + uSwirl * 0.0) * rotX(0.35 + 0.12 * sin(T * 0.13));

cDeep   = tint(uDeep,   vec3(0.30, 0.12, 0.04));
cBody   = tint(uBody,   vec3(0.62, 0.34, 0.14));
cGlow   = tint(uGlow,   vec3(1.00, 0.62, 0.28));
cPlasma = tint(sat(uPlasma, 1.6), vec3(1.00, 0.68, 0.32));
cAccent = tint(uAccent, vec3(1.00, 0.85, 0.60));
cHot    = tint(mix(uGlow, vec3(1.0), 0.85), vec3(1.00, 0.94, 0.84));

float r2d = length(uv);
float cov = clamp((uS - r2d) / px + 0.5, 0.0, 1.0);
vec3 col = vec3(0.0);
if (cov > 0.0) {
  vec2 us = uv * min(1.0, (uS - px * 0.5) / max(r2d, 1e-5));     // keep edge pixels on the sphere
  float tanA = 1.0 / sqrt(CAM * CAM - 1.0);
  vec3 ro = vec3(0.0, 0.0, CAM);
  vec3 rd = normalize(vec3(us * (tanA / uS), -1.0));
  float b = dot(ro, rd), h = max(b * b - (dot(ro, ro) - 1.0), 0.0);
  vec3 P1 = ro + rd * (-b - sqrt(h));
  vec3 N1 = normalize(P1 + 0.03 * nz(P1 * 2.2 + vec3(0.0, T * 0.08, 0.0)).xyz);   // glass is not perfectly round
  float cosi = clamp(-dot(rd, N1), 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - cosi, 5.0);
  vec3 refl = env(reflect(rd, N1));
  vec3 T1 = refract(rd, N1, 1.0 / IOR);
  float jit = hash12(gl_FragCoord.xy);

  float ang = atan(P1.y, P1.x);
  vec2 ring = vec2(cos(ang), sin(ang));
  float caus = nz(vec3(ring * 1.4, T * 0.22 + 3.0)).x;                     // caustic patches travelling round the rim
  float lit = 0.45 + 1.4 * smoothstep(-0.1, 0.7, caus);

  float b2 = dot(P1, T1), h2 = b2 * b2 - (dot(P1, P1) - RI * RI);
  float tIn = -b2 - sqrt(max(h2, 0.0));
  vec3 inside = vec3(0.0);
  if (h2 > 0.0 && tIn > 0.0) {
    vec3 P2 = P1 + T1 * tIn;
    vec3 T2 = refract(T1, P2 / RI, IOR);
    if (dot(T2, T2) > 1e-4) {
      float len = -2.0 * dot(P2, T2);
      inside = march(P2, T2, len, uSteps, jit) + shells(P2, T2, len);
      vec3 P3 = P2 + T2 * len;
      vec3 n3 = P3 / RI;
      vec3 R3 = reflect(T2, n3);
      float F3 = 0.035 + 0.965 * pow(1.0 - clamp(dot(T2, n3), 0.0, 1.0), 5.0);
      float len3 = -2.0 * dot(P3, R3);
      inside += (march(P3, R3, len3, max(6.0, floor(uSteps * 0.3)), jit) + shells(P3, R3, len3)) * F3 * 2.6;
      // Sparks: tiny points scattered in the gas, seen through the refraction.
      vec2 g = (ROT * P2).xy * 22.0 * uDetail;
      vec2 id = floor(g), f = fract(g) - 0.5;
      float hs = hash12(id);
      vec2 off = vec2(hash12(id + 7.3), hash12(id + 1.9)) - 0.5;
      vec2 sd = f - off * 0.7;
      float spark = step(0.86, hs) * exp(-dot(sd, sd) * 160.0) * (0.5 + 0.5 * sin(T * 3.0 + hs * 60.0));
      inside += mix(cHot, cAccent, step(0.95, hs)) * spark * 1.4 * smoothstep(0.95, 0.4, length(P2.xy));
    }
  }
  // Dark tinted glass behind the plasma, then a thin rim that the plasma light leaks into.
  float e = clamp(r2d / uS, 0.0, 1.0);
  inside = inside * mix(vec3(1.0), cBody, 0.25) + uBg * 0.7 + cDeep * 0.07 * (1.0 + uEnergy);
  float rim = pow(e, 10.0) * 0.55 + pow(e, 40.0) * 1.6;
  vec3 rimCol = mix(cBody, cGlow, 0.6) * rim * lit * (0.8 + 0.5 * uEnergy + 1.0 * uLevel);
  col = refl * F + (1.0 - F) * (inside + rimCol);
}
o = vec4(col * cov * uEnc, cov);
}`,H=`#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uPre, uThresh;
in vec2 vUv; out vec4 o;
vec3 s(vec2 d){ return texture(uTex, vUv + d * uTexel).rgb; }
void main(){
vec3 c = s(vec2(0.0)) * 0.125
  + (s(vec2(-2.0, 2.0)) + s(vec2(2.0, 2.0)) + s(vec2(-2.0, -2.0)) + s(vec2(2.0, -2.0))) * 0.03125
  + (s(vec2(0.0, 2.0)) + s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0))) * 0.0625
  + (s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)) + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0))) * 0.125;
if (uPre > 0.5) {
  float br = max(c.r, max(c.g, c.b));
  float k = clamp(br - uThresh * 0.5, 0.0, uThresh); k = k * k / (2.0 * uThresh + 1e-5);
  c *= max(k, br - uThresh) / max(br, 1e-5);
}
o = vec4(c, 1.0);
}`,V=`#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUv; out vec4 o;
vec3 s(vec2 d){ return texture(uTex, vUv + d * uTexel).rgb; }
void main(){
vec3 c = s(vec2(0.0)) * 4.0
  + (s(vec2(0.0, 1.0)) + s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0))) * 2.0
  + (s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)) + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)));
o = vec4(c / 16.0, 1.0);
}`,Y=`#version 300 es
precision highp float;
uniform sampler2D uScene, uBloom; uniform float uBloomK, uExposure, uDec;
in vec2 vUv; out vec4 o;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
vec4 sc = texture(uScene, vUv);
float fade = 1.0 - smoothstep(0.62, 0.98, length(vUv * 2.0 - 1.0));  // halo dies out before the canvas edge, never a square
vec3 hdr = (sc.rgb + texture(uBloom, vUv).rgb * uBloomK * fade) * uDec;
vec3 m = 1.0 - exp(-hdr * uExposure);
float lit = max(m.r, max(m.g, m.b));
m += (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * smoothstep(0.004, 0.03, lit);   // dither only where there is light
m = max(m, 0.0);
o = vec4(m, clamp(max(sc.a, max(m.r, max(m.g, m.b))), 0.0, 1.0));
}`,_=t=>{const e=/^#[0-9a-f]{6}$/i.test(t)?t:"#000000";return[1,3,5].map(o=>parseInt(e.slice(o,o+2),16)/255)};function K(t){const e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,powerPreference:"high-performance"});if(!e)return null;let o=null,a=!1,c=1,h=0,p=0;function A(){const r=!!e.getExtension("EXT_color_buffer_float"),l=r?[e.RGBA16F,e.HALF_FLOAT]:[e.RGBA8,e.UNSIGNED_BYTE],m=(v,s)=>{const u=e.createShader(v);if(e.shaderSource(u,s),e.compileShader(u),!e.getShaderParameter(u,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(u));return u},T=m(e.VERTEX_SHADER,W),d=v=>{const s=e.createProgram();if(e.attachShader(s,T),e.attachShader(s,m(e.FRAGMENT_SHADER,v)),e.bindAttribLocation(s,0,"a"),e.linkProgram(s),!e.getProgramParameter(s,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(s));const u={},U=e.getProgramParameter(s,e.ACTIVE_UNIFORMS);for(let k=0;k<U;k++){const x=e.getActiveUniform(s,k).name;u[x]=e.getUniformLocation(s,x)}return{p:s,u}},g={noise:d(j),scene:d(q),down:d(H),up:d(V),comp:d(Y)},E=e.createVertexArray();e.bindVertexArray(E),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);const n=96,b=e.createTexture();e.bindTexture(e.TEXTURE_3D,b),e.texImage3D(e.TEXTURE_3D,0,l[0],n,n,n,0,e.RGBA,l[1],null);for(const[v,s]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.REPEAT],[e.TEXTURE_WRAP_T,e.REPEAT],[e.TEXTURE_WRAP_R,e.REPEAT]])e.texParameteri(e.TEXTURE_3D,v,s);const f=e.createFramebuffer();e.bindFramebuffer(e.FRAMEBUFFER,f),e.viewport(0,0,n,n),e.useProgram(g.noise.p),e.uniform1f(g.noise.u.uN,n),e.uniform1f(g.noise.u.uP,12);for(let v=0;v<n;v++)e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,b,0,v),e.uniform1f(g.noise.u.uZ,v),e.drawArrays(e.TRIANGLES,0,3);e.bindFramebuffer(e.FRAMEBUFFER,null),o={P:g,FMT:l,enc:r?1:.125,targets:null,key:"",noise:b}}function w(r,l){const m=e.createTexture();e.bindTexture(e.TEXTURE_2D,m),e.texImage2D(e.TEXTURE_2D,0,o.FMT[0],r,l,0,e.RGBA,o.FMT[1],null);for(const[d,g]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE],[e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE]])e.texParameteri(e.TEXTURE_2D,d,g);const T=e.createFramebuffer();return e.bindFramebuffer(e.FRAMEBUFFER,T),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,m,0),{tex:m,fb:T,w:r,h:l}}function R(r,l){const m=r+"x"+l;if(o.key===m)return;if(o.targets)for(const E of[o.targets.scene,...o.targets.mips])e.deleteTexture(E.tex),e.deleteFramebuffer(E.fb);const T=[];let d=r,g=l;for(let E=0;E<6&&Math.min(d,g)>8;E++)d=Math.max(1,d>>1),g=Math.max(1,g>>1),T.push(w(d,g));o.targets={scene:w(r,l),mips:T},o.key=m}const L=(r,l)=>{e.useProgram(r.p),e.bindFramebuffer(e.FRAMEBUFFER,l?l.fb:null),e.viewport(0,0,l?l.w:t.width,l?l.h:t.height)},i=(r,l,m)=>{e.activeTexture(e.TEXTURE0+r),e.bindTexture(e.TEXTURE_2D,l),e.uniform1i(m,r)},F=r=>{r.preventDefault(),a=!0,o=null},y=()=>{a=!1;try{A()}catch{o=null}};t.addEventListener("webglcontextlost",F),t.addEventListener("webglcontextrestored",y);try{A()}catch{return null}return{draw(r){if(a||!o)return!1;const l=Math.min(window.devicePixelRatio||1,2),m=Math.max(2,Math.round(t.clientWidth*l)),T=Math.max(2,Math.round(t.clientHeight*l));(t.width!==m||t.height!==T)&&(t.width=m,t.height=T),r.dt&&(r.dt>1/40?(h+=r.dt,p=0):r.dt<1/55&&(p+=r.dt,h=0),h>.6&&c>.5&&(c=Math.max(.5,c*.85),h=0),p>3&&c<1&&(c=Math.min(1,c*1.1),p=0));const d=Math.min(1,r.maxSide/Math.max(m,T))*c,g=Math.max(16,Math.round(m*d)),E=Math.max(16,Math.round(T*d));R(g,E);const{P:n,targets:b}=o;e.disable(e.BLEND),L(n.scene,b.scene);const f=n.scene.u;e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_3D,o.noise),e.uniform1i(f.uNoise,0),e.uniform2f(f.uRes,g,E),e.uniform1f(f.uTime,r.time),e.uniform1f(f.uLevel,r.level),e.uniform1f(f.uEnergy,r.energy),e.uniform1f(f.uWarm,r.warm??0),e.uniform1f(f.uSwirl,r.swirl),e.uniform1f(f.uSpin,r.spin),e.uniform1f(f.uDetail,r.webScale??1),e.uniform1f(f.uLineW,r.strand??1),e.uniform1f(f.uCore,r.core??1),e.uniform1f(f.uSteps,r.steps),e.uniform1f(f.uEnc,o.enc),e.uniform1f(f.uS,r.sphere);for(const s of["Deep","Body","Glow","Plasma","Accent","Bg"])e.uniform3fv(f["u"+s],r.colors[s]);e.drawArrays(e.TRIANGLES,0,3);let v=b.scene;b.mips.forEach((s,u)=>{L(n.down,s),i(0,v.tex,n.down.u.uTex),e.uniform2f(n.down.u.uTexel,1/v.w,1/v.h),e.uniform1f(n.down.u.uPre,u===0?1:0),e.uniform1f(n.down.u.uThresh,.55*o.enc),e.drawArrays(e.TRIANGLES,0,3),v=s}),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE);for(let s=b.mips.length-2;s>=0;s--){const u=b.mips[s+1];L(n.up,b.mips[s]),i(0,u.tex,n.up.u.uTex),e.uniform2f(n.up.u.uTexel,1/u.w,1/u.h),e.drawArrays(e.TRIANGLES,0,3)}return e.disable(e.BLEND),L(n.comp,null),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),i(0,b.scene.tex,n.comp.u.uScene),i(1,b.mips[0].tex,n.comp.u.uBloom),e.uniform1f(n.comp.u.uBloomK,r.bloom*(1+.6*r.level)),e.uniform1f(n.comp.u.uExposure,1),e.uniform1f(n.comp.u.uDec,1/o.enc),e.drawArrays(e.TRIANGLES,0,3),!0},dispose(){var r;t.removeEventListener("webglcontextlost",F),t.removeEventListener("webglcontextrestored",y),(r=e.getExtension("WEBGL_lose_context"))==null||r.loseContext(),o=null}}}function Z(t,e){var k;let o=!1,a={...C,...e};const c=t.querySelector(".pob-stage"),h=t.querySelector(".pob-status");t.removeAttribute("data-ready"),t.removeAttribute("data-fallback"),h&&(h.textContent="");const p=document.createElement("canvas");Object.assign(p.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%, -50%)",display:"block",background:"transparent"}),p.setAttribute("role","img"),p.setAttribute("aria-label","Glass orb with a glowing plasma core."),c==null||c.append(p);const A=c?K(p):null,w=()=>{p.remove(),t.setAttribute("data-fallback",""),h&&(h.textContent="The orb needs WebGL 2. Enable hardware acceleration and reload to see it.")};if(!A){w();const x=()=>{o=!0,t.removeAttribute("data-fallback"),h&&(h.textContent="")};return x.update=()=>{},x}const R=matchMedia("(prefers-reduced-motion: reduce)"),L={passive:!0},i={energy:a.energy,swirl:a.swirl,level:0,pulse:0,time:5.7,spin:0};let F={},y=0,r=0,l=!1,m=!0;const T=()=>{F={Deep:_(a.center),Body:_(a.glass),Glow:_(a.rim),Plasma:_(a.plasma),Accent:_(a.accent),Bg:_(a.background)}},d=()=>{const x=Math.max(2,Math.min(c.clientWidth,c.clientHeight));p.style.width=p.style.height=x+"px"},g=()=>a.animate&&a.speed>0&&!R.matches&&m&&!document.hidden;function E(x){y=0;const P=r?Math.min(.05,(x-r)/1e3):1/60;r=x;const D=g(),G=a.interactive&&!R.matches;i.pulse*=Math.exp(-P*4);const B=G?Math.max(l?.28:0,i.pulse):0;i.level+=(B-i.level)*(1-Math.exp(-P*(B>i.level?14:4)));const O=1-Math.exp(-P*3.5);i.energy+=(a.energy-i.energy)*O,i.swirl+=(a.swirl-i.swirl)*O,D&&(i.time+=P*a.speed*(.55+i.energy*1.1+i.level*1.5),i.spin+=P*a.speed*(.04+i.swirl*.9));const N=z[a.detail]||z.high;A.draw({time:i.time,dt:D?P:0,level:i.level,energy:i.energy,swirl:i.swirl,spin:i.spin,colors:F,sphere:a.size,steps:N.steps,maxSide:N.maxSide,bloom:a.glow})&&t.setAttribute("data-ready","");const X=Math.abs(a.energy-i.energy)<.002&&Math.abs(a.swirl-i.swirl)<.002&&Math.abs(B-i.level)<.003;D||!X?y=requestAnimationFrame(E):r=0}const n=()=>{!o&&!y&&(y=requestAnimationFrame(E))},b=()=>{l=!0,n()},f=()=>{l=!1,n()},v=()=>{a.interactive&&(i.pulse=1,n())};c.addEventListener("pointerenter",b,L),c.addEventListener("pointerleave",f,L),c.addEventListener("pointerdown",v,L),(k=R.addEventListener)==null||k.call(R,"change",n),document.addEventListener("visibilitychange",n);const s=typeof ResizeObserver=="function"?new ResizeObserver(()=>{d(),n()}):null;s==null||s.observe(c);const u=typeof IntersectionObserver=="function"?new IntersectionObserver(x=>{m=x.some(P=>P.isIntersecting),n()}):null;u==null||u.observe(c),T(),d(),n();const U=()=>{var x;o||(o=!0,y&&cancelAnimationFrame(y),y=0,c.removeEventListener("pointerenter",b),c.removeEventListener("pointerleave",f),c.removeEventListener("pointerdown",v),(x=R.removeEventListener)==null||x.call(R,"change",n),document.removeEventListener("visibilitychange",n),s==null||s.disconnect(),u==null||u.disconnect(),A.dispose(),p.remove(),t.removeAttribute("data-ready"))};return U.update=x=>{o||(a={...a,...x},T(),d(),n())},U}const $={idle:{energy:.38,swirl:0},listening:{energy:.62,swirl:0},thinking:{energy:.72,swirl:1},speaking:{energy:.58,swirl:.25},error:{energy:.2,swirl:0}},M=(t,e,o,a)=>typeof t=="number"&&Number.isFinite(t)?Math.min(o,Math.max(e,t)):a;function J(t){const e=C,o=t.state?$[t.state]:{energy:e.energy,swirl:e.swirl};return{size:M(t.size,.3,.8,e.size),background:t.background??e.background,center:t.center??e.center,glass:t.glass??e.glass,rim:t.rim??e.rim,plasma:t.plasma??e.plasma,accent:t.accent??e.accent,energy:M(t.energy,0,1,o.energy),swirl:M(t.swirl,0,1,o.swirl),glow:M(t.glow,0,1.2,e.glow),speed:M(t.speed,0,2,e.speed),detail:t.detail??e.detail,animate:!t.paused,interactive:t.interactive??!0}}function te({className:t,style:e,...o}){const a=S.useRef(null),c=S.useRef(null),h=J(o),p=S.useRef(h),A=JSON.stringify(h);return S.useEffect(()=>{var w;p.current=h,(w=c.current)==null||w.update(h)},[A]),S.useEffect(()=>{const w=Z(a.current,p.current);return c.current=w,()=>{w(),c.current=null}},[]),I.jsxs("div",{ref:a,className:t?`pob-viewport ${t}`:"pob-viewport",style:{background:h.background,...e},children:[I.jsx("div",{className:"pob-stage"}),I.jsx("span",{className:"pob-status",role:"status"})]})}export{te as PlasmaOrb,te as default};
//# sourceMappingURL=plasma-orb-Dwuqfw98.js.map
