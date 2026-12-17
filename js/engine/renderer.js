/* =========================================================
   Renderer: WebGL2 forward renderer with directional shadow
   map, hemispheric ambient, point lights, fog, sky & water.
   ========================================================= */
const SHADER_MAIN_VS = `#version 300 es
precision highp float;
in vec3 aPos; in vec3 aNrm; in vec3 aCol;
uniform mat4 uModel, uViewProj, uLightVP;
uniform float uTime, uSway, uWind;
out vec3 vWorld; out vec3 vNrm; out vec3 vCol; out vec4 vLight;
void main(){
  vec4 w = uModel * vec4(aPos,1.0);
  if(uSway > 0.0){
    float h = max(aPos.y, 0.0);
    float a = 0.5 + uWind * 1.6; // Part 16: stronger sway in wind
    w.x += sin(uTime*1.4 + w.x*0.21 + w.z*0.13) * 0.018 * h * uSway * a;
    w.z += cos(uTime*1.1 + w.z*0.19) * 0.013 * h * uSway * a;
    w.x += (0.6 + 0.4*sin(uTime*0.6 + w.x*0.05)) * 0.012 * h * uSway * uWind * uWind; // lean with the wind
  }
  vWorld = w.xyz; vNrm = mat3(uModel) * aNrm; vCol = aCol; vLight = uLightVP * w;
  gl_Position = uViewProj * w;
}`;

const SHADER_MAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vNrm; in vec3 vCol; in vec4 vLight;
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGroundAmb, uFogCol, uCamPos, uTint, uEmissive;
uniform float uFogNear, uFogFar, uAlpha, uShadowOn, uWaterLevel, uUnderwater, uTime;
uniform float uWet, uSnow, uSnowLine, uSurface; // Part 16: wet ground, snow cover, snow line, surface kind (1 terrain, 2 vegetation)
uniform vec4 uLeaf;                              // Part 16: seasonal leaf colour (rgb) and strength (a)
uniform sampler2DShadow uShadow;
uniform vec4 uPoint[4];
uniform vec3 uPointCol[4];
uniform vec2 uGrade;      // Part 13: brightness, gamma
uniform float uTaps, uTexel; // Part 13: shadow filter taps (1/4/9) and texel size
out vec4 frag;
vec3 grade(vec3 c){ return pow(max(c*uGrade.x, vec3(0.0)), vec3(1.0/uGrade.y)); }
float shadowAt(){
  if(uShadowOn < 0.5) return 1.0;
  vec3 p = vLight.xyz / vLight.w * 0.5 + 0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float b = 0.0016;
  vec2 t = vec2(uTexel);
  float s = 0.0;
  if(uTaps < 2.0){
    s = texture(uShadow, vec3(p.xy, p.z-b));
  } else if(uTaps < 5.0){
    s += texture(uShadow, vec3(p.xy + vec2(-t.x,-t.y), p.z-b));
    s += texture(uShadow, vec3(p.xy + vec2( t.x,-t.y), p.z-b));
    s += texture(uShadow, vec3(p.xy + vec2(-t.x, t.y), p.z-b));
    s += texture(uShadow, vec3(p.xy + vec2( t.x, t.y), p.z-b));
    s *= 0.25;
  } else {
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s += texture(uShadow, vec3(p.xy + vec2(float(i),float(j))*t*1.25, p.z-b));
    s /= 9.0;
  }
  float edge = smoothstep(0.0,0.08,min(min(p.x,1.0-p.x),min(p.y,1.0-p.y)));
  return mix(1.0, s, edge);
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
void main(){
  vec3 n = normalize(vNrm);
  if(!gl_FrontFacing) n = -n;
  vec3 base = pow(vCol * uTint, vec3(2.2));
  // Part 16: seasons and weather on surfaces
  if(uSurface > 1.5 && uLeaf.a > 0.0){ float green = clamp((vCol.g - max(vCol.r, vCol.b)) * 4.0, 0.0, 1.0); float lum = dot(base, vec3(0.3, 0.59, 0.11)); base = mix(base, uLeaf.rgb * lum * 2.4, green * uLeaf.a); }
  float up = smoothstep(0.55, 0.85, n.y), above = step(uWaterLevel + 0.05, vWorld.y);
  float sn = 0.0, wetK = 0.0, puddle = 0.0;
  if(uSurface > 0.5){
    sn = clamp(max(uSnow, smoothstep(uSnowLine, uSnowLine + 6.0, vWorld.y)), 0.0, 1.0) * up * above;
    base = mix(base, vec3(0.74, 0.78, 0.84), sn * 0.85);
    if(uSurface < 1.5 && uWet > 0.0){
      wetK = uWet * up * above * (1.0 - sn);
      base *= 1.0 - wetK * 0.45;
      float pn = sin(vWorld.x*0.31)*sin(vWorld.z*0.27) + 0.5*sin(vWorld.x*0.11 + vWorld.z*0.13);
      puddle = smoothstep(1.2 - uWet*0.75, 1.28 - uWet*0.75, pn) * smoothstep(0.93, 0.985, n.y) * wetK;
    }
  }
  // underwater tint for terrain below sea level
  if(uUnderwater > 0.5 && vWorld.y < uWaterLevel){
    float d = clamp((uWaterLevel - vWorld.y)/4.0, 0.0, 1.0);
    base = mix(base, vec3(0.02,0.25,0.32), d*0.85);
    float c = sin(vWorld.x*1.3+uTime*1.2)*sin(vWorld.z*1.1-uTime*0.9);
    base += vec3(0.05,0.08,0.08)*max(c,0.0)*(1.0-d);
  }
  float ndl = max(dot(n, uSunDir), 0.0);
  float sh = ndl > 0.0 ? shadowAt() : 1.0;
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y*0.5+0.5);
  vec3 light = amb + uSunCol * ndl * sh;
  for(int i=0;i<4;i++){
    if(uPoint[i].w <= 0.0) continue;
    vec3 L = uPoint[i].xyz - vWorld;
    float d = length(L);
    float att = uPoint[i].w / (1.0 + d*d*0.08);
    light += uPointCol[i] * att * max(dot(n, L/d)*0.7+0.3, 0.0);
  }
  vec3 col = base * light + pow(uEmissive, vec3(2.2));
  if(wetK > 0.0){ // wet sheen and puddles reflecting the sky
    vec3 vdir = normalize(uCamPos - vWorld);
    float spec = pow(max(dot(reflect(-uSunDir, n), vdir), 0.0), 40.0);
    col += uSunCol * spec * wetK * 0.25 * sh;
    col = mix(col, pow(uFogCol, vec3(2.2)) * 0.45 + vec3(0.01, 0.015, 0.025) + uSunCol * spec * 0.5, puddle * 0.7);
  }
  col = aces(col);
  col = pow(col, vec3(1.0/2.2));
  float dist = length(vWorld - uCamPos);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogCol, fog);
  frag = vec4(grade(col), uAlpha);
}`;

const SHADER_DEPTH_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uModel, uLightVP;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos,1.0); }`;
const SHADER_DEPTH_FS = `#version 300 es
precision mediump float; out vec4 f; void main(){ f = vec4(1.0); }`;

const SHADER_SKY_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uViewProj; uniform vec3 uCamPos;
out vec3 vDir;
void main(){ vDir = aPos; vec4 p = uViewProj * vec4(aPos*400.0 + uCamPos, 1.0); gl_Position = p.xyww; }`;
const SHADER_SKY_FS = `#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uZenith, uHorizon, uSunDir, uSunTint, uFogCol, uMoonDir;
uniform float uNight, uTime;
uniform vec2 uGrade;
out vec4 frag;
vec3 grade(vec3 c){ return pow(max(c*uGrade.x, vec3(0.0)), vec3(1.0/uGrade.y)); }
float hash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(max(h,0.0), 0.55));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunTint * (pow(sd, 900.0)*3.0 + pow(sd, 12.0)*0.35 + pow(sd,3.0)*0.12);
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.85,0.9,1.0) * (smoothstep(0.9993,0.9996,md)*uNight*1.2 + pow(md,40.0)*0.08*uNight);
  if(uNight > 0.01 && h > 0.0){
    vec3 g = floor(d*220.0);
    float s = hash(g);
    float tw = 0.6+0.4*sin(uTime*3.0+s*50.0);
    col += vec3(step(0.9965, s)) * uNight * tw * smoothstep(0.0,0.3,h);
  }
  col = mix(uFogCol, col, smoothstep(-0.05, 0.12, h));
  frag = vec4(grade(col), 1.0);
}`;

const SHADER_WATER_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uViewProj; uniform float uTime, uWaterLevel, uWind;
out vec3 vWorld; out vec3 vNrm;
float wave(vec2 p, float t){
  return (sin(p.x*0.12 + t*0.9)*0.22 + sin(p.y*0.16 + t*1.2)*0.16 + sin((p.x+p.y)*0.31 + t*1.9)*0.06) * (0.6 + uWind * 0.9); // Part 16: wind raises waves
}
void main(){
  vec3 p = aPos; p.y = uWaterLevel;
  float e = 0.5;
  float h = wave(p.xz, uTime);
  float hx = wave(p.xz+vec2(e,0.0), uTime), hz = wave(p.xz+vec2(0.0,e), uTime);
  p.y += h;
  vNrm = normalize(vec3(h-hx, e, h-hz));
  vWorld = p;
  gl_Position = uViewProj * vec4(p,1.0);
}`;
const SHADER_WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNrm;
uniform vec3 uCamPos, uSunDir, uSunCol, uZenith, uHorizon, uFogCol, uDeep, uShallow;
uniform float uFogNear, uFogFar, uTime, uWaterLevel, uIslandSize;
uniform sampler2D uHeight;
uniform vec2 uGrade;
out vec4 frag;
vec3 grade(vec3 c){ return pow(max(c*uGrade.x, vec3(0.0)), vec3(1.0/uGrade.y)); }
void main(){
  vec3 n = normalize(vNrm + vec3(sin(vWorld.x*2.1+uTime*2.0)*0.03, 0.0, cos(vWorld.z*1.9+uTime*1.7)*0.03));
  vec3 v = normalize(uCamPos - vWorld);
  vec2 uv = vWorld.xz / uIslandSize + 0.5;
  float th = -40.0;
  if(uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0) th = texture(uHeight, uv).r * 80.0 - 40.0;
  float depth = uWaterLevel - th;
  float sh = clamp(depth/6.0, 0.0, 1.0);
  vec3 water = mix(uShallow, uDeep, sh);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 refl = mix(uHorizon, uZenith, 0.4);
  vec3 col = mix(water, refl, fres*0.7);
  vec3 hlf = normalize(uSunDir + v);
  col += uSunCol * pow(max(dot(n, hlf), 0.0), 180.0) * 1.5;
  float foam = smoothstep(0.7, 0.0, depth) * (0.6 + 0.4*sin(uTime*2.0 + vWorld.x*0.8 + vWorld.z*0.6));
  col = mix(col, vec3(0.95,0.97,0.98), clamp(foam,0.0,1.0)*0.8);
  float alpha = mix(0.35, 0.92, clamp(depth/3.0,0.0,1.0)) + fres*0.1;
  float dist = length(vWorld - uCamPos);
  col = mix(col, uFogCol, smoothstep(uFogNear, uFogFar, dist));
  frag = vec4(grade(col), clamp(alpha + foam*0.3, 0.0, 1.0));
}`;

class Mesh {
  constructor(gl, geo) {
    this.gl = gl;
    this.count = geo.pos.length / 3;
    this.indexed = !!geo.idx;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const buf = (data, loc, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return b;
    };
    this.buffers = [buf(geo.pos, 0, 3)];
    if (geo.nrm) this.buffers.push(buf(geo.nrm, 1, 3));
    else { gl.disableVertexAttribArray(1); gl.vertexAttrib3f(1, 0, 1, 0); }
    if (geo.col) this.buffers.push(buf(geo.col, 2, 3));
    else { gl.disableVertexAttribArray(2); gl.vertexAttrib3f(2, 1, 1, 1); }
    if (geo.idx) {
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx instanceof Uint32Array ? geo.idx : new Uint32Array(geo.idx), gl.STATIC_DRAW);
      this.count = geo.idx.length;
      this.buffers.push(ib);
    }
    gl.bindVertexArray(null);
    // bounding sphere
    let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    const p = geo.pos;
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { if (p[i + k] < min[k]) min[k] = p[i + k]; if (p[i + k] > max[k]) max[k] = p[i + k]; }
    this.center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    this.radius = V3.len(V3.sub(max, this.center));
    this.min = min; this.max = max;
  }
  draw() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (this.indexed) gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, this.count);
  }
  dispose() {
    for (const b of this.buffers) this.gl.deleteBuffer(b);
    this.gl.deleteVertexArray(this.vao);
  }
}

class Node {
  constructor(mesh = null, opts = {}) {
    this.mesh = mesh;
    this.pos = opts.pos ? opts.pos.slice() : [0, 0, 0];
    this.rot = opts.rot ? opts.rot.slice() : [0, 0, 0];
    this.scale = opts.scale ?? 1;
    this.tint = opts.tint || [1, 1, 1];
    this.emissive = opts.emissive || [0, 0, 0];
    this.alpha = opts.alpha ?? 1;
    this.sway = opts.sway || 0;
    this.castShadow = opts.castShadow ?? true;
    this.visible = true;
    this.children = [];
    this.parent = null;
    this.world = M4.ident();
    this.local = M4.ident();
    this.name = opts.name || '';
    this.userData = {};
  }
  add(c) { c.parent = this; this.children.push(c); return c; }
  remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
  updateWorld(parentMat) {
    M4.compose(this.pos, this.rot, this.scale, this.local);
    if (parentMat) M4.mul(parentMat, this.local, this.world);
    else this.world.set(this.local);
    for (const c of this.children) c.updateWorld(this.world);
  }
  worldPos() { return [this.world[12], this.world[13], this.world[14]]; }
}

class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.antialias = opts.antialias !== false;
    this.grade = [1, 1];      // Part 13: brightness, gamma
    this.shadowTaps = 4;      // Part 13: shadow filter quality
    this.maxLights = 4;       // Part 13: lighting quality
    this.shadowRate = 1;      // Part 13: redraw the shadow map every N frames
    this._frameNo = 0;
    const gl = canvas.getContext('webgl2', { antialias: this.antialias, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not supported by this browser.');
    this.gl = gl;
    this.time = 0;
    this.renderScale = 1;
    this.shadowsEnabled = true;
    this.shadowSize = 2048;
    this.viewDistance = 320;
    this.stats = { draws: 0 };
    this.env = {
      sunDir: V3.norm([0.4, 0.8, 0.3]), sunCol: [1.6, 1.45, 1.25], skyAmb: [0.42, 0.5, 0.62], groundAmb: [0.32, 0.28, 0.22],
      fogCol: [0.7, 0.82, 0.92], fogNear: 120, fogFar: 380, zenith: [0.22, 0.48, 0.85], horizon: [0.72, 0.85, 0.95],
      sunTint: [1, 0.85, 0.6], moonDir: V3.norm([-0.4, 0.6, -0.3]), night: 0,
      deep: [0.02, 0.2, 0.36], shallow: [0.1, 0.62, 0.66], waterLevel: 0, pointCol: [1.0, 0.55, 0.2],
    };
    this.points = [];
    this._initPrograms();
    this._initShadow();
    this._skyMesh = new Mesh(gl, new GeoBuilder().sphere(1, 24, 14, [1, 1, 1]));
    this._heightTex = null;
    this.islandSize = 400;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }
  _compile(vs, fs, name) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ' shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aNrm');
    gl.bindAttribLocation(p, 2, 'aCol');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const nm = info.name.replace('[0]', '');
      u[nm] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  _initPrograms() {
    this.progMain = this._compile(SHADER_MAIN_VS, SHADER_MAIN_FS, 'main');
    this.progDepth = this._compile(SHADER_DEPTH_VS, SHADER_DEPTH_FS, 'depth');
    this.progSky = this._compile(SHADER_SKY_VS, SHADER_SKY_FS, 'sky');
    this.progWater = this._compile(SHADER_WATER_VS, SHADER_WATER_FS, 'water');
  }
  _initShadow() {
    const gl = this.gl;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); }
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.lightVP = M4.ident();
  }
  setShadowSize(sz) {
    if (sz === this.shadowSize) return;
    this.shadowSize = sz;
    this._shadowFresh = false;
    const gl = this.gl; // Part 13: free the old shadow map before making the new one
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    this._initShadow();
  }
  // heightmap texture for water depth shading
  setHeightmap(heights, res, size) {
    const gl = this.gl;
    const data = new Uint8Array(res * res);
    for (let i = 0; i < res * res; i++) data[i] = MathU.clamp(Math.round(((heights[i] + 40) / 80) * 255), 0, 255);
    if (!this._heightTex) this._heightTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this._heightTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, res, res, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.islandSize = size;
  }
  resize() {
    if (this.fixed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.renderScale;
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  _collect(node, list, transparent) {
    if (!node.visible) return;
    if (node.mesh) (node.alpha < 1 ? transparent : list).push(node);
    for (const c of node.children) this._collect(c, list, transparent);
  }
  _frustum(vp) {
    const pl = [];
    const r = (a, b, c, d) => { const l = Math.hypot(a, b, c); pl.push([a / l, b / l, c / l, d / l]); };
    r(vp[3] + vp[0], vp[7] + vp[4], vp[11] + vp[8], vp[15] + vp[12]);
    r(vp[3] - vp[0], vp[7] - vp[4], vp[11] - vp[8], vp[15] - vp[12]);
    r(vp[3] + vp[1], vp[7] + vp[5], vp[11] + vp[9], vp[15] + vp[13]);
    r(vp[3] - vp[1], vp[7] - vp[5], vp[11] - vp[9], vp[15] - vp[13]);
    r(vp[3] + vp[2], vp[7] + vp[6], vp[11] + vp[10], vp[15] + vp[14]);
    return pl;
  }
  _visible(node, planes, cam, maxDist) {
    const c = M4.transformPoint(node.world, node.mesh.center);
    const s = Math.hypot(node.world[0], node.world[1], node.world[2]);
    const rad = node.mesh.radius * s;
    if (maxDist && V3.len(V3.sub(c, cam)) - rad > maxDist) return false;
    for (const p of planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -rad) return false;
    return true;
  }
  /* scene: root Node; camera: {pos, target, fov, near, far}; opts: {water, shadowFocus} */
  render(root, cam, opts = {}) {
    const gl = this.gl, env = this.env;
    this.resize();
    root.updateWorld(null);
    const opaque = [], transparent = [];
    this._collect(root, opaque, transparent);
    const aspect = this.canvas.width / this.canvas.height;
    const proj = M4.perspective(cam.fov || 1.0, aspect, cam.near || 0.1, cam.far || 1500);
    const view = M4.lookAt(cam.pos, cam.target, [0, 1, 0]);
    const vp = M4.mul(proj, view);
    const planes = this._frustum(vp);
    this.stats.draws = 0;
    const shadowsOn = this.shadowsEnabled && env.sunDir[1] > 0.02 && !opts.noShadow;
    this._frameNo++;
    const redrawShadow = this.shadowRate <= 1 || this._frameNo % this.shadowRate === 0 || !this._shadowFresh;

    // ---------- shadow pass ----------
    if (shadowsOn && redrawShadow) {
      this._shadowFresh = true;
      const f = opts.shadowFocus || cam.target;
      const ext = opts.shadowExtent || 45;
      const eye = V3.add(f, V3.scale(env.sunDir, 120));
      const lv = M4.lookAt(eye, f, Math.abs(env.sunDir[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      const lp = M4.ortho(-ext, ext, -ext, ext, 1, 300);
      this.lightVP = M4.mul(lp, lv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      const P = this.progDepth;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uLightVP, false, this.lightVP);
      for (const n of opaque) {
        if (!n.castShadow) continue;
        const c = M4.transformPoint(n.world, n.mesh.center);
        if (Math.hypot(c[0] - f[0], c[2] - f[2]) - n.mesh.radius > ext * 1.5) continue;
        gl.uniformMatrix4fv(P.u.uModel, false, n.world);
        n.mesh.draw();
      }
      gl.enable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---------- main pass ----------
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(env.fogCol[0], env.fogCol[1], env.fogCol[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // sky
    const S = this.progSky;
    gl.useProgram(S.p);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(S.u.uViewProj, false, vp);
    gl.uniform3fv(S.u.uCamPos, cam.pos);
    gl.uniform3fv(S.u.uZenith, env.zenith);
    gl.uniform3fv(S.u.uHorizon, env.horizon);
    gl.uniform3fv(S.u.uSunDir, env.skySun || env.sunDir);
    gl.uniform3fv(S.u.uSunTint, env.sunTint);
    gl.uniform3fv(S.u.uMoonDir, env.moonDir);
    gl.uniform3fv(S.u.uFogCol, env.fogCol);
    gl.uniform1f(S.u.uNight, env.night);
    gl.uniform1f(S.u.uTime, this.time);
    gl.uniform2fv(S.u.uGrade, this.grade);
    this._skyMesh.draw();
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    const M = this.progMain;
    gl.useProgram(M.p);
    gl.uniformMatrix4fv(M.u.uViewProj, false, vp);
    gl.uniformMatrix4fv(M.u.uLightVP, false, this.lightVP);
    gl.uniform3fv(M.u.uSunDir, env.sunDir);
    gl.uniform3fv(M.u.uSunCol, env.sunCol);
    gl.uniform3fv(M.u.uSkyAmb, env.skyAmb);
    gl.uniform3fv(M.u.uGroundAmb, env.groundAmb);
    gl.uniform3fv(M.u.uFogCol, env.fogCol);
    gl.uniform3fv(M.u.uCamPos, cam.pos);
    gl.uniform1f(M.u.uFogNear, env.fogNear);
    gl.uniform1f(M.u.uFogFar, Math.min(env.fogFar, this.viewDistance));
    gl.uniform1f(M.u.uShadowOn, shadowsOn ? 1 : 0);
    if (!shadowsOn) this._shadowFresh = false;
    gl.uniform2fv(M.u.uGrade, this.grade);
    gl.uniform1f(M.u.uTaps, this.shadowTaps);
    gl.uniform1f(M.u.uTexel, 1 / this.shadowSize);
    gl.uniform1f(M.u.uTime, this.time);
    gl.uniform1f(M.u.uWaterLevel, env.waterLevel);
    gl.uniform1f(M.u.uWind, env.wind ?? 0.3); // Part 16
    gl.uniform1f(M.u.uWet, env.wet || 0);
    gl.uniform1f(M.u.uSnow, env.snow || 0);
    gl.uniform1f(M.u.uSnowLine, env.snowLine ?? 999);
    gl.uniform4fv(M.u.uLeaf, env.leafTint && env.leafTint.length === 4 ? env.leafTint : [1, 1, 1, 0]);
    const pts = new Float32Array(16), pcs = new Float32Array(12);
    const sorted = this.points.filter((p) => p.intensity > 0).sort((a, b) => V3.len(V3.sub(a.pos, cam.pos)) - V3.len(V3.sub(b.pos, cam.pos)));
    for (let i = 0; i < this.maxLights && i < sorted.length; i++) { pts.set([...sorted[i].pos, sorted[i].intensity], i * 4); pcs.set(sorted[i].color || env.pointCol, i * 3); }
    gl.uniform4fv(M.u.uPoint, pts);
    gl.uniform3fv(M.u.uPointCol, pcs);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(M.u.uShadow, 0);
    const maxDist = this.viewDistance + 20;
    const drawNode = (n) => {
      if (!this._visible(n, planes, cam.pos, n.noCullDist ? 0 : maxDist)) return;
      gl.uniformMatrix4fv(M.u.uModel, false, n.world);
      gl.uniform3fv(M.u.uTint, n.tint);
      gl.uniform3fv(M.u.uEmissive, n.emissive);
      gl.uniform1f(M.u.uAlpha, n.alpha);
      gl.uniform1f(M.u.uSway, n.sway);
      gl.uniform1f(M.u.uUnderwater, n.underwater ? 1 : 0);
      gl.uniform1f(M.u.uSurface, n.underwater ? 1 : n.sway > 0 ? 2 : 0);
      if (n.doubleSided) gl.disable(gl.CULL_FACE);
      n.mesh.draw();
      if (n.doubleSided) gl.enable(gl.CULL_FACE);
      this.stats.draws++;
    };
    for (const n of opaque) drawNode(n);

    // water
    if (opts.water) {
      const W = this.progWater;
      gl.useProgram(W.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(W.u.uViewProj, false, vp);
      gl.uniform1f(W.u.uTime, this.time);
      gl.uniform1f(W.u.uWaterLevel, env.waterLevel);
      gl.uniform1f(W.u.uWind, env.wind ?? 0.3);
      gl.uniform3fv(W.u.uCamPos, cam.pos);
      gl.uniform3fv(W.u.uSunDir, env.skySun || env.sunDir);
      gl.uniform3fv(W.u.uSunCol, V3.scale(env.sunCol, 1 - env.night * 0.6));
      gl.uniform3fv(W.u.uZenith, env.zenith);
      gl.uniform3fv(W.u.uHorizon, env.horizon);
      gl.uniform3fv(W.u.uFogCol, env.fogCol);
      gl.uniform3fv(W.u.uDeep, env.deep);
      gl.uniform3fv(W.u.uShallow, env.shallow);
      gl.uniform1f(W.u.uFogNear, env.fogNear);
      gl.uniform1f(W.u.uFogFar, Math.min(env.fogFar, this.viewDistance) * 1.6);
      gl.uniform1f(W.u.uIslandSize, this.islandSize);
      gl.uniform2fv(W.u.uGrade, this.grade);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this._heightTex);
      gl.uniform1i(W.u.uHeight, 1);
      opts.water.draw();
      gl.disable(gl.BLEND);
    }

    // transparent (previews, ghosts, particles)
    if (transparent.length) {
      gl.useProgram(M.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const n of transparent) drawNode(n);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    this.lastViewProj = vp;
  }
  // project world point to screen pixels (CSS px)
  project(p) {
    if (!this.lastViewProj) return null;
    const m = this.lastViewProj;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w <= 0) return null;
    return [((x / w) * 0.5 + 0.5) * this.canvas.clientWidth, (1 - ((y / w) * 0.5 + 0.5)) * this.canvas.clientHeight];
  }
}

/* water plane: concentric grid dense near centre */
function buildWaterMesh(gl, size = 1600, seg = 160) {
  const pos = [], idx = [];
  for (let j = 0; j <= seg; j++)
    for (let i = 0; i <= seg; i++) {
      let u = i / seg * 2 - 1, v = j / seg * 2 - 1;
      u = Math.sign(u) * Math.pow(Math.abs(u), 1.8); v = Math.sign(v) * Math.pow(Math.abs(v), 1.8);
      pos.push(u * size, 0, v * size);
    }
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  return new Mesh(gl, { pos: new Float32Array(pos), idx: new Uint32Array(idx) });
}
