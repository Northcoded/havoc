/* Elements — Nick's falling-sand engine (Ember & Frost v5) in Cadence.
   The simulation lives in vendor/elements-core.js and runs in a Web Worker (on the page if workers are blocked).
   This file is the page side: it reads the screen into cells, draws the engine's frames with one WebGL pass,
   blows snowflakes through the air until they land as real snow, and gives Cadence two kinds of world:

     ElementsWorld.create({ kind: 'havoc' })   the interactive overlay: the page itself becomes matter; toolbar; Esc closes
     ElementsWorld.create({ kind: 'ambient' }) a see-through layer that ignores the mouse; cards, buttons and headings
                                               are invisible ledges. Christmas, typing fire, the sand jar and the weather
                                               share one of these (CadenceFX in core.js).

   Untouched parts of the page aren't drawn at all: the real page shows through, so text stays perfectly sharp.
   Only cells that something has touched (burnt, melted, knocked loose) become pixels. */
(() => {
  'use strict';
  if (window.ElementsWorld) return;
  const R = Math.random;
  const M = { E: 0, SAND: 1, WATER: 2, ICE: 3, FIRE: 4, WOOD: 5, STEAM: 6, STONE: 7, OIL: 8, LAVA: 9, EMBER: 10, ASH: 11, SMOKE: 12, SNOW: 13,
    PAGE: 14, GLASS: 15, WIRE: 16, BULB: 17, PLANT: 18, ACID: 19, FUME: 20, POWDER: 21, BOLT: 22, SURF: 23, PIXEL: 24, DRIP: 25, KELP: 26, PAD: 27, HOLO: 28, FIREWORK: 30, LIGHTNING: 31 };
  const { E, SAND, WATER, ICE, FIRE, WOOD, STEAM, STONE, OIL, LAVA, SNOW, PLANT, ACID, POWDER, FIREWORK, LIGHTNING, HOLO } = M;
  const here = (document.currentScript && document.currentScript.src) || new URL('vendor/elements-engine.js', location.href).href;
  const CORE = here.replace(/elements-engine\.js(\?.*)?$/, 'elements-core.js$1');

  /* ---------------------------------------------------------------- compositor (Nick's): one WebGL pass, 2D fallback */
  // Cadence: WebGL without a graphics card (SwiftShader, llvmpipe) is slower than plain 2D drawing, so use 2D there
  let softGL = null;
  function softwareGL() {
    if (softGL !== null) return softGL;
    if (window.__forceGL) return (softGL = false);   // tests: use WebGL even on a software renderer
    try { const gl = document.createElement('canvas').getContext('webgl2'); const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info'); const who = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
      softGL = /swiftshader|llvmpipe|software|basic render/i.test(who); const lose = gl && gl.getExtension('WEBGL_lose_context'); lose && lose.loseContext(); } catch (e) { softGL = false; }
    return softGL;
  }
  function makeGL(canvas) {
    if (softwareGL()) return null;   // Cadence: decided on a spare canvas, since a canvas can't switch from WebGL to 2D later
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const vs = `#version 300 es
      in vec2 p; out vec2 vUv;
      void main(){ vUv = vec2((p.x + 1.0) * 0.5, 1.0 - (p.y + 1.0) * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `#version 300 es
      precision mediump float;
      in vec2 vUv; out vec4 o;
      uniform sampler2D uBase, uLight, uOv, uHeat, uMaterial; uniform vec2 uSize; uniform float uGlow, uFlash, uHeatOn, uLit, uStyle;
      void main(){
        vec4 b = texture(uBase, vUv);
        // Experimental rendering only: the worker's material state is unchanged.
        vec2 cell = fract(vUv * uSize);
        if (uStyle > 0.5 && uStyle < 1.5) {
          // Bevel each occupied cell, with a directional key light.
          float bevel = smoothstep(0.0, 0.24, cell.x) * smoothstep(0.0, 0.24, cell.y);
          float rim = (1.0-smoothstep(0.0,0.22,min(cell.x,cell.y)));
          b.rgb = b.rgb * (0.68 + 0.32 * bevel) + rim * 0.16;
        } else if (uStyle > 1.5 && uStyle < 2.5) {
          // Reconstruct continuous premultiplied surfaces from four cells.
          vec2 q = vUv*uSize-0.5; ivec2 k=ivec2(floor(q)); vec2 f=fract(q);
          f=f*f*(3.0-2.0*f);
          ivec2 hi=ivec2(uSize)-1;
          vec4 c0=texelFetch(uBase,clamp(k,ivec2(0),hi),0);
          vec4 c1=texelFetch(uBase,clamp(k+ivec2(1,0),ivec2(0),hi),0);
          vec4 c2=texelFetch(uBase,clamp(k+ivec2(0,1),ivec2(0),hi),0);
          vec4 c3=texelFetch(uBase,clamp(k+ivec2(1,1),ivec2(0),hi),0);
          c0.rgb*=c0.a;c1.rgb*=c1.a;c2.rgb*=c2.a;c3.rgb*=c3.a;
          b=mix(mix(c0,c1,f.x),mix(c2,c3,f.x),f.y);
          b.rgb/=max(b.a,0.001);
        } else if (uStyle > 3.5) {
          vec2 d=1.0/uSize; float m=floor(texture(uMaterial,vUv).r*255.0+0.5);
          float above=floor(texture(uMaterial,vUv-vec2(0,d.y)).r*255.0+0.5);
          float left=floor(texture(uMaterial,vUv-vec2(d.x,0)).r*255.0+0.5);
          float grain=fract(sin(dot(floor(vUv*uSize),vec2(12.9898,78.233)))*43758.5453);
          if(m==1.0||m==7.0||m==11.0||m==13.0){ b.rgb*=0.72+grain*0.38; if(above!=m)b.rgb+=0.10; if(left!=m)b.rgb*=0.84; }
          else if(m==2.0||m==19.0||m==8.0){
            float below=floor(texture(uMaterial,vUv+vec2(0,d.y)).r*255.0+0.5);
            float right=floor(texture(uMaterial,vUv+vec2(d.x,0)).r*255.0+0.5);
            float ripple=0.5+0.5*sin(vUv.x*uSize.x*0.21+vUv.y*uSize.y*0.37);
            b.rgb*=0.88+0.08*grain+0.04*ripple;
            if(above!=m)b.rgb=mix(b.rgb,vec3(0.78,0.94,1.0),0.36);
            if(below!=m)b.rgb*=0.83;
            if(left!=m||right!=m)b.rgb=mix(b.rgb,vec3(0.55,0.76,0.85),0.12);
          }
          else if(m==4.0||m==9.0||m==10.0){ b.rgb *= vec3(0.88,0.58+0.30*grain,0.48+0.40*grain); b.rgb *= 0.62+0.38*grain; }
          else if(m==3.0||m==15.0){
            float facet=step(0.83,fract((floor(vUv.x*uSize.x)+floor(vUv.y*uSize.y)*0.47)/9.0));
            b.rgb=mix(b.rgb,vec3(0.75,0.90,0.98),facet*(m==3.0?0.14:0.06));
            if(above!=m||left!=m)b.rgb=mix(b.rgb,vec3(0.85,0.97,1.0),0.35);
          }
          else if(m==5.0){
            float fibre=fract(sin(floor(vUv.y*uSize.y)*17.13)*4375.1);
            b.rgb*=0.85+0.18*fibre+0.07*grain;
            if(above!=m)b.rgb*=1.12;
          }
        } else if (uStyle > 2.5) {
          // Rounded granular coverage, preserving dense contiguous surfaces.
          float n=texture(uBase,vUv+vec2(1.0/uSize.x,0.0)).a;
          float m=texture(uBase,vUv-vec2(1.0/uSize.x,0.0)).a;
          float d=length(cell-0.5);
          b.a*=mix(1.0-smoothstep(0.35,0.67,d),1.0,min(n,m));
          b.rgb*=0.8+0.2*(1.0-d);
        }
        vec3 col = b.rgb * b.a; float a = b.a;
        ivec2 px = ivec2(min(vUv * uSize, uSize - 1.0));
        float mask = texelFetch(uLight, px, 0).a;              // 1 where the real page shows through untouched
        vec4 ov = texture(uOv, vUv); float oa = ov.a * mask;   // light and shadow over the real page
        col = col * (1.0 - oa) + ov.rgb * oa; a = a + oa * (1.0 - a);
        vec3 bl = textureLod(uLight, vUv, 1.0).rgb * 0.55 + textureLod(uLight, vUv, 2.0).rgb * 0.8
                + textureLod(uLight, vUv, 3.0).rgb * 1.6 + textureLod(uLight, vUv, 4.0).rgb * 0.5;
        col += bl * uGlow * (uStyle > 3.5 ? 0.12 : 1.0);                                      // glow, added on top
        // light (2026-11-24): fire, lava and embers cast a wide warm light on the page around them (about 200px),
        // tinting the words and cards it reaches; it flickers with the flames because it's built from them
        vec3 wide = vec3(0.0); vec2 st = (uStyle > 0.5 ? 7.0 : 22.0) / uSize;        // a soft 5x5 blur of a coarse level: no blocky edges
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { float w = 1.0 / (1.0 + float(i * i + j * j)); wide += textureLod(uLight, vUv + vec2(float(i), float(j)) * st, 4.0).rgb * w; }
        wide *= uStyle > 3.5 ? 0.035 : (uStyle > 0.5 ? 0.12 : 0.55);
        float wl = max(wide.r, max(wide.g, wide.b));
        float la = clamp(sqrt(wl) * 1.3 - 0.04, 0.0, uStyle > 3.5 ? 0.07 : (uStyle > 0.5 ? 0.16 : 0.5)) * min(1.0, 0.5 + uGlow) * uLit;
        vec3 lc = mix(wide / max(wl, 0.001), vec3(1.0, 0.72, 0.36), 0.6);
        col = col * (1.0 - la) + lc * la; a = a + la * (1.0 - a);
        if (uHeatOn > 0.5) { vec4 h = texture(uHeat, vUv); col = col * (1.0 - h.a) + h.rgb * h.a; a = a + h.a * (1.0 - a); }
        col += vec3(0.84, 0.88, 1.0) * uFlash * 0.55; a = max(a, uFlash * 0.55);
        o = vec4(min(col, vec3(1.0)), a);
      }`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    try { gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); }
    catch (err) { console.warn('WebGL unavailable, using 2D drawing', err); return null; }
    gl.useProgram(prog);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const uni = { base: U('uBase'), light: U('uLight'), ov: U('uOv'), heat: U('uHeat'), size: U('uSize'), glow: U('uGlow'), flash: U('uFlash'), heatOn: U('uHeatOn'), lit: U('uLit'), style: U('uStyle'), material: U('uMaterial') };
    const mkTex = (unit, minF, magF) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minF); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magF);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const tBase = mkTex(0, gl.NEAREST, gl.NEAREST), tLight = mkTex(1, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), tOv = mkTex(2, gl.LINEAR, gl.LINEAR), tHeat = mkTex(3, gl.LINEAR, gl.LINEAR);
    const tMaterial = mkTex(4, gl.NEAREST, gl.NEAREST); gl.uniform1i(uni.material, 4);
    gl.uniform1i(uni.base, 0); gl.uniform1i(uni.light, 1); gl.uniform1i(uni.ov, 2); gl.uniform1i(uni.heat, 3);
    let W = 1, H = 1, HW = 1, HH = 1;
    const alloc = (unit, tex, w, h) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };
    const up = (unit, tex, w, h, data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data); };
    return {
      kind: 'webgl2',
      resize(w, h, hw, hh) { W = w; H = h; HW = hw; HH = hh; alloc(0, tBase, W, H); alloc(1, tLight, W, H); alloc(2, tOv, HW, HH); alloc(3, tHeat, HW, HH); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,tMaterial); gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,W,H,0,gl.RED,gl.UNSIGNED_BYTE,null); },
      upload(b, heatOn) {
        up(0, tBase, W, H, new Uint8Array(b.buf));
        if(b.material){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,tMaterial);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(b.material));gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);}
        up(1, tLight, W, H, new Uint8Array(b.lbuf)); gl.generateMipmap(gl.TEXTURE_2D);
        up(2, tOv, HW, HH, new Uint8Array(b.ov));
        if (heatOn) up(3, tHeat, HW, HH, new Uint8Array(b.heat));
      },
      draw(p) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uni.size, W, H); gl.uniform1f(uni.glow, p.glow); gl.uniform1f(uni.flash, p.flash); gl.uniform1f(uni.heatOn, p.heatOn ? 1 : 0); gl.uniform1f(uni.lit, p.lit ? p.aura : 0); gl.uniform1f(uni.style, p.style || 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }
  function make2D(canvas) {
    const ctx = canvas.getContext('2d');
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
    let W, H, HW, HH, base, bx, light, lx, l1, l2, l3, l4, heatC, hx, bImg, lImg, hImg;
    return {
      kind: '2d',
      resize(w, h, hw, hh) {
        W = w; H = h; HW = hw; HH = hh;
        base = mk(W, H); bx = base.getContext('2d'); bImg = bx.createImageData(W, H);
        light = mk(W, H); lx = light.getContext('2d'); lImg = lx.createImageData(W, H);
        l1 = mk(W >> 1, H >> 1); l2 = mk(W >> 2, H >> 2); l3 = mk(W >> 3, H >> 3); l4 = mk(Math.max(1, W >> 5), Math.max(1, H >> 5));
        heatC = mk(HW, HH); hx = heatC.getContext('2d'); hImg = hx.createImageData(HW, HH);
      },
      upload(b, heatOn) {
        bImg.data.set(new Uint8Array(b.buf)); bx.putImageData(bImg, 0, 0);
        const src = new Uint32Array(b.lbuf), dst = new Uint32Array(lImg.data.buffer);
        for (let i = 0; i < src.length; i++) { const v = src[i] & 0xffffff; dst[i] = v ? (v | 0xff000000) >>> 0 : 0; }
        lx.putImageData(lImg, 0, 0);
        if (heatOn) { hImg.data.set(new Uint8Array(b.heat)); hx.putImageData(hImg, 0, 0); }
      },
      draw(p) {
        const DW = canvas.width, DH = canvas.height;
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, DW, DH);
        ctx.imageSmoothingEnabled = false; ctx.drawImage(base, 0, 0, DW, DH);
        if (p.glow > 0) {
          const c1 = l1.getContext('2d'), c2 = l2.getContext('2d'), c3 = l3.getContext('2d');
          c1.clearRect(0, 0, l1.width, l1.height); c1.drawImage(light, 0, 0, l1.width, l1.height);
          c2.clearRect(0, 0, l2.width, l2.height); c2.drawImage(l1, 0, 0, l2.width, l2.height);
          c3.clearRect(0, 0, l3.width, l3.height); c3.drawImage(l2, 0, 0, l3.width, l3.height);
          ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.55 * p.glow; ctx.drawImage(l1, 0, 0, DW, DH);
          ctx.globalAlpha = 0.8 * p.glow; ctx.drawImage(l2, 0, 0, DW, DH);
          ctx.globalAlpha = 1.6 * p.glow > 1 ? 1 : 1.6 * p.glow; ctx.drawImage(l3, 0, 0, DW, DH);
          ctx.globalCompositeOperation = 'source-over';
          if (p.lit) {
          const c4 = l4.getContext('2d'); c4.globalCompositeOperation = 'source-over'; c4.clearRect(0, 0, l4.width, l4.height); c4.drawImage(l3, 0, 0, l4.width, l4.height);
          c4.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) c4.drawImage(l4, 0, 0); c4.globalCompositeOperation = 'source-over';   // spread thin, so brighten it
          c3.globalCompositeOperation = 'copy'; c3.drawImage(l4, 0, 0, l3.width, l3.height); c3.globalCompositeOperation = 'source-over';   // up in two steps: round, not blocky
          ctx.globalAlpha = Math.min(0.9, 0.5 + p.glow) * p.aura; ctx.drawImage(l3, 0, 0, DW, DH);   // the wide light on the page
          }
          ctx.globalAlpha = 1;
        }
        if (p.heatOn) { ctx.imageSmoothingEnabled = true; ctx.drawImage(heatC, 0, 0, DW, DH); }
        if (p.flash > 0.01) { ctx.fillStyle = `rgba(215,225,255,${p.flash * 0.55})`; ctx.fillRect(0, 0, DW, DH); }
      }
    };
  }

  /* ---------------------------------------------------------------- snowflakes in the air (Nick's sprites) */
  const sprite = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); return c; };
  const SOFT = sprite(32, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
  const BOKEH = sprite(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, s * .1, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(.7, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
  const crystal = v => sprite(48, (g, s) => { g.translate(s / 2, s / 2); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = 'rgba(160,190,230,.9)'; g.shadowBlur = 2;
    for (let a = 0; a < 6; a++) { g.save(); g.rotate(a * Math.PI / 3); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -20); g.stroke(); g.lineWidth = 1.4;
      const br = v === 0 ? [[-8, 5], [-14, 4]] : v === 1 ? [[-6, 6], [-11, 5], [-16, 3]] : [[-10, 7], [-16, 3]];
      for (const [y, l] of br) { g.beginPath(); g.moveTo(0, y); g.lineTo(-l, y - l * .8); g.moveTo(0, y); g.lineTo(l, y - l * .8); g.stroke(); }
      g.restore(); }
    g.beginPath(); g.arc(0, 0, 2.2, 0, 6.28); g.fillStyle = '#fff'; g.fill(); });
  const CRYS = [crystal(0), crystal(1), crystal(2)];

  /* ---------------------------------------------------------------- quiet sound, off by default (Nick's) */
  const Sound = {
    ctx: null, master: null, noise: null, on: false, level: 0,
    enable() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      if (!this.ctx) {
        this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.22; this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 2, nb = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = nb.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = R() * 2 - 1;
        this.noise = nb;
      }
      this.ctx.resume(); this.on = true; return true;
    },
    disable() { this.on = false; if (this.ctx) this.ctx.suspend(); },
    hit(dur, freq, q, vol, delay = 0, type = 'bandpass', attack = 0.004) {
      if (!this.on) return;
      const c = this.ctx, t0 = c.currentTime + delay;
      const src = c.createBufferSource(); src.buffer = this.noise;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0, R() * 1.5); src.stop(t0 + dur + 0.05);
    },
    tone(f0, f1, dur, vol, delay = 0, type = 'sine') {
      if (!this.on) return;
      const c = this.ctx, t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
    },
    fire(n) { this.level = Math.min(1, n / 500); },
    tickFire() { if (this.on && this.level > 0.01 && R() < this.level * 0.7) this.hit(0.03 + R() * 0.03, 1200 + R() * 3500, 3, 0.04 + this.level * 0.12); },
    event(ev) {
      if (!this.on) return;
      switch (ev[0]) {
        case 'strike': { const d = 0.25 + R() * 1.2; this.hit(0.25, 3000, 0.7, 0.5, 0, 'highpass'); this.hit(2.8, 120, 0.8, 0.9, d, 'lowpass', 0.08); this.hit(1.6, 300, 1, 0.35, d + 0.3, 'lowpass', 0.2); break; }
        case 'launch': this.tone(500, 1700, 0.7, 0.035, 0, 'sine'); this.hit(0.6, 4000, 1, 0.05, 0, 'highpass', 0.05); break;
        case 'burst': this.hit(0.5, 900, 0.8, 0.45, 0, 'lowpass'); for (let k = 0; k < 10; k++) this.hit(0.04, 2500 + R() * 3000, 4, 0.08, 0.15 + R() * 0.9); break;
        case 'explode': this.hit(0.9, 220, 0.7, 0.7, 0, 'lowpass'); this.tone(90, 35, 0.6, 0.35, 0, 'sine'); break;
        case 'hiss': this.hit(.19, 3700, .8, .065, 0, 'highpass', .012); break;
        case 'crack': this.hit(0.12, 1800, 2, 0.25); break;
        case 'land': if (ev[1] > 300) this.hit(0.25, 260, 1, 0.3, 0, 'lowpass'); break;
      }
    }
  };

  function createWorld(cfg = {}) {
    const AMBIENT = cfg.kind === 'ambient';
    const DPR = Math.min(2, devicePixelRatio || 1);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let CELL = cfg.cell || (innerWidth < 700 ? 3 : 2);
    let W = 0, H = 0, HW = 0, HH = 0, gen = 0, ready = false, busy = false, bufs = null, pending = false, lastFrame = null, lastSent = 0, simDebt = 0;
    let solidCopy = new Uint8Array(0), comp = null, inputQ = [], lightsBottom = 0, sleeping = false, idleFrames = 0, engineWind = 0.3, port = null;
    let textureUnder=null, textureStructuralIds=new Set(), textureBackdrop=[0,0,0];
    let textureAtlas=null, textureMask=null, textureCanvas=null, textureOwners=null;
    let host = null, root = null, cv = null, airCv = null, ax = null, raf = 0, flakes = [], down = false, px = 0, py = 0, holdN = 0;
    const S = { tool: FIRE, brush: 6, glow: 1, snowing: false, storm: false, heatView: false, sharp: true, paused: false, snowEverywhere: true,   // no lights in Havoc to settle on (2026-11-24)
      lightMode: 0, windBase: 0.3, lights: false,   // no string lights in Havoc (user, 2026-11-24); the ambient layer hangs them only when asked
      palette: 'classic', compact: AMBIENT, rain: 0, floor: !AMBIENT, sound: false };
    const api = { rigidEnabled:!!cfg.rigid, active: false, stats: null, toggle() { api.active ? stop() : start(); } };
    const statsWaiters = [], countWaiters = new Map(); let countId = 0;

    /* ---------------- the engine: a worker, or on the page ---------------- */
    /* Sleeping (2026-11-18, ambient layer only): with nothing falling, burning or lit and nothing waiting to be sent, the
       loop stops asking for frames after about half a second, instead of running at 60 frames a second forever (that
       kept a quarter of a CPU core busy on an idle page). Anything that could need a frame wakes it: something asked of
       the world (spawn, heat, snow, rain, lights…), the page changing or scrolling, the engine's reply, the tab coming back. */
    const q = (...items) => { inputQ.push(...items); wake(); };
    function wake() {
      if (!AMBIENT || !sleeping || !api.active) return;
      sleeping = false; idleFrames = performance.now(); lastT = idleFrames;
      raf = requestAnimationFrame(loop);
    }
    function startEngine() {
      return new Promise(resolve => {
        const onPage = () => {
          const go = () => { let handler = null; window.ElementsENGINE({ post: m => setTimeout(() => onEngine(m)), on: fn => { handler = fn; } }); port = { post: m => setTimeout(() => handler && handler(m)), worker: false, kill() {} }; resolve(); };
          if (window.ElementsENGINE) return go();
          const s = document.createElement('script'); s.src = CORE; s.onload = go; s.onerror = () => resolve(); document.head.appendChild(s);
        };
        try {
          const wk = new Worker(CORE); let ok = false;
          // any first message means the worker is running (a stats probe before init answers with an error, which is fine)
          wk.onmessage = e => { if (!ok) { ok = true; clearTimeout(probe); resolve(); if (e.data && e.data.t === 'error') return; } onEngine(e.data); };
          wk.onerror = e => { if (!ok) { clearTimeout(probe); wk.terminate(); onPage(); } else console.error('Elements engine:', e.message); };
          port = { post: (m, t) => wk.postMessage(m, t || []), worker: true, kill() { wk.terminate(); } };
          const probe = setTimeout(() => { if (!ok) { wk.terminate(); onPage(); } }, 3000);   // never answered: run on the page
          wk.postMessage({ t: 'stats' });
        } catch (err) { onPage(); }
      });
    }
    // Cadence (2026-11-25): the Holo material's colours, from a Prism foil sheet holospot renders once (plugins/foil.js)
    async function holoSheet() {
      const F = window.CadenceFoil; if (!F || !port) return;
      try {
        const d = await F.sheet({ material: 'prism', lean: 14, size: 256 }); if (!d || !port) return;
        const im = new Image(); im.src = d; await im.decode();
        const S2 = 128, c = document.createElement('canvas'); c.width = c.height = S2; const g = c.getContext('2d');
        g.filter = 'brightness(1.5) saturate(1.3)'; g.drawImage(im, 32, 32, 192, 192, 0, 0, S2, S2);
        const px = g.getImageData(0, 0, S2, S2).data, rgb = new Uint8Array(S2 * S2 * 3);
        for (let i = 0, j = 0; i < px.length; i += 4) { rgb[j++] = px[i]; rgb[j++] = px[i + 1]; rgb[j++] = px[i + 2]; }
        port.post({ t: 'holo', rgb: rgb.buffer, size: S2 }, [rgb.buffer]);
      } catch {}
    }
    const setOpt = (key, value) => { S[key] = value; if (port) port.post({ t: 'opt', key, value }); wake(); };

    /* ---------------- read the screen into cells (havoc), or an empty world (ambient) ---------------- */
    // computed colours come as rgb()/rgba() or, from color-mix(), as color(srgb r g b / a) with 0–1 channels
    function parseColor(s) {
      const m = String(s).match(/[\d.]+/g) || [0, 0, 0, 0];
      if (/^color\(/.test(s)) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] === undefined ? 1 : +m[3]];
      return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
    }
    // the part of an element you can actually see: inside the window and inside every scrolling/clipping ancestor
    const clipCache = new Map();
    function clipOf(el) {
      if (!el || el === document.documentElement) return { l: 0, t: 0, r: innerWidth, b: innerHeight };
      if (clipCache.has(el)) return clipCache.get(el);
      let c = clipOf(el.parentElement);
      const cs = getComputedStyle(el);
      if (cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const r = el.getBoundingClientRect();
        c = { l: Math.max(c.l, r.left), t: Math.max(c.t, r.top), r: Math.min(c.r, r.right), b: Math.min(c.b, r.bottom) };
      }
      clipCache.set(el, c);
      return c;
    }
    const seen = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.05 || cs.display === 'none') return false; } return true; };
    const cellBox = (r, clip) => ({
      x0: Math.max(0, Math.round(Math.max(r.left, clip.l) / CELL)), y0: Math.max(0, Math.round(Math.max(r.top, clip.t) / CELL)),
      x1: Math.min(W, Math.round(Math.min(r.right, clip.r) / CELL)), y1: Math.min(H, Math.round(Math.min(r.bottom, clip.b) / CELL)),
      rx0: Math.round(r.left / CELL), ry0: Math.round(r.top / CELL), rx1: Math.round(r.right / CELL), ry1: Math.round(r.bottom / CELL)
    });
    function inRound(x, y, b, rad) {
      if (rad <= 0) return true;
      const cx = x < b.rx0 + rad ? b.rx0 + rad : x >= b.rx1 - rad ? b.rx1 - rad - 1 : x;
      const cy = y < b.ry0 + rad ? b.ry0 + rad : y >= b.ry1 - rad ? b.ry1 - rad - 1 : y;
      return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
    }
    const ours = el => el && el.closest && el.closest('#elements-host, #elements-ambient, #havoc-host, [data-havoc-ignore]');

    let run = 0, pictures = 0, foreign = 0;   // last read: images/icons turned into material, and how many came from other sites   // bumped on every start and stop, so callbacks from a closed run do nothing

    const fragmentCache=new Map(),hiddenSources=new Map();
    function restoreSources(){
      for(const [el,value] of hiddenSources)el.style.visibility=value;
      hiddenSources.clear();fragmentCache.clear();
    }
    async function rasterize(my) {
      restoreSources();
      W = Math.ceil(innerWidth / CELL); H = Math.ceil(innerHeight / CELL); const N = W * H;
      const grid = new Uint8Array(N), colR = new Uint8Array(N), colG = new Uint8Array(N), colB = new Uint8Array(N);
      const owner = new Uint16Array(N), layer = new Uint8Array(N), boxOf = new Uint16Array(N);
      const els = [], boxCol = [[0, 0, 0]];
      // the backdrop: the page's own background colour
      const pick = el => { const c = parseColor(getComputedStyle(el).backgroundColor); return c[3] > 0.5 ? c : null; };
      let found = null; for (let e = document.elementFromPoint(innerWidth * 0.6, innerHeight * 0.5); e && !found; e = e.parentElement) found = pick(e);
      const bodyBg = (cfg.materialAware ? (pick(document.body) || pick(document.documentElement) || found || [255,255,255]) : (found || pick(document.body) || pick(document.documentElement) || [255,255,255])).slice(0,3);
      const L = { under: new Map(), textures: [], W, H, N, grid, colR, colG, colB, owner, layer, boxOf, els, boxCol, bodyBg };
      if (AMBIENT) return L;
      const materialOf = (el, fallback) => {
        if (!cfg.materialAware) return 'legacy';
        const explicit = el.closest('[data-havoc-material]')?.dataset.havocMaterial;
        if (['paper','ink','glass','plastic','metal','wood','panel','stone'].includes(explicit)) return explicit;
        return fallback;
      };
      const newEl = (thresh, isBox, material = 'legacy') => { els.push({ thresh, children: [], isBox, material }); boxCol.push([0, 0, 0]); return els.length; };
      // a cell's colour, see-through colours blended over what's already there
      const put = (i, id, r, g, b, a = 1) => {
        if (a < 1) { const u = grid[i] ? [colR[i], colG[i], colB[i]] : bodyBg; r = u[0] + (r - u[0]) * a; g = u[1] + (g - u[1]) * a; b = u[2] + (b - u[2]) * a; }
        if(cfg.materialAware && owner[i] && owner[i]!==id){if(!L.under.has(i))L.under.set(i,[]);L.under.get(i).push(owner[i]);if(!L.buried)L.buried=new Map();if(!L.buried.has(i))L.buried.set(i,[]);L.buried.get(i).push([owner[i],colR[i],colG[i],colB[i]]);}
        grid[i] = M.PAGE; owner[i] = id; colR[i] = r; colG[i] = g; colB[i] = b;
      };
      const over = i => { layer[i] = layer[i] === 1 || layer[i] === 2 ? 2 : 3; };   // content sitting on a panel, or on the page
      const idOf = new Map(), area = innerWidth * innerHeight;
      const boxAbove = el => { for (let e = el && el.parentElement; e; e = e.parentElement) if (idOf.has(e)) return idOf.get(e); return 0; };

      // 1. panels: a visible background or border, smaller than most of the screen (the big ones are the backdrop)
      for (const el of document.body.querySelectorAll('*')) {
        if (ours(el) || /^(SCRIPT|STYLE|SVG|PATH|IMG|CANVAS|BR|HTML|BODY)$/i.test(el.tagName)) continue;
        // Native controls are captured by their dedicated silhouette pass, not their UA background rectangle.
        if (cfg.materialAware && el.matches('input[type=range], input[type=checkbox], input[type=radio]')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        if (r.width * r.height > area * 0.55) continue;
        const cs = getComputedStyle(el), bgc = parseColor(cs.backgroundColor);
        const sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => ({ w: Math.max(0, Math.round(parseFloat(cs['border' + s + 'Width']) / CELL)) * (cs['border' + s + 'Style'] === 'none' ? 0 : 1), c: parseColor(cs['border' + s + 'Color']) }));
        if (bgc[3] < 0.02 && !sides.some(s => s.w && s.c[3] > 0.08)) continue;
        if (!seen(el)) continue;
        const b = cellBox(r, clipOf(el.parentElement)); if (b.x1 <= b.x0 || b.y1 <= b.y0) continue;
        const id = newEl(0.2, true, materialOf(el, /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ? 'glass' : el.tagName === 'BUTTON' ? 'plastic' : 'panel')); idOf.set(el, id); if(cfg.materialAware && el.hasAttribute('data-havoc-structure')) {els[id-1].structure=el.dataset.havocStructure;els[id-1].anchor=el.hasAttribute('data-havoc-anchor');}
        if(cfg.materialAware){
          // A hairline divider is visible ink, not a load-bearing shelf.
          els[id-1].divider=bgc[3]<.02 && !els[id-1].structure && sides.every(side=>side.w<=1);
          const w=b.rx1-b.rx0,h=b.ry1-b.ry0;
          if(w>0&&h>0&&w*h<=W*H){
            const hi=document.createElement('canvas');hi.width=Math.ceil(w*CELL*DPR);hi.height=Math.ceil(h*CELL*DPR);
            const hx=hi.getContext('2d');hx.scale(DPR,DPR);
            const rect=el.getBoundingClientRect(),x=rect.left-b.rx0*CELL,y=rect.top-b.ry0*CELL;
            hx.beginPath();hx.roundRect(x,y,rect.width,rect.height,Math.max(0,parseFloat(cs.borderTopLeftRadius)||0));hx.clip();
            hx.fillStyle=cs.backgroundColor;hx.fillRect(x,y,rect.width,rect.height);
            for(const [side,xx,yy,ww,hh] of [['Top',x,y,rect.width,parseFloat(cs.borderTopWidth)||0],['Bottom',x,y+rect.height-(parseFloat(cs.borderBottomWidth)||0),rect.width,parseFloat(cs.borderBottomWidth)||0],['Left',x,y,parseFloat(cs.borderLeftWidth)||0,rect.height],['Right',x+rect.width-(parseFloat(cs.borderRightWidth)||0),y,parseFloat(cs.borderRightWidth)||0,rect.height]]){hx.fillStyle=cs['border'+side+'Color'];hx.fillRect(xx,yy,ww,hh);}
            L.textures.push({id,canvas:hi,x:b.rx0,y:b.ry0,w,h,element:el,sourceRect:[rect.left,rect.top,rect.width,rect.height]});
          }
        }
        const rad = Math.round(parseFloat(cs.borderTopLeftRadius) / CELL) || 0;
        const mid = (((b.y0 + b.y1) >> 1) * W + ((b.x0 + b.x1) >> 1)), u = grid[mid] ? [colR[mid], colG[mid], colB[mid]] : bodyBg;
        boxCol[id] = bgc[3] >= 0.02 ? [u[0] + (bgc[0] - u[0]) * bgc[3], u[1] + (bgc[1] - u[1]) * bgc[3], u[2] + (bgc[2] - u[2]) * bgc[3]] : u.slice();
        for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
          if (!inRound(x, y, b, rad)) continue;
          let c = null;
          if (y < b.ry0 + sides[0].w) c = sides[0].c; else if (y >= b.ry1 - sides[2].w) c = sides[2].c;
          else if (x < b.rx0 + sides[3].w) c = sides[3].c; else if (x >= b.rx1 - sides[1].w) c = sides[1].c;
          const i = y * W + x;
          if (c && c[3] > 0.08) put(i, id, c[0], c[1], c[2], c[3]); else if (bgc[3] >= 0.02) put(i, id, bgc[0], bgc[1], bgc[2], bgc[3]); else continue;
          layer[i] = 1; boxOf[i] = id;
        }
      }
      // 2. pictures: <img>, <canvas> and the small SVG icons, sampled at cell size
      const sample = (src, el, r) => {
        if (my !== run) return;
        const b = cellBox(r, clipOf(el.parentElement)); if (b.x1 <= b.x0 || b.y1 <= b.y0) return;
        const w = b.rx1 - b.rx0, h = b.ry1 - b.ry0; if (w <= 0 || h <= 0) return;
        const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
        let d; try { const ox = oc.getContext('2d', { willReadFrequently: true }); if (cfg.materialAware && el.tagName === 'IMG') {
          const cs=getComputedStyle(el), sw=src.naturalWidth||src.width, sh=src.naturalHeight||src.height;
          if(sw>0&&sh>0){
            let dw=w,dh=h;
            if(cs.objectFit==='cover'||cs.objectFit==='contain'||cs.objectFit==='scale-down'||cs.objectFit==='none'){
              let scale=cs.objectFit==='cover'?Math.max(r.width/sw,r.height/sh):Math.min(r.width/sw,r.height/sh);
              if(cs.objectFit==='none')scale=1;
              if(cs.objectFit==='scale-down')scale=Math.min(1,scale);
              dw=sw*scale*w/r.width;dh=sh*scale*h/r.height;
            }
            const pos=cs.objectPosition.split(/\s+/);
            const offset=(v,space,ratio)=>v?.endsWith('%')?space*parseFloat(v)/100:v?.endsWith('px')?parseFloat(v)*ratio:space*.5;
            ox.drawImage(src,offset(pos[0],w-dw,w/r.width),offset(pos[1],h-dh,h/r.height),dw,dh);
          }else ox.drawImage(src,0,0,w,h);
        }else ox.drawImage(src, 0, 0, w, h); d = ox.getImageData(0, 0, w, h).data; } catch (e) { return 'tainted'; }   // another site's picture
        pictures++; const id = newEl(0.18, false, materialOf(el, el.tagName === 'VIDEO' ? 'glass' : 'paper')), par = boxAbove(el); if (par) els[par - 1].children.push(id);
        if(cfg.materialAware){
          const hi=document.createElement('canvas'); hi.width=Math.ceil(w*CELL*DPR); hi.height=Math.ceil(h*CELL*DPR);
          const hx=hi.getContext('2d'); const cs=getComputedStyle(el); const sw=src.naturalWidth||src.videoWidth||src.width,sh=src.naturalHeight||src.videoHeight||src.height;
          try{let dw=hi.width,dh=hi.height;if(el.tagName==='IMG'&&sw&&sh&&cs.objectFit!=='fill'){let scale=cs.objectFit==='cover'?Math.max(r.width/sw,r.height/sh):Math.min(r.width/sw,r.height/sh);if(cs.objectFit==='none')scale=1;if(cs.objectFit==='scale-down')scale=Math.min(1,scale);dw=sw*scale*hi.width/r.width;dh=sh*scale*hi.height/r.height;}const pos=cs.objectPosition.split(/\s+/);const off=(v,space)=>v?.endsWith('%')?space*parseFloat(v)/100:v?.endsWith('px')?parseFloat(v)*DPR:space/2;hx.drawImage(src,off(pos[0],hi.width-dw),off(pos[1],hi.height-dh),dw,dh);L.textures.push({id,canvas:hi,x:b.rx0,y:b.ry0,w,h});}catch{}
        }
        const rad = Math.round((parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) / CELL);
        for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
          if (!inRound(x, y, b, rad)) continue;
          const k = ((y - b.ry0) * w + (x - b.rx0)) * 4, a = d[k + 3] / 255;
          if (a > 0.25) { const i = y * W + x; over(i); put(i, id, d[k], d[k + 1], d[k + 2], a); }
        }
      };
      const pics = []; pictures = 0; foreign = 0;
      for (const el of document.body.querySelectorAll('img, canvas, svg, video')) {
        if (ours(el) || el.classList.contains('foil-cv') || (el.tagName === 'svg' && el.ownerSVGElement)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 3 || r.height < 3 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || !seen(el)) continue;
        if (el.tagName === 'IMG') {
          if (!(el.complete && el.naturalWidth) || sample(el, el, r) !== 'tainted') continue;
          // a picture from another site can't be read directly: fetch it again through Cadence's image proxy on the NAS
          // (same origin), and if that fails too, give it a plain fill so it still burns instead of vanishing
          const im = new Image(), url = el.currentSrc || el.src;
          pics.push(new Promise(res => {
            const flat = () => { pictures++; foreign++; const id = newEl(0.18, false), par = boxAbove(el); if (par) els[par - 1].children.push(id); const b = cellBox(r, clipOf(el.parentElement));
              for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) { const i = y * W + x, t = ((x * 7 + y * 13) % 9) / 9; over(i); put(i, id, 96 + 24 * t, 92 + 22 * t, 104 + 20 * t, 1); } };
            const done = ok => { clearTimeout(tm); if (!ok || sample(im, el, r) === 'tainted') flat(); else foreign++; res(); };
            const tm = setTimeout(() => { im.onload = im.onerror = null; flat(); res(); }, 2500);
            im.onload = () => done(true); im.onerror = () => done(false);
            if (/^https?:/i.test(url)) im.src = 'api/img?url=' + encodeURIComponent(url); else done(false);
          }));
          continue;
        }
        else if (el.tagName === 'CANVAS' || el.tagName === 'VIDEO') sample(el, el, r);
        else if (r.width <= 96 && r.height <= 96 && pics.length < 400) {
          // icons are painted by the stylesheet: carry the computed paint onto a copy of every shape before rasterizing it
          const cs = getComputedStyle(el), copy = el.cloneNode(true);
          copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', r.width); copy.setAttribute('height', r.height);
          const paint = s => `color:${s.color};fill:${s.fill};stroke:${s.stroke};stroke-width:${s.strokeWidth};stroke-linecap:${s.strokeLinecap};stroke-linejoin:${s.strokeLinejoin};stroke-dasharray:${s.strokeDasharray};stroke-dashoffset:${s.strokeDashoffset};opacity:${s.opacity};fill-opacity:${s.fillOpacity};stroke-opacity:${s.strokeOpacity}`;
          copy.setAttribute('style', paint(cs));
          const src = el.querySelectorAll('*'), dst = copy.querySelectorAll('*');
          for (let k = 0; k < src.length && k < 200; k++) dst[k].setAttribute('style', paint(getComputedStyle(src[k])));
          const im = new Image();
          pics.push(new Promise(res => { im.onload = () => { sample(im, el, r); res(); }; im.onerror = res; setTimeout(res, 400); }));
          im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy).replace(/currentColor/g, cs.color));
        }
      }
      await Promise.all(pics);
      if (my !== run) return null;
      // 3. words: each visible word in its own font; every cell its ink touches belongs to the word
      const tc = document.createElement('canvas'), tx = tc.getContext('2d', { willReadFrequently: true }), range = document.createRange();
      const drawWord = (text, r, el, cs) => {
        const clip = clipOf(el);
        if (r.right < clip.l || r.left > clip.r || r.bottom < clip.t || r.top > clip.b) return;
        const col = parseColor(cs.color); if (col[3] < 0.05) return;
        if (cs.textTransform === 'uppercase') text = text.toUpperCase(); else if (cs.textTransform === 'lowercase') text = text.toLowerCase();
        const x0 = Math.floor(r.left / CELL), y0 = Math.floor(r.top / CELL), cw = Math.ceil(r.width / CELL) + 3, ch = Math.ceil(r.height / CELL) + 2;
        tc.width = cw * CELL; tc.height = ch * CELL;
        tx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; tx.fillStyle = '#000';
        if ('letterSpacing' in tx) tx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        const asc = tx.measureText(text).fontBoundingBoxAscent || r.height * 0.8;
        tx.fillText(text, r.left - x0 * CELL, r.top - y0 * CELL + asc);
        const d = tx.getImageData(0, 0, tc.width, tc.height).data;
        const id = newEl(0.12, false, materialOf(el, 'ink')), par = idOf.get(el) || boxAbove(el); if (par) els[par - 1].children.push(id);
        if(cfg.materialAware){
          const hi=document.createElement('canvas');hi.width=Math.ceil(cw*CELL*DPR);hi.height=Math.ceil(ch*CELL*DPR);
          const hx=hi.getContext('2d');hx.scale(DPR,DPR);hx.font=tx.font;hx.fillStyle=cs.color;if('letterSpacing' in hx)hx.letterSpacing=tx.letterSpacing;hx.fillText(text,r.left-x0*CELL,r.top-y0*CELL+asc);
          els[id-1].glyph = words + 1;
          L.textures.push({id,canvas:hi,x:x0,y:y0,w:cw,h:ch});
        }
        const cx0 = Math.max(0, Math.floor(clip.l / CELL)), cx1 = Math.min(W, Math.ceil(clip.r / CELL)), cy0 = Math.max(0, Math.floor(clip.t / CELL)), cy1 = Math.min(H, Math.ceil(clip.b / CELL));
        for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
          const gx = x0 + cx, gy = y0 + cy; if (gx < cx0 || gx >= cx1 || gy < cy0 || gy >= cy1) continue;
          let a = 0;
          for (let sy = 0; sy < CELL; sy++) for (let sx = 0; sx < CELL; sx++) a += d[((cy * CELL + sy) * tc.width + cx * CELL + sx) * 4 + 3];
          if (a / (CELL * CELL) > (cfg.rigid ? 0 : 12)) { const i = gy * W + gx; over(i); put(i, id, col[0], col[1], col[2], col[3]); }
        }
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => !n.nodeValue.trim() || ours(n.parentElement) || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/.test(n.parentElement.tagName) ? 2 : 1 });
      const styleOf = new Map(); let words = 0, glyphCount=0;
      while (walker.nextNode() && words < 4000) {
        const n = walker.currentNode, el = n.parentElement, pr = el.getBoundingClientRect();
        if (pr.bottom < 0 || pr.top > innerHeight || pr.width === 0) continue;
        if (!styleOf.has(el)) styleOf.set(el, seen(el) ? getComputedStyle(el) : null);
        const cs = styleOf.get(el); if (!cs) continue;
        const re = /\S+/g; let mt;
        while ((mt = re.exec(n.nodeValue))) { range.setStart(n, mt.index); range.setEnd(n, mt.index + mt[0].length); const r = range.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; if(cfg.materialAware&&glyphCount<2400){
          // Match original Physics: capture each visible character using its DOM Range geometry.
          let offset=mt.index;for(const glyph of mt[0]){range.setStart(n,offset);offset+=glyph.length;range.setEnd(n,offset);const gr=range.getBoundingClientRect();if(gr.width&&gr.height){drawWord(glyph,gr,el,cs);glyphCount++;}}
        }else drawWord(mt[0], r, el, cs); words++; }
      }
      for (const el of document.body.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), textarea')) {
        if (ours(el) || !seen(el)) continue;
        const text = el.value || el.placeholder; if (!text) continue;
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (r.bottom < 0 || r.top > innerHeight || !r.width) continue;
        tx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const lh = parseFloat(cs.fontSize) * 1.3, left = r.left + parseFloat(cs.paddingLeft), top = r.top + (el.tagName === 'TEXTAREA' ? parseFloat(cs.paddingTop) : (r.height - lh) / 2), w = tx.measureText(text).width;
        drawWord(text.slice(0, 200), { left, top, right: Math.min(r.right, left + w), bottom: top + lh, width: w, height: lh }, el, { color: el.value ? cs.color : 'rgba(138,135,127,1)', fontStyle: cs.fontStyle, fontWeight: cs.fontWeight, fontSize: cs.fontSize, fontFamily: cs.fontFamily, letterSpacing: cs.letterSpacing, textTransform: 'none' });
      }
      if (cfg.materialAware) for (const el of document.body.querySelectorAll('input[type=range], input[type=checkbox], input[type=radio]')) {
        if (ours(el) || !seen(el)) continue;
        const r = el.getBoundingClientRect(), b = cellBox(r, clipOf(el.parentElement));
        const id = newEl(0.24, false, materialOf(el, 'metal')), par = boxAbove(el);
        if (par) els[par-1].children.push(id);
        const range = el.type === 'range', min = Number(el.min || 0), max = Number(el.max || 100);
        const frac = Math.max(0, Math.min(1, (Number(el.value)-min)/Math.max(0.001,max-min)));
        const cx = b.rx0 + (b.rx1-b.rx0)*frac, cy = (b.ry0+b.ry1)/2;
        for(let y=b.y0;y<b.y1;y++) for(let x=b.x0;x<b.x1;x++){
          const thumb = range && Math.abs(x-cx)<=Math.max(2,(b.ry1-b.ry0)*0.35);
          if(range && !thumb && Math.abs(y-cy)>1) continue;
          const i=y*W+x; over(i); const color=thumb||(!range&&el.checked)?[95,160,220]:[125,135,145]; put(i,id,...color);
        }
      }
      clipCache.clear();
      return L;
    }
    // ambient: the page is invisible ground, like Havoc's: the top of every line of text and of everything solid-looking
    // (cards, buttons, fields, pictures, chips) is a ledge snow and rain rest on; sent to the engine as [x0, x1, y, …].
    // Read when the page changes (scroll, typing, a new view, resize), not on a timer.
    let ledgesDirty = true, ledgeMO = null, domLedges = [], extraLedges = [], extraDirty = false;
    const SOLIDISH = /^(IMG|SVG|INPUT|BUTTON|TEXTAREA|SELECT|CANVAS|VIDEO|HR)$/;
    function sendLedges() { extraDirty = false; q(['surf', ...domLedges, ...extraLedges]); }
    function ledges() {
      ledgesDirty = false;
      const out = [], seen = new Set(), add = (l, rt, t) => {
        if (rt - l < 6 || t < 2 * CELL || t >= innerHeight) return;
        const x0 = Math.max(0, Math.floor(l / CELL)), x1 = Math.min(W, Math.ceil(rt / CELL)), y = Math.round(t / CELL), k = y * 4096 + x0;   // round: the snow's underside lands on the edge, not a cell above it
        if (y < 2 || y >= H || seen.has(k)) return; seen.add(k); out.push(x0, x1, y);
      };
      if (cfg.ledges) { for (const el of document.querySelectorAll(cfg.ledges)) { const r = el.getBoundingClientRect(); add(r.left, r.right, r.top); } domLedges = out; sendLedges(); return; }
      // things that look solid
      let n = 0;
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, { acceptNode: el => (ours(el) || el.closest('#xm-string,#xm-glow,#xm-ring,.hp-mirror,.nav-scrim') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      for (let el = walk.nextNode(); el && n < 1500; el = walk.nextNode()) {
        const r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 6 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        n++;
        if (SOLIDISH.test(el.tagName.toUpperCase())) { add(r.left, r.right, r.top); continue; }
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.2) continue;
        const bg = parseColor(cs.backgroundColor), bw = parseFloat(cs.borderTopWidth) || 0;
        if ((bg[3] > 0.15 && r.width < innerWidth * 0.9) || (bw >= 1 && cs.borderTopStyle !== 'none') || cs.backgroundImage !== 'none' && r.width < innerWidth * 0.9) add(r.left + 2, r.right - 2, r.top);
      }
      // every line of text: snow sits on the letters
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: t => (/\S/.test(t.nodeValue) && t.parentElement && !ours(t.parentElement) && !t.parentElement.closest('script,style,#xm-string,.hp-mirror') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
      const range = document.createRange(); let m = 0;
      for (let t = tw.nextNode(); t && m < 2500; t = tw.nextNode()) {
        const pr = t.parentElement.getBoundingClientRect(); if (pr.bottom < 0 || pr.top > innerHeight || !pr.width) continue;
        range.selectNodeContents(t); const fs = parseFloat(getComputedStyle(t.parentElement).fontSize) || 14;
        // on the tops of the lowercase letters: the line's middle, less a fifth of the font size (x-height)
        for (const rc of range.getClientRects()) { m++; if (rc.width > 4 && rc.height > 6) add(rc.left + 1, rc.right - 1, rc.top + rc.height / 2 - fs * 0.2); }
      }
      domLedges = out; sendLedges();
    }
    function watchLedges(on) {
      const dirty = () => { ledgesDirty = true; wake(); };
      if (on && !ledgeMO) {
        // (2026-11-18) a text change arrives on a text node: judge it by its element. Things floating over the page (the
        // Island and its clock, toast bubbles, the phone tab bar) can't change where anything lands, so they don't count
        ledgeMO = new MutationObserver(muts => { if (muts.some(m => { const el = m.target.nodeType === 1 ? m.target : m.target.parentElement; return !(el && el.closest && (ours(el) || el.closest('#xm-string,#xm-glow,#xm-ring,.hp-mirror,.isl,.ftoast,.toasts,#tabbar'))); })) dirty(); });
        ledgeMO.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        addEventListener('scroll', dirty, true); addEventListener('resize', dirty); document.addEventListener('visibilitychange', dirty);
        ledgeMO.off = () => { ledgeMO.disconnect(); removeEventListener('scroll', dirty, true); removeEventListener('resize', dirty); document.removeEventListener('visibilitychange', dirty); };
      } else if (!on && ledgeMO) { ledgeMO.off(); ledgeMO = null; }
    }

    /* ---------------- sending the page to the engine ---------------- */
    let lay = null;
    function allocBufs() { bufs = { buf: new ArrayBuffer(W * H * 4), lbuf: new ArrayBuffer(W * H * 4), ov: new ArrayBuffer(HW * HH * 4), heat: new ArrayBuffer(HW * HH * 4), solid: new ArrayBuffer(W * H), material: new ArrayBuffer(W * H) }; solidCopy = new Uint8Array(W * H); }
    function sizeCanvas() {
      cv.width = W * CELL * DPR; cv.height = H * CELL * DPR; cv.style.width = W * CELL + 'px'; cv.style.height = H * CELL + 'px';
      if (!comp) comp = makeGL(cv) || make2D(cv);
      comp.resize(W, H, HW, HH);
    }
    function sendInit(L, remapFrom) {
      gen++;
      fray.clear();
      textureAtlas=L.textures; textureUnder=L.under; textureOwners=L.owner.slice(); textureBackdrop=L.bodyBg; textureStructuralIds=new Set(L.els.flatMap((e,k)=>e.structure?[k+1,...e.children]:[]));
      if(textureCanvas){textureCanvas.width=Math.ceil(L.W*CELL*DPR);textureCanvas.height=Math.ceil(L.H*CELL*DPR);textureCanvas.style.width=L.W*CELL+'px';textureCanvas.style.height=L.H*CELL+'px';textureMask=document.createElement('canvas');textureMask.width=textureCanvas.width;textureMask.height=textureCanvas.height;}
      const msg = { t: 'init', profiles, captured:cfg.rigid?L.textures.map(t=>t.id):[], rigid: !!cfg.rigid, materialAware: !!cfg.materialAware, buriedLayers: Array.from(L.buried||[]), gen, W: L.W, H: L.H, grid: L.grid, colR: L.colR, colG: L.colG, colB: L.colB, owner: L.owner, layer: L.layer, boxOf: L.boxOf, els: L.els, boxCol: L.boxCol, bodyBg: L.bodyBg };
      if (remapFrom) { msg.remap = true; msg.map = { same: false }; }
      lay = { W: L.W, H: L.H };
      W = L.W; H = L.H; HW = Math.ceil(W / 4); HH = Math.ceil(H / 4);
      // every option first, so the lights are built the way this world wants them
      for (const [k, v] of Object.entries({ snowing: S.snowing, storm: S.storm, heatView: S.heatView, sharp: S.sharp, paused: S.paused, snowEverywhere: S.snowEverywhere, lightMode: S.lightMode, windBase: S.windBase, reduced, lights: S.lights, palette: S.palette, compact: S.compact, rain: S.rain, floor: S.floor })) port.post({ t: 'opt', key: k, value: v });
      port.post(msg, [L.grid.buffer, L.colR.buffer, L.colG.buffer, L.colB.buffer, L.owner.buffer, L.layer.buffer, L.boxOf.buffer]);
      holoSheet();
      allocBufs(); sizeCanvas(); busy = false; ready = true; lastFrame = null;
      api.stats = { pieces: L.els.length, pictures, foreign, cells: W * H, worker: port.worker, compositor: comp.kind };
      if (AMBIENT) { ledgesDirty = true; ledges(); watchLedges(true); }
    }

    /* ---------------- frames back from the engine ---------------- */
    const SCORCH=Array.from({length:32},(_,k)=>{
      const c=k/31,d=Math.min(1,Math.max(0,c*2.3-.78)),mix=(a,b)=>Math.round(a+(b-a)*d);
      return `rgba(${mix(104,13)},${mix(56,9)},${mix(20,8)},${Math.min(.97,.1+c*1.25).toFixed(2)})`;
    });
    // Torn paper shows its pale inside; a crack catches the light. Kept per captured cell, so it travels with the piece.
    const fray=new Map();
    const edgePaint=[null,null,null,'rgba(203,148,86,.56)','rgba(206,238,249,.48)',
      'rgba(15,11,7,.44)','rgba(5,9,12,.48)','rgba(11,15,20,.32)',
      'rgba(220,231,242,.19)','rgba(241,246,255,.45)'];
    const drawFray=(ctx,i,x,y,size)=>{
      const kind=fray.get(i);if(!kind)return;
      const grain=((i*2654435761)>>>28)/15;
      if(kind===1){
        // Short, staggered fibres leave some of the original image visible.
        ctx.fillStyle='rgba(225,201,161,.62)';
        ctx.fillRect(x,y+grain*size*.55,size*(.45+.55*grain),size*.45);
        return;
      }
      ctx.fillStyle=edgePaint[kind] || `rgba(226,232,236,${(.16+.3*grain).toFixed(2)})`;
      ctx.fillRect(x,y,size,size);
    };
    let wetCv=null,wetImg=null,wetShown=false;
    function drawTextureFragments(frame){
      for(let k=0;k<(frame.fray?.length||0);k+=2)if(!fray.has(frame.fray[k]) || frame.fray[k+1]>=6)fray.set(frame.fray[k],frame.fray[k+1]);
      if(!textureCanvas||!textureMask||!textureAtlas)return;
      const g=textureCanvas.getContext('2d'), mask=textureMask.getContext('2d'), unit=CELL*DPR;
      g.clearRect(0,0,textureCanvas.width,textureCanvas.height);
      mask.clearRect(0,0,textureMask.width,textureMask.height);
      if(!cfg.rigid && frame.textureDamage){mask.fillStyle='#fff';for(let i=0;i<frame.textureDamage.length;i++)if(frame.textureDamage[i]===1&&textureOwners[i])mask.fillRect((i%W)*unit,Math.floor(i/W)*unit,unit,unit);}
      const byId=new Map(textureAtlas.map(t=>[t.id,t]));
      for(const id of frame.detached||[]){
        const el=byId.get(id)?.element;
        if(el && !hiddenSources.has(el)){
          hiddenSources.set(el,el.style.visibility);
          el.style.visibility='hidden';
        }
      }
      // Structural source holes must occlude the original DOM even when the low-resolution compositor is transparent.
      if(cfg.rigid && frame.textureDamage && textureStructuralIds.size){
        // The compositor already paints the holes, with the light of any fire on them. Painting them again here
        // would cut a dark silhouette out of the glow, so just hide what is completely gone.
        const left=new Set();
        for(let i=0;i<frame.textureDamage.length;i++)if(frame.textureDamage[i]!==1&&textureStructuralIds.has(textureOwners[i]))left.add(textureOwners[i]);
        for(const t of textureAtlas)if(t.element&&textureStructuralIds.has(t.id)&&!left.has(t.id)&&!hiddenSources.has(t.element)){
          hiddenSources.set(t.element,t.element.style.visibility);t.element.style.visibility='hidden';
        }
      }else if(frame.textureDamage && textureStructuralIds.size){
        g.fillStyle='rgb('+textureBackdrop.join(',')+')';
        const surviving=new Set();
        for(let i=0;i<frame.textureDamage.length;i++)if(frame.textureDamage[i]!==1&&textureStructuralIds.has(textureOwners[i]))surviving.add(textureOwners[i]);
        // Cover the exact CSS footprint, including sub-cell edges omitted by rasterization.
        for(const t of textureAtlas)if(t.sourceRect&&textureStructuralIds.has(t.id)&&!surviving.has(t.id)){const [x,y,w,h]=t.sourceRect;g.fillRect(Math.floor(x*DPR),Math.floor(y*DPR),Math.ceil((x+w)*DPR)-Math.floor(x*DPR),Math.ceil((y+h)*DPR)-Math.floor(y*DPR));}
        for(let i=0;i<frame.textureDamage.length;i++)if(frame.textureDamage[i]===1&&textureStructuralIds.has(textureOwners[i]))g.fillRect((i%W)*unit,Math.floor(i/W)*unit,unit,unit);
      }
      // Restore fine surface detail over the coarse scorch pass, clipped to surviving source cells.
      if(!S.heatView && S.sharp){
        const scorch=frame.textureScorch||[];
        for(let k=0;k<scorch.length;k+=2){
          const i=scorch[k],t=byId.get(textureOwners[i]);if(!t)continue;
          const dx=(i%W)*unit,dy=Math.floor(i/W)*unit,sx=dx-t.x*unit,sy=dy-t.y*unit;
          if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
          if(cfg.rigid){   // the picture itself browns, then blackens
            g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
            drawFray(g,scorch[k],dx,dy,unit);
            const heat=scorch[k+1];
            g.fillStyle=SCORCH[heat>>3];g.fillRect(dx,dy,unit,unit);
            // A curled lip casts a narrow shadow and exposes the underside.
            if(heat>105 && frame.textureDamage){
              const mask=frame.textureDamage;
              const nx=(mask[i+1]===1)-(mask[i-1]===1),ny=(mask[i+W]===1)-(mask[i-W]===1);
              if(nx || ny){
                // Neighbouring fibres lift together, then darken at peak heat.
                const crease=.76+.24*Math.sin((i%W)*.34+Math.floor(i/W)*.18);
                const lift=unit*crease*Math.min(1.15,(heat-105)/92);
                g.fillStyle='rgba(10,6,3,.44)';
                g.fillRect(dx-nx*lift,dy-ny*lift,unit,unit);
                g.fillStyle=heat>192?'rgba(40,29,21,.88)':'rgba(196,145,86,.48)';
                g.fillRect(dx+nx*lift,dy+ny*lift,unit,unit);
              }
            }
            continue;
          }
          g.globalAlpha=Math.max(0,1-scorch[k+1]/255);
          g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
        }
        g.globalAlpha=1;
      }
      // Reveal captured underlying surfaces only where the foreground has been removed.
      let revealed=0;
      if(!S.heatView && !frame.exposedLayers && frame.textureEmpty && textureUnder){
        for(const i of frame.textureEmpty){
          const stack=textureUnder.get(i);if(!stack)continue;
          const dx=(i%W)*unit,dy=Math.floor(i/W)*unit;
          for(const id of stack){if(textureStructuralIds.has(id))continue;const t=byId.get(id);if(!t)continue;const sx=dx-t.x*unit,sy=dy-t.y*unit;if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);revealed++;}
        }
      }
      for(const [i,id] of frame.exposedLayers||[]){
        const t=byId.get(id);if(!t)continue;
        const dx=(i%W)*unit,dy=Math.floor(i/W)*unit,sx=dx-t.x*unit,sy=dy-t.y*unit;
        if(sx>=0&&sy>=0&&sx<t.canvas.width&&sy<t.canvas.height)g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
      }
      // A letter covers only part of its cells: draw the surface it was printed on first, or the gaps show the background.
      const drawUnder=(ctx,i,dx,dy,size)=>{
        for(const id of textureUnder?.get(i)||[]){
          const t=byId.get(id);if(!t?.sourceRect)continue;
          const sx=(i%W-t.x)*unit,sy=(Math.floor(i/W)-t.y)*unit;
          if(sx>=0&&sy>=0&&sx<t.canvas.width&&sy<t.canvas.height)ctx.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,size,size);
        }
      };
      if(fray.size)for(const i of fray.keys())if(frame.textureDamage?.[i]===0)drawFray(g,i,(i%W)*unit,Math.floor(i/W)*unit,unit);
      let count=0;
      const settled=frame.textureSettled||[];
      for(let k=0;k<settled.length;k+=3){
        const dest=settled[k],i=settled[k+1],t=byId.get(textureOwners[i]);if(!t)continue;
        const sx=(i%W-t.x)*unit,sy=(Math.floor(i/W)-t.y)*unit,dx=(dest%W)*unit,dy=Math.floor(dest/W)*unit;
        if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
        g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
        if(settled[k+2]){g.fillStyle='rgba(20,10,5,'+Math.min(.95,settled[k+2]/255)+')';g.fillRect(dx,dy,unit,unit);}
      }
      const active=new Set();
      for(const s of frame.textureFragments||[]){
        g.save();g.translate((s.x+.5)*unit,(s.y+.5)*unit);g.rotate(s.a);
        if(s.glyph){
          const t=byId.get(s.glyph);
          if(t){
            g.filter=s.damage ? 'brightness('+Math.max(.12,1-s.damage/255)+')' : 'none';
            g.drawImage(t.canvas,(t.x-s.originX-.5)*unit,(t.y-s.originY-.5)*unit);
            count+=s.n;
          }
          g.restore();
          continue;
        }
        // Compose a fragment once in local coordinates. Rebuild its bitmap
        // only when strain or scorching changes the surface.
        active.add(s.id);
        let cached=fragmentCache.get(s.id);
        // A burning piece shifts as it gets lighter: keep the bitmap where its first cell is.
        const place=c=>{
          const x=c.x+((s.ox-c.ox)||0)*unit,y=c.y+((s.oy-c.oy)||0)*unit;
          g.drawImage(c.canvas,x,y);
          // Only the cut edges flash as the shard turns. Reuse their local coordinates.
          if(c.facets?.length){
            const light=Math.pow(Math.abs(Math.cos(s.a*2+s.id*.71)),12);
            if(light<.04)return;
            g.fillStyle='rgba(235,250,255,'+(.65*light)+')';
            for(let k=0;k<c.facets.length;k+=2)g.fillRect(x+c.facets[k],y+c.facets[k+1],unit,.65*unit);
          }
        };
        if(cached && s.changes){
          const q=cached.canvas.getContext('2d');q.setTransform(1,0,0,1,-cached.x,-cached.y);
          for(let n=0;n<s.changes.length;n+=4){
            const [i,life,lx,ly]=[s.changes[n],s.changes[n+1],s.changes[n+2],s.changes[n+3]];
            const dx=Math.round((cached.ox+lx-.5)*unit-cached.x)+cached.x,dy=Math.round((cached.oy+ly-.5)*unit-cached.y)+cached.y;
            q.clearRect(dx,dy,unit,unit);
            if(i<0)continue;
            const t=byId.get(textureOwners[i]);if(!t)continue;
            const sx=(i%W-t.x)*unit,sy=(Math.floor(i/W)-t.y)*unit;
            if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
            drawUnder(q,i,dx,dy,unit);q.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
            drawFray(q,i,dx,dy,unit);
            if(life){q.fillStyle=SCORCH[life>>3];q.fillRect(dx,dy,unit,unit);}
          }
          cached.revision=s.revision;
        }
        if(cached && cached.revision===s.revision && cached.damage===s.damage){
          place(cached);
          count+=cached.drawn;g.restore();continue;
        }
        let ctx=g,drawn=0;
        if(cfg.rigid && s.id && s.uv.length>=32){
          let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
          for(let k=0;k<s.uv.length;k++){
            l=Math.min(l,s.dx[k]);r=Math.max(r,s.dx[k]);
            t=Math.min(t,s.dy[k]);b=Math.max(b,s.dy[k]);
          }
          const canvas=document.createElement('canvas');
          // An undamaged piece sits on whole cells. Keep them on whole pixels, or hairlines show between rows.
          canvas.width=Math.ceil((r-l+1)*unit);canvas.height=Math.ceil((b-t+1)*unit);
          const x=(l-.5)*unit,y=(t-.5)*unit;
          ctx=canvas.getContext('2d');ctx.translate(-x,-y);
          cached={canvas,x,y,facets:s.material==="glass"?[]:null,ox:s.ox,oy:s.oy,revision:s.revision,damage:s.damage};
          fragmentCache.set(s.id,cached);
        }
        // Bent or split pieces have cells between pixels: overlap them slightly instead.
        const whole=cached && s.whole, size=whole || !cfg.rigid ? unit : unit+.7;
        for(let k=0;k<s.uv.length;k++){
          const i=s.uv[k];if(i<0)continue;const t=byId.get(textureOwners[i]);if(!t)continue;
          const sx=(i%W-t.x)*unit,sy=(Math.floor(i/W)-t.y)*unit;
          if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
          const dx=whole ? Math.round((s.dx[k]-.5)*unit-cached.x)+cached.x : (s.dx[k]-.5)*unit;
          const dy=whole ? Math.round((s.dy[k]-.5)*unit-cached.y)+cached.y : (s.dy[k]-.5)*unit;
          if(cfg.rigid)drawUnder(ctx,i,dx,dy,size);
          ctx.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,size,size);
          if(cfg.rigid)drawFray(ctx,i,dx,dy,size);
          if(cached?.facets && fray.get(i)===4)cached.facets.push(dx-cached.x,dy-cached.y);
          if(s.life[k]){ctx.fillStyle=cfg.rigid ? SCORCH[s.life[k]>>3] : 'rgba(20,10,5,'+Math.min(.95,s.life[k]/255)+')';ctx.fillRect(dx,dy,size,size);}drawn++;
         }
        if(cached){cached.drawn=drawn;place(cached);}
        count+=drawn;g.restore();
      }
      for(const id of fragmentCache.keys())if(!active.has(id))fragmentCache.delete(id);
      // damp paper is darker until it dries: a cell-sized mask, redrawn when the world sends a new one, laid over smoothly
      if(frame.wet){
        if(!wetCv||wetCv.width!==W||wetCv.height!==H){wetCv=document.createElement('canvas');wetCv.width=W;wetCv.height=H;wetImg=wetCv.getContext('2d').createImageData(W,H);}
        const d=wetImg.data;d.fill(0);
        for(const v of frame.wet){const o=(v>>4)*4;d[o]=6;d[o+1]=14;d[o+2]=24;d[o+3]=Math.max(0,((v&15)-1)*4);}
        wetCv.getContext("2d").putImageData(wetImg,0,0);wetShown=frame.wet.length>0;
      }
      if(wetShown){g.save();g.imageSmoothingEnabled=true;g.drawImage(wetCv,0,0,W*unit,H*unit);g.restore();}
      // pieces under water: seen through it, bluer the deeper they are
      const under=frame.underWater;
      if(under&&under.length){for(let k=0;k<under.length;k+=2){const i=under[k];g.fillStyle=`rgba(54,115,135,${Math.min(.31,.045+under[k+1]*.011).toFixed(2)})`;g.fillRect((i%W)*unit,Math.floor(i/W)*unit,unit,unit);}}
      // flames and ash pass in front of the picture
      const flying=frame.flying||[];
      for(let k=0;k<flying.length;k+=2){
        const i=flying[k],c=flying[k+1];
        g.fillStyle='rgba('+(c&255)+','+(c>>8&255)+','+(c>>16&255)+','+((c>>>24)/255).toFixed(2)+')';
        g.fillRect((i%W)*unit,Math.floor(i/W)*unit,unit,unit);
      }
      api.textureStats={overlapCells:textureUnder?.size||0,revealedCells:revealed,emptyCells:frame.textureEmpty?.length||0,captures:textureAtlas.length,fragmentCells:count,maskWidth:textureMask.width,maskHeight:textureMask.height};
    }
    function onEngine(msg) {
      if (msg.t === 'frame') {
        if (msg.stale || msg.gen !== gen) { if (msg.gen === gen && msg.bufs) bufs = msg.bufs; busy = false; return; }
        bufs = msg.bufs; busy = false;
        solidCopy.set(new Uint8Array(bufs.solid));
        comp.upload(bufs, S.heatView);
        lastFrame = msg; pending = true; lightsBottom = msg.lightsBottom; engineWind = msg.wind; wake();
        for (const ev of msg.events) Sound.event(ev);
        Sound.fire(msg.fire);
      } else if (msg.t === 'stats') { const w = statsWaiters.shift(); if (w) w(msg.data); }
      else if (msg.t === 'count') { const w = countWaiters.get(msg.id); if (w) { countWaiters.delete(msg.id); w(msg.n); } }
      else if (msg.t === 'probe') { const w = countWaiters.get(msg.id); if (w) { countWaiters.delete(msg.id); w(msg.m); } }
      else if (msg.t === 'error') console.error('Elements engine:', msg.message);
    }

    /* ---------------- snowflakes in the air (Nick's): they land as real snow ---------------- */
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
    const rnd = (a, b) => a + R() * (b - a);
    function sizeAir() { airCv.width = innerWidth * DPR; airCv.height = innerHeight * DPR; }
    function newFlake(anywhere) {
      const z = R(), near = !reduced && z > (AMBIENT ? 0.98 : 0.94), far = z < 0.22;   // the calm layer: plain flakes only (no blurry front ones, no crystals)
      const r = far ? rnd(0.5, 1.1) : near ? rnd(5, 9) : rnd(1.1, 2.6);
      const crys = !AMBIENT && !far && !near && R() < 0.25;
      return { x: rnd(-40, innerWidth + 40), y: anywhere ? rnd(-60, innerHeight * 0.9) : rnd(-40, -8), r: crys ? r * 2.2 : r, near, far, crys, spr: (R() * 3) | 0,
        vx: 0, vy: 0, ph: R() * 6.28, sp: rnd(0.6, 1.6), rot: R() * 6.28, vr: rnd(-0.03, 0.03), o: far ? rnd(0.35, 0.6) : near ? rnd(0.25, 0.45) : rnd(0.7, 1),
        pass: R() < (S.snowEverywhere ? 0.55 : 0.35) };
    }
    function updateAir(dt) {
      const want = S.snowing && !S.paused ? (reduced ? 50 : (cfg.flakes || 170)) : 0;
      const landed = [];
      mouse.vx *= 0.9; mouse.vy *= 0.9;
      const mspd = Math.hypot(mouse.vx, mouse.vy);
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        if (S.paused) continue;
        f.ph += 0.02 * f.sp * dt; f.rot += f.vr * dt;
        const dw = f.far ? 0.5 : f.near ? 1.4 : 1, fall = (f.far ? 0.35 : f.near ? 1.6 : 0.55 + f.r * 0.18 * (f.crys ? 0.35 : 1));
        f.vx += ((engineWind * 0.9 + Math.sin(f.ph) * 0.5) * dw - f.vx) * 0.035 * dt;
        f.vy += (fall - f.vy) * 0.05 * dt;
        if (!f.far) {
          const dx = f.x - mouse.x, dy = f.y - mouse.y, d2 = dx * dx + dy * dy, Rr = 70 + Math.min(110, mspd * 4);
          if (d2 < Rr * Rr) { const d = Math.sqrt(d2) || 1, k = (Rr - d) / Rr; f.vx += (dx / d) * k * (1.2 + mspd * 0.08) + mouse.vx * 0.1 * k; f.vy += (dy / d) * k + mouse.vy * 0.1 * k; }
        }
        f.x += f.vx * dt; f.y += f.vy * dt;
        // a mid-depth flake that touches something solid becomes snow in the grid
        if (!f.far && !f.near && f.vy > 0 && W) {
          const cx = Math.floor(f.x / CELL), cy = Math.floor(f.y / CELL);
          if (cx >= 0 && cx < W && cy >= 1 && cy < H) {
            const v = solidCopy[cy * W + cx];
            if (v && !(v === 2 && f.pass)) {
              if (S.snowEverywhere || cy <= lightsBottom) { landed.push(cx, cy - 1); if (f.r > 2.2 && cx + 1 < W) landed.push(cx + 1, cy - 1); }
              flakes.splice(i, 1); continue;
            }
          }
        }
        if (f.y > innerHeight + 20 || f.x < -80 || f.x > innerWidth + 80) flakes.splice(i, 1);
      }
      if (landed.length) q(['snow', ...landed]);
      if (!S.paused) while (flakes.length < want) flakes.push(newFlake(flakes.length < want * 0.3));
    }
    // Cached coloured scattering sprites; no per-flake gradient allocations.
    const snowGlow = new Map();
    function glowSprite(col) {
      const key = col.join(',');
      if (!snowGlow.has(key)) snowGlow.set(key, sprite(32, (g, s) => {
        const gr = g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
        gr.addColorStop(0, `rgba(${key},0.95)`); gr.addColorStop(0.35, `rgba(${key},0.45)`); gr.addColorStop(1, `rgba(${key},0)`);
        g.fillStyle = gr; g.fillRect(0,0,s,s);
      }));
      return snowGlow.get(key);
    }
    const cinematic=[];let lensCanvas=null;
    function emitCinematic(kind,x,y,r,power){
      if(cfg.rigid||!cfg.materialAware||AMBIENT||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const intensity=Math.max(0,Math.min(1,Number.isFinite(S.intensity)?S.intensity:.6));
      if(!intensity)return;
      const count=Math.round(24+intensity*100),particles=[];
      for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2;particles.push({a,d:.2+Math.random()*.8,spin:(Math.random()-.5)*2,size:1+Math.random()*1.8});}
      cinematic.push({kind,x,y,r:Math.min(400,Math.max(8,r)),power,intensity,start:performance.now(),particles});
      if(cinematic.length>8)cinematic.shift();
    }
    function drawLens(now){
      const e=[...cinematic].reverse().find(v=>v.kind==='force'&&v.power<0||v.kind==='blast');
      if(!e||!cv)return;
      const t=(now-e.start)/850;if(t>=1)return;
      const r=Math.min(130,e.r)*Math.sqrt(e.intensity/.6),x=e.x,y=e.y;
      if(r<4)return;
      if(!lensCanvas)lensCanvas=document.createElement('canvas');
      const n=Math.ceil(r*2);if(lensCanvas.width!==n||lensCanvas.height!==n){lensCanvas.width=n;lensCanvas.height=n;}
      const g=lensCanvas.getContext('2d');g.clearRect(0,0,n,n);
      // Sample the current page's visible simulation layer in narrow radial bands.
      // Transparent source pixels remain transparent; this is optical feedback, not physical strain.
      const sx=cv.width/innerWidth,sy=cv.height/innerHeight;
      for(let j=12;j>=1;j--){
        const a=j/12,rr=r*a,warp=e.kind==='force'?1+.28*(1-a)*(1-t):1+.12*Math.sin(a*14-t*10)*(1-t);
        g.save();g.beginPath();g.arc(n/2,n/2,rr,0,Math.PI*2);g.clip();
        const sr=rr*warp;
        if(x-sr>=0&&y-sr>=0&&x+sr<=innerWidth&&y+sr<=innerHeight){if(textureCanvas)g.drawImage(textureCanvas,(x-sr)*DPR,(y-sr)*DPR,sr*2*DPR,sr*2*DPR,n/2-rr,n/2-rr,rr*2,rr*2);g.drawImage(cv,(x-sr)*sx,(y-sr)*sy,sr*2*sx,sr*2*sy,n/2-rr,n/2-rr,rr*2,rr*2);}
        g.restore();
      }
      ax.save();ax.globalAlpha=(1-t)*.8;ax.drawImage(lensCanvas,x-r,y-r,r*2,r*2);ax.restore();
    }
    function drawCinematic(){
      const now=performance.now();ax.save();ax.setTransform(DPR,0,0,DPR,0,0);
      const stage=document.querySelector('[data-havoc-lab-stage]');
      if(stage){const b=stage.getBoundingClientRect();ax.beginPath();ax.rect(b.left,b.top,b.width,b.height);ax.clip();}
      if(lastFrame?.sink){
        const {x,y,life}=lastFrame.sink;
        const radius=5*CELL*Math.min(1,life/12);
        ax.beginPath();ax.arc((x+.5)*CELL,(y+.5)*CELL,radius,0,2*Math.PI);
        ax.fillStyle='#060709';ax.fill();
        ax.strokeStyle='rgba(220,213,190,.45)';ax.stroke();
      }
      drawLens(now);
      ax.globalCompositeOperation='lighter';
      for(let i=cinematic.length-1;i>=0;i--){
        const e=cinematic[i],t=(now-e.start)/850;if(t>=1){cinematic.splice(i,1);continue;}
        const pull=e.kind==='force'&&e.power<0,col=pull?'167,130,255':e.kind==='heat'?'255,95,45':'255,190,90';
        const radius=e.r*Math.sqrt(e.intensity/.6),fade=(1-t)*e.intensity;
        for(let j=0;j<3;j++){
          const k=Math.max(.02,pull?1-t-j*.12:t-j*.12);
          ax.beginPath();ax.arc(e.x,e.y,radius*k,0,Math.PI*2);ax.strokeStyle='rgba('+col+','+(fade*(.85-j*.2))+')';ax.lineWidth=1.2+j*.65;ax.stroke();
        }
        for(const p of e.particles){
          const k=pull?1-t:t,a=p.a+p.spin*t*(pull?1:.15),d=radius*p.d*k;
          const x=e.x+Math.cos(a)*d,y=e.y+Math.sin(a)*d;
          ax.strokeStyle='rgba('+col+','+fade+')';ax.lineWidth=p.size;ax.beginPath();ax.moveTo(x,y);ax.lineTo(x-Math.cos(a)*Math.min(12,d*.15)*(pull?-1:1),y-Math.sin(a)*Math.min(12,d*.15)*(pull?-1:1));ax.stroke();
        }
      }
      ax.restore();
    }
    function drawAir() {
      ax.setTransform(1, 0, 0, 1, 0, 0); ax.clearRect(0, 0, airCv.width, airCv.height);
      for (const f of flakes) {
        const X = f.x * DPR, Y = f.y * DPR;
        // Scatter light from actual simulated bulbs, including their sway and twinkle.
        if (!f.far && S.lights && lastFrame && lastFrame.snowLights && f.y < 220) {
          let best = null, strength = 0;
          for (const b of lastFrame.snowLights) {
            const dx = f.x - b[0]*CELL, dy = f.y - b[1]*CELL;
            const k = b[3] * Math.max(0, 1 - Math.hypot(dx,dy)/150);
            if (k > strength) { strength = k; best = b; }
          }
          if (best && strength > 0.05) {
            const sz = (f.r * 5 + 5)*DPR;
            ax.globalAlpha = strength * f.o * 0.85;
            ax.drawImage(glowSprite(best[2]), X-sz/2,Y-sz/2,sz,sz);
          }
        }
        ax.globalAlpha = f.o * (AMBIENT && lightPage ? 0.9 : 1);
        if (f.near) { const s = f.r * 2.6 * DPR; ax.drawImage(BOKEH, X - s / 2, Y - s / 2, s, s); continue; }
        if (f.crys) { const s = f.r * 2 * DPR; ax.setTransform(Math.cos(f.rot), Math.sin(f.rot), -Math.sin(f.rot), Math.cos(f.rot), X, Y); ax.drawImage(CRYS[f.spr], -s / 2, -s / 2, s, s); ax.setTransform(1, 0, 0, 1, 0, 0); continue; }
        const s = f.r * 2.4 * DPR; ax.drawImage(SOFT, X - s / 2, Y - s / 2, s, s);
      }
      ax.globalAlpha = 1;
      drawCinematic();
    }
    const onMouse = e => { const t = performance.now(), k = Math.max(1, t - mouse.t); mouse.vx = Math.max(-60, Math.min(60, (e.clientX - mouse.x) / k * 16)); mouse.vy = Math.max(-60, Math.min(60, (e.clientY - mouse.y) / k * 16)); mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = t; };
    let lightPage = true;

    /* ---------------- the loop ---------------- */
    let lastT = performance.now(), ledgeT = 0, wasHidden = false;
    function loop(now) {
      if (!api.active) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(2.5, (now - lastT) / 16.7 || 1); lastT = now;
      if (!ready) return;
      if (AMBIENT) {
        const hide = (cfg.hidden && cfg.hidden()) || document.hidden;
        if (hide !== wasHidden) { wasHidden = hide; host.style.setProperty('display', hide ? 'none' : 'block', 'important'); }
        // hidden (a meeting, a dialog, another tab): nothing to show, so sleep; the page changing back wakes it
        if (hide) { cancelAnimationFrame(raf); sleeping = true; return; }
        if ((ledgesDirty && now - ledgeT > 250) || now - ledgeT > 4000) { ledgeT = now; ledges(); } else if (extraDirty) sendLedges();
      }
      // nothing happening: ask the engine for a frame only now and then
      const idle = AMBIENT && lastFrame && lastFrame.quiet && !flakes.length && !S.snowing && !S.rain && !inputQ.length;
      if (pending && lastFrame) {
        comp.draw({ style: S.renderStyle || 0, glow: S.glow, aura: cfg.materialAware ? .55 : 1, flash: cfg.materialAware ? 0 : lastFrame.flash, heatOn: S.heatView, lit: !AMBIENT || document.documentElement.classList.contains('havoc-open') });   // cast light only while Havoc is open
        const sk = lastFrame.shake;
        cv.style.transform = !cfg.materialAware && sk > 0.3 ? `translate(${((R() - 0.5) * sk).toFixed(1)}px,${((R() - 0.5) * sk).toFixed(1)}px)` : '';
        drawTextureFragments(lastFrame);
        pending = false;
      }
      if (!busy && bufs && now - lastSent > (idle ? 250 : Math.max(14, S.labFrameInterval || 14))) {
        if (down && !S.worldTool && S.tool !== -1 && !AMBIENT) {
          if (S.tool === FIREWORK) { if (holdN++ % 10 === 0) q(['launch', px, py]); }
          else if (S.tool === LIGHTNING) { if (holdN++ % 25 === 0) q(['strike', px, py]); }
          else q(['paint', px, py, px, py, S.tool, S.brush]);
        }
        const input = inputQ; inputQ = [];
        // The world runs on real time: when frames come slower than 60 a second, a frame takes two steps, so water and fire
        // don't move in slow motion. The laboratory's slow speeds keep one step a frame on purpose.
        simDebt = Math.min(2.5, simDebt + (lastSent ? (now - lastSent) / 16.67 : 1));
        const steps = cfg.rigid && !S.labFrameInterval ? Math.max(1, Math.min(2, Math.floor(simDebt))) : 1;
        simDebt = Math.max(0, simDebt - steps);
        busy = true; lastSent = now;
        port.post({ t: 'frame', steps, cached:cfg.rigid?Array.from(fragmentCache,([id,v])=>[id,v.revision]):[], gen, view: { top: 0, viewH: H }, input, bufs }, [bufs.buf, bufs.lbuf, bufs.ov, bufs.heat, bufs.solid, bufs.material]);
        bufs = null;
      }
      if (S.snowing || flakes.length || lastFrame?.sink || cinematic.length) { updateAir(dt); drawAir(); airCv.dataset.dirty='1'; } else if (airCv.dataset.dirty) { ax.clearRect(0, 0, airCv.width, airCv.height); delete airCv.dataset.dirty; }
      if (flakes.length) airCv.dataset.dirty = 1;
      Sound.tickFire();
      if (AMBIENT) {
        // quiet = the engine's last frame had nothing moving, and nothing is waiting here (the 250 ms heartbeat to the engine
        // doesn't count); after 0.6 s of that, and with no reply on its way, stop asking for frames until something wakes it
        const still = idle && !ledgesDirty && !extraDirty && !inputQ.length && !airCv.dataset.dirty;
        if (!still) idleFrames = now; else if (now - idleFrames > 600 && !busy && !pending) { cancelAnimationFrame(raf); sleeping = true; }
      }
    }

    /* ---------------- Havoc's toolbar ---------------- */
    const T_ = (id, key, name, hint, color, icon) => ({ id, key, name, hint, color, icon });
    const TOOLS = [
      T_(FIRE, '1', 'Fire', 'Burns the page, boils water, melts snow', '#ff7a1f', '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
      T_(LIGHTNING, '2', 'Lightning', 'Click to strike: chars, boils, fuses sand to glass', '#cfd9ff', '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'),
      T_(FIREWORK, '3', 'Firework', 'Click to launch; hold for a show', '#ff5ad2', '<path d="M4.9 19.1 9 15M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9 7.8 7.8M16.2 16.2l2.9 2.9M19.1 4.9l-2.9 2.9"/><circle cx="12" cy="12" r="2"/>'),
      T_(SNOW, '4', 'Snow', 'Drifts down and piles up', '#dfe8f7', '<path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>'),
      T_(WATER, '5', 'Water', 'Finds the lowest point; puts fires out', '#4c8df6', '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>'),
      T_(LAVA, '6', 'Lava', 'Glows, lights things, turns to stone in water', '#ef5a12', '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>'),
      T_(ICE, '7', 'Ice', 'Melts in heat, freezes water it touches', '#a8d6f0', '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h3M8 8v3"/>'),
      T_(SAND, '8', 'Sand', 'Piles up; heat it into glass', '#d6b670', '<path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>'),
      T_(PLANT, '9', 'Holly', 'Drinks water and snow, climbs, grows berries', '#2f9e55', '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>'),
      T_(ACID, '0', 'Acid', 'Eats through the page, gives off fumes', '#7be040', '<path d="M10 2v7.31M14 9.3V1.99M8.5 2h7M14 9.3a6.5 6.5 0 1 1-4 0M5.52 16h12.96"/>'),
      T_(POWDER, '-', 'Gunpowder', 'Explodes when it gets hot', '#8a8580', '<circle cx="11" cy="13" r="8"/><path d="m16.5 7.5 3-3M19 2l1 1"/>'),
      T_(HOLO, '', 'Holo', 'Glitter in real foil: it shimmers as it moves and as you tilt', '#c9a8ff', '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>'),
      T_(OIL, '', 'Oil', 'Floats on water, catches fire easily', '#a07a4a', '<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5"/>'),
      T_(WOOD, '', 'Wood', 'Chars, then burns as embers', '#9a6a40', '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17ZM12 22v-3"/>'),
      T_(STEAM, '', 'Steam', 'Rises, then comes back down as rain', '#c9ced8', '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'),
      T_(STONE, '', 'Stone', 'Walls and floors', '#8c8f98', '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 9v6M16 15v6M16 3v6M3 15h18M3 9h18M8 15v6M8 3v6"/>'),
      T_(E, '=', 'Eraser', 'Clears anything', '#ffffff', '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21M22 21H7M5 11l9 9"/>'),
    ];

    const ICONS = {
      more: '<path d="m6 15 6-6 6 6"/>',
      aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
      tilt: '<rect x="7" y="3" width="10" height="18" rx="2" transform="rotate(-18 12 12)"/><path d="M3 20c2 1 5 1.5 8 1.5"/>',
      ignite: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
      storm: '<path d="M6 16.33A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.2M13 11l-4 6h6l-4 6"/>',
      heat: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
      settle: '<path d="M2 21h20M5 21V17M19 21v-3M12 21v-6M8 9l4-4 4 4M12 5v8"/>',
      snowfall: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
      pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
      play: '<path d="M6 3l14 9-14 9z"/>',
      lights: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4"/>',
      look: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
      reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
      close: '<path d="M18 6 6 18M6 6l12 12"/>',
    };

    ICONS.sound = '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>';
    ICONS.mute = '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m22 9-6 6M16 9l6 6"/>';
    const CSS = `
    :host{all:initial}
    *{box-sizing:border-box}
    canvas.sim{position:fixed;inset:0;cursor:crosshair;touch-action:none;pointer-events:auto}
    canvas.sim.aim{cursor:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><g fill='none' stroke='%23000' stroke-opacity='.55' stroke-width='3.5'><circle cx='20' cy='20' r='11'/><path d='M20 3v9M20 28v9M3 20h9M28 20h9'/></g><g fill='none' stroke='%23ff2b2b' stroke-width='1.6'><circle cx='20' cy='20' r='11'/><path d='M20 3v9M20 28v9M3 20h9M28 20h9'/></g><circle cx='20' cy='20' r='1.8' fill='%23ff2b2b'/></svg>") 20 20,crosshair}
    .reticle{position:fixed;width:52px;height:52px;margin:-26px 0 0 -26px;pointer-events:none;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><g fill='none' stroke='%23000' stroke-opacity='.55' stroke-width='3.5'><circle cx='20' cy='20' r='11'/><path d='M20 3v9M20 28v9M3 20h9M28 20h9'/></g><g fill='none' stroke='%23ff2b2b' stroke-width='1.6'><circle cx='20' cy='20' r='11'/><path d='M20 3v9M20 28v9M3 20h9M28 20h9'/></g><circle cx='20' cy='20' r='1.8' fill='%23ff2b2b'/></svg>") center/contain no-repeat;animation:reticle .45s ease-out forwards;filter:drop-shadow(0 0 4px rgba(255,40,40,.7))}
    @keyframes reticle{from{transform:scale(1.5);opacity:0}25%{transform:scale(1);opacity:1}to{transform:scale(.85);opacity:0}}
    .hud{position:fixed;user-select:none;-webkit-user-select:none;left:50%;bottom:22px;transform:translateX(-50%);width:max-content;display:flex;align-items:center;gap:3px;padding:7px;border-radius:20px;max-width:calc(100vw - 20px);flex-wrap:wrap;justify-content:center;
         background:linear-gradient(180deg,rgba(28,28,36,.82),rgba(12,12,18,.9));backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);
         border:1px solid rgba(255,255,255,.1);box-shadow:0 0 0 1px rgba(0,0,0,.4),0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);
         font:500 12px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#e9e7f2;pointer-events:auto;animation:rise .5s cubic-bezier(.2,1.2,.3,1)}
    @keyframes rise{from{transform:translateX(-50%) translateY(40px);opacity:0}}
    .brand{display:flex;align-items:center;gap:7px;padding:0 8px;font-weight:800;letter-spacing:.14em;font-size:11px;color:#fff}
    .brand i{width:9px;height:9px;border-radius:50%;background:#ff7a1f;box-shadow:0 0 10px #ff7a1f,0 0 2px #fff inset}
    .sep{width:1px;height:26px;background:rgba(255,255,255,.1);margin:0 3px}
    .modes{display:flex;padding:3px;gap:2px;border-radius:12px;background:rgba(255,255,255,.06)}
    .modes button{width:auto;height:30px;padding:0 10px;border-radius:9px;font:600 11.5px ui-sans-serif,system-ui,sans-serif;color:#bdbacb}
    .modes button.on{background:rgba(255,255,255,.14);color:#fff;box-shadow:none}
    button{all:unset;position:relative;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;cursor:pointer;color:#bdbacb;transition:background .15s,color .15s,transform .1s}
    button:hover{background:rgba(255,255,255,.07);color:#fff}
    button:focus-visible{outline:2px solid #fff;outline-offset:1px}
    button:active{transform:scale(.92)}
    button svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
    button.on{color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent),0 0 18px color-mix(in srgb,var(--c) 30%,transparent)}
    button .k{position:absolute;right:4px;bottom:3px;font-size:8.5px;opacity:.45;font-weight:700}
    .size{display:flex;align-items:center;gap:6px;padding:0 6px;color:#bdbacb;font-size:11px}
    .size input{width:70px;accent-color:#ff7a1f}
    .tip{position:fixed;bottom:84px;left:50%;transform:translateX(-50%);padding:8px 12px;border-radius:10px;background:rgba(12,12,18,.92);border:1px solid rgba(255,255,255,.1);color:#fff;font:500 12px/1.3 ui-sans-serif,system-ui,sans-serif;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .15s;box-shadow:0 10px 30px rgba(0,0,0,.4)}
    .tip b{color:var(--c)}
    .tip.show{opacity:1}
    .nm{display:none}
    .full{display:contents}
    .hud.unified{background:#1b201e;border:1px solid #4b504b;border-radius:13px;bottom:10px;box-shadow:0 8px 24px #0005}
    .unified:not(.phone) .full,.unified.phone.open .full{display:grid;gap:6px;width:min(740px,calc(100vw - 42px))}
    .unified [hidden]{display:none!important}
    .categories,.tooltray,.actions,.preferences{display:flex;gap:4px;align-items:center;justify-content:center;flex-wrap:wrap}
    .categories button,.tooltray button[data-world],.unified summary,.unified details button{width:auto;height:36px;padding:0 10px;font:600 14px system-ui;border-radius:6px;cursor:pointer;color:#d1d5ce;white-space:nowrap}
    .categories button[aria-pressed=true],.tooltray button.on{background:#394639;color:#d6efb0;box-shadow:none}
    .tooltray{padding:4px;border-block:1px solid #ffffff18}
    .actions button,.tooltray button[data-id]{height:42px;width:42px}
    .selection{color:#c6e58b;font:600 12px system-ui;min-width:76px}
    .unified summary{line-height:36px}
    .unified button:focus-visible,.unified summary:focus-visible{outline:2px solid #d9ee9d;outline-offset:-2px}
    .unified .categories,.unified .actions,.unified .tooltray{gap:7px}
    .unified .tooltray button{min-width:42px;min-height:42px}
    .unified .selection{font-size:14px}
    .unified details[open]{display:flex;flex-wrap:wrap;justify-content:center;width:100%}
    .preferences{gap:9px;font:12px system-ui;padding:6px}
    .preferences select{background:#343b35;color:#eee;border:1px solid #545a52;border-radius:5px;padding:4px;max-width:145px}
    .preferences [data-world-status]{max-width:290px;line-height:1.4}
    .unified .brand{display:none}
    .unified:not(.phone){max-height:54vh;overflow:auto}
    /* desktop: the bar stands down the left edge, so the whole page is clear to aim at */
    .hud.unified:not(.phone){left:12px;top:50%;bottom:auto;transform:translateY(-50%);width:224px;max-width:224px;max-height:calc(100vh - 24px);padding:8px;animation:riseL .4s cubic-bezier(.2,1.2,.3,1)}
    @keyframes riseL{from{transform:translateY(-50%) translateX(-40px);opacity:0}}
    .unified:not(.phone) .full{width:100%}
    .unified:not(.phone) .categories{flex-direction:column;align-items:stretch;gap:2px}
    .unified:not(.phone) .categories button{width:100%;box-sizing:border-box;place-items:center start;padding:0 10px}
    .unified:not(.phone) .tooltray{justify-content:flex-start}
    .unified:not(.phone) .actions,.unified:not(.phone) .preferences{justify-content:flex-start}
    .unified:not(.phone) .size input{width:100%;flex:1}
    .unified:not(.phone) .size{width:100%;box-sizing:border-box}
    .unified:not(.phone) .preferences select{max-width:100%}
    .unified:not(.phone) + .tip{left:264px;top:16px;bottom:auto;transform:none}
    .hud.unified:not(.phone){transition:transform .28s cubic-bezier(.3,1.1,.4,1);padding-right:22px}
    .hud.unified:not(.phone) .tuck{position:absolute;top:6px;right:2px;width:18px;height:28px;border-radius:6px}
    .hud.unified:not(.phone) .tuck svg{width:14px;height:14px;transition:transform .28s}
    .hud.unified.tucked:not(.phone){transform:translate(calc(-100% + 8px),-50%);cursor:pointer}
    .hud.unified.tucked:not(.phone) .tuck svg{transform:rotate(180deg)}
    .hud.unified.tucked:not(.phone) .full{visibility:hidden}

    @keyframes riseP{from{transform:translateY(40px);opacity:0}}
    .hud.phone{left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));transform:none;width:auto;max-width:none;flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:0;padding:6px 8px 8px;border-radius:22px;animation:riseP .45s cubic-bezier(.2,1.2,.3,1)}
    .hud.phone .grab{width:38px;height:4px;border-radius:2px;background:rgba(255,255,255,.28);align-self:center;margin:0 0 6px}
    .hud.phone .mini{display:flex;align-items:center;gap:4px}
    .hud.phone .mini .gap{flex:1}
    .hud.phone .mini .minisize{flex:1;display:flex;align-items:center;min-width:70px;padding:0 6px}
    .hud.phone .mini .minisize input{width:100%;accent-color:#ff5a3c}
    .hud.phone .full{display:none}
    .hud.phone.open .full{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:4px;max-height:46vh;overflow:auto;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08)}
    .hud.phone.open .mini [data-id=more] svg{transform:rotate(180deg)}
    .hud.phone button{width:56px;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border-radius:13px}
    .hud.phone button svg{width:21px;height:21px}
    .hud.phone .k{display:none}
    .hud.phone .nm{display:block;font:600 9.5px/1 ui-sans-serif,system-ui,-apple-system,sans-serif;max-width:54px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:0}
    .hud.phone .brand,.hud.phone .sep{display:none}
    .hud.phone .modes{width:100%;margin-bottom:4px}
    .hud.phone .modes button{flex:1;width:auto;height:36px;flex-direction:row}
    .hud.phone .size{flex:1 1 100%;height:40px;padding:0 10px;font-size:12px}.hud.phone .size input{margin-left:6px}
    .hud.phone .size input{flex:1;width:auto}
    .hud.phone ~ .tip{display:none}
    .busy{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);font:800 13px ui-sans-serif,system-ui,sans-serif;letter-spacing:.2em;color:#fff;text-shadow:0 0 18px rgba(255,120,40,.9);pointer-events:none}
    `;

    let hud = null, tipEl = null;
    const LIGHT_MODES = ['Twinkle', 'Chase', 'Steady', 'Off'];
    // Phones (2026-11-24, user: "how can we make this more mobile friendly"): the toolbar tucks away to a slim bar with
    // the current material, the last three used, More and close; swipe up (or More) for everything, each button named
    // instead of a key hint; picking a material tucks it away again. Computers are unchanged.
    const PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
    const SHORT = { tilt: 'Tilt', ignite: 'Ignite', snowfall: 'Snowfall', storm: 'Storm', settle: 'Snow on', lights: 'Lights', heat: 'Heat', look: 'Look', sound: 'Sound', pause: 'Pause', reset: 'Rebuild', close: 'Exit', more: 'More' };
    const btn = (id, title, color, key, icon) => `<button data-id="${id}" style="--c:${color || '#fff'}" aria-label="${title}">${'<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>'}${key ? `<span class="k">${key}</span>` : ''}<span class="nm">${SHORT[id] || title}</span></button>`;
    let recent = [], unTilt = null;
    const TILT_OK = PHONE && window.CadenceTilt && window.CadenceTilt.supported();
    const hints = () => ({ ignite: '<b>Ignite</b> · set a few things alight', snowfall: '<b>Snowfall</b> · let it snow', storm: '<b>Storm</b> · rain and lightning', heat: '<b>Heat view</b> · see temperature',
      settle: S.snowEverywhere ? '<b>Snow</b> · settles everywhere (click: only on the lights)' : '<b>Snow</b> · settles only on the lights (click: everywhere)',
      lights: '<b>Lights</b> · ' + LIGHT_MODES[S.lightMode] + ' (click to change)', look: S.sharp ? '<b>Look</b> · switch to all pixels' : '<b>Look</b> · switch to sharp',
      sound: S.sound ? 'Sound on' : 'Sound off', pause: S.paused ? 'Play · Space' : 'Pause · Space', reset: 'Rebuild the page and start over', close: 'Exit and restore · Esc' });
    function act(id) {
      if (id === 'tuck') { const t = hud.classList.toggle('tucked'); hud.querySelector('.tuck')?.setAttribute('aria-label', t ? 'Bring the toolbar back' : 'Tuck the toolbar away'); try { sessionStorage.setItem('havoc-bar-tucked', t ? '1' : '0'); } catch (_) {} return; }
      if (id === 'more') { hud.classList.toggle('open'); return; }
      if (id === 'tilt') { window.CadenceTilt.set(!window.CadenceTilt.wanted()).then(syncHud); return; }
      if (id[0] === 't') { S.worldTool=null; S.tool = +id.slice(1); recent = [S.tool, ...recent.filter(t => t !== S.tool)].slice(0, 4); if (PHONE) hud.classList.remove('open'); }
      else if (id === 'ignite') q(['ignite']);
      else if (id === 'snowfall') setOpt('snowing', !S.snowing);
      else if (id === 'storm') setOpt('storm', !S.storm);
      else if (id === 'heat') setOpt('heatView', !S.heatView);
      else if (id === 'settle') setOpt('snowEverywhere', !S.snowEverywhere);
      else if (id === 'lights') setOpt('lightMode', (S.lightMode + 1) % 4);
      else if (id === 'look') setOpt('sharp', !S.sharp);
      else if (id === 'sound') { if (Sound.on) { Sound.disable(); S.sound = false; } else S.sound = Sound.enable(); }
      else if (id === 'pause') setOpt('paused', !S.paused);
      else if (id === 'reset') { if(cfg.rigid && document.querySelector('#run')){document.querySelector('#run').click();return;} stop(); setTimeout(start, 60); return; }
      else if (id === 'close') { if(api.settingsPanel)api.settingsPanel.querySelector('[data-restore]').click();else stop(); return; }
      syncHud();
    }
    let closeLab,profiles,radial=null;
    // Right-click ring (2026-12-21, user: "what if right click opened a radial ... so it's a clean screen", then
    // "disappear"): on a computer the playground hides its toolbar and every tool lives in a ring that opens where you
    // aim. Groups sit on the inner ring; the group under the pointer fans its tools out around it. The wheel sets the
    // size. Phones keep their bar, because pressing and holding already pours. The lab keeps its bar as well.
    const RADIAL_CSS=`
    .rad-back{position:fixed;inset:0;pointer-events:auto;z-index:20}
    .rad{position:fixed;width:0;height:0;z-index:21;font:600 12px/1.1 ui-sans-serif,system-ui,-apple-system,sans-serif;color:#eae9df}
    .rad button{position:absolute;transform:translate(-50%,-50%) scale(.6);opacity:0;transition:transform .14s ease-out,opacity .12s ease-out,background .1s;pointer-events:auto;cursor:pointer;border:1px solid #ffffff1f;background:#191c1af5;color:inherit;box-shadow:0 4px 14px #000a}
    .rad.in button{transform:translate(-50%,-50%) scale(1);opacity:1}
    .rad .g{height:34px;padding:0 13px;border-radius:17px;white-space:nowrap;font-weight:650}
    .rad::before{content:'';position:absolute;left:-230px;top:-230px;width:460px;height:460px;border-radius:50%;background:radial-gradient(closest-side,#000a 55%,#0000);pointer-events:none}
    .rad .t{width:62px;height:62px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0;font:650 10px/1.05 inherit}
    .rad .t svg{width:20px;height:20px;fill:none;stroke:var(--c,#eae9df);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .rad .t span{max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .rad .t.word{font-size:10.5px}
    .rad button:hover,.rad button:focus-visible,.rad button.hot{background:#2e3a2ee6;outline:none;border-color:#d9ee9d66}
    .rad button.on{background:#394639;color:#d6efb0;border-color:#d9ee9d}
    .rad .mid{position:absolute;left:0;top:0;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:#151716e6;border:1px solid #ffffff1f;pointer-events:none;gap:3px;padding:6px;box-sizing:border-box}
    .rad .mid b{font-size:12px;max-width:72px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#d9ee9d}
    .rad .mid small{font:500 10px/1.1 inherit;color:#9a9e95}
    .rad-hint{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);padding:9px 15px;border-radius:18px;background:#151716e6;border:1px solid #ffffff1f;color:#eae9df;font:600 13px ui-sans-serif,system-ui,sans-serif;pointer-events:none;transition:opacity .6s;box-shadow:0 6px 18px #0007}
    .rad-hint kbd{font:inherit;color:#d9ee9d}
    .hud.gone{display:none}`;
    function setupRadial(tray,groups){
      const st=document.createElement('style');st.textContent=RADIAL_CSS;root.append(st);
      const hideBar=!document.querySelector('#experiment');   // the lab is an instrument panel: its bar stays
      if(hideBar){
        hud.classList.add('gone');
        const hint=document.createElement('div');hint.className='rad-hint';hint.setAttribute('data-havoc-ignore','');
        hint.innerHTML='<kbd>Right-click</kbd> for tools · <kbd>Esc</kbd> puts the page back';root.append(hint);
        setTimeout(()=>{hint.style.opacity='0';setTimeout(()=>hint.remove(),700);},4200);
      }
      const names=['Physical','Destruction','Materials','Environment','Forces','Controls'];
      const R1=98,R2=182,STEP=68;
      // a way back to the full bar, for Settings and the Engine lab
      const barBtn=document.createElement('button');barBtn.setAttribute('aria-label','Toolbar');barBtn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';
      barBtn.onclick=()=>hud.classList.remove('gone','tucked');
      const toolsOf=i=>i===5?[...hud.querySelectorAll('.actions button[data-id]')].filter(b=>['pause','sound','heat','look','reset','close'].includes(b.dataset.id)).concat(hideBar?[barBtn]:[]):[...tray.children].filter(b=>b.tagName==='BUTTON'&&+b.dataset.group===i);
      const label=b=>(b.getAttribute('aria-label')||b.textContent||'').trim();
      const current=()=>{const on=hud.querySelector('.tooltray .on');return on?label(on):'';};
      function close(){if(!radial)return;radial.back.remove();radial.el.remove();radial=null;}
      function select(b){close();b.click();}
      function open(x,y){
        close();
        const m=R2+36;x=Math.min(Math.max(x,m),innerWidth-m);y=Math.min(Math.max(y,m),innerHeight-m);
        const back=document.createElement('div');back.className='rad-back';
        const el=document.createElement('div');el.className='rad';el.setAttribute('role','menu');el.setAttribute('aria-label','Havoc tools');el.style.left=x+'px';el.style.top=y+'px';
        const mid=document.createElement('div');mid.className='mid';el.append(mid);
        const paint=()=>{mid.innerHTML='<b></b><small></small>';mid.firstChild.textContent=current()||'No tool';mid.lastChild.textContent='Size '+S.brush+' · scroll';};
        paint();
        let fan=[],hot=-1;
        const place=(b,a,r)=>{b.style.left=(Math.cos(a)*r).toFixed(1)+'px';b.style.top=(Math.sin(a)*r).toFixed(1)+'px';};
        const angle=i=>-Math.PI/2+i*Math.PI*2/names.length;
        function show(i){
          if(hot===i)return;hot=i;
          for(const n of fan)n.remove();fan=[];
          el.querySelectorAll('.g').forEach((g,k)=>g.classList.toggle('hot',k===i));
          const list=toolsOf(i),n=list.length;if(!n)return;
          let step=STEP/R2;if(n*step>Math.PI*2)step=Math.PI*2/n;
          const a0=angle(i)-(n-1)*step/2;
          list.forEach((src,k)=>{
            const b=document.createElement('button');b.className='t';b.setAttribute('role','menuitem');
            const name=label(src),svg=src.querySelector('svg');
            if(svg){b.append(svg.cloneNode(true));b.style.setProperty('--c',src.style.getPropertyValue('--c')||'#eae9df');}else b.classList.add('word');
            const sp=document.createElement('span');sp.textContent=src.dataset.id==='pause'?(S.paused?'Play':'Pause'):({'Laser heat':'Laser','Rebuild the page':'Rebuild','Heat view':'Heat'}[name]||name.replace(/ \(Esc\)/,''));if(sp.textContent.length>8)sp.style.fontSize='9px';b.append(sp);
            b.title=name;b.setAttribute('aria-label',name);
            if(src.classList.contains('on'))b.classList.add('on');
            place(b,a0+k*step,R2);
            b.onclick=e=>{e.stopPropagation();select(src);};
            b.onpointerup=e=>{if(e.button===2){e.stopPropagation();select(src);}};
            el.append(b);fan.push(b);
          });
          requestAnimationFrame(()=>el.classList.add('in'));
        }
        names.forEach((name,i)=>{
          const g=document.createElement('button');g.className='g';g.textContent=name;g.setAttribute('aria-haspopup','menu');
          place(g,angle(i),R1);
          g.onpointerenter=()=>show(i);g.onfocus=()=>show(i);g.onclick=e=>{e.stopPropagation();show(i);fan[0]?.focus();};
          el.append(g);
        });
        // start on the group that holds the tool in hand
        const on=hud.querySelector('.tooltray .on');show(on?+on.dataset.group:0);
        back.addEventListener('pointerdown',e=>{if(e.button!==2)close();});
        back.addEventListener('contextmenu',e=>{e.preventDefault();open(e.clientX,e.clientY);});
        el.addEventListener('contextmenu',e=>e.preventDefault());
        const wheel=e=>{e.preventDefault();S.brush=Math.min(16,Math.max(1,S.brush+(e.deltaY<0?1:-1)));const big=hud.querySelector('.size input');if(big)big.value=S.brush;paint();};
        back.addEventListener('wheel',wheel,{passive:false});el.addEventListener('wheel',wheel,{passive:false});
        root.append(back,el);
        radial={el,back,close,paint};
        requestAnimationFrame(()=>el.classList.add('in'));
      }
      cv.addEventListener('contextmenu',e=>{e.preventDefault();open(e.clientX,e.clientY);});
      api.openRadial=(x=innerWidth/2,y=innerHeight/2)=>open(x,y);
    }
    function organizeTools(){
      hud.classList.add('unified');
      hud.setAttribute('aria-label','Havoc');
      const full=hud.querySelector('.full');
      const categories=document.createElement('div');
      categories.className='categories';
      const tools=document.createElement('div');
      tools.className='tooltray';
      const settings=document.createElement('details');
      settings.innerHTML='<summary>Settings</summary>';
      const groups=['Physical tools','Destruction','Materials','Environment','Experimental forces'];
      const status=document.createElement('output');
      status.className='selection';
      const maps={shoot:0,weight:0,grab:0,drop:0,dent:0,fracture:1,blast:1,cut:1,heat:1,pull:4,sink:4};
      const selectGroup=index=>{
        for(const b of categories.children)b.setAttribute('aria-pressed',String(+b.dataset.group===index));
        for(const b of tools.children)b.hidden=+b.dataset.group!==index;
      };
      groups.forEach((name,i)=>{
        const b=document.createElement('button');
        b.textContent=name;b.dataset.group=i;
        b.onclick=e=>{e.stopPropagation();selectGroup(i);};
        categories.append(b);
      });
      for(const b of full.querySelectorAll('button')){
        const {world,id,mode}=b.dataset;
        if(mode==='elements')continue;
        if(mode==='physics'){b.textContent='Classic Physics';settings.append(b);continue;}
        let group=maps[world];
        if(id?.startsWith('t') && /^t\d+$/.test(id))group=2;
        if(['snowfall','storm','lights','settle','tilt'].includes(id))group=3;
        if(id==='ignite')group=1;
        if(group==null)continue;
        b.dataset.group=group;
        if(world)b.setAttribute('aria-label',b.textContent);
        tools.append(b);
      }
      const wind=full.querySelector('.wind').parentElement;wind.dataset.group=3;tools.append(wind);
      const size=full.querySelector('.size');
      const controls=document.createElement('div');
      controls.className='actions';
      controls.append(status,size);
      for(const id of ['heat','look','sound','pause','reset','close']){
        const b=full.querySelector('[data-id="'+id+'"]');
        if(b)controls.append(b);
      }
      const lab=document.createElement('button');
      lab.textContent='Engine lab';
      lab.style.cssText='width:auto;padding:0 10px;font:600 14px system-ui';
      lab.onclick=async e=>{
        e.stopPropagation();
        settings.open=false;
        if(closeLab){closeLab();return;}
        const mount=root;
        lab.disabled=true;
        try{
          const module=await import(new URL('../simulation/panel.mjs',here).href);
          if(api.active && root===mount) closeLab=module.openPanel(root,api.stats_,()=>{closeLab=null;settings.querySelector('summary').focus();});
        }catch(error){console.error(error);lab.textContent='Retry engine lab';}
        finally{lab.disabled=false;}
      };
      settings.append(lab);
      controls.append(settings);
      full.replaceChildren(categories,tools,controls);
      if(!PHONE){   // the bar can be tucked away into a slim tab at the edge, to reach what lies under it
        const tuck=document.createElement('button');tuck.className='tuck';tuck.dataset.id='tuck';tuck.setAttribute('aria-label','Tuck the toolbar away');
        tuck.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>';
        hud.append(tuck);
        try{if(sessionStorage.getItem('havoc-bar-tucked')==='1')hud.classList.add('tucked');}catch(_){}
      }
      S.worldTool=['shoot',1];
      selectGroup(0);
      if(!PHONE)setupRadial(tools,groups);
      if(api.settingsPanel)settings.append(api.settingsPanel);
      api.mountSettings=el=>{
        api.settingsPanel=el;
        settings.append(el);
        el.addEventListener('click',e=>e.stopPropagation());
      };
    }

    function buildHud() {
      hud = document.createElement('div'); hud.className = 'hud'; hud.setAttribute('role', 'toolbar'); hud.setAttribute('aria-label', 'Elements');
      if (PHONE) hud.classList.add('phone');
      hud.innerHTML = (PHONE ? `<div class="grab" aria-hidden="true"></div><div class="mini"></div>` : '') + `<div class="full"><div class="brand"><i></i>ELEMENTS</div>`
        + `<div class="modes" role="group" aria-label="Mode"><button data-mode="physics" aria-pressed="false">Physics</button><button data-mode="elements" class="on" aria-pressed="true">Elements</button></div><div class="sep"></div>`
        + (cfg.materialAware?'<div class="modes" style="flex-wrap:wrap">'+(cfg.rigid?'<button data-world="shoot">Shoot</button><button data-world="weight">Weight</button><button data-world="grab">Grab</button><button data-world="dent">Dent</button><button data-world="fracture">Fracture</button><button data-world="sink">Black hole</button>':'')+'<button data-world="blast">Blast</button><button data-world="pull">Gravity</button><button data-world="heat">Laser heat</button><button data-world="cut">Cut</button><button data-world="drop">Release</button></div>':'')
        + TOOLS.map(t => btn('t' + t.id, t.name, t.color, t.key, t.icon)).join('')
        + `<div class="sep"></div><label class="size">Size <input type="range" min="1" max="16" value="${S.brush}" aria-label="Brush size"></label><label class="size">Wind <input class="wind" type="range" min="-20" max="20" value="${Math.round(S.windBase * 10)}" aria-label="Wind"></label>`
        + (TILT_OK ? btn('tilt', 'Tilt to pour', '#9fd3c7', '', ICONS.tilt) : '') + btn('ignite', 'Ignite', '#ff7a1f', 'I', ICONS.ignite) + btn('snowfall', 'Snowfall', '#dfe8f7', 'S', ICONS.snowfall) + btn('storm', 'Storm', '#9fb4ff', 'T', ICONS.storm) + btn('heat', 'Heat view', '#ff6b3d', 'V', ICONS.heat) + btn('look', 'Look: sharp or pixel', '#fff', 'P', ICONS.look)
        + btn('sound', 'Sound', '#fff', '', ICONS.mute) + btn('pause', 'Pause', '#fff', '', ICONS.pause) + btn('reset', 'Rebuild the page', '#fff', '', ICONS.reset) + (PHONE ? '' : btn('close', 'Exit (Esc)', '#fff', '', ICONS.close)) + '</div>';
      if(cfg.rigid)organizeTools();
      if (PHONE) {   // swipe the bar up to open it, down to tuck it away
        let y0 = null;
        hud.addEventListener('pointerdown', e => { y0 = e.target.closest('.minisize') ? null : e.clientY; });
        hud.addEventListener('pointerup', e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; if (dy < -24) hud.classList.add('open'); else if (dy > 24) hud.classList.remove('open'); });
      }
      tipEl = document.createElement('div'); tipEl.className = 'tip';
      hud.addEventListener('click', e => {
        if (hud.classList.contains('tucked') && !e.target.closest('.tuck')) { act('tuck'); e.stopPropagation(); return; }   // tucked: a click anywhere on the tab brings it back
        const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
        if (b.dataset.mode) { if (b.dataset.mode === 'physics') { if(api.settingsPanel)api.settingsPanel.querySelector('[data-restore]').click();else stop(); dispatchEvent(new CustomEvent('havoc:mode', { detail: 'physics' })); } return; }
        if(b.dataset.world){S.worldName=b.dataset.world;S.worldLabel=b.textContent.trim()||S.worldLabel;if(PHONE)hud.classList.remove('open');S.worldTool=({dent:['dent',1],fracture:['fracture',1],grab:['grab',1],shoot:['shoot',1],weight:['weight',1],sink:['sink',1],blast:['blast',1],pull:['force',-6],heat:['heat',1000],cut:['cut',1],drop:['drop',1]})[b.dataset.world];syncHud();return;}
        if(/^t\d+$/.test(b.dataset.id)){S.worldTool=null;hud.querySelectorAll('[data-world]').forEach(n=>n.classList.remove('on'));}
        act(b.dataset.id);
      });
      hud.querySelector('.size input').addEventListener('input', e => { S.brush = +e.target.value; });
      hud.addEventListener('input', e => { if (!e.target.closest('.minisize')) return; S.brush = +e.target.value; const big = hud.querySelector('.size input'); if (big) big.value = S.brush; });
      hud.querySelector('input.wind').addEventListener('input', e => setOpt('windBase', +e.target.value / 10));
      hud.addEventListener('pointerover', e => {
        const b = e.target.closest('button'); if (!b || !b.dataset.id || PHONE) return;
        const t = TOOLS.find(x => 't' + x.id === b.dataset.id);
        tipEl.style.setProperty('--c', t ? t.color : '#fff'); tipEl.innerHTML = t ? `<b>${t.name}</b> · ${t.hint}` : hints()[b.dataset.id]; tipEl.classList.add('show');
      });
      hud.addEventListener('pointerout', () => tipEl.classList.remove('show'));
      root.append(hud, tipEl);
      syncHud();
    }
    function syncHud() {
      if (!hud) return;
      if (PHONE) {
        const mini = hud.querySelector('.mini'), tt = id => TOOLS.find(t => t.id === id);
        if (!recent.includes(S.tool)) recent = [S.tool, ...recent].slice(0, 4);
        const cur = tt(S.tool), rec = recent.filter(id => id !== S.tool && tt(id)).slice(0, 3);
        // a physical tool in hand: it, and its size, stay on the bar so the page can be seen while aiming
        const held = S.worldTool && S.worldName ? `<button data-world="${S.worldName}" class="on" style="--c:${S.worldName==='shoot'?'#ff3b30':'#fff'}" aria-label="${S.worldLabel||S.worldName}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.aim}</svg><span class="nm">${S.worldLabel||S.worldName}</span></button><label class="minisize"><input type="range" min="1" max="16" value="${S.brush}" aria-label="Size"></label>` : '';
        mini.innerHTML = held + (held ? rec.concat(cur ? [cur.id] : []).slice(0, 1) : [cur?.id, ...rec]).filter(id => tt(id)).map((id, k) => { const t = tt(id); return btn('t' + t.id, t.name, t.color, '', t.icon); }).join('')
          + (held ? '' : '<span class="gap"></span>') + btn('more', 'All tools', '#fff', '', ICONS.more) + btn('pause', 'Pause', '#fff', '', ICONS.pause) + btn('close', 'Exit', '#fff', '', ICONS.close);
      }
      cv?.classList.toggle('aim',S.worldTool?.[0]==='shoot');
      hud.querySelectorAll('[data-world]').forEach(b=>{const k=({dent:'dent',fracture:'fracture',grab:'grab',shoot:'shoot',weight:'weight',sink:'sink',blast:'blast',pull:'force',heat:'heat',cut:'cut',drop:'drop'})[b.dataset.world];const on=S.worldTool?.[0]===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
      hud.querySelectorAll('button[data-id]').forEach(b => {
        const id = b.dataset.id;
        b.classList.toggle('on', (!S.worldTool && id === 't' + S.tool) || (id === 'snowfall' && S.snowing) || (id === 'pause' && S.paused) || (id === 'lights' && S.lightMode !== 3) || (id === 'look' && !S.sharp) || (id === 'storm' && S.storm) || (id === 'heat' && S.heatView) || (id === 'settle' && !S.snowEverywhere) || (id === 'sound' && S.sound) || (id === 'tilt' && window.CadenceTilt && window.CadenceTilt.wanted()));
        if (id === 'pause') { b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${S.paused ? ICONS.play : ICONS.pause}</svg><span class="nm">${S.paused ? 'Play' : 'Pause'}</span>`; b.setAttribute('aria-label', S.paused ? 'Play' : 'Pause'); }
        if (id === 'sound') b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${S.sound ? ICONS.sound : ICONS.mute}</svg><span class="nm">Sound</span>`;
      });
      if(cfg.rigid){
        const current=hud.querySelector('.tooltray .on[data-world],.tooltray .on[data-id^="t"]');
        const selection=hud.querySelector('.selection');
        selection.textContent=current?.getAttribute('aria-label') || '';
        for(const b of hud.querySelectorAll('.tooltray button[data-id]'))b.setAttribute('aria-pressed',String(b.classList.contains('on')));
      }
    }
    function onKey(e) {
      if(closeLab && e.composedPath().some(n=>n.dataset?.enginePanel!==undefined)){if(e.key==='Escape'){e.preventDefault();closeLab();}return;}
      if (!api.active || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopPropagation();   // the app underneath shouldn't react while the page is matter
      if (radial && e.key === 'Escape') { e.preventDefault(); radial.close(); return; }
      if (api.openRadial && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) { e.preventDefault(); api.openRadial(mouse.x || innerWidth / 2, mouse.y || innerHeight / 2); return; }
      if (e.key === 'Escape' || (e.key === 'H' && e.shiftKey)) { e.preventDefault(); stop(); return; }
      const t = TOOLS.find(t => t.key && t.key === e.key);
      if (t) { S.worldTool=null; S.tool = t.id; e.preventDefault(); syncHud(); return; }
      const k = e.key.toLowerCase(), map = { i: 'ignite', s: 'snowfall', p: 'look', t: 'storm', v: 'heat' };
      if (map[k]) { act(map[k]); return; }
      if (e.key === ' ') { e.preventDefault(); act('pause'); }
      else if (e.key === '[') S.brush = Math.max(1, S.brush - 1);
      else if (e.key === ']') S.brush = Math.min(16, S.brush + 1);
    }
    const toGrid = e => [Math.floor(e.clientX / CELL), Math.floor(e.clientY / CELL)];

    /* ---------------- start / stop ---------------- */
    let locked = [], resizeT = 0;
    const onResize = () => { clearTimeout(resizeT); resizeT = setTimeout(async () => {
      if (!api.active) return;
      if (!AMBIENT) { stop(); start(); return; }
      // ambient: keep the loose snow, water and sand where it was (proportionally), rebuild everything else
      CELL = cfg.cell || CELL; sizeAir();
      const L = await rasterize(run); sendInit(L, lay); dispatchEvent(new CustomEvent('elements:ready', { detail: { world: api } }));
    }, 350); };
    async function start() {
      if (api.active) return;
      api.active = true; api.stats = null; const my = ++run;
      if (!AMBIENT) document.documentElement.classList.add('havoc-open');   // full screen: Cadence hides its tab bar
      if (!AMBIENT && window.CadenceTilt) { unTilt && unTilt(); unTilt = window.CadenceTilt.listen(v => setOpt('tilt', v)); }
      host = document.createElement('div'); host.id = AMBIENT ? 'elements-ambient' : 'elements-host';
      host.style.cssText = `position:fixed!important;inset:0!important;z-index:${AMBIENT ? (cfg.z || 60) : 2147483647}!important;pointer-events:none!important;display:block!important;margin:0!important;padding:0!important;border:0!important;background:none!important;transform:none!important;filter:none!important`;
      root = host.attachShadow({ mode: 'open' });
      const st = document.createElement('style'); st.textContent = CSS + 'canvas.air{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none}'; root.appendChild(st);
      cv = document.createElement('canvas'); cv.className = 'sim'; airCv = document.createElement('canvas'); airCv.className = 'air'; ax = airCv.getContext('2d');
      // Lab controls live outside the stage; restrict the interactive overlay to its bounds.
      const labStage=cfg.materialAware&&!AMBIENT?document.querySelector('#stage'):null;
      if(labStage&&document.querySelector('#experiment')){
        const clipStage=()=>{const r=labStage.getBoundingClientRect();cv.style.clipPath='inset('+Math.max(0,r.top)+'px '+Math.max(0,innerWidth-r.right)+'px '+Math.max(0,innerHeight-r.bottom)+'px '+Math.max(0,r.left)+'px)';};
        clipStage();
        const observer=new ResizeObserver(clipStage);observer.observe(labStage);
        const refresh=()=>clipStage();addEventListener('resize',refresh);addEventListener('scroll',refresh,true);
        const labHost=host;
        const cleanup=new MutationObserver(()=>{if(!labStage.isConnected||!labHost.isConnected){observer.disconnect();cleanup.disconnect();removeEventListener('resize',refresh);removeEventListener('scroll',refresh,true);}});
        cleanup.observe(document.documentElement,{childList:true,subtree:true});
      }
      if (AMBIENT) { cv.style.pointerEvents = 'none'; cv.style.cursor = 'default'; }
      const busyEl = document.createElement('div'); busyEl.className = 'busy'; busyEl.textContent = AMBIENT ? '' : 'MATERIALISING';
      root.append(cv, airCv, busyEl);
      if(cfg.materialAware&&!AMBIENT){textureCanvas=document.createElement('canvas');textureCanvas.style.cssText='position:absolute;left:0;top:0;pointer-events:none';root.insertBefore(textureCanvas,cfg.rigid ? airCv : cv);}
      (document.fullscreenElement || document.documentElement).appendChild(host);
      if (!AMBIENT) addEventListener('keydown', onKey, true);   // Esc works even while the page is still being read
      sizeAir();
      if(cfg.rigid&&!profiles) {
        try { profiles=(await import(new URL('../simulation/materials.mjs',here).href)).pageProfiles(); }
        catch { profiles={}; } // Older embedded distributions retain classic presets.
        if(my!==run || !api.active) return;
      }
      if (!port) await startEngine();
      if (my !== run || !api.active) return;
      if (!port) { console.warn('Elements engine could not start'); stop(); return; }
      const L = await rasterize(my);
      if (!L || my !== run || !api.active) return;
      busyEl.remove();
      // a light page keeps the glow soft (bloom is additive and washes out on white)
      lightPage = (L.bodyBg[0] * 0.3 + L.bodyBg[1] * 0.59 + L.bodyBg[2] * 0.11) > 128;
      S.glow = AMBIENT ? (lightPage ? 0.35 : 0.8) : (lightPage ? 0.6 : 1);
      sendInit(L, null);
      addEventListener('pointermove', onMouse, { passive: true });
      addEventListener('resize', onResize);
      if (!AMBIENT) {
        cv.addEventListener('pointerdown', e => { if (e.button === 2) return; down = true; holdN = 1; try { cv.setPointerCapture(e.pointerId); } catch (_) {} [px, py] = toGrid(e); if(S.worldTool){const [kind,power]=S.worldTool;if(kind==='cut'&&cfg.rigid){q(['slice',px,py,px,py]);return;}if(kind==='shoot'){const r=document.createElement('div');r.className='reticle';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';root.append(r);setTimeout(()=>r.remove(),500);}api.worldEffect(kind,e.clientX,e.clientY,Math.max(18,S.brush*CELL*3),power);return;} if (S.tool === FIREWORK) q(['launch', px, py]); else if (S.tool === LIGHTNING) q(['strike', px, py]); else q(['paint', px, py, px, py, S.tool, S.brush]); });
        cv.addEventListener('pointermove', e => { if (down && S.worldTool?.[0]==='grab') q(['worldEffect','drag',...toGrid(e),1,1]);
          if (down && S.worldTool?.[0]==='cut') { const [x, y] = toGrid(e); if (Math.abs(x - px) + Math.abs(y - py) >= 1) { q(['slice', px, py, x, y]); px = x; py = y; } return; }
          if (!down || S.worldTool) return; const [x, y] = toGrid(e); if (S.tool !== FIREWORK && S.tool !== LIGHTNING) q(['paint', px, py, x, y, S.tool, S.brush]); px = x; py = y; });
        const up = () => { if(cfg.rigid)q(['worldEffect','letGo',0,0,1,1]); down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        cv.addEventListener('contextmenu', e => e.preventDefault());
        // hold the page still underneath while it's matter
        locked = [document.documentElement, document.body].map(el => [el, el.style.overflow]);
        locked.forEach(([el]) => { el.style.overflow = 'hidden'; });
        buildHud();
      }
      lastT = performance.now(); raf = requestAnimationFrame(loop);
      if (AMBIENT) dispatchEvent(new CustomEvent('elements:ready', { detail: { world: api } }));
    }
    function stop() {
      if (!api.active) return;
      closeLab?.();
      radial = null; api.openRadial = null;
      api.active = false; run++; cancelAnimationFrame(raf); down = false; ready = false;
      if (!AMBIENT) document.documentElement.classList.remove('havoc-open');
      if (unTilt) { const u = unTilt; unTilt = null; u(); }
      removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); removeEventListener('pointermove', onMouse);
      locked.forEach(([el, v]) => { el.style.overflow = v; if (!el.getAttribute('style')) el.removeAttribute('style'); }); locked = [];
      Sound.disable(); S.sound = false;
      watchLedges(false);
      restoreSources();
      textureAtlas=textureMask=textureCanvas=textureOwners=null;
      host && host.remove(); host = null; hud = null; cv = null; comp = null; flakes = []; cinematic.length=0;lensCanvas=null;
      if (port) { port.kill(); port = null; }   // a fresh engine next time
      // unanswered questions would hang, or be answered by the next world
      for (const w of [...statsWaiters.splice(0), ...countWaiters.values()]) w(null);
      countWaiters.clear();
    }
    api.start = start; api.stop = stop;
    api.stats_ = () => new Promise(res => { if (!port) return res(null); statsWaiters.push(res); port.post({ t: 'stats' }); });

    /* ---------------- what the rest of Cadence can ask of a world (ambient) ---------------- */
    const cell = (x, y) => [Math.floor(x / CELL), Math.floor(y / CELL)];
    Object.assign(api, {
      M,
      get CELL() { return CELL; },
      // drop matter at a screen point (life range for fire-like things)
      spawn(x, y, m, r = 2, chance = 0.6, lo = 10, hi = 30) { if (!ready) return; const [cx, cy] = cell(x, y); q(['spawn', cx, cy, m, r, chance, lo | 0, Math.max(lo + 1, hi | 0)]); },
      // Cadence: tilt to pour, -1 (left) … 1 (right); 0 is level
      tilt(v) { if (port) port.post({ t: 'opt', key: 'tilt', value: v }); },
      heatAt(x, y, t, rad = 1) { if (!ready) return; const [cx, cy] = cell(x, y); q(['heat', cx, cy, t, rad]); },
      // melt snow and ice around a point (px): r up/down, rx sideways (defaults to r)
      melt(x, y, r = 40, rx = r) { if (!ready) return; const [cx, cy] = cell(x, y); q(['melt', cx, cy, Math.max(1, Math.round(r / CELL)), Math.max(1, Math.round(rx / CELL))]); },
      // { snow, everywhere, wind, rain, storm, lights: 'twinkle'|'chase'|'steady'|null, palette }
      set(o) {
        if ('intensity' in o && Number.isFinite(o.intensity)) setOpt('intensity',Math.max(0,Math.min(1,o.intensity)));
        if ('renderStyle' in o && Number.isInteger(o.renderStyle)) S.renderStyle = Math.max(0, Math.min(4, o.renderStyle));
        if ('glow' in o && Number.isFinite(o.glow)) S.glow = Math.max(0, Math.min(2, o.glow));
        if ('sharp' in o) setOpt('sharp', !!o.sharp);
        if ('snow' in o) {
          const was = S.snowing; setOpt('snowing', !!o.snow);
          // switched off means off: the flakes still in the air go, and what has settled is cleared
          if (was && !o.snow && AMBIENT) { flakes = []; q(['clear', M.SNOW], ['clear', M.ICE]); }
        }
        if ('everywhere' in o) setOpt('snowEverywhere', !!o.everywhere);
        if ('wind' in o) setOpt('windBase', +o.wind || 0);
        if ('rain' in o) setOpt('rain', Math.max(0, Math.round(o.rain || 0)));
        if ('storm' in o) setOpt('storm', !!o.storm);
        if ('lights' in o) {
          if (o.palette && o.palette !== S.palette) setOpt('palette', o.palette);
          const mode = ['twinkle', 'chase', 'steady'].indexOf(o.lights);
          if (o.lights) { if (mode >= 0) setOpt('lightMode', mode); if (!S.lights) setOpt('lights', true); }
          else if (S.lights) setOpt('lights', false);
        }
      },
      // Cadence: paint a line of material from one point to another, brush in cells (only into empty cells)
      paint(x0, y0, x1, y1, m, brush = 5) { if (!ready) return; const [a, b] = cell(x0, y0), [c, d] = cell(x1, y1); q(['paint', a, b, c, d, m, brush]); },
      strike(x, y) { const [cx, cy] = cell(x, y); q(['strike', cx, cy]); },
      explode(x, y, r = 5) { const [cx, cy] = cell(x, y); q(['explode', cx, cy, r]); },
      // Cadence (2026-11-19): a picture bursts into its own pixels. left, top, width, height in page pixels; rgba is the
      // picture already scaled to one value per cell (cellsW × cellsH); the blast at bx, by with power (cells per frame)
      pixels(left, top, cellsW, cellsH, rgba, bx, by, power = 2.2) { if (!ready) return; const [x0, y0] = cell(left, top), [cx, cy] = cell(bx, by); q(['pixels', x0, y0, cellsW, cellsH, cx, cy, power, rgba]); },
      get cellSize() { return CELL; },
      // Havoc's words as page pixels (Cadence, 2026-11-19): rgba and bgIdx are one value per cell for the cellsW × cellsH
      // area at page left/top; bgCols is [r, g, b, …] for the bgIdx values. unstamp(rect) lets go of a thrown word
      // (no rect: everything Havoc stamped)
      stamp(left, top, cellsW, cellsH, rgba, bgIdx, bgCols) { if (!ready) return; const [x0, y0] = cell(left, top); q(['stamp', x0, y0, cellsW, cellsH, rgba, bgIdx, bgCols]); },
      unstamp(rc) { if (!ready) return; if (!rc) return q(['unstamp', -1]); q(['unstamp', Math.floor(rc.left / CELL), Math.floor(rc.top / CELL), Math.ceil(rc.right / CELL), Math.ceil(rc.bottom / CELL)]); },
      // what's at these page points: a Uint8Array of materials, one per point (Cadence, 2026-11-19, for Havoc's words)
      probe(xy) { return new Promise(res => { if (!port || !ready) return res(null); const id = ++countId, pts = new Int32Array(xy.length); for (let k = 0; k < xy.length; k++) pts[k] = Math.floor(xy[k] / CELL); countWaiters.set(id, res); port.post({ t: 'probe', id, pts }, [pts.buffer]); }); },
      firework(x, y) { const [cx, cy] = cell(x, y); q(['launch', cx, cy]); },
      jar(rc) { q(['jar', Math.floor(rc.left / CELL), Math.floor(rc.top / CELL), Math.floor(rc.right / CELL) - 1, Math.floor(rc.bottom / CELL) - 1]); },
      clear(m) { q(['clear', m === undefined ? -1 : m]); },
      // more ground from outside the page, in px: [[x0, x1, y], …] (e.g. the outline of you, from the webcam); [] to remove
      ledgesExtra(list) { wake(); extraLedges = []; for (const [a, b, y] of list || []) { const yy = Math.round(y / CELL); if (yy > 1 && yy < H) extraLedges.push(Math.max(0, Math.floor(a / CELL)), Math.min(W, Math.ceil(b / CELL)), yy); } extraDirty = true; },
      // Cadence: a black hole that pulls everything loose in, for about `secs` seconds
      sink(x, y, r = 280, secs = 7, now = false) { if (!ready) return; const [cx, cy] = cell(x, y); q(['sink', cx, cy, Math.ceil(r / CELL), Math.round(secs * 60), now ? 1 : 0]); },
      // Cadence: the fan blowing from (x, y) towards (dx, dy) (a unit direction), len and width in page pixels
      gust(x, y, dx, dy, len = 260, wid = 70, secs = 0.15) { if (!ready) return; const [cx, cy] = cell(x, y); q(['gust', cx, cy, dx, dy, Math.round(len / CELL), Math.round(wid / CELL), Math.max(1, Math.round(secs * 60))]); },
      removeSupport(x,y){q(['removeSupport',...cell(x,y)]);},
      fillBasin(x,y,right,bottom){q(['fillBasin',...cell(x,y),...cell(right,bottom)]);},
      labBounds(left,top,right,bottom) { const [x0,y0]=cell(left,top),[x1,y1]=cell(right,bottom);q(['labBounds',x0,y0,x1,y1]); },
      worldEffect(kind,x,y,r,power=1) { const [cx,cy]=cell(x,y); if(kind==='sink')r=Math.max(r,180); const size=r; if(kind==='shoot')r=70; /* the slider sizes the hole, not how far it looks for a word */ if(kind==='drop'){q(['dropAt',cx,cy,0,0]);return;} q(['worldEffect',kind,cx,cy,Math.ceil(r/CELL),power,kind==='shoot'?size/CELL:0]); emitCinematic(kind,x,y,r,power); },
      labSpeed(rate) { S.labFrameInterval=14/Math.max(.1,Math.min(1,rate)); },
      singleStep() { setOpt('paused',true); q(['singleStep']); },
      dropAt(x,y,vx=0,vy=0,spin=0) { const [cx,cy]=cell(x,y); q(['dropAt',cx,cy,vx,vy,spin]); },
      clearAt(x, y, r) { const [cx, cy] = cell(x, y); q(['clearAt', cx, cy, Math.ceil(r / CELL)]); },
      // how many cells of a material are inside a screen rect (async: the engine has the grid)
      // Cadence: how many fish are swimming (the deep-pool ecosystems)
      // Cadence: something landed in the water at (x, y): fish nearby jump
      splash(x, y) { if (!ready) return; const [cx, cy] = cell(x, y); q(['splash', cx, cy]); },
      // Cadence: what's living in the pools, { fish, frogs, pads, jumping }
      life() { return new Promise(res => { if (!port) return res(null); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'life', id }); }); },
      fish() { return new Promise(res => { if (!port) return res(0); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'fish', id }); }); },
      count(rc, m) { return new Promise(res => { if (!port) return res(0); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'count', id, m, rect: [Math.floor(rc.left / CELL), Math.floor(rc.top / CELL), Math.ceil(rc.right / CELL), Math.ceil(rc.bottom / CELL)] }); }); },
      // counts of every material (async): { [material]: cells }
      counts() { return api.stats_().then(s => (s && s.counts) || {}); },
      get options() { return { ...S }; }
    });
    // Cadence: the tools, for the phone controller (havoc.js)
    api.toolList = () => [...TOOLS.filter(t => t.key).map(t => ({ key: t.key, name: t.name, id: String(t.id), color: t.color })),
      { key: 'i', name: 'Ignite', id: 'ignite', color: '#ff7a1f' }, { key: 's', name: 'Snowfall', id: 'snowfall', color: '#dfe8f7' }, { key: 't', name: 'Storm', id: 'storm', color: '#9fb4ff' }, { key: ' ', name: 'Pause', id: 'pause', color: '#ffffff' }];
    return api;
  }
  window.ElementsWorld = { create: createWorld, M };
})();
