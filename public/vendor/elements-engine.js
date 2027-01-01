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
    PAGE: 14, GLASS: 15, WIRE: 16, BULB: 17, PLANT: 18, ACID: 19, FUME: 20, POWDER: 21, BOLT: 22, SURF: 23, PIXEL: 24, DRIP: 25, KELP: 26, PAD: 27, HOLO: 28, FIREWORK: 30, LIGHTNING: 31, MUD: 32, GRAVEL: 33, DIRT: 34 };
  const { E, SAND, WATER, ICE, FIRE, WOOD, STEAM, STONE, OIL, LAVA, SNOW, PLANT, ACID, POWDER, FIREWORK, LIGHTNING, HOLO, MUD, GRAVEL, DIRT } = M;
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
        case 'horn': this.tone(392, 392, 0.22, 0.12, 0, 'square'); this.tone(330, 330, 0.34, 0.12, 0.26, 'square'); break;   // the roller says hello
        case 'clank': this.hit(0.18, 2600, 6, 0.22); this.tone(1400, 900, 0.12, 0.05, 0, 'triangle'); break;
        case 'scoop': this.hit(0.3, 500, 0.8, 0.25, 0, 'lowpass', 0.03); break;
        // a gunshot: a sharp crack, a low punch and a bit of room, then the casing tinkling down
        case 'gun': this.hit(0.05, 4200, 0.6, 0.55, 0, 'highpass', 0.001); this.tone(150, 45, 0.16, 0.5, 0, 'sine'); this.hit(0.22, 900, 0.9, 0.32, 0.005, 'bandpass', 0.002); this.hit(0.5, 380, 0.7, 0.12, 0.03, 'lowpass', 0.02); this.tone(3300, 3000, 0.05, 0.03, 0.32 + R() * 0.1, 'triangle'); break;
        case 'hole': this.tone(70, 28, 1.4, 0.4, 0, 'sine'); this.hit(1.2, 160, 0.7, 0.3, 0, 'lowpass', 0.3); break;
        case 'collapse': this.hit(0.7, 260, 0.8, 0.6, 0, 'lowpass'); this.tone(120, 30, 0.7, 0.45, 0, 'sine'); this.hit(0.08, 5000, 0.5, 0.3, 0, 'highpass', 0.001); break;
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
    let detachedIds=new Set(), pageBack=null, redraw=null;   // for the picture of the page the wheel breaks
    let textureAtlas=null, textureMask=null, textureCanvas=null, textureOwners=null;
    let host = null, root = null, cv = null, airCv = null, ax = null, raf = 0, flakes = [], down = false, px = 0, py = 0, holdN = 0;
    const S = { tool: FIRE, brush: 6, glow: 1, snowing: false, storm: false, heatView: false, sharp: true, paused: false, snowEverywhere: true,   // no lights in Havoc to settle on (2026-11-24)
      lightMode: 0, windBase: 0.3, lights: false,   // no string lights in Havoc (user, 2026-11-24); the ambient layer hangs them only when asked
      palette: 'classic', compact: AMBIENT, rain: 0, floor: !AMBIENT, sound: false };
    const api = { rigidEnabled:!!cfg.rigid, active: false, stats: null, toggle() { api.active ? stop() : start(); } };
    const statsWaiters = [], countWaiters = new Map(); let countId = 0;

    /* ---------------- the engine: a worker, or on the page ---------------- */
    /* A paused playground sleeps after its last reply. In the ambient layer, with
       nothing falling, burning or lit and nothing waiting to be sent, the
       loop stops asking for frames after about half a second, instead of running at 60 frames a second forever (that
       kept a quarter of a CPU core busy on an idle page). Anything that could need a frame wakes it: something asked of
       the world (spawn, heat, snow, rain, lights…), the page changing or scrolling, the engine's reply, the tab coming back. */
    const q = (...items) => { inputQ.push(...items); wake(); };
    function wake() {
      if (!sleeping || !api.active) return;
      sleeping = false; idleFrames = performance.now(); lastT = idleFrames;
      raf = requestAnimationFrame(loop);
    }
    function startEngine() {
      return new Promise(resolve => {
        const onPage = () => {
          const go = () => { if (!api.active) return resolve(); let handler = null; window.ElementsENGINE({ post: m => setTimeout(() => onEngine(m)), on: fn => { handler = fn; } }); port = { post: m => setTimeout(() => handler && handler(m)), worker: false, kill() {} }; resolve(); };
          if (window.ElementsENGINE) return go();
          const s = document.createElement('script'); s.src = CORE; s.onload = go; s.onerror = () => resolve(); document.head.appendChild(s);
        };
        try {
          const wk = new Worker(CORE); let ok = false;
          // any first message means the worker is running (a stats probe before init answers with an error, which is fine)
          wk.onmessage = e => { if (!ok) { ok = true; clearTimeout(probe); resolve(); if (e.data && e.data.t === 'error') return; } onEngine(e.data); };
          wk.onerror = e => { if (!ok) { clearTimeout(probe); wk.terminate(); onPage(); } else console.error('Elements engine:', e.message); };
          port = { post: (m, t) => wk.postMessage(m, t || []), worker: true, kill() { clearTimeout(probe); wk.terminate(); resolve(); } };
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
    let needsFrame = false, stepsRequested = 0;
    function invalidate() { needsFrame = true; wake(); }
    function setOpt(key, value) {
      if (S[key] === value) return;
      S[key] = value;
      if (port) port.post({ t: 'opt', key, value });
      if (key === 'paused') {
        // Time spent paused must never become catch-up steps.
        lastSent = simDebt = 0;
        if (cv && !AMBIENT) cv.style.cursor = value ? 'crosshair' : '';
        if (value) {
          down = false;
          arsenal?.release();
          if (host) host.style.transform = '';
        }
        else stepsRequested = 0;
        if (hud) syncHud();
        dispatchEvent(new CustomEvent('elements:pause', { detail: { world: api, paused: value } }));
        wake();
      } else if (key !== 'tilt') invalidate();
      else if (!S.paused) wake();
    }

    /* ---------------- read the screen into cells (havoc), or an empty world (ambient) ---------------- */
    // computed colours come as rgb()/rgba() or, from color-mix(), as color(srgb r g b / a) with 0–1 channels
    function parseColor(s) {
      const m = String(s).match(/[\d.]+/g) || [0, 0, 0, 0];
      if (/^color\(/.test(s)) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] === undefined ? 1 : +m[3]];
      return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
    }
    // CSS gradient backgrounds, drawn with the canvas's own gradients, so a gradient panel is captured as itself
    // and a hole in it shows the gradient's colour, not the page behind. Repeating, conic and tiled layers fall back to their average colour.
    function splitTop(s){const out=[];let d=0,cur='';for(const ch of s){if(ch==='(')d++;if(ch===')')d--;if(ch===','&&!d){out.push(cur.trim());cur='';}else cur+=ch;}if(cur.trim())out.push(cur.trim());return out;}
    function gradLayers(cs){
      const bi=cs.backgroundImage;if(!bi||bi==='none'||!/gradient\(/.test(bi))return [];
      const sizes=splitTop(cs.backgroundSize||'auto');
      return splitTop(bi).map((layer,i)=>{
        const m=layer.match(/^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/);if(!m)return null;
        const parts=splitTop(m[3]);let head=null;if(!/^(rgb|hsl|#|color\(|transparent)/.test(parts[0]))head=parts.shift();
        const stops=[];for(const p of parts){const cm=p.match(/^((?:rgba?|hsla?|color)\([^)]*\)|#[0-9a-f]+|transparent)\s*(.*)$/i);if(!cm)continue;const c=cm[1]==='transparent'?[0,0,0,0]:parseColor(cm[1]);const pos=(cm[2]||'').split(/\s+/).filter(Boolean);stops.push({c,pos:pos.map(v=>v.endsWith('%')?{pct:parseFloat(v)}:{px:parseFloat(v)})});}
        if(stops.length<2)return null;
        const sz=(sizes[i]||sizes[0]||'auto').trim();
        return {rep:!!m[1],kind:m[2],head,stops,tiled:!(sz==='auto'||sz==='auto auto'||sz==='100% 100%'||sz==='cover')};
      }).filter(Boolean);
    }
    function avgOf(g){let r=0,gg=0,b=0,a=0;for(const s of g.stops){const w=s.c[3];r+=s.c[0]*w;gg+=s.c[1]*w;b+=s.c[2]*w;a+=w;}return a?[r/a,gg/a,b/a,a/g.stops.length]:[0,0,0,0];}
    function paintBackground(ctx,cs,x,y,w,h){
      ctx.fillStyle=cs.backgroundColor;ctx.fillRect(x,y,w,h);
      const layers=gradLayers(cs);
      for(let li=layers.length-1;li>=0;li--){const g=layers[li];
        if(g.rep&&g.kind==='linear'&&!g.tiled&&g.stops.every(st=>st.pos.every(v=>v.px!=null))){
          // repeating stripes (hazard tape and the like): lay the stops out again and again along the line
          let ang=180;const hd=(g.head||'').trim();if(/deg$/.test(hd))ang=parseFloat(hd);
          const a=ang*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a),len=Math.abs(w*dx)+Math.abs(h*dy),cx=x+w/2,cy=y+h/2;
          const flat=[];for(const st of g.stops)for(const v of st.pos)flat.push([v.px,st.c]);
          const p0=flat[0][0],per=flat[flat.length-1][0]-p0;
          if(per>=2&&len/per<400){const grad=ctx.createLinearGradient(cx-dx*len/2,cy-dy*len/2,cx+dx*len/2,cy+dy*len/2);
            for(let o=p0;o<len;o+=per)for(const [px,c] of flat){const t=(o+px-p0)/len;if(t>=0&&t<=1)grad.addColorStop(t,`rgba(${c[0]},${c[1]},${c[2]},${c[3]})`);}
            ctx.fillStyle=grad;ctx.fillRect(x,y,w,h);continue;}
        }
        if(g.rep||g.kind==='conic'||g.tiled){const c=avgOf(g);ctx.fillStyle=`rgba(${c[0]},${c[1]},${c[2]},${c[3]})`;ctx.fillRect(x,y,w,h);continue;}
        let grad,len;
        if(g.kind==='linear'){
          let ang=180;const hd=(g.head||'').trim();
          if(/deg$/.test(hd))ang=parseFloat(hd);else if(/turn$/.test(hd))ang=parseFloat(hd)*360;else if(/rad$/.test(hd))ang=parseFloat(hd)*180/Math.PI;
          else if(/^to /.test(hd)){const v=hd.includes('top')?-1:hd.includes('bottom')?1:0,u=hd.includes('left')?-1:hd.includes('right')?1:0;ang=Math.atan2(u*h,-v*w)*180/Math.PI;if(!u&&!v)ang=180;}
          const a=ang*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a);len=Math.abs(w*dx)+Math.abs(h*dy);
          const cx=x+w/2,cy=y+h/2;grad=ctx.createLinearGradient(cx-dx*len/2,cy-dy*len/2,cx+dx*len/2,cy+dy*len/2);
        }else{
          const at=(g.head||'').match(/at\s+([\d.]+)%\s+([\d.]+)%/),px=x+w*(at?at[1]/100:.5),py=y+h*(at?at[2]/100:.5);
          len=Math.hypot(Math.max(px-x,x+w-px),Math.max(py-y,y+h-py));grad=ctx.createRadialGradient(px,py,0,px,py,len);
        }
        const n=g.stops.length;let last=0;
        g.stops.forEach((s,i)=>{let t=s.pos[0]?(s.pos[0].pct!=null?s.pos[0].pct/100:s.pos[0].px/len):(i===0?0:i===n-1?1:null);
          if(t==null){let j=i+1;while(j<n&&!g.stops[j].pos[0])j++;const end=j<n?(g.stops[j].pos[0].pct!=null?g.stops[j].pos[0].pct/100:g.stops[j].pos[0].px/len):1;t=last+(end-last)/(j-i+1);}
          t=Math.min(1,Math.max(last,t));last=t;grad.addColorStop(t,`rgba(${s.c[0]},${s.c[1]},${s.c[2]},${s.c[3]})`);
          if(s.pos[1]){const t2=Math.min(1,Math.max(last,s.pos[1].pct!=null?s.pos[1].pct/100:s.pos[1].px/len));last=t2;grad.addColorStop(t2,`rgba(${s.c[0]},${s.c[1]},${s.c[2]},${s.c[3]})`);}});
        ctx.fillStyle=grad;ctx.fillRect(x,y,w,h);
      }
      return layers.length>0;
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
    // A letter that has fallen out of the page: hide that one character of the real text with a CSS highlight, so the gap
    // shows whatever is really behind it (a gradient, a photo) instead of a patch of flat colour that leaves an outline.
    const goneText = (window.CSS && window.CSS.highlights && typeof window.Highlight === 'function') ? new window.Highlight() : null;   // window.CSS: this file has its own CSS string
    let glyphRanges = new Map(), goneShown = new Set();
    if (goneText && cfg.materialAware) {
      window.CSS.highlights.set('havoc-gone', goneText);
      const st = document.createElement('style'); st.setAttribute('data-havoc-ignore', '');
      st.textContent = '::highlight(havoc-gone){color:transparent;text-shadow:none;text-decoration-color:transparent}';
      document.head.append(st);
    }
    function restoreSources(){
      for(const [el,value] of hiddenSources)el.style.visibility=value;
      hiddenSources.clear();fragmentCache.clear();
      if (goneText) goneText.clear(); goneShown.clear();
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
      const back = new Uint8Array(N * 3); for (let i = 0; i < N; i++) { back[i * 3] = bodyBg[0]; back[i * 3 + 1] = bodyBg[1]; back[i * 3 + 2] = bodyBg[2]; }
      // a gradient on the page itself (a sky, say): sample it, so a gap shows the sky and not a flat white
      if (cfg.materialAware) for (const el of [document.documentElement, document.body]) {
        const csb = getComputedStyle(el); if (!gradLayers(csb).length) continue;
        const r = el === document.documentElement ? { left: 0, top: -scrollY, width: innerWidth, height: Math.max(innerHeight, document.documentElement.scrollHeight) } : (() => { const q = el.getBoundingClientRect(); return { left: q.left, top: q.top, width: q.width, height: Math.max(q.height, innerHeight - q.top) }; })();
        try {
          const bc = document.createElement('canvas'); bc.width = W; bc.height = H;
          const bx = bc.getContext('2d', { willReadFrequently: true }); bx.fillStyle = `rgb(${bodyBg.join(',')})`; bx.fillRect(0, 0, W, H);
          bx.scale(1 / CELL, 1 / CELL); paintBackground(bx, csb, r.left, r.top, r.width, r.height);
          const d = bx.getImageData(0, 0, W, H).data; for (let i = 0; i < N; i++) { back[i * 3] = d[i * 4]; back[i * 3 + 1] = d[i * 4 + 1]; back[i * 3 + 2] = d[i * 4 + 2]; }
        } catch {}
      }
      let glyphRange = null;
      const L = { glyphRanges: new Map(), under: new Map(), textures: [], W, H, N, grid, colR, colG, colB, owner, layer, boxOf, els, boxCol, bodyBg, back };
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

      // 0. loose ground: an element marked data-havoc-fill="dirt" (or mud, gravel, sand, snow, water) is the real material
      // from the start, not a picture of it, so a demo yard's mounds pile, wash into mud and take ruts. "mound" shapes it as a heap.
      if (cfg.materialAware) {
        const FILL = { dirt: M.DIRT, mud: M.MUD, gravel: M.GRAVEL, sand: M.SAND, snow: M.SNOW, water: M.WATER };
        for (const el of document.querySelectorAll('[data-havoc-fill]')) {
          const m = FILL[el.dataset.havocFill]; if (!m || ours(el)) continue;
          const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
          const b = cellBox(r, clipOf(el.parentElement)), mound = el.dataset.havocShape === 'mound', w = b.rx1 - b.rx0, h = b.ry1 - b.ry0;
          for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
            if (mound) { const u = (x + 0.5 - b.rx0) / w * 2 - 1, v = (b.ry1 - y - 0.5) / h; if (v > Math.sqrt(Math.max(0, 1 - u * u))) continue; }
            const i = y * W + x; if (grid[i]) continue; grid[i] = m; layer[i] = 0;
          }
          if (!hiddenSources.has(el)) { hiddenSources.set(el, el.style.visibility); el.style.visibility = 'hidden'; }
        }
      }
      // 1. panels: a visible background or border, smaller than most of the screen (the big ones are the backdrop)
      for (const el of document.body.querySelectorAll('*')) {
        if (ours(el) || /^(SCRIPT|STYLE|SVG|PATH|IMG|CANVAS|BR|HTML|BODY)$/i.test(el.tagName)) continue;
        if (el.closest('[data-havoc-fill]')) continue;
        // Native controls are captured by their dedicated silhouette pass, not their UA background rectangle.
        if (cfg.materialAware && el.matches('input[type=range], input[type=checkbox], input[type=radio]')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        // big ones are the backdrop, except a card that sits wholly on screen with a margin round it (a hero banner):
        // that is still a panel, so holes in it show its own colour
        if (r.width * r.height > area * 0.55 && !(r.width * r.height <= area * 0.92 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 8 && r.right <= innerWidth - 8)) {
          // too big to be a panel: it's backdrop, but remember its colour where it is, so a gap in what sits on it
          // (a letter knocked out of a headline on a paper-coloured page) shows that colour, not the body's
          if (cfg.materialAware && seen(el)) {
            const cs0 = getComputedStyle(el), c0 = parseColor(cs0.backgroundColor), g0 = gradLayers(cs0).length;
            if (c0[3] > 0.5 || g0) {
              const x0 = Math.max(0, Math.floor(r.left / CELL)), x1 = Math.min(W, Math.ceil(r.right / CELL)), y0 = Math.max(0, Math.floor(r.top / CELL)), y1 = Math.min(H, Math.ceil(r.bottom / CELL));
              if (x1 > x0 && y1 > y0) {
                const bc = document.createElement('canvas'); bc.width = x1 - x0; bc.height = y1 - y0;
                const bx = bc.getContext('2d', { willReadFrequently: true }); bx.fillStyle = `rgb(${bodyBg.join(',')})`; bx.fillRect(0, 0, bc.width, bc.height);
                bx.save(); bx.scale(1 / CELL, 1 / CELL); bx.translate(-x0 * CELL, -y0 * CELL); paintBackground(bx, cs0, r.left, r.top, r.width, r.height); bx.restore();
                const d = bx.getImageData(0, 0, bc.width, bc.height).data;
                for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = ((y - y0) * bc.width + x - x0) * 4, i = (y * W + x) * 3; back[i] = d[k]; back[i + 1] = d[k + 1]; back[i + 2] = d[k + 2]; }
              }
            }
          }
          continue;
        }
        const cs = getComputedStyle(el); let bgc = parseColor(cs.backgroundColor);
        // a gradient background: sample it per cell, and treat the panel as having a solid colour (its average) for everything else
        let gradCells=null;const glayers=gradLayers(cs);
        if(glayers.length){const r0=el.getBoundingClientRect(),cw=Math.max(1,Math.ceil(r0.width/CELL)),ch=Math.max(1,Math.ceil(r0.height/CELL));
          try{const gc=document.createElement('canvas');gc.width=cw;gc.height=ch;const gx=gc.getContext('2d',{willReadFrequently:true});gx.scale(cw/r0.width,ch/r0.height);paintBackground(gx,cs,0,0,r0.width,r0.height);
            gradCells={d:gx.getImageData(0,0,cw,ch).data,cw,ch,left:r0.left,top:r0.top};
            let R=0,G=0,B=0,A=0;for(let k=0;k<gradCells.d.length;k+=4){const a=gradCells.d[k+3]/255;R+=gradCells.d[k]*a;G+=gradCells.d[k+1]*a;B+=gradCells.d[k+2]*a;A+=a;}
            if(A>cw*ch*.02)bgc=[R/A,G/A,B/A,Math.min(1,A/(cw*ch))];else gradCells=null;}catch{gradCells=null;}}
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
            paintBackground(hx,cs,x,y,rect.width,rect.height);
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
          if (c && c[3] > 0.08) put(i, id, c[0], c[1], c[2], c[3]);
          else if (gradCells) { const gx = Math.min(gradCells.cw - 1, Math.max(0, x - Math.floor(gradCells.left / CELL))), gy = Math.min(gradCells.ch - 1, Math.max(0, y - Math.floor(gradCells.top / CELL))), k = (gy * gradCells.cw + gx) * 4, a = gradCells.d[k + 3] / 255; if (a < 0.02) continue; put(i, id, gradCells.d[k], gradCells.d[k + 1], gradCells.d[k + 2], a); }
          else if (bgc[3] >= 0.02) put(i, id, bgc[0], bgc[1], bgc[2], bgc[3]); else continue;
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
          // a picture from another site can't be read directly: fetch it again through this Havoc server's picture route, and
          // if that fails too (switched off, or the site's rules block it), give it a plain fill so it still burns instead of vanishing
          const im = new Image(), url = el.currentSrc || el.src;
          pics.push(new Promise(res => {
            const flat = () => { pictures++; foreign++; const id = newEl(0.18, false), par = boxAbove(el); if (par) els[par - 1].children.push(id); const b = cellBox(r, clipOf(el.parentElement));
              for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) { const i = y * W + x, t = ((x * 7 + y * 13) % 9) / 9; over(i); put(i, id, 96 + 24 * t, 92 + 22 * t, 104 + 20 * t, 1); } };
            const done = ok => { clearTimeout(tm); if (!ok || sample(im, el, r) === 'tainted') flat(); else foreign++; res(); };
            const tm = setTimeout(() => { im.onload = im.onerror = null; flat(); res(); }, 2500);
            im.onload = () => done(true); im.onerror = () => done(false);
            // through this Havoc server's picture route (switched on with HAVOC_PROXY=1), wherever Havoc was loaded from
            if (/^https?:/i.test(url)) { im.crossOrigin = 'anonymous'; im.src = new URL('../open/img?url=' + encodeURIComponent(url), here).href; } else done(false);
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
          if (glyphRange) L.glyphRanges.set(id, glyphRange.cloneRange());
          L.textures.push({id,canvas:hi,x:x0,y:y0,w:cw,h:ch});
        }
        const cx0 = Math.max(0, Math.floor(clip.l / CELL)), cx1 = Math.min(W, Math.ceil(clip.r / CELL)), cy0 = Math.max(0, Math.floor(clip.t / CELL)), cy1 = Math.min(H, Math.ceil(clip.b / CELL));
        for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
          const gx = x0 + cx, gy = y0 + cy; if (gx < cx0 || gx >= cx1 || gy < cy0 || gy >= cy1) continue;
          let a = 0;
          for (let sy = 0; sy < CELL; sy++) for (let sx = 0; sx < CELL; sx++) a += d[((cy * CELL + sy) * tc.width + cx * CELL + sx) * 4 + 3];
          if (a / (CELL * CELL) > (cfg.rigid ? 28 : 12)) { const i = gy * W + gx; over(i); put(i, id, col[0], col[1], col[2], col[3]); }   // a letter's faint soft edge isn't part of it: kept, it fell with a pale fringe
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
          let offset=mt.index;for(const glyph of mt[0]){range.setStart(n,offset);offset+=glyph.length;range.setEnd(n,offset);const gr=range.getBoundingClientRect();if(gr.width&&gr.height){glyphRange=range;drawWord(glyph,gr,el,cs);glyphRange=null;glyphCount++;}}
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
      // 4. panel depth: a panel that holds things (a card, a banner, a header) is a back wall, not a solid block.
      // Its open background becomes air drawn as the panel, so water pools in it, snow caps what's on it, and letters
      // that fall stay inside. Only the sides and bottom stay solid as a rim, like a tray; the top is open.
      if (cfg.materialAware) {
        const holds = new Map();
        for (const [el, id] of idOf) { const p = boxAbove(el); if (p) holds.set(p, (holds.get(p) || 0) + 1); }
        for (const [el, id] of idOf) {
          const e = els[id - 1];
          if (!(e.children.length || holds.get(id)) || e.structure || e.divider || e.material !== 'panel') continue;
          if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|LABEL)$/.test(el.tagName)) continue;
          const rr = el.getBoundingClientRect(), b = cellBox(rr, clipOf(el.parentElement));
          if (b.x1 - b.x0 < 36 || b.y1 - b.y0 < 22) continue;
          // a bar across the top of the window (a site header) stays solid: snow passes in front of it, not into it
          if (rr.top <= 2 && rr.width >= innerWidth * 0.9) continue;
          // boxes inside this one count as inside: the rim runs round the panel's outline, not round every box in it
          const mine = new Set([id]); for (const [o, oid] of idOf) if (o !== el && el.contains(o)) mine.add(oid);
          const inBox = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mine.has(boxOf[y * W + x]);
          const top = b.y0 + Math.max(2, Math.round((parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) / CELL));
          let air = 0;
          for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
            const i = y * W + x; if (boxOf[i] !== id || layer[i] !== 1 && layer[i] !== 2) continue;
            // the rim: the edge of the panel's shape, below its top corners, two cells deep at the bottom
            const edge = !inBox(x - 1, y) || !inBox(x + 1, y) || !inBox(x, y + 1) || !inBox(x, y + 2);
            if (edge && y > top) continue;
            if (owner[i] === id) { grid[i] = M.E; owner[i] = 0; air++; }
            // under content: forget the panel, so when the content goes it leaves air, not more panel
            const st = L.buried && L.buried.get(i);
            if (st) { const keep = st.filter(v => v[0] !== id); if (keep.length) L.buried.set(i, keep); else L.buried.delete(i); }
          }
          if (air) e.wall = true;
        }
        // boxes inside a wall remember it, so when one breaks away the wall shows where it was
        for (const [el, id] of idOf) { const p = boxAbove(el); if (p && els[p - 1].wall) els[id - 1].inWall = p; }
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
    /* The page under (x, y), half pixels each way, as it stands: its background, every captured picture, panel and letter that is
       still in place, the holes already made in it, then whatever is falling or lying about on top. The wheel tears this up. */
    function pageAt(x, y, half) {
      if (!cfg.rigid || !textureAtlas || !pageBack) return null;
      const q = Math.min(1.5, DPR), unit = CELL * DPR, c = document.createElement('canvas'); c.width = c.height = Math.round(half * 2 * q);
      const g = c.getContext('2d');
      g.scale(q,q); g.translate(half-x,half-y);
      g.save(); g.translate(view.x,view.y); g.scale(view.sx,view.sy);
      const x0=gridX(x-half)*CELL, y0=gridY(y-half)*CELL;
      half/=Math.min(view.sx,view.sy);
      g.drawImage(pageBack, 0, 0, W * CELL, H * CELL);
      for (const t of textureAtlas) { if (detachedIds.has(t.id)) continue; const l = t.x * CELL, u = t.y * CELL, w = t.canvas.width / DPR, h = t.canvas.height / DPR; if (l + w > x0 && l < x0 + half * 2 && u + h > y0 && u < y0 + half * 2) g.drawImage(t.canvas, l, u, w, h); }
      const dmg = lastFrame?.textureDamage;
      if (dmg) { const a = Math.max(0, Math.floor(x0 / CELL)), b = Math.min(W, Math.ceil((x0 + half * 2) / CELL)), e = Math.min(H, Math.ceil((y0 + half * 2) / CELL)); g.fillStyle = `rgb(${textureBackdrop.join(',')})`; g.beginPath(); for (let j = Math.max(0, Math.floor(y0 / CELL)); j < e; j++) for (let i = a, from = -1; i <= b; i++) { const gone = i < b && dmg[j * W + i] === 1; if (gone && from < 0) from = i; else if (!gone && from >= 0) { g.rect(from * CELL, j * CELL, (i - from) * CELL, CELL); from = -1; } } g.fill(); }
      g.restore();
      try { redraw?.(); for (const m of [cv, textureCanvas]) if (m) { const r = m.getBoundingClientRect(); if (r.width) g.drawImage(m, r.left, r.top, r.width, r.height); } } catch {}
      return c;
    }
    function sendInit(L, remapFrom) {
      gen++;
      detachedIds = new Set();
      if (cfg.rigid && L.back) { pageBack = document.createElement('canvas'); pageBack.width = L.W; pageBack.height = L.H; const px = new ImageData(L.W, L.H); for (let i = 0; i < L.N; i++) { px.data[i * 4] = L.back[i * 3]; px.data[i * 4 + 1] = L.back[i * 3 + 1]; px.data[i * 4 + 2] = L.back[i * 3 + 2]; px.data[i * 4 + 3] = 255; } pageBack.getContext('2d').putImageData(px, 0, 0); }
      fray.clear();
      textureAtlas=L.textures; glyphRanges=L.glyphRanges; textureUnder=L.under; textureOwners=L.owner.slice(); textureBackdrop=L.bodyBg; textureStructuralIds=new Set(L.els.flatMap((e,k)=>e.structure?[k+1,...e.children]:[]));
      if(textureCanvas){textureCanvas.width=Math.ceil(L.W*CELL*DPR);textureCanvas.height=Math.ceil(L.H*CELL*DPR);textureCanvas.style.width=L.W*CELL+'px';textureCanvas.style.height=L.H*CELL+'px';textureMask=document.createElement('canvas');textureMask.width=textureCanvas.width;textureMask.height=textureCanvas.height;}
      const msg = { t: 'init', profiles, captured:cfg.rigid?L.textures.map(t=>t.id):[], rigid: !!cfg.rigid, materialAware: !!cfg.materialAware, buriedLayers: Array.from(L.buried||[]), gen, W: L.W, H: L.H, grid: L.grid, colR: L.colR, colG: L.colG, colB: L.colB, owner: L.owner, layer: L.layer, boxOf: L.boxOf, els: L.els, boxCol: L.boxCol, bodyBg: L.bodyBg, back: L.back, hideGone: !!goneText, smooth: !!cfg.materialAware && !document.querySelector('#experiment') };
      if (remapFrom) { msg.remap = true; msg.map = { same: false }; }
      lay = { W: L.W, H: L.H };
      W = L.W; H = L.H; HW = Math.ceil(W / 4); HH = Math.ceil(H / 4);
      // every option first, so the lights are built the way this world wants them
      for (const [k, v] of Object.entries({ snowing: S.snowing, storm: S.storm, heatView: S.heatView, sharp: S.sharp, paused: S.paused, intensity: S.intensity ?? .6, snowEverywhere: S.snowEverywhere, lightMode: S.lightMode, windBase: S.windBase, reduced, lights: S.lights, palette: S.palette, compact: S.compact, rain: S.rain, floor: S.floor })) port.post({ t: 'opt', key: k, value: v });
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
    // Snow, water and loose earth drawn as smooth shapes. The engine sends each column's runs of a material; runs that touch
    // in neighbouring columns make one shape, drawn whole: a softened top, a flat bottom where it rests. Snow is a white
    // drift, water a see-through pool with a bright surface line, earth a textured heap.
    const SMOOTH_STYLE={
      [SNOW]:{top:'#ffffff',mid:'#f4f7fc',bot:'#e1e8f2',span:40,shadow:'rgba(30,48,78,.32)',crest:'rgba(255,255,255,.95)',crestW:.45,dot:'rgba(246,249,255,.9)'},
      // one even colour: shaded top to bottom per piece, a pool broken up by debris came out in light and dark stripes
      [WATER]:{top:'rgba(70,146,214,.97)',mid:'rgba(64,140,210,.98)',bot:'rgba(56,128,198,.99)',span:60,crest:'rgba(225,244,255,.95)',crestW:.38,dot:'rgba(110,175,235,.7)',flat:1},
      [SAND]:{tile:[[226,196,132],[212,180,116],[238,212,150],[196,164,104]],crest:'rgba(255,240,200,.75)',crestW:.35,shadow:'rgba(60,40,10,.22)'},
      [DIRT]:{tile:[[132,98,64],[112,82,52],[148,112,74],[96,70,44]],crest:'rgba(176,138,96,.8)',crestW:.35,shadow:'rgba(30,18,8,.25)'},
      [GRAVEL]:{tile:[[128,124,118],[104,100,96],[146,136,120],[84,82,80]],stones:1,crest:'rgba(190,186,178,.8)',crestW:.35,shadow:'rgba(20,20,20,.25)'},
      [MUD]:{tile:[[74,52,34],[62,43,28],[86,61,40],[56,38,24]],crest:'rgba(150,120,96,.7)',crestW:.4,shadow:'rgba(20,12,6,.3)'},
    };
    const tiles={};
    function tileFor(m,unit){
      const st=SMOOTH_STYLE[m],key=m+':'+unit;if(tiles[key])return tiles[key];
      const n=Math.max(8,Math.round(unit*16)),c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d');
      const cs=st.tile;x.fillStyle=`rgb(${cs[0].join(',')})`;x.fillRect(0,0,n,n);
      const R2=()=>Math.random(), dot=Math.max(1,Math.round(unit*.6));
      if(st.stones){for(let k=0;k<n*n/(unit*unit*2.2);k++){const c2=cs[(R2()*cs.length)|0],r=unit*(.5+R2()*.7),px=R2()*n,py=R2()*n;x.fillStyle=`rgb(${c2.join(',')})`;x.beginPath();x.ellipse(px,py,r,r*.8,R2()*3,0,7);x.fill();x.fillStyle='rgba(255,255,255,.18)';x.beginPath();x.ellipse(px-r*.25,py-r*.3,r*.45,r*.3,0,0,7);x.fill();}}
      else for(let k=0;k<n*n/(dot*dot*2.5);k++){const c2=cs[(R2()*cs.length)|0];x.fillStyle=`rgb(${c2.join(',')})`;x.fillRect((R2()*n)|0,(R2()*n)|0,dot,dot);}
      return tiles[key]=x.createPattern(c,'repeat');
    }
    function drawSmooth(g,runs,unit){
      const by=new Map(), air=[];
      for(let k=0;k<runs.length;k+=4){const m=runs[k];if(m&64){air.push(m&63,runs[k+1],runs[k+2],runs[k+3]);continue;}let a=by.get(m);if(!a)by.set(m,a=[]);a.push(runs[k+1],runs[k+2],runs[k+3]);}
      for(const m of [DIRT,GRAVEL,SAND,MUD,WATER,SNOW]){const a=by.get(m);if(a)shapes(g,a,unit,SMOOTH_STYLE[m],m);}
      // still in the air: falling grains and flakes as dots, falling water as a thin see-through stream
      let dotCol=null;
      for(let k=0;k<air.length;k+=4){
        const m=air[k],x=air[k+1],y0=air[k+2],y1=air[k+3],st=SMOOTH_STYLE[m],cx=(x+.5)*unit;
        if(m===WATER){if(dotCol){g.fill();dotCol=null;}g.strokeStyle='rgba(120,185,240,.55)';g.lineWidth=unit*.9;g.lineCap='round';g.beginPath();g.moveTo(cx,(y0+.3)*unit);g.lineTo(cx,(y1+.7)*unit);g.stroke();continue;}
        const col=st.dot||(st.tile?`rgb(${st.tile[(x+y0)&3].join(',')})`:st.top);if(col!==dotCol){if(dotCol)g.fill();g.fillStyle=dotCol=col;g.beginPath();}
        // a falling column is a few loose flakes, not a solid line. Each cell is hashed, so a wide pour reads as a loose
        // scatter rather than a grid of dots (every other cell made a checkerboard, like a badly tuned TV)
        for(let y=y0;y<=y1;y++){
          let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;
          if(m===SNOW&&(h&3)!==0)continue;   // falling snow is one flake in four: drawn cell for cell, a blizzard was a wall of TV static
          const jx=(((h>>>2)&15)/15-.5)*unit*.9,jy=(((h>>>6)&15)/15-.5)*unit*.8,r=unit*(m===SNOW?.38+((h>>>10)&7)/7*.32:.5);
          g.moveTo(cx+jx+r,(y+.5)*unit+jy);g.arc(cx+jx,(y+.5)*unit+jy,r,0,6.3);
        }
      }
      if(dotCol)g.fill();
    }
    // The pond's life (2026-12-22, user: make the living world in water better), drawn over the water: drawn as cells under
    // it, a fish was a faint three-pixel dash and the weed looked like scratches. Swaying weed with leaves, lily pads with
    // the odd flower, fish with a beating tail and an eye, frogs, and bubbles rising from the fish.
    const FISH_RGB=[[240,140,50],[250,200,70],[170,200,225],[235,105,95],[120,190,175]];
    let bubbles=[];
    function drawPond(g,pond,unit){
      const t=performance.now()/1000;
      g.save();g.lineCap='round';g.lineJoin='round';
      // weed: a tapering strand from the floor to its tip, swaying more towards the top, with leaves off alternate sides
      const kl=pond.kelp||[];
      for(let k=0;k<kl.length;k+=5){
        const x=kl[k],y=kl[k+1],h=kl[k+2],x2=kl[k+3],kind=kl[k+4];if(h<1)continue;
        const bx=(x+.5)*unit,by=(y+1)*unit,top=(y-h+.3)*unit,ph=x*.7+y*.13;
        const sway=i=>Math.sin(t*1.1+ph+i*.35)*unit*(.35+i*.09);
        const col=kind?[178,104,60]:[58,150,78],dark=kind?'rgba(90,48,26,.9)':'rgba(22,70,36,.9)';
        const pts=[];for(let i=0;i<=h;i++){const fx=x+(x2-x)*(i/h);pts.push([(fx+.5)*unit+sway(i),by-(by-top)*(i/h)]);}
        for(const [w,c] of [[unit*1.5,dark],[unit*1.05,`rgb(${col})`]]){
          g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);}
          g.lineTo(pts[pts.length-1][0],pts[pts.length-1][1]);g.strokeStyle=c;g.lineWidth=w;g.stroke();}
        g.fillStyle=`rgb(${col.map(v=>Math.min(255,v+28))})`;
        for(let i=2;i<h;i+=kind?2:3){const p=pts[i],sd=(i&1?1:-1)*(kind?.9:1.3),lw=unit*(kind?1.1:1.6);
          g.beginPath();g.ellipse(p[0]+sd*lw*.6,p[1]-unit*.2,lw*.75,unit*.38,sd*.6+Math.sin(t*1.3+ph+i)*.2,0,6.3);g.fill();}
      }
      // lily pads: neighbouring pad cells in a row make one pad, a disc with a notch; a flower cell makes a little bloom
      const pd=pond.pads||[],rows=new Map();
      for(let k=0;k<pd.length;k+=3){const key=pd[k+1];let r=rows.get(key);if(!r)rows.set(key,r=[]);r.push([pd[k],pd[k+2]]);}
      for(const [y,cells] of rows){cells.sort((a,b)=>a[0]-b[0]);let s0=0;
        for(let e=1;e<=cells.length;e++){if(e<cells.length&&cells[e][0]===cells[e-1][0]+1)continue;
          const run=cells.slice(s0,e);s0=e;const x0=run[0][0],x1=run[run.length-1][0],cx=(x0+x1+1)/2*unit,cy=(y+.55)*unit+Math.sin(t*1.6+x0)*unit*.12,rx=(x1-x0+1)/2*unit+unit*.5,ry=unit*.8;
          g.fillStyle='rgba(20,60,30,.5)';g.beginPath();g.ellipse(cx,cy+unit*.25,rx,ry,0,0,6.3);g.fill();
          g.fillStyle='rgb(78,160,82)';g.beginPath();g.moveTo(cx,cy);g.ellipse(cx,cy,rx,ry,0,.35,6.3-.05);g.closePath();g.fill();
          g.strokeStyle='rgba(40,100,48,.8)';g.lineWidth=Math.max(1,unit*.22);g.beginPath();g.moveTo(cx,cy);g.lineTo(cx-rx*.7,cy-ry*.1);g.moveTo(cx,cy);g.lineTo(cx+rx*.3,cy+ry*.6);g.stroke();
          for(const [x,fl] of run)if(fl){const fx=(x+.5)*unit,fy=cy-unit*.5;for(let q=0;q<5;q++){const an=q/5*6.283+t*.2;g.fillStyle=q&1?'rgb(246,178,206)':'rgb(236,150,190)';g.beginPath();g.ellipse(fx+Math.cos(an)*unit*.55,fy+Math.sin(an)*unit*.4,unit*.5,unit*.3,an,0,6.3);g.fill();}g.fillStyle='rgb(250,220,110)';g.beginPath();g.arc(fx,fy,unit*.3,0,6.3);g.fill();}
        }}
      // fish: a body, a tail that beats faster when it's swimming hard, a darker back, an eye; out of the water it flops
      const fs=pond.fish||[];
      for(let k=0;k<fs.length;k+=6){
        const x=fs[k],y=fs[k+1],d=fs[k+2]||1,c=FISH_RGB[fs[k+3]]||FISH_RGB[0],st=fs[k+4],sp=fs[k+5]||.15,ph=k*1.7;
        const cx=x*unit,cy=y*unit,L=unit*3.2,Hh=unit*1.3,beat=Math.sin(t*(st===2?22:8+sp*30)+ph);
        g.save();g.translate(cx,cy);g.scale(d,1);if(st===2)g.rotate(beat*.5);else g.rotate(Math.sin(t*1.7+ph)*.06);
        g.fillStyle=`rgb(${c.map(v=>v*.72|0)})`;g.beginPath();g.moveTo(-L*.75,0);g.lineTo(-L*1.25,-Hh*.95+beat*Hh*.45);g.lineTo(-L*1.15,beat*Hh*.3);g.lineTo(-L*1.25,Hh*.95+beat*Hh*.45);g.closePath();g.fill();
        g.fillStyle=`rgb(${c})`;g.beginPath();g.ellipse(0,0,L,Hh,0,0,6.3);g.fill();
        g.fillStyle=`rgba(${c.map(v=>v*.6|0)},.85)`;g.beginPath();g.ellipse(-L*.1,-Hh*.35,L*.75,Hh*.45,0,3.3,6.1);g.fill();
        g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(L*.05,Hh*.35,L*.6,Hh*.3,0,0,3.1);g.fill();
        g.fillStyle='#fff';g.beginPath();g.arc(L*.55,-Hh*.2,unit*.38,0,6.3);g.fill();g.fillStyle='#111';g.beginPath();g.arc(L*.62,-Hh*.2,unit*.2,0,6.3);g.fill();
        g.restore();
        if(st===0&&Math.random()<.012&&bubbles.length<80)bubbles.push({x:cx+d*L,y:cy-Hh,vy:-(unit*.08+Math.random()*unit*.05),r:unit*(.25+Math.random()*.35),life:60+Math.random()*60,ph:Math.random()*6});
      }
      // frogs: a green body, a lighter head, eyes on top, legs out mid-hop
      const fr=pond.frogs||[];
      for(let k=0;k<fr.length;k+=4){
        const cx=fr[k]*unit,cy=fr[k+1]*unit,d=fr[k+2]||1,hop=fr[k+3];
        g.save();g.translate(cx,cy);g.scale(d,1);
        if(hop){g.strokeStyle='rgb(62,124,54)';g.lineWidth=unit*.6;g.beginPath();g.moveTo(-unit*1.2,unit*.3);g.lineTo(-unit*2.6,unit*1.4);g.moveTo(unit*.8,unit*.5);g.lineTo(unit*1.6,unit*1.5);g.stroke();}
        else{g.fillStyle='rgb(62,124,54)';g.beginPath();g.ellipse(-unit*1.1,unit*.6,unit*1.1,unit*.55,0,0,6.3);g.fill();}
        g.fillStyle='rgb(92,170,72)';g.beginPath();g.ellipse(0,0,unit*1.8,unit*1.1,0,0,6.3);g.fill();
        g.fillStyle='rgb(160,210,120)';g.beginPath();g.ellipse(unit*.8,unit*.45,unit*.8,unit*.45,0,0,6.3);g.fill();
        for(const ex of [unit*.5,unit*1.3]){g.fillStyle='rgb(110,186,86)';g.beginPath();g.arc(ex,-unit*1,unit*.55,0,6.3);g.fill();g.fillStyle='#151';g.beginPath();g.arc(ex+unit*.12,-unit*1.05,unit*.28,0,6.3);g.fill();}
        g.restore();
      }
      // bubbles wobble up and fade
      g.lineWidth=Math.max(1,unit*.18);
      bubbles=bubbles.filter(b=>{b.y+=b.vy;b.x+=Math.sin(t*4+b.ph)*unit*.04;b.life--;if(b.life<=0)return false;g.strokeStyle=`rgba(220,240,255,${Math.min(.8,b.life/40)})`;g.beginPath();g.arc(b.x,b.y,b.r,0,6.3);g.stroke();return true;});
      g.restore();
    }
    function shapes(g,runs,unit,st,m){
      // Group the runs that touch (in the same or the next column) into one body of material. The body is filled run by
      // run, so two drifts stacked in one column keep the gap between them; then its exposed top is softened into one
      // smooth crest, with the notches between columns filled in.
      const n=runs.length/3, parent=new Int32Array(n);for(let k=0;k<n;k++)parent[k]=k;
      const find=k=>{while(parent[k]!==k){parent[k]=parent[parent[k]];k=parent[k];}return k;};
      let b=0;
      for(let a=0;a<n;a++){
        const x=runs[a*3];if(b<=a)b=a+1;while(b<n&&runs[b*3]<=x)b++;
        for(let j=b;j<n&&runs[j*3]===x+1;j++){if(runs[j*3+1]<=runs[a*3+2]+1&&runs[j*3+2]>=runs[a*3+1]-1){const ra=find(a),rb=find(j);if(ra!==rb)parent[rb]=ra;}}
      }
      const groups=new Map();
      for(let k=0;k<n;k++){const r=find(k);let gr=groups.get(r);if(!gr)groups.set(r,gr=[]);gr.push(k);}
      g.save();
      for(const ks of groups.values()){
        let minY=1e9,maxY=-1;const topOf=new Map();
        for(const k of ks){const x=runs[k*3],y0=runs[k*3+1],y1=runs[k*3+2];minY=Math.min(minY,y0);maxY=Math.max(maxY,y1+1);const t=topOf.get(x);if(t===undefined||y0<t)topOf.set(x,y0);}
        if(ks.length===1&&runs[ks[0]*3+2]===runs[ks[0]*3+1]){const k=ks[0];g.fillStyle=st.dot||(st.tile?`rgb(${st.tile[0].join(',')})`:st.top);g.beginPath();g.arc((runs[k*3]+.5)*unit,(runs[k*3+1]+.5)*unit,unit*.6,0,6.3);g.fill();continue;}
        const fill=st.tile?tileFor(m,unit):(()=>{const gr=g.createLinearGradient(0,minY*unit,0,(st.span?Math.min(maxY,minY+st.span):maxY)*unit);gr.addColorStop(0,st.top);gr.addColorStop(.45,st.mid);gr.addColorStop(1,st.bot);return gr;})();
        // the top surface: neighbouring columns make stretches, and each stretch gets a smoothed crest. The body is drawn
        // clipped under the crests (so the stair steps of a slope are shaved off) and the notches up to it are filled in.
        const xs=[...topOf.keys()].sort((p,q)=>p-q), segs=[];
        let s0=0;
        for(let e=1;e<=xs.length;e++){
          if(e<xs.length&&xs[e]===xs[e-1]+1&&Math.abs(topOf.get(xs[e])-topOf.get(xs[e-1]))<=8)continue;
          const seg=xs.slice(s0,e);s0=e;const top=seg.map(x=>topOf.get(x)),reach=st.flat?3:2;
          const sm=top.map((t,k)=>{let s2=0,w=0;for(let d=-reach;d<=reach;d++){const v=top[k+d];if(v===undefined)continue;const wt=reach+1-Math.abs(d);s2+=v*wt;w+=wt;}return s2/w;});
          // keep the very ends where they are, so a heap meets the ledge it sits on instead of floating off its edge
          segs.push({seg,top,sm});
        }
        const crestPath=(sg,move)=>{const {seg,sm}=sg,X=k=>(seg[k]+.5)*unit,last=seg.length-1;
          if(move)g.moveTo(seg[0]*unit,sm[0]*unit);else g.lineTo(seg[0]*unit,sm[0]*unit);
          g.lineTo(X(0),sm[0]*unit);for(let k=1;k<seg.length;k++){const mx=(X(k-1)+X(k))/2,my=(sm[k-1]+sm[k])/2*unit;g.quadraticCurveTo(X(k-1),sm[k-1]*unit,mx,my);}
          g.lineTo(X(last),sm[last]*unit);g.lineTo((seg[last]+1)*unit,sm[last]*unit);};
        g.save();
        // the stretches overlap their neighbours by a cell below the crest: abutting clip edges left a faint seam where a heap's
        // top stepped
        g.beginPath();for(const sg of segs){crestPath(sg,true);const l=sg.seg.length-1,bot=(maxY+1)*unit;g.lineTo((sg.seg[l]+1)*unit,Math.max(sg.sm[l]*unit+unit,0));g.lineTo((sg.seg[l]+2)*unit,sg.sm[l]*unit+unit);g.lineTo((sg.seg[l]+2)*unit,bot);g.lineTo((sg.seg[0]-1)*unit,bot);g.lineTo((sg.seg[0]-1)*unit,sg.sm[0]*unit+unit);g.lineTo(sg.seg[0]*unit,sg.sm[0]*unit+unit);g.closePath();}
        g.clip();
        g.beginPath();
        // each run a touch oversize: the cells around a buried letter only half cover its soft edge, which left a dark
        // outline round every letter
        const pad=unit*.3;for(const k of ks){const x=runs[k*3],y0=runs[k*3+1],y1=runs[k*3+2];g.rect(x*unit-pad,y0*unit-pad,unit+2*pad,(y1-y0+1)*unit+2*pad);}
        for(const sg of segs)sg.seg.forEach((x,k)=>{if(sg.sm[k]<sg.top[k])g.rect(x*unit,Math.floor(sg.sm[k])*unit,unit,(sg.top[k]-Math.floor(sg.sm[k])+1)*unit);});
        
        g.fillStyle=fill;g.fill();
        if(st.tile){const sh=g.createLinearGradient(0,minY*unit,0,maxY*unit);sh.addColorStop(0,'rgba(255,255,255,.12)');sh.addColorStop(1,'rgba(0,0,0,.22)');g.fillStyle=sh;g.fill();}
        g.restore();
        // a soft edge so it reads on a white page or a pale sky: a dark line just under the crest. Only the top that
        // meets the air gets one; a copy of the whole body a pixel off outlined every letter buried in the snow, and left a
        // dark seam wherever two pieces of a heap met
        g.beginPath();for(const sg of segs)if(sg.seg.length>1)crestPath(sg,true);
        if(st.shadow){const o=Math.max(1,DPR)*1.2;g.save();g.translate(0,o);g.strokeStyle=st.shadow;g.lineWidth=Math.max(1,unit*st.crestW)+o;g.stroke();g.restore();}
        g.strokeStyle=st.crest;g.lineWidth=Math.max(1,unit*st.crestW);g.stroke();
      }
      g.restore();
    }
    let settledLayer=null,settledKey=null;
    function drawSettled(g,settled,byId,unit){
      const dark=new Map();
      for(let k=0;k<settled.length;k+=3){
        const dest=settled[k],i=settled[k+1],t=byId.get(textureOwners[i]);if(!t)continue;
        const sx=(i%W-t.x)*unit,sy=(Math.floor(i/W)-t.y)*unit,dx=(dest%W)*unit,dy=Math.floor(dest/W)*unit;
        if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
        g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
        if(settled[k+2]){const q=Math.min(19,settled[k+2]/255*20|0);let r=dark.get(q);if(!r)dark.set(q,r=[]);r.push(dx,dy);}
      }
      for(const [q,r] of dark){g.fillStyle='rgba(20,10,5,'+Math.min(.95,(q+.5)/20).toFixed(3)+')';g.beginPath();for(let k=0;k<r.length;k+=2)g.rect(r[k],r[k+1],unit,unit);g.fill();}
    }
    function drawTextureFragments(frame){
      for(let k=0;k<(frame.fray?.length||0);k+=2)if(!fray.has(frame.fray[k]) || frame.fray[k+1]>=6)fray.set(frame.fray[k],frame.fray[k+1]);
      const prior = detachedIds.size;
      for(const id of frame.detached||[])detachedIds.add(id);
      if (backing && prior!==detachedIds.size) paintBacking();
      if(!textureCanvas||!textureMask||!textureAtlas)return;
      const g=textureCanvas.getContext('2d'), mask=textureMask.getContext('2d'), unit=CELL*DPR;
      g.clearRect(0,0,textureCanvas.width,textureCanvas.height);
      mask.clearRect(0,0,textureMask.width,textureMask.height);
      if(!cfg.rigid && frame.textureDamage){mask.fillStyle='#fff';for(let i=0;i<frame.textureDamage.length;i++)if(frame.textureDamage[i]===1&&textureOwners[i])mask.fillRect((i%W)*unit,Math.floor(i/W)*unit,unit,unit);}
      const byId=new Map(textureAtlas.map(t=>[t.id,t]));
      if(goneText)for(const id of frame.detached||[]){const r=glyphRanges.get(id);if(r&&!goneShown.has(id)){goneShown.add(id);goneText.add(r);}}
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
        const scorch=frame.textureScorch||[],tint=[],lips=[],pics=new Map(),frays=[];
        for(let k=0;k<scorch.length;k+=2){
          const i=scorch[k],t=byId.get(textureOwners[i]);if(!t)continue;
          const dx=(i%W)*unit,dy=Math.floor(i/W)*unit,sx=dx-t.x*unit,sy=dy-t.y*unit;
          if(sx<0||sy<0||sx>=t.canvas.width||sy>=t.canvas.height)continue;
          if(cfg.rigid){   // the picture itself browns, then blackens
            // (speed, 2026-12-23: a big burnt photo drew every scorched cell with its own drawImage and fill each frame.
            // Nearly black cells skip the picture under them, and the tints are batched into one fill per shade.)
            const heat=scorch[k+1];
            if(heat<184){let r=pics.get(t);if(!r)pics.set(t,r=[]);r.push(dx,dy);if(fray.has(scorch[k]))frays.push(scorch[k],dx,dy);}
            (tint[heat>>3]||(tint[heat>>3]=[])).push(dx,dy);
            // A curled lip casts a narrow shadow and exposes the underside.
            if(heat>105 && frame.textureDamage){
              const mask=frame.textureDamage;
              const nx=(mask[i+1]===1)-(mask[i-1]===1),ny=(mask[i+W]===1)-(mask[i-W]===1);
              if(nx || ny){
                // Neighbouring fibres lift together, then darken at peak heat. (Drawn after the tints.)
                const crease=.76+.24*Math.sin((i%W)*.34+Math.floor(i/W)*.18);
                const lift=unit*crease*Math.min(1.15,(heat-105)/92);
                lips.push(dx-nx*lift,dy-ny*lift,dx+nx*lift,dy+ny*lift,heat>192?1:0);
              }
            }
            continue;
          }
          g.globalAlpha=Math.max(0,1-scorch[k+1]/255);
          g.drawImage(t.canvas,sx,sy,unit,unit,dx,dy,unit,unit);
        }
        g.globalAlpha=1;
        // the picture under its scorched cells, one clipped draw per picture (thousands of single-cell draws were the
        // biggest cost on the page in the profile)
        for(const [t,r] of pics){g.save();g.beginPath();for(let k=0;k<r.length;k+=2)g.rect(r[k],r[k+1],unit,unit);g.clip();g.drawImage(t.canvas,t.x*unit,t.y*unit);g.restore();}
        for(let k=0;k<frays.length;k+=3)drawFray(g,frays[k],frays[k+1],frays[k+2],unit);
        for(let q=0;q<tint.length;q++){const r=tint[q];if(!r)continue;g.fillStyle=SCORCH[q];g.beginPath();for(let k=0;k<r.length;k+=2)g.rect(r[k],r[k+1],unit,unit);g.fill();}
        if(lips.length){g.fillStyle='rgba(10,6,3,.44)';g.beginPath();for(let k=0;k<lips.length;k+=5)g.rect(lips[k],lips[k+1],unit,unit);g.fill();
          for(const dark of [0,1]){g.fillStyle=dark?'rgba(40,29,21,.88)':'rgba(196,145,86,.48)';g.beginPath();for(let k=0;k<lips.length;k+=5)if(lips[k+4]===dark)g.rect(lips[k+2],lips[k+3],unit,unit);g.fill();}}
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
      // page that has come to rest somewhere else (a fallen photo's pixels, settled pieces) is drawn cell by cell; that was
      // thousands of drawImage calls a frame after a big wreck. Drawn once into its own layer, it's redrawn only when it changes.
      if(settled.length>600){
        let h=settled.length|0;for(let k=0;k<settled.length;k++)h=Math.imul(h^settled[k],16777619);
        if(!settledLayer||settledLayer.width!==textureCanvas.width||settledLayer.height!==textureCanvas.height){settledLayer=document.createElement('canvas');settledLayer.width=textureCanvas.width;settledLayer.height=textureCanvas.height;settledKey=null;}
        if(h!==settledKey){settledKey=h;const sg=settledLayer.getContext('2d');sg.clearRect(0,0,settledLayer.width,settledLayer.height);drawSettled(sg,settled,byId,unit);}
        g.drawImage(settledLayer,0,0);
      } else drawSettled(g,settled,byId,unit);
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
      if(frame.smoothRuns&&frame.smoothRuns.length)drawSmooth(g,frame.smoothRuns,unit);
      if(frame.pond)drawPond(g,frame.pond,unit);
      api.textureStats={overlapCells:textureUnder?.size||0,revealedCells:revealed,emptyCells:frame.textureEmpty?.length||0,captures:textureAtlas.length,fragmentCells:count,maskWidth:textureMask.width,maskHeight:textureMask.height};
    }
    function onEngine(msg) {
      if (!api.active) return;
      if (msg.t === 'frame') {
        if (msg.stale || msg.gen !== gen) { if (msg.gen === gen && msg.bufs) bufs = msg.bufs; busy = false; return; }
        bufs = msg.bufs; busy = false;
        solidCopy.set(new Uint8Array(bufs.solid));
        comp.upload(bufs, S.heatView);
        arsenal?.light(bufs.lbuf);
        lastFrame = msg; pending = true; lightsBottom = msg.lightsBottom; engineWind = msg.wind; wake();
        if (!idleNow && !sleeping && !wasHidden && !S.paused && !S.labFrameInterval && api.active) requestFrame(performance.now(), false, 16);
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
      const want = S.snowing && !S.paused ? (reduced ? 50 : (cfg.flakes || 220)) : 0;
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
          const cx = Math.floor(gridX(f.x)), cy = Math.floor(gridY(f.y));
          if (cx >= 0 && cx < W && cy >= 1 && cy < H) {
            const v = solidCopy[cy * W + cx];
            // only a top surface catches it: with something solid just above (a full-width header, the inside of a
            // banner), the flake is falling in front of the page and keeps going until it reaches a ledge with air over it
            if (v && v !== 3 && !(v === 2 && f.pass) && !solidCopy[(cy - 1) * W + cx]) {
              // each flake is a small clump: it settles as a few cells, so a ledge whitens over in a minute, not ten
              if (S.snowEverywhere || cy <= lightsBottom) { landed.push(cx, cy - 1, cx, cy - 2); if (cx + 1 < W) landed.push(cx + 1, cy - 1); if (cx > 0) landed.push(cx - 1, cy - 1); if (f.r > 1.8 && cx + 2 < W) landed.push(cx + 2, cy - 1); if (f.r > 2.2) landed.push(cx + 1, cy - 2); }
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
        ax.beginPath();ax.arc(screenX(x+.5),screenY(y+.5),radius*view.sx,0,2*Math.PI);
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
    /* The arsenal (2026-12-23, user: make the gun and the black hole feel like a triple-A game). An overlay above the page:
       Shoot gets a gun in the corner that tracks the pointer and kicks, a reticle that blooms open as you fire and settles
       when you stop, muzzle flash, a tracer, a casing flicked out, sparks, chips and dust where it hits, a hit marker, a
       little screen shake and a proper bang; hold the button for automatic fire. The black hole gets a dark halo, a glowing
       accretion disc spiralling in, light streaks stretched into it, a photon ring, and a collapse with a flash when it ends. */
    let arsenal=null;
    // The pistol (2026-12-31, with the user) is a 3D model drawn by havoc-gun.mjs, with the wheel's Three.js. It loads the first
    // time Shoot is in hand, needs a graphics card like the wheel does, and the flat drawing below stands in without one.
    let gun3=null,gunP=null;
    const loadGun=()=>gunP||(gunP=softwareGL()?Promise.resolve(null):Promise.all([import(new URL('havoc-gun.mjs',here).href),import(new URL('well-ink.mjs',here).href).then(m=>m.ready)]).then(([m])=>{gun3=m.createGun({lost:()=>{gun3=null;}});gun3.warm();gun3.sounds=m.makeGunSounds(()=>Sound.on&&Sound.ctx?{ctx:Sound.ctx,out:Sound.master}:null);return gun3;}).catch(e=>{console.warn('Havoc: the 3D pistol is not available here, using the flat one.',e?.message||e);return gun3=null;}).finally(()=>{gunP.done=true;}));
    // What's glowing near it: the strongest patches of the engine's own light map (fire, lava, embers, lightning)
    let lightTurn=0;
    function gunLights(buf){
      const px32=new Uint32Array(buf),NX=7,NY=5,at=Array.from({length:NX*NY},()=>[0,0,0,0,0,0]);
      for(let y=2;y<H;y+=5)for(let x=(y*3)%5;x<W;x+=5){const v=px32[y*W+x],cr=v&255,cg=v>>8&255,cb=v>>16&255,k=cr+cg+cb;if(k<90)continue;const b=at[(y*NY/H|0)*NX+(x*NX/W|0)];b[0]+=k;b[1]+=x*k;b[2]+=y*k;b[3]+=cr;b[4]+=cg;b[5]+=cb;}
      return at.filter(b=>b[0]>240).map(([k,x,y,cr,cg,cb])=>{const top=Math.max(cr,cg,cb)||1;return {x:screenX(x/k+.5),y:screenY(y/k+.5),z:540,color:[cr/top,cg/top,cb/top],power:Math.min(2.4,.35+k/3200)};});
    }
    function makeArsenal(){
      const c=document.createElement('canvas');c.className='arsenal';Object.assign(c.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',pointerEvents:'none'});
      const g=c.getContext('2d'),rc=document.createElement('canvas'),rg=rc.getContext('2d');rc.className='reticle3';Object.assign(rc.style,{position:'fixed',left:'0',top:'0',width:'280px',height:'280px',margin:'-140px 0 0 -140px',pointerEvents:'none',display:'none'});let mx=innerWidth*.5,my=innerHeight*.5,asked=0,rx=null,ry=null,move=0,focus=1,spin=0,wasOn=false,bloom=0,rec=0,shake=0,flash=0,flashAt=[0,0],gunA=null,autoT=0,held=false,lastShot=0,seen=false;
      const fx=[],casings=[];let hole=null,holeParts=[],collapse=null;
      const size=()=>{const w=Math.round(innerWidth*DPR),h=Math.round(innerHeight*DPR);if(c.width!==w||c.height!==h){c.width=w;c.height=h;}};
      // the page's solid cells (the same map snowflakes land on): sparks, chips and casings hit what's there
      const solidAt=(x,y)=>{const cx=Math.floor(gridX(x)),cy=Math.floor(gridY(y));if(cx<0||cy<0||cx>=W||cy>=H)return false;const v=solidCopy[cy*W+cx];return !!v&&v!==3;};
      let lock=0;
      const gunOn=()=>S.worldTool?.[0]==='shoot'&&cfg.materialAware&&!AMBIENT;
      // the 3D pistol, once it's here; the flat one only when it can't be had (or is very slow to arrive)
      const deep=()=>gun3&&gun3.showing?gun3:null;
      function raise(on){
        if(on&&!gun3&&!gunP){asked=performance.now();loadGun();}
        if(!gun3||gun3.on===on)return;
        if(on){if(gun3.el.parentNode!==root){c.after(gun3.el,rc);}focus=1;gun3.aim(mx,my);setTimeout(()=>{if(gun3?.on&&api.active&&!S.paused)gun3.sounds.rack();},330);}
        gun3.show(on);
      }
      const GS=Math.max(.8,Math.min(1.3,innerWidth/1300)),anchor=()=>[innerWidth-150*GS,innerHeight-50*GS];
      const muzzle=()=>{if(deep())return gun3.muzzle();const [x0,y0]=anchor(),a=gunA??-2.3,k=-rec;const lx=(238+k)*GS,ly=-18*GS;return [x0+Math.cos(a)*lx-Math.sin(a)*ly,y0+Math.sin(a)*lx+Math.cos(a)*ly];};
      function shot(x,y){
        const now=performance.now();lastShot=now;
        const sp=(4+bloom*30),an=Math.random()*6.283,rr=Math.random()*sp,hx=x+Math.cos(an)*rr,hy=y+Math.sin(an)*rr;
        api.worldEffect('shoot',hx,hy,Math.max(18,S.brush*CELL*3),S.worldTool?.[1]??1);
        bloom=Math.min(1,bloom+.3);rec=Math.min(26,rec+16);shake=Math.min(7,shake+3.2);flash=1;
        const [qx,qy]=muzzle();flashAt=[qx,qy];
        fx.push({k:'tracer',x0:qx,y0:qy,x1:hx,y1:hy,t:now,life:90});
        fx.push({k:'hit',x:hx,y:hy,t:now,life:170});
        fx.push({k:'dust',x:hx,y:hy,t:now,life:420,r:6+Math.random()*4});
        for(let n=0;n<12;n++){const a=-Math.PI/2+(Math.random()-.5)*2.6,v=2+Math.random()*5;fx.push({k:'spark',x:hx,y:hy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:now,life:220+Math.random()*260});}
        for(let n=0;n<6;n++){const a=-Math.PI/2+(Math.random()-.5)*2.2,v=1.5+Math.random()*3.5;fx.push({k:'chip',x:hx,y:hy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:now,life:2600,s:1.5+Math.random()*2.5,spin:Math.random()*6});}
        if(deep()){const [x,y]=gun3.port();casings.push({x,y,free:true,vx:2.2+Math.random()*2.6,vy:-7-Math.random()*3,r:Math.random()*6,vr:(Math.random()-.5)*.9});}else{const [x0,y0]=anchor(),a=gunA??-2.3,lx=(40-rec)*GS,ly=-26*GS;casings.push({x:x0+Math.cos(a)*lx-Math.sin(a)*ly,y:y0+Math.sin(a)*lx+Math.cos(a)*ly,vx:3+Math.random()*2.5,vy:-6-Math.random()*3,r:Math.random()*6,vr:(Math.random()-.5)*.8});}
        if(casings.length>30)casings.shift();
        if(deep()){gun3.fire();gun3.sounds.shot();}else Sound.event(['gun']);
      }
      // the reticle: red neon brackets that trail the pointer on a spring, spread when it moves or fires, and close in
      // on the target when it settles; an outer ring of dashes turns slowly, faster while firing
      function reticle(g,k){
        if(seen){if(rx==null){rx=mx;ry=my;}const ox=rx,oy=ry;rx+=(mx-rx)*Math.min(1,.38*k);ry+=(my-ry)*Math.min(1,.38*k);
          const sp=Math.hypot(rx-ox,ry-oy);move+=(Math.min(1,sp/14)-move)*.25;focus=Math.max(0,focus-.03*k);spin+=(.004+bloom*.05)*k;
          lock+=((solidAt(rx,ry)?1:0)-lock)*.2;   // over something solid it tightens and burns brighter: locked on
          const gp=6-lock*2+bloom*30+move*16+focus*30,L=9+lock*2,red=lock>.5?'#ff4258':'#ff2d43';g.save();if(g===rg){const d=Math.min(2,DPR);if(rc.width!==280*d)rc.width=rc.height=280*d;rc.style.display='';rc.style.transform=`translate(${rx.toFixed(1)}px,${ry.toFixed(1)}px)`;g.setTransform(d,0,0,d,140*d,140*d);g.clearRect(-140,-140,280,280);}else g.translate(rx,ry);g.lineCap='round';g.lineJoin='round';
          g.rotate(spin*.6+focus*.8);
          const brackets=()=>{g.beginPath();for(let q=0;q<4;q++){g.save();g.rotate(q*Math.PI/2);g.moveTo(gp+L,-5);g.lineTo(gp,0);g.lineTo(gp+L,5);g.restore();}g.stroke();};
          g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=4.5;brackets();
          g.globalCompositeOperation='lighter';g.shadowColor=red;g.shadowBlur=14+lock*10;g.strokeStyle=red;g.lineWidth=2.2+lock*.6;brackets();
          g.shadowBlur=0;g.strokeStyle='rgba(255,190,195,.9)';g.lineWidth=1;brackets();
          g.rotate(-spin*1.6);g.setLineDash([6,9]);g.strokeStyle=`rgba(255,60,80,${.28+bloom*.4})`;g.lineWidth=1.4;g.beginPath();g.arc(0,0,gp+L+9,0,6.283);g.stroke();g.setLineDash([]);
          g.shadowColor=red;g.shadowBlur=10;g.fillStyle='#ff5b6b';g.beginPath();g.arc(0,0,2.3,0,6.283);g.fill();g.restore();}
      }
      const bits=[];
      const api_={el:c,
        burst(geo){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const {x,y,C,R0,OUT,PAL}=geo;for(let n=0;n<240;n++){const a=Math.random()*6.283,r=R0*.6+Math.random()*(OUT-R0*.6),px=x+C+Math.cos(a)*r,py=y+C+Math.sin(a)*r,v=1.5+Math.random()*4.5;bits.push({x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2,col:PAL[n%PAL.length],s:1.5+Math.random()*2.5,t:performance.now(),life:1100+Math.random()*700});}if(bits.length>900)bits.splice(0,bits.length-900);},
        // a bit that came off the wheel, or a shower of broken page when it caves in (r0: how wide, tones: the page's colours)
        spill(b){bits.push({...b,t:performance.now(),life:1100+Math.random()*900});if(bits.length>900)bits.splice(0,bits.length-900);},
        rubble(x,y,r0,tones,col){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const pal=(tones||[]).map(c=>`rgb(${c.join(',')})`).concat(['#2a302c','#474d46','#5b5f55'],col?[col,col,col]:[]);for(let n=0;n<260;n++){const a=Math.random()*6.283,r=Math.random()*r0*.8,v=3+Math.random()*13,sh=[];for(let k=0,m=4+(Math.random()*3|0);k<m;k++){const q=(k+Math.random()*.7)/m*6.283,l=.4+Math.random()*.4;sh.push([Math.cos(q)*l,Math.sin(q)*l]);}
          bits.push({x:x+Math.cos(a)*r,y:y+Math.sin(a)*r,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2,col:pal[Math.random()*pal.length|0],s:2+Math.pow(Math.random(),3)*13,sh,r:0,w:(Math.random()-.5)*.4,t:performance.now(),life:1500+Math.random()*1500});}if(bits.length>900)bits.splice(0,bits.length-900);},
        move(x,y){mx=x;my=y;seen=true;},
        trigger(x,y,touch){mx=x;my=y;held=true;clearInterval(autoT);if(touch&&deep()){gun3.aim(x,y);setTimeout(()=>{if(api.active&&gunOn()&&!S.paused)shot(mx,my);},90);}else shot(x,y);autoT=setInterval(()=>{if(!held||!gunOn()||S.paused){clearInterval(autoT);return;}shot(mx,my);},115);},
        release(){held=false;clearInterval(autoT);},
        // the light map it stands in, looked at every fourth frame
        light(buf){if(gun3?.on&&!(lightTurn++&3)){const l=gunLights(buf);if(hole)l.push({x:hole.x,y:hole.y,z:520,color:[.55,.36,1],power:1.1});gun3.lights=l;}},
        still(){if(gun3?.showing)gun3.frame(performance.now());},
        active:()=>gunOn()||gun3?.showing||lastFrame?.sink||hole||collapse||fx.length||casings.length||bits.length,
        frame(now,dt){
          size();g.setTransform(DPR,0,0,DPR,0,0);g.clearRect(0,0,innerWidth,innerHeight);
          const k=Math.min(3,dt||1);bloom*=Math.pow(.9,k);rec*=Math.pow(.78,k);flash*=Math.pow(.45,k);shake*=Math.pow(.8,k);
          if(host){if(shake>.15)host.style.transform=`translate(${((Math.random()-.5)*shake).toFixed(1)}px,${((Math.random()-.5)*shake).toFixed(1)}px)`;else if(host.style.transform)host.style.transform='';}
          drawHole(now);
          // impacts
          for(let i=fx.length-1;i>=0;i--){const e=fx[i],t=(now-e.t)/e.life;if(t>=1){fx.splice(i,1);continue;}
            if(e.k==='tracer'){const gr=g.createLinearGradient(e.x0,e.y0,e.x1,e.y1);gr.addColorStop(0,'rgba(255,240,200,0)');gr.addColorStop(.6,`rgba(255,200,120,${.7*(1-t)})`);gr.addColorStop(1,`rgba(255,255,255,${1-t})`);g.save();g.globalCompositeOperation='lighter';g.strokeStyle=gr;g.shadowColor='rgba(255,170,80,.9)';g.shadowBlur=16;g.lineWidth=5*(1-t)+1;g.beginPath();g.moveTo(e.x0,e.y0);g.lineTo(e.x1,e.y1);g.stroke();g.shadowBlur=0;g.lineWidth=1.6;g.stroke();g.restore();}
            else if(e.k==='hit'){const s=8+6*(1-t)*(1-t),gp=5;g.shadowColor='rgba(255,60,80,.9)';g.shadowBlur=10;g.strokeStyle=`rgba(255,235,235,${1-t})`;g.lineWidth=2.2;g.beginPath();for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){g.moveTo(e.x+dx*gp,e.y+dy*gp);g.lineTo(e.x+dx*(gp+s),e.y+dy*(gp+s));}g.stroke();g.shadowBlur=0;}
            else if(e.k==='dust'){g.fillStyle=`rgba(190,180,165,${.35*(1-t)})`;g.beginPath();g.arc(e.x,e.y-t*10,e.r+t*22,0,6.283);g.fill();}
            else if(e.k==='spark'){e.vy+=.25*k;const nx=e.x+e.vx*k,ny=e.y+e.vy*k;if(solidAt(nx,ny)){if(!solidAt(e.x,ny)){e.vx*=-.5;}else{e.vy*=-.38;e.vx*=.7;}}else{e.x=nx;e.y=ny;}e.vx*=.97;g.save();g.globalCompositeOperation='lighter';g.shadowColor='rgba(255,150,40,.9)';g.shadowBlur=8;g.strokeStyle=`rgba(255,${190+60*(1-t)|0},${90*(1-t)|0},${1-t})`;g.lineWidth=1.8;g.beginPath();g.moveTo(e.x,e.y);g.lineTo(e.x-e.vx*2.6,e.y-e.vy*2.6);g.stroke();g.restore();}
            else if(e.k==='chip'){e.vy+=.3*k;const nx=e.x+e.vx*k,ny=e.y+e.vy*k;if(solidAt(nx,ny)){e.vy*=-.25;e.vx*=.5;e.spin*=.5;if(Math.abs(e.vy)<.6){e.vy=0;e.vx*=.8;}}else{e.x=nx;e.y=ny;e.spin+=.3*k;}g.save();g.translate(e.x,e.y);g.rotate(e.spin);g.fillStyle=`rgba(70,66,60,${1-t*t*t})`;g.fillRect(-e.s,-e.s*.6,e.s*2,e.s*1.2);g.restore();}
          }
          for(let i=bits.length-1;i>=0;i--){const b=bits[i],t=(now-b.t)/b.life;if(t>=1){bits.splice(i,1);continue;}b.vy+=.35*k;const nx=b.x+b.vx*k,ny=b.y+b.vy*k;if(solidAt(nx,ny)){if(!solidAt(b.x,ny))b.vx*=-.4;else{b.vy*=-.3;b.vx*=.6;}}else{b.x=nx;b.y=ny;}b.vx*=.985;g.globalAlpha=t<.6?1:1-(t-.6)/.4;g.fillStyle=b.col;if(b.sh){if(Math.abs(b.vx)+Math.abs(b.vy)>1)b.r+=b.w*k;const c=Math.cos(b.r)*b.s,q=Math.sin(b.r)*b.s;g.beginPath();b.sh.forEach(([u,v],n)=>g[n?'lineTo':'moveTo'](b.x+u*c-v*q,b.y+u*q+v*c));g.fill();}else g.fillRect(b.x-b.s/2,b.y-b.s/2,b.s,b.s);}
          g.globalAlpha=1;
          for(let i=casings.length-1;i>=0;i--){const q=casings[i];q.age=(q.age||0)+k;q.vy+=.5*k;
            const nx=q.x+q.vx*k,ny=q.y+q.vy*k;if(q.free&&!solidAt(nx,ny))q.free=false;   // thrown out in front of the page: it lands on the next thing below, not inside what it flew over
            if(!q.free&&solidAt(nx,ny)){if(!solidAt(q.x,ny)){q.vx*=-.45;}else{q.vy*=-.42;q.vx*=.75;q.vr=q.vx*.15;if(Math.abs(q.vy)<1.2){q.vy=0;q.vx*=.85;q.rest=(q.rest||0)+k;}}if(Math.abs(q.vy)>2){if(gun3?.on)gun3.sounds.brass();else Sound.event(['clank']);}}else{q.x=nx;q.y=ny;}
            q.r+=q.vr*k;if(q.y>innerHeight+20||q.age>420){casings.splice(i,1);continue;}
            g.save();g.globalAlpha=Math.min(1,(420-q.age)/60);g.translate(q.x,q.y);g.rotate(q.r);g.fillStyle='#d9a441';g.fillRect(-5,-2.2,10,4.4);g.fillStyle='#fff3c0';g.fillRect(-5,-2.2,10,1);g.fillStyle='#8a6420';g.fillRect(3,-2.2,2,4.4);g.restore();}
          const on=gunOn();raise(on);
          // the wheel has the floor while it's open: the pistol holds its last picture
          if(gun3?.showing&&!radial){gun3.aim(mx,my);gun3.frame(now);}
          if(!on||radial||!deep())rc.style.display='none';
          if(!on){wasOn=false;return;}
          if(deep()){wasOn=true;if(!radial)reticle(rg,k);return;}
          if(!softwareGL()&&!gunP.done&&now-asked<2500)return;   // on its way
          if(!wasOn){wasOn=true;focus=1;}
          // the gun: swings round to the pointer, kicks back along its barrel
          const [x0,y0]=anchor(),want=Math.atan2(my-y0,mx-x0);gunA=gunA==null?want:gunA+(want-gunA)*Math.min(1,.35*k);
          g.save();g.translate(x0,y0);g.rotate(gunA);g.scale(GS,GS);g.translate(-rec,0);
          // a sculpted pistol: chamfered slide with a highlight edge, barrel, sights, trigger guard, textured grip, a glowing
          // accent; it sways a little when it's still
          g.rotate(Math.sin(now/900)*.012);g.translate(0,Math.sin(now/700)*1.2);
          g.fillStyle='rgba(0,0,0,.4)';g.beginPath();g.ellipse(90,16,160,24,0,0,6.283);g.fill();
          const gripG=g.createLinearGradient(-30,0,30,0);gripG.addColorStop(0,'#141715');gripG.addColorStop(.5,'#22272a');gripG.addColorStop(1,'#101211');
          g.fillStyle=gripG;g.beginPath();g.moveTo(-14,-2);g.lineTo(34,-2);g.lineTo(26,30);g.quadraticCurveTo(22,92,8,100);g.lineTo(-30,100);g.quadraticCurveTo(-34,60,-22,24);g.closePath();g.fill();
          g.strokeStyle='rgba(255,255,255,.06)';g.lineWidth=1;for(let n=0;n<9;n++){g.beginPath();g.moveTo(-24+n*1.5,30+n*7);g.lineTo(20+n*.4,30+n*7);g.stroke();}   // grip texture
          g.strokeStyle='#1a1e1c';g.lineWidth=5;g.beginPath();g.moveTo(40,0);g.quadraticCurveTo(66,4,62,26);g.quadraticCurveTo(48,34,30,26);g.stroke();   // trigger guard
          g.fillStyle='#0e1110';g.beginPath();g.moveTo(42,2);g.lineTo(48,2);g.lineTo(44,18);g.closePath();g.fill();   // trigger
          const fr=g.createLinearGradient(0,-8,0,6);fr.addColorStop(0,'#2b302d');fr.addColorStop(1,'#151816');g.fillStyle=fr;g.fillRect(-40,-8,186,10);   // frame
          const sl=g.createLinearGradient(0,-34,0,-6);sl.addColorStop(0,'#5d655f');sl.addColorStop(.18,'#3a403c');sl.addColorStop(.7,'#232825');sl.addColorStop(1,'#141715');
          g.fillStyle=sl;g.beginPath();g.moveTo(-50,-30);g.lineTo(140,-30);g.lineTo(150,-22);g.lineTo(150,-8);g.lineTo(-46,-8);g.lineTo(-52,-16);g.closePath();g.fill();   // slide
          g.strokeStyle='rgba(255,255,255,.28)';g.lineWidth=1.2;g.beginPath();g.moveTo(-48,-29.4);g.lineTo(139,-29.4);g.stroke();   // highlight edge
          g.strokeStyle='rgba(0,0,0,.45)';for(let n=0;n<7;n++){g.beginPath();g.moveTo(-40+n*5,-27);g.lineTo(-42+n*5,-11);g.stroke();}   // serrations
          g.fillStyle='#0f1211';g.fillRect(36,-28,34,9);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(36,-28,34,1.5);   // ejection port
          const br=g.createLinearGradient(0,-24,0,-12);br.addColorStop(0,'#3a403c');br.addColorStop(.4,'#1d2120');br.addColorStop(1,'#0c0e0d');g.fillStyle=br;g.fillRect(150,-24,84,12);   // barrel
          g.fillStyle='#070808';g.beginPath();g.ellipse(236,-18,3,6,0,0,6.283);g.fill();   // muzzle
          g.fillStyle='#0c0e0d';g.fillRect(-46,-36,10,7);g.fillRect(126,-35,6,6);g.fillStyle='#ff3b30';g.fillRect(128,-34,2,2);g.fillStyle='#e8ffe0';g.fillRect(-44,-35,2,2);g.fillRect(-39,-35,2,2);   // sights with dots
          g.save();g.globalCompositeOperation='lighter';g.shadowColor='#ff3b30';g.shadowBlur=10;g.fillStyle='#ff5b4e';g.fillRect(-30,-15,150,2.2);g.restore();   // glowing accent
          if(flash>.08){g.translate(240,-18);g.globalCompositeOperation='lighter';const L=26+flash*34;
            const fg=g.createRadialGradient(0,0,0,0,0,L);fg.addColorStop(0,`rgba(255,255,240,${flash})`);fg.addColorStop(.35,`rgba(255,210,110,${flash*.9})`);fg.addColorStop(1,'rgba(255,120,40,0)');
            g.fillStyle=fg;g.beginPath();for(let n=0;n<14;n++){const a=n/14*6.283,r=n&1?L*.35:L*(.7+Math.random()*.5);g.lineTo(Math.cos(a)*r*1.4+L*.3,Math.sin(a)*r*.8);}g.closePath();g.fill();}
          g.restore();
          if(flash>.1){g.save();g.globalCompositeOperation='lighter';const lg=g.createRadialGradient(flashAt[0],flashAt[1],0,flashAt[0],flashAt[1],220);lg.addColorStop(0,`rgba(255,200,120,${.22*flash})`);lg.addColorStop(1,'rgba(255,160,80,0)');g.fillStyle=lg;g.fillRect(flashAt[0]-220,flashAt[1]-220,440,440);g.restore();}
          reticle(g,k);
        }};
      // the black hole
      function drawHole(now){
        const sk=lastFrame?.sink;
        if(sk){const x=screenX(sk.x+.5),y=screenY(sk.y+.5);if(!hole){hole={x,y,t:now};holeParts=[];Sound.event(['hole']);}hole.x=x;hole.y=y;hole.last=now;}
        else if(hole&&now-hole.last>120){collapse={x:hole.x,y:hole.y,t:now,R:hole.R||20};hole=null;shake=Math.min(10,shake+6);Sound.event(['collapse']);}
        if(hole){
          // what it's actually eating: the nearest hole the engine reports, its reach, what it swallowed and how fast
          const eh=(lastFrame?.holes||[]).reduce((b,h)=>{const d=Math.hypot(screenX(h.x+.5)-hole.x,screenY(h.y+.5)-hole.y);return !b||d<b.d?{h,d}:b;},null)?.h;
          if(eh){const fed=Math.max(0,eh.ate-(hole.ate??eh.ate));hole.ate=eh.ate;hole.feed=(hole.feed||0)*.9+fed*.1;hole.diet=eh.diet;hole.reach=eh.r*CELL*view.sx;}
          const feast=Math.min(1,(hole.feed||0)/6);
          const age=(now-hole.t)/1000,R=hole.R=10+Math.min(1,age/.5)*16+feast*6,{x,y}=hole,D=Math.ceil(R*12);
          // a deep violet pull round it, glowing faintly at the edge
          const halo=g.createRadialGradient(x,y,R*.8,x,y,R*6);halo.addColorStop(0,'rgba(4,0,18,.92)');halo.addColorStop(.3,'rgba(30,10,80,.55)');halo.addColorStop(.62,'rgba(70,40,170,.16)');halo.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=halo;g.beginPath();g.arc(x,y,R*6,0,6.283);g.fill();
          // the glowing parts are drawn once into their own layer, then laid down twice: blurred for the bloom, sharp on top
          if(!hole.cv){hole.cv=document.createElement('canvas');}
          const hc=hole.cv;if(hc.width!==D*DPR){hc.width=hc.height=D*DPR;}const h=hc.getContext('2d');h.setTransform(DPR,0,0,DPR,0,0);h.clearRect(0,0,D,D);const cx=D/2,cy=D/2;
          h.globalCompositeOperation='lighter';h.lineCap='round';
          const pick=()=>{const d=hole.diet;return d&&d.length&&Math.random()<.65?d[(Math.random()*d.length)|0]:null;};
          while(holeParts.length<200){const r=R*(1.25+Math.random()*2.2);holeParts.push({a:Math.random()*6.283,r,w:.4+Math.random()*.6,c:pick()});}
          // light falling in, bent and stretched along its fall
          for(let n=0;n<22;n++){const a=(n/22)*6.283+age*.7,r0=R*(5.2+Math.sin(age*3+n)*1.1),r1=R*1.3;const gr=h.createLinearGradient(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0,cx+Math.cos(a+.6)*r1,cy+Math.sin(a+.6)*r1);gr.addColorStop(0,'rgba(90,70,255,0)');gr.addColorStop(1,'rgba(150,170,255,.55)');h.strokeStyle=gr;h.lineWidth=1.3;h.beginPath();h.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);h.quadraticCurveTo(cx+Math.cos(a+.35)*(r0+r1)*.5,cy+Math.sin(a+.35)*(r0+r1)*.5,cx+Math.cos(a+.6)*r1,cy+Math.sin(a+.6)*r1);h.stroke();}
          // the accretion disc: violet at the rim to blue-white near the horizon, faster and hotter going in
          for(const p of holeParts){const sp=2.2*Math.pow(R/p.r,1.5)*(1+feast*.6);p.a+=sp*.05;p.r-=.08+.6*(R/p.r)**2;if(p.r<R*1.05){p.r=R*(2.4+Math.random()*1.2);p.a=Math.random()*6.283;p.c=pick();}
            const heat=Math.min(1,(R*2.2)/p.r);let cr=120+100*heat*heat|0,cg=70+170*heat|0,cb=255;
            if(p.c){const m=.75-heat*.55;cr=cr*(1-m)+p.c[0]*m|0;cg=cg*(1-m)+p.c[1]*m|0;cb=cb*(1-m)+p.c[2]*m|0;}   // swallowed matter keeps its colour out at the rim, heats to blue-white going in
            h.strokeStyle=`rgba(${cr},${cg},${cb},${.1+.42*heat*p.w})`;h.lineWidth=.8+heat*1.4;h.beginPath();h.arc(cx,cy,p.r,p.a,p.a+.25+sp*.32);h.stroke();}
          // the photon ring, flickering, and the faint Einstein ring further out
          h.strokeStyle=`rgba(200,230,255,${.85+.15*Math.sin(age*20)})`;h.lineWidth=2.6;h.beginPath();h.arc(cx,cy,R*1.12,0,6.283);h.stroke();
          h.strokeStyle='rgba(140,120,255,.5)';h.lineWidth=7;h.beginPath();h.arc(cx,cy,R*1.22,0,6.283);h.stroke();
          h.strokeStyle=`rgba(170,140,255,${.16+.08*Math.sin(age*5)})`;h.lineWidth=2;h.beginPath();h.arc(cx,cy,R*2.8+Math.sin(age*2)*2,0,6.283);h.stroke();
          g.save();g.globalCompositeOperation='lighter';
          g.filter='blur(9px)';g.globalAlpha=.55;g.drawImage(hc,x-D/2,y-D/2,D,D);
          g.filter='blur(2px)';g.globalAlpha=.4;g.drawImage(hc,x-D/2,y-D/2,D,D);
          g.filter='none';g.globalAlpha=1;g.drawImage(hc,x-D/2,y-D/2,D,D);g.restore();
          if(hole.reach){g.save();g.globalCompositeOperation='lighter';g.setLineDash([3,10]);g.lineDashOffset=-age*30;g.strokeStyle=`rgba(150,130,255,${.18+feast*.25})`;g.lineWidth=1.2;g.beginPath();g.arc(x,y,hole.reach,0,6.283);g.stroke();g.restore();}   // how far its pull reaches
          g.fillStyle='#000';g.beginPath();g.arc(x,y,R,0,6.283);g.fill();
          const rim=g.createRadialGradient(x,y,R*.7,x,y,R);rim.addColorStop(0,'rgba(0,0,0,0)');rim.addColorStop(1,'rgba(60,40,160,.35)');g.fillStyle=rim;g.beginPath();g.arc(x,y,R,0,6.283);g.fill();
        }
        if(collapse){const t=(now-collapse.t)/520;if(t>=1)collapse=null;else{const {x,y,R}=collapse;g.save();g.globalCompositeOperation='lighter';
          const fr=R*(1+t*9),fg=g.createRadialGradient(x,y,0,x,y,fr);fg.addColorStop(0,`rgba(240,245,255,${(1-t)*.95})`);fg.addColorStop(.35,`rgba(150,130,255,${(1-t)*.6})`);fg.addColorStop(1,'rgba(80,60,255,0)');g.fillStyle=fg;g.beginPath();g.arc(x,y,fr,0,6.283);g.fill();
          g.shadowColor='rgba(150,130,255,1)';g.shadowBlur=18;g.strokeStyle=`rgba(200,210,255,${1-t})`;g.lineWidth=3*(1-t)+1;g.beginPath();g.arc(x,y,R*(1+t*14),0,6.283);g.stroke();g.restore();}}
      }
      return api_;
    }
    function drawAir() {
      ax.setTransform(1, 0, 0, 1, 0, 0); ax.clearRect(0, 0, airCv.width, airCv.height);
      for (const f of flakes) {
        const X = f.x * DPR, Y = f.y * DPR;
        // Scatter light from actual simulated bulbs, including their sway and twinkle.
        if (!f.far && S.lights && lastFrame && lastFrame.snowLights && f.y < 220) {
          let best = null, strength = 0;
          for (const b of lastFrame.snowLights) {
            const dx = f.x - screenX(b[0]), dy = f.y - screenY(b[1]);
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

    // (speed, 2026-12-23, from a Firefox profile: the engine sat idle while the page drew, and the page waited a whole
    // display frame for the engine, so each frame cost both in turn. A frame is asked for as soon as the last one is in,
    // and the page draws while the engine works.)
    let idleNow = false;
    function requestFrame(now, idle, minGap = 14) {
      idleNow = idle;
      if (S.paused && lastFrame && !inputQ.length && !stepsRequested && !needsFrame) return;
      if (!busy && bufs && now - lastSent > (idle ? 250 : Math.max(minGap, S.labFrameInterval || 14))) {
        if (down && !S.paused && !S.worldTool && S.tool !== -1 && !AMBIENT) {
          if (S.tool === FIREWORK) { if (holdN++ % 10 === 0) q(['launch', px, py]); }
          else if (S.tool === LIGHTNING) { if (holdN++ % 25 === 0) q(['strike', px, py]); }
          else q(['paint', px, py, px, py, S.tool, S.brush]);
        }
        const input = inputQ; inputQ = [];
        needsFrame = false;
        if (stepsRequested) { input.push(['singleStep']); stepsRequested--; }
        // The world runs on real time: when frames come slower than 60 a second, a frame takes two steps, so water and fire
        // don't move in slow motion. The laboratory's slow speeds keep one step a frame on purpose.
        simDebt = Math.min(2.5, simDebt + (lastSent ? (now - lastSent) / 16.67 : 1));
        const steps = cfg.rigid && !S.labFrameInterval ? Math.max(1, Math.min(2, Math.floor(simDebt))) : 1;
        simDebt = Math.max(0, simDebt - steps);
        busy = true; lastSent = now;
        port.post({ t: 'frame', steps, cached:cfg.rigid?Array.from(fragmentCache,([id,v])=>[id,v.revision]):[], gen, view: { top: 0, viewH: H }, input, bufs }, [bufs.buf, bufs.lbuf, bufs.ov, bufs.heat, bufs.solid, bufs.material]);
        bufs = null;
      }
    }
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
      // ask for the next frame before drawing this one, so the engine works on it while the page draws
      requestFrame(now, idle);
      if (pending && lastFrame) {
        redraw = () => comp.draw({ style: S.renderStyle || 0, glow: S.glow, aura: cfg.materialAware ? .55 : 1, flash: cfg.materialAware ? 0 : lastFrame.flash, heatOn: S.heatView, lit: !AMBIENT || document.documentElement.classList.contains('havoc-open') });   // cast light only while Havoc is open
        redraw();
        const sk = lastFrame.shake;
        cv.style.transform = !cfg.materialAware && sk > 0.3 ? `translate(${((R() - 0.5) * sk).toFixed(1)}px,${((R() - 0.5) * sk).toFixed(1)}px)` : '';
        drawTextureFragments(lastFrame);
        pending = false;
      }
      // Leave the last composited frame intact. A worker reply, manual
      // edit, view change, single-step or resume wakes the loop on demand.
      if (!AMBIENT && S.paused) {
        if ((lastFrame || busy) && !inputQ.length && !stepsRequested && !needsFrame) {
          cancelAnimationFrame(raf);
          sleeping = true;
        }
        return;
      }
      if (S.snowing || flakes.length || lastFrame?.sink || cinematic.length) { updateAir(dt); drawAir(); airCv.dataset.dirty='1'; } else if (airCv.dataset.dirty) { ax.clearRect(0, 0, airCv.width, airCv.height); delete airCv.dataset.dirty; }
      if (flakes.length) airCv.dataset.dirty = 1;
      if (arsenal && (arsenal.active() || arsenal.el.dataset.dirty)) { arsenal.frame(now, dt); arsenal.el.dataset.dirty = arsenal.active() ? '1' : ''; }
      Sound.tickFire();
      if (AMBIENT) {
        // quiet = the engine's last frame had nothing moving, and nothing is waiting here (the 250 ms heartbeat to the engine
        // doesn't count); after 0.6 s of that, and with no reply on its way, stop asking for frames until something wakes it
        const still = idle && !ledgesDirty && !extraDirty && !inputQ.length && !airCv.dataset.dirty;
        if (!still) idleFrames = now; else if (now - idleFrames > 600 && !busy && !pending) { cancelAnimationFrame(raf); sleeping = true; }
      }
    }

    // the digger: one click scoops the loose ground under the pointer into the bucket, the next tips it out
    let digFull=false, bucketEl=null;
    function showBucket(on){
      if(!root)return;
      if(on&&!bucketEl){bucketEl=document.createElement('div');bucketEl.setAttribute('data-havoc-ignore','');bucketEl.style.cssText='position:fixed;width:30px;height:30px;margin:-34px 0 0 6px;pointer-events:none;z-index:5;filter:drop-shadow(0 2px 3px #0008)';
        bucketEl.innerHTML='<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 9h16l-2.2 10.5a1.5 1.5 0 0 1-1.5 1.2H7.7a1.5 1.5 0 0 1-1.5-1.2z" fill="#f2a33a" stroke="#1c1d1b" stroke-width="1.4"/><path d="M6 9c0-2 2-4 6-4s6 2 6 4" fill="#8a6440" stroke="#1c1d1b" stroke-width="1.4"/><path d="M8 13h8" stroke="#1c1d1b" stroke-width="1.2"/></svg>';
        root.append(bucketEl);addEventListener('pointermove',moveBucket,true);}
      if(!on&&bucketEl){bucketEl.remove();bucketEl=null;removeEventListener('pointermove',moveBucket,true);}
    }
    function moveBucket(e){if(bucketEl){bucketEl.style.left=e.clientX+'px';bucketEl.style.top=e.clientY+'px';}}
    function digToggle(x,y,e){
      if(!digFull){q(['dig',x,y,Math.max(5,Math.round(S.brush*2.4))]);digFull=true;Sound.event(['scoop']);}
      else{q(['dump',x,y]);digFull=false;Sound.event(['scoop']);}
      showBucket(digFull);if(digFull&&e)moveBucket(e);
      const n=document.createElement('div');n.className='rad-hint';n.setAttribute('data-havoc-ignore','');
      n.innerHTML=digFull?'Bucket full · <kbd>click</kbd> to tip it out':'Tipped out · <kbd>click</kbd> to dig again';
      root.querySelectorAll('.dig-note').forEach(o=>o.remove());n.classList.add('dig-note');root.append(n);setTimeout(()=>{n.style.opacity='0';setTimeout(()=>n.remove(),600);},1400);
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
      T_(DIRT, '', 'Dirt', 'Piles up; turns to mud in water and rain', '#8a6440', '<path d="M3 20h18M4.5 20c1.5-5 4-8 7.5-8s6 3 7.5 8"/>'),
      T_(MUD, '', 'Mud', 'Thick and slow; heavy things sink in; dries back to dirt', '#5a3e28', '<path d="M3 17c2.2 0 3-1.5 5-1.5s3 1.5 5 1.5 3-1.5 5-1.5 2 1 3 1.5M5 20.5h14"/>'),
      T_(GRAVEL, '', 'Gravel', 'Heavy loose stones; piles steep, sinks in water', '#8f8a82', '<path d="M4 19.5h16M6 19.5a2.5 2.5 0 0 1 5 0M10.5 19.5a3 3 0 0 1 6 0M8 15a2.2 2.2 0 0 1 4.4 0"/>'),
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
    canvas.sim.aim.gun{cursor:none}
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
      if (id === 'wheel') { hud.classList.remove('open'); api.openRadial?.(); return; }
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
      else if (id === 'pause') { setOpt('paused', !S.paused); return; }
      else if (id === 'reset') { if(cfg.rigid && document.querySelector('#run')){document.querySelector('#run').click();return;} stop(true); start(); return; }
      else if (id === 'close') { if(api.settingsPanel)api.settingsPanel.querySelector('[data-restore]').click();else stop(); return; }
      syncHud();
    }
    // The tool ring's artwork and tiny worlds (2026-12-22, designed with the user on the "Havoc tool ring" canvas, board A3):
    // icons on a 24 grid (s: line drawing, f: soft fill behind it), and one small falling-sand world per tile.
    const RING = (() => {
      const TAU = Math.PI * 2;
      const I = {
        physical:{ s:'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0M12 11v2', f:'M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0' },
        destruction:{ s:'M12 2.5l2.2 5.6 5.8-1.7-3.5 5 4.6 3.3-5.9.6.4 6-3.6-4.6-3.6 4.6.4-6-5.9-.6 4.6-3.3-3.5-5 5.8 1.7z', f:'M12 2.5l2.2 5.6 5.8-1.7-3.5 5 4.6 3.3-5.9.6.4 6-3.6-4.6-3.6 4.6.4-6-5.9-.6 4.6-3.3-3.5-5 5.8 1.7z' },
        materials:{ s:'M12 21.5c-3.9 0-6.5-2.7-6.5-6.2 0-4.3 4.2-6.2 4.2-11 3.2 1.9 4.7 4.6 4.7 6.8.9-.6 1.6-1.6 1.9-3.1 1.6 1.6 2.2 4 2.2 7.1 0 3.6-2.6 6.4-6.5 6.4z', f:'M12 21.5c-3.9 0-6.5-2.7-6.5-6.2 0-4.3 4.2-6.2 4.2-11 3.2 1.9 4.7 4.6 4.7 6.8.9-.6 1.6-1.6 1.9-3.1 1.6 1.6 2.2 4 2.2 7.1 0 3.6-2.6 6.4-6.5 6.4z' },
        environment:{ s:'M7 15.5a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.4 1.3A3.4 3.4 0 0 1 17 15.5zM8.5 19.5l-1 1.5M12.5 19.5l-1 1.5M16.5 19.5l-1 1.5', f:'M7 15.5a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.4 1.3A3.4 3.4 0 0 1 17 15.5z' },
        forces:{ s:'M13 12a1 1 0 1 1-2 0 3 3 0 1 1 6 0 5 5 0 1 1-10 0 7 7 0 1 1 14 0' },
        controls:{ s:'M4 7h9M17 7h3M4 17h3M11 17h9M15 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0a2 2 0 1 1 4 0', f:'M15 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0a2 2 0 1 1 4 0' },
        weight:{ s:'M6.5 9h11l2.5 11.5h-16zM9.5 9a2.5 2.5 0 0 1 5 0', f:'M6.5 9h11l2.5 11.5h-16z' },
        grab:{ s:'M8 12.5V6a1.5 1.5 0 0 1 3 0v5M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v8a6.5 6.5 0 0 1-6.5 6.5h-.6a5.2 5.2 0 0 1-4.4-2.4L4 14.4a1.5 1.5 0 0 1 2.5-1.7L8 14.5' },
        dent:{ s:'M3 19.5c4.5 0 5-6 9-6s4.5 6 9 6M12 3v6.5M9 7l3 3 3-3' },
        release:{ s:'M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M5 20.5h14' },
        ignite:{ s:'M5 20l5-5M12 21.5c-3 0-5-2-5-4.7 0-3.2 3.2-4.7 3.2-8.3 2.4 1.4 3.6 3.5 3.6 5.1.7-.5 1.2-1.2 1.4-2.3 1.2 1.2 1.7 3 1.7 5.3 0 2.8-2 4.9-4.9 4.9z', f:'M12 21.5c-3 0-5-2-5-4.7 0-3.2 3.2-4.7 3.2-8.3 2.4 1.4 3.6 3.5 3.6 5.1.7-.5 1.2-1.2 1.4-2.3 1.2 1.2 1.7 3 1.7 5.3 0 2.8-2 4.9-4.9 4.9z' },
        fracture:{ s:'M4 4h16v16H4zM4 9l6 3-2 8M10 12l7-5M10 12l7 8', f:'M4 4h16v16H4z' },
        knife:{ s:'M3.5 20.5l8-8M11.5 12.5l8.5-9 1 1.5-7.5 10z', f:'M11.5 12.5l8.5-9 1 1.5-7.5 10z' },
        laser:{ s:'M3 12h9M16 12h5M14 8.5v7M5 7.5l3 4.5-3 4.5', f:'' },
        drop:{ s:'M12 3c4.2 5 6.3 8.2 6.3 11.2a6.3 6.3 0 0 1-12.6 0C5.7 11.2 7.8 8 12 3z', f:'M12 3c4.2 5 6.3 8.2 6.3 11.2a6.3 6.3 0 0 1-12.6 0C5.7 11.2 7.8 8 12 3z' },
        lava:{ s:'M3 16c2 0 2.5-2 4.5-2s2.5 2 4.5 2 2.5-2 4.5-2 2.5 2 4.5 2M3 20.5h18M9 10.5c0-2 3-3 3-6.5 2 1.5 3 3.4 3 5', f:'M3 16c2 0 2.5-2 4.5-2s2.5 2 4.5 2 2.5-2 4.5-2 2.5 2 4.5 2v4.5H3z' },
        ice:{ s:'M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1zM12 2.5v19M4 7.1l16 9.8M20 7.1L4 16.9', f:'M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z' },
        snow:{ s:'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4l2.5 2 2.5-2M9.5 20l2.5-2 2.5 2' },
        sand:{ s:'M3 20.5h18M5 20.5c1-4 3.5-6.5 7-6.5s6 2.5 7 6.5M10 8.5h.01M14 6.5h.01M12 3.5h.01M16 10.5h.01M8 11.5h.01', f:'M5 20.5c1-4 3.5-6.5 7-6.5s6 2.5 7 6.5z' },
        oil:{ s:'M12 3.5c3.8 4.5 5.7 7.4 5.7 10.1a5.7 5.7 0 0 1-11.4 0c0-2.7 1.9-5.6 5.7-10.1zM9 14.5a3 3 0 0 0 3 3', f:'M12 3.5c3.8 4.5 5.7 7.4 5.7 10.1a5.7 5.7 0 0 1-11.4 0c0-2.7 1.9-5.6 5.7-10.1z' },
        acid:{ s:'M9 3h6M10 3v6.2L4.8 18.3A2 2 0 0 0 6.5 21.5h11a2 2 0 0 0 1.7-3.2L14 9.2V3M7.5 15h9', f:'M7.5 15h9l2.7 3.3a2 2 0 0 1-1.7 3.2h-11a2 2 0 0 1-1.7-3.2z' },
        steam:{ s:'M7 20.5c-2-2.8 2-4.8 0-7.6s2-4.8 0-7.4M12 20.5c-2-2.8 2-4.8 0-7.6s2-4.8 0-7.4M17 20.5c-2-2.8 2-4.8 0-7.6s2-4.8 0-7.4' },
        powder:{ s:'M7 7h10v13.5H7zM7 11h10M10 7V4.5h4V7M14 4.5c1.5-1.5 3-1 4 0', f:'M7 7h10v13.5H7z' },
        bolt:{ s:'M13.5 2.5L4.5 14h7l-1 7.5 9-11.5h-7z', f:'M13.5 2.5L4.5 14h7l-1 7.5 9-11.5h-7z' },
        spark:{ s:'M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5M5.3 5.3l3.2 3.2M15.5 15.5l3.2 3.2M5.3 18.7l3.2-3.2M15.5 8.5l3.2-3.2' },
        leaf:{ s:'M4.5 19.5C4.5 11 10.5 4.5 19.5 4.5c0 9-6.5 15-15 15zM4.5 19.5l8-8', f:'M4.5 19.5C4.5 11 10.5 4.5 19.5 4.5c0 9-6.5 15-15 15z' },
        holo:{ s:'M12 3l8.5 5L12 13 3.5 8zM3.5 12.5L12 17.5l8.5-5M3.5 16.5L12 21.5l8.5-5', f:'M12 3l8.5 5L12 13 3.5 8z' },
        wood:{ s:'M3.5 8h17v8h-17zM8 8v8M13 11.5h4.5', f:'M3.5 8h17v8h-17z' },
        stone:{ s:'M4.5 18l2-8.5 6-5 6.5 5.5-1 8z', f:'M4.5 18l2-8.5 6-5 6.5 5.5-1 8z' },
        eraser:{ s:'M3.5 15.5L12 7l6 6-6.5 6.5H7.5zM9.5 19.5h11M8 11l6 6', f:'M3.5 15.5L8 11l6 6-2.5 2.5H7.5z' },
        storm:{ s:'M7 14a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.4 1.3A3.4 3.4 0 0 1 17 14M12.5 12.5L10 17h4l-2.5 4.5', f:'M7 14a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.4 1.3A3.4 3.4 0 0 1 17 14z' },
        bulb:{ s:'M9 17.5h6M10 21h4M12 2.5a6.5 6.5 0 0 0-4.3 11.4c.9.8 1.3 1.9 1.3 3.6h6c0-1.7.4-2.8 1.3-3.6A6.5 6.5 0 0 0 12 2.5z', f:'M12 2.5a6.5 6.5 0 0 0-4.3 11.4c.9.8 1.3 1.9 1.3 3.6h6c0-1.7.4-2.8 1.3-3.6A6.5 6.5 0 0 0 12 2.5z' },
        settle:{ s:'M3.5 20.5h17M6 16.5h12M8.5 12.5h7M11 8.5h2' },
        tilt:{ s:'M7.2 5.1l6.8-1.8 4.8 17.8-6.8 1.8zM11.5 18.7l2-.5M3 9.5a9 9 0 0 1 3-4M21 14.5a9 9 0 0 1-3 4', f:'M7.2 5.1l6.8-1.8 4.8 17.8-6.8 1.8z' },
        wind:{ s:'M3 9h12a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h8' },
        gravity:{ s:'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20.5h16' },
        hole:{ s:'M13 12a1 1 0 1 1-2 0 3 3 0 1 1 6 0 5 5 0 1 1-10 0 7 7 0 1 1 14 0', f:'M19 12a7 7 0 1 1-14 0a7 7 0 1 1 14 0' },
        thermo:{ s:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 10v7', f:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z' },
        eye:{ s:'M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12zM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0', f:'M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0' },
        sound:{ s:'M4 9h3.5L12 5v14l-4.5-4H4zM16 9a4.2 4.2 0 0 1 0 6M18.8 6.5a8 8 0 0 1 0 11', f:'M4 9h3.5L12 5v14l-4.5-4H4z' },
        pause:{ s:'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', f:'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' },
        rebuild:{ s:'M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5' },
        exit:{ s:'M6 6l12 12M18 6L6 18' },
        ball:{ s:'M12 2.5v8M16.5 15a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0M10.5 4h3M10.5 7h3', f:'M16.5 15a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0' },
        roller:{ s:'M3 20.5h18M13.5 14a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0M9 14h.01M13 10.5l6-4.5h2v8h-7', f:'M13.5 14a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0' },
        digger:{ s:'M4 4l7 5M11 9l4-1M15 8l5 5-3 5H10l1-6z', f:'M15 8l5 5-3 5H10l1-6z' },
        dirt:{ s:'M3 20.5h18M4.5 20.5c1.5-5 4-8 7.5-8s6 3 7.5 8M9 17h.01M14 16h.01M12 18.5h.01', f:'M4.5 20.5c1.5-5 4-8 7.5-8s6 3 7.5 8z' },
        mud:{ s:'M3 17c2.2 0 3-1.5 5-1.5s3 1.5 5 1.5 3-1.5 5-1.5 2 1 3 1.5M5 20.5h14M10 12.5c0-2 2-3.5 2-6 1.5 1.5 2.2 3.2 2 5', f:'M3 17c2.2 0 3-1.5 5-1.5s3 1.5 5 1.5 3-1.5 5-1.5 2 1 3 1.5v3.5H3z' },
        gravel:{ s:'M4 19.5h16M6 19.5a2.5 2.5 0 0 1 5 0M10.5 19.5a3 3 0 0 1 6 0M8 15a2.2 2.2 0 0 1 4.4 0M14.5 15.5a2 2 0 0 1 4 0', f:'M6 19.5a2.5 2.5 0 0 1 5 0M10.5 19.5a3 3 0 0 1 6 0' }
      };
      const CELL = 2;   // finer grain reads as texture, not blocks
      const R = Math.random;
      const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const KIND = { Fire:'fire', Ignite:'fire', Water:'water', Lava:'lava', Acid:'acid', Oil:'oil', Sand:'sand', Snow:'snow', Snowfall:'snow', Steam:'steam', Ice:'ice', Powder:'powder', Lightning:'bolt', Storm:'storm', Firework:'firework', Holly:'holly', Holo:'holo', Wood:'wood', Stone:'stone', Eraser:'eraser', Shoot:'shoot', Blast:'blast', Fracture:'fracture', Knife:'knife', Laser:'laser', Weight:'weight', Gravity:'gravity', 'Black hole':'hole', Wind:'wind', Lights:'lights', 'Heat view':'heat' };
      function makeSim(kind, w, h, color) {
        const s = { kind, w, h, t: 0, a: new Float32Array(w * h), b: new Uint8Array(w * h), p: [], col: hex(color), fill: 0 };
        return s;
      }
      function pour(s, level) {   // a liquid pool with a moving surface, depth shaded
        const { w, h } = s, out = [];
        for (let x = 0; x < w; x++) {
          let ripple = 0; for (const r of s.p) if (r.ring) ripple += Math.sin((x - r.x) * 0.9 - r.age * 0.5) * Math.max(0, 1 - r.age / 30) * Math.max(0, 1 - Math.abs(x - r.x) / 10);
          out.push(Math.round(level + Math.sin(x * 0.35 + s.t * 0.12) * 0.8 + ripple));
        }
        return out;
      }
      function stepSim(s) {
        const { w, h, a, b } = s; s.t++;
        const at = (x, y) => y * w + x;
        switch (s.kind) {
          case 'fire': case 'steam': {
            const up = s.kind === 'fire';
            for (let x = 0; x < w; x++) a[at(x, h - 1)] = up ? (R() < 0.85 ? 1 : 0.6) : (R() < 0.05 ? 1 : a[at(x, h - 1)] * 0.86);
            for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) {
              const sx = Math.min(w - 1, Math.max(0, x + ((R() * 3) | 0) - 1));
              a[at(x, y)] = Math.max(0, a[at(sx, y + 1)] - R() * (up ? 0.09 : 0.035));
            }
            break;
          }
          case 'water': case 'lava': case 'acid': case 'oil': {
            if (s.t % (s.kind === 'lava' ? 9 : 5) === 0 && s.kind !== 'oil') s.p.push({ x: 4 + R() * (w - 8), y: 0, v: 0.4 });
            if (s.kind !== 'water' && R() < 0.12) s.p.push({ x: 2 + R() * (w - 4), y: h - 2, bub: 1, r: 1 + R() * 1.6 });
            for (const q of s.p) {
              if (q.ring) q.age++;
              else if (q.bub) { q.y -= 0.25; if (q.y < h * 0.55) q.dead = 1; }
              else { q.v += 0.08; q.y += q.v; if (q.y >= h * 0.58) { q.dead = 1; s.p.push({ ring: 1, x: q.x, age: 0 }); } }
              if (q.ring && q.age > 30) q.dead = 1;
            }
            s.p = s.p.filter(q => !q.dead);
            break;
          }
          case 'sand': case 'snow': case 'powder': {
            const snow = s.kind === 'snow';
            if (s.kind === 'sand' && s.t % 1 === 0) { const x = (w >> 1) + ((R() * 3) | 0) - 1; if (!b[at(x, 0)]) b[at(x, 0)] = 1, a[at(x, 0)] = R(); }
            if (snow && R() < 0.5) { const x = (R() * w) | 0; if (!b[at(x, 0)]) b[at(x, 0)] = 1, a[at(x, 0)] = R(); }
            if (s.kind === 'powder' && s.t % 3 === 0) { const x = (w >> 1) + ((R() * 5) | 0) - 2; if (!b[at(x, 0)]) b[at(x, 0)] = 1, a[at(x, 0)] = R(); }
            for (let y = h - 2; y >= 0; y--) for (let xx = 0; xx < w; xx++) {
              const x = (s.t & 1) ? xx : w - 1 - xx, i = at(x, y); if (!b[i]) continue;
              if (snow && R() < 0.55) continue;   // flakes drift slowly
              const dx = snow ? ((R() * 3) | 0) - 1 : 0, nx = Math.min(w - 1, Math.max(0, x + dx));
              const below = at(nx, y + 1);
              if (!b[below]) { b[below] = 1; a[below] = a[i]; b[i] = 0; continue; }
              const d = R() < 0.5 ? -1 : 1;
              for (const ex of [x + d, x - d]) { if (ex < 0 || ex >= w) continue; const j = at(ex, y + 1); if (!b[j]) { b[j] = 1; a[j] = a[i]; b[i] = 0; break; } }
            }
            let n = 0; for (let i = 0; i < w * 3; i++) n += b[i];
            if (n > w * 1.2) { b.fill(0); }
            if (s.kind === 'powder') {
              if (R() < 0.012 && !s.p.length) for (let k = 0; k < 26; k++) { const an = R() * TAU, sp = 0.4 + R() * 1.4; s.p.push({ x: w / 2 + (R() - .5) * 8, y: h - 4, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 1, life: 1 }); }
              for (const q of s.p) { q.x += q.vx; q.y += q.vy; q.vy += 0.06; q.life -= 0.03; }
              s.p = s.p.filter(q => q.life > 0);
              if (s.p.length) for (let i = 0; i < w * h; i++) if (b[i] && R() < 0.02) b[i] = 0;
            }
            break;
          }
          case 'ice': {
            // crystals grow from the floor: each step a few frozen cells freeze a neighbour, mostly upward and sideways
            if (!s.ice || s.fill > w * h * 0.6) { b.fill(0); s.fill = 0; s.ice = []; for (let k = 0; k < 3; k++) { const i = at((R() * w) | 0, h - 1); b[i] = 1; a[i] = R(); s.ice.push(i); } }
            for (let k = 0; k < 5; k++) {
              const i = s.ice[(R() * s.ice.length) | 0], x = i % w, y = (i / w) | 0;
              const r = R(), nx = x + (r < 0.3 ? -1 : r < 0.6 ? 1 : 0), ny = y - (r >= 0.3 && r < 0.6 ? (R() < .5 ? 1 : 0) : r >= 0.6 ? 1 : 0);
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
              const j = at(nx, ny); if (b[j]) continue; b[j] = 1; a[j] = R(); s.ice.push(j); s.fill++;
            }
            break;
          }
          case 'bolt': case 'storm': {
            if (s.kind === 'storm') { for (let k = 0; k < 2; k++) s.p.push({ x: R() * w, y: -2, rain: 1 }); for (const q of s.p) if (q.rain) { q.y += 1.6; q.x -= 0.4; } s.p = s.p.filter(q => !q.rain || q.y < h); }
            if (!s.flash && R() < (s.kind === 'bolt' ? 0.03 : 0.012)) { s.flash = 1; s.path = []; let x = w / 2 + (R() - .5) * w * .5; for (let y = 0; y < h; y++) { x += ((R() * 3) | 0) - 1; s.path.push([Math.round(x), y]); if (R() < 0.08) { let bx = x; for (let yy = y; yy < Math.min(h, y + 6); yy++) { bx += R() < .5 ? -1 : 1; s.path.push([Math.round(bx), yy, 1]); } } } }
            if (s.flash) { s.flash -= 0.08; if (s.flash <= 0) s.flash = 0; }
            break;
          }
          case 'firework': {
            if (R() < 0.04) s.p.push({ x: 4 + R() * (w - 8), y: h, vy: -1.4 - R() * 0.5, rocket: 1, hue: (R() * 360) | 0 });
            const add = [];
            for (const q of s.p) {
              if (q.rocket) { q.y += q.vy; q.vy += 0.03; if (q.vy > -0.4) { q.dead = 1; for (let k = 0; k < 22; k++) { const an = k / 22 * TAU, sp = 0.7 + R() * 0.5; add.push({ x: q.x, y: q.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 1, hue: q.hue }); } } }
              else { q.x += q.vx; q.y += q.vy; q.vx *= 0.96; q.vy = q.vy * 0.96 + 0.03; q.life -= 0.022; if (q.life <= 0) q.dead = 1; }
            }
            s.p = s.p.filter(q => !q.dead).concat(add);
            break;
          }
          case 'holly': {
            if (!s.vines || s.t % 260 === 0) { s.vines = [{ x: w * .3, y: h - 1, ph: 0 }, { x: w * .62, y: h - 1, ph: 2 }]; b.fill(0); }
            for (const v of s.vines) if (v.y > 1 && R() < 0.35) { v.y -= 1; v.x += Math.sin(v.y * 0.5 + v.ph) * 0.7; const i = at(Math.round(v.x), Math.round(v.y)); b[i] = 1; if (R() < 0.2) { const lx = Math.round(v.x) + (R() < .5 ? -1 : 1); if (lx >= 0 && lx < w) b[at(lx, Math.round(v.y))] = R() < 0.15 ? 3 : 2; } }
            break;
          }
          case 'shoot': {
            if (s.t % 70 === 1) s.p.push({ x: w * (.3 + R() * .4), y: h * (.35 + R() * .3), age: 0, hole: 1 });
            for (const q of s.p) q.age++;
            s.p = s.p.filter(q => q.age < 140);
            break;
          }
          case 'blast': {
            if (s.t % 80 === 1) { s.ring = 0; for (let k = 0; k < 30; k++) { const an = R() * TAU, sp = 0.5 + R() * 1.5; s.p.push({ x: w / 2, y: h / 2, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 1 }); } }
            s.ring = (s.ring || 0) + 0.8;
            for (const q of s.p) { q.x += q.vx; q.y += q.vy; q.vy += 0.04; q.life -= 0.025; }
            s.p = s.p.filter(q => q.life > 0);
            break;
          }
          case 'fracture': {
            if (!s.cracks || s.t % 120 === 0) { s.cracks = []; for (let k = 0; k < 6; k++) s.cracks.push({ x: w / 2, y: h / 2, an: k / 6 * TAU + R() * .4, pts: [] }); }
            for (const c of s.cracks) if (c.pts.length < 18 && R() < 0.5) { c.an += (R() - .5) * 0.7; c.x += Math.cos(c.an); c.y += Math.sin(c.an); c.pts.push([Math.round(c.x), Math.round(c.y)]); }
            break;
          }
          case 'knife': case 'laser': case 'wind': {
            if (s.kind === 'wind') { if (R() < 0.3) s.p.push({ x: -4, y: R() * h, l: 3 + R() * 6, v: 1 + R() * 1.4 }); for (const q of s.p) q.x += q.v; s.p = s.p.filter(q => q.x < w + 8); }
            if (s.kind === 'laser' && R() < 0.5) s.p.push({ x: w * .78, y: h / 2, vx: R() * 1.2, vy: (R() - .5) * 1.6, life: 1 });
            if (s.kind === 'laser') { for (const q of s.p) { q.x += q.vx; q.y += q.vy; q.vy += 0.05; q.life -= 0.05; } s.p = s.p.filter(q => q.life > 0); }
            break;
          }
          case 'weight': {
            if (!s.box || s.box.y > h + 30) s.box = { y: -8, v: 0, land: 0 };
            const bx = s.box; if (!bx.land) { bx.v += 0.12; bx.y += bx.v; if (bx.y >= h - 8) { bx.y = h - 8; bx.land = 1; for (let k = 0; k < 16; k++) s.p.push({ x: w / 2 + (R() - .5) * 10, y: h - 1, vx: (R() - .5) * 1.6, vy: -R() * 0.9, life: 1 }); } } else { bx.land++; if (bx.land > 80) bx.y = h + 40; }
            for (const q of s.p) { q.x += q.vx; q.y += q.vy; q.vy += 0.04; q.life -= 0.03; } s.p = s.p.filter(q => q.life > 0);
            break;
          }
          case 'gravity': case 'hole': {
            while (s.p.length < 60) { const an = R() * TAU, r = Math.max(w, h) * (0.4 + R() * 0.3); s.p.push({ an, r, v: 0 }); }
            for (const q of s.p) { q.v += 0.02; q.r -= q.v; if (s.kind === 'hole') q.an += 2.2 / Math.max(3, q.r); if (q.r < 2) q.r = Math.max(w, h) * 0.6, q.v = 0; }
            break;
          }
          default: {
            while (s.p.length < 14) s.p.push({ x: R() * w, y: h + R() * h, v: 0.15 + R() * 0.3, ph: R() * TAU });
            for (const q of s.p) { q.y -= q.v; q.x += Math.sin(s.t * 0.05 + q.ph) * 0.2; if (q.y < -2) q.y = h + 2, q.x = R() * w; }
          }
        }
      }
      // paint one tiny world into a w×h pixel buffer (RGBA)
      function paintSim(s, img) {
        const { w, h, a, b, t } = s, d = img.data; d.fill(0);
        const put = (x, y, r, g, bl, al) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = bl; d[i + 3] = al; };
        const [cr, cg, cb] = s.col;
        switch (s.kind) {
          case 'fire': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a[y * w + x]; if (v < 0.06) continue;
            if (v > .82) put(x, y, 255, 246, 190, 255); else if (v > .6) put(x, y, 255, 205, 80, 255); else if (v > .4) put(x, y, 255, 130, 40, 245); else if (v > .2) put(x, y, 215, 62, 24, 220); else put(x, y, 90, 26, 10, 150); } break;
          case 'steam': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a[y * w + x]; if (v < 0.08) continue; const c = 170 + v * 70; put(x, y, c, c + 5, c + 10, 60 + v * 150); } break;
          case 'water': case 'lava': case 'acid': case 'oil': {
            const L = { water: [[70, 160, 230], [150, 215, 255]], lava: [[220, 60, 20], [255, 190, 70]], acid: [[60, 190, 40], [190, 255, 120]], oil: [[70, 52, 26], [190, 150, 80]] }[s.kind];
            const lvl = pour(s, h * 0.6);
            for (let x = 0; x < w; x++) for (let y = Math.max(0, lvl[x]); y < h; y++) {
              const depth = (y - lvl[x]) / (h - lvl[x] + 1), top = y === lvl[x];
              let [r, g, bl] = L[0]; r *= 1 - depth * .45; g *= 1 - depth * .45; bl *= 1 - depth * .35;
              if (s.kind === 'lava') { const glow = 0.5 + 0.5 * Math.sin(x * 0.6 + y * 0.4 + t * 0.08); r = 200 + glow * 55; g = 50 + glow * 90 * (1 - depth); bl = 20; }
              if (s.kind === 'oil') { const hue = (x * 9 + y * 5 + t * 3) % 360, sheen = Math.max(0, Math.sin((x + t * .3) * .5)) * (depth < .35 ? 1 : 0); if (sheen > .6) { r += 60 * Math.sin(hue / 57); g += 60 * Math.sin(hue / 57 + 2); bl += 60 * Math.sin(hue / 57 + 4); } }
              if (top) [r, g, bl] = L[1];
              put(x, y, r, g, bl, top ? 255 : 220);
            }
            for (const q of s.p) {
              if (q.ring) continue;
              if (q.bub) { const r = q.r | 0; for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r + .5) put(q.x + xx, q.y + yy, L[1][0], L[1][1], L[1][2], 230); }
              else { put(q.x, q.y, L[1][0], L[1][1], L[1][2], 255); put(q.x, q.y - 1, L[0][0], L[0][1], L[0][2], 160); }
            }
            break;
          }
          case 'sand': case 'snow': case 'powder': for (let i = 0; i < w * h; i++) if (b[i]) { const v = a[i], x = i % w, y = (i / w) | 0;
            if (s.kind === 'sand') put(x, y, 220 + v * 30, 180 + v * 30, 100 + v * 30, 255); else if (s.kind === 'snow') put(x, y, 230 + v * 25, 238 + v * 17, 255, 255); else put(x, y, 110 + v * 50, 112 + v * 50, 120 + v * 50, 255); }
            for (const q of s.p) { const v = q.life; put(q.x, q.y, 255, 160 + v * 90, 60 * v, 255 * Math.min(1, v * 1.5)); }
            break;
          case 'ice': for (let i = 0; i < w * h; i++) if (b[i]) { const x = i % w, y = (i / w) | 0, tw = (Math.sin(t * 0.15 + a[i] * 40) > 0.96); put(x, y, tw ? 255 : 150 + a[i] * 60, tw ? 255 : 215 + a[i] * 30, 255, tw ? 255 : 210); } break;
          case 'bolt': case 'storm': {
            for (const q of s.p) if (q.rain) { put(q.x, q.y, 140, 170, 255, 200); put(q.x + .4, q.y - 1, 110, 140, 230, 120); }
            if (s.flash) { const al = Math.min(1, s.flash * 1.6); for (const [x, y, br] of s.path) { put(x, y, 255, 250, 210, 255 * al); if (!br) { put(x - 1, y, 255, 225, 90, 150 * al); put(x + 1, y, 255, 225, 90, 150 * al); } }
              for (let i = 0; i < w * h; i++) if (!d[i * 4 + 3] && R() < 0.4) { d[i * 4] = 255; d[i * 4 + 1] = 240; d[i * 4 + 2] = 150; d[i * 4 + 3] = 40 * al; } }
            break;
          }
          case 'firework': for (const q of s.p) { if (q.rocket) { put(q.x, q.y, 255, 230, 180, 255); put(q.x, q.y + 1, 255, 150, 60, 160); continue; }
            const h1 = q.hue / 57.3, r = 160 + 95 * Math.sin(h1), g = 160 + 95 * Math.sin(h1 + 2.1), bl = 160 + 95 * Math.sin(h1 + 4.2); put(q.x, q.y, r, g, bl, 255 * q.life); } break;
          case 'holly': for (let i = 0; i < w * h; i++) if (b[i]) { const x = i % w, y = (i / w) | 0; if (b[i] === 3) put(x, y, 230, 40, 50, 255); else if (b[i] === 2) put(x, y, 80, 200, 110, 255); else put(x, y, 50, 140, 70, 255); } break;
          case 'holo': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.sin((x + y) * 0.45 - t * 0.12), sc = (y + (t >> 1)) % 4 === 0 ? .5 : 1; if (v < .2) continue; put(x, y, 150 + 80 * v, 120 + 60 * Math.sin(x * .2 + t * .05), 255, 130 * v * sc); } break;
          case 'wood': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (y < h * .45 || y > h * .85) continue; const g = Math.sin(y * 1.7 + Math.sin(x * 0.15) * 2) * 0.5 + 0.5; put(x, y, 150 + g * 50, 95 + g * 35, 50 + g * 20, 235); }
            if ((t >> 3) % 2 === 0) put((t * 0.7) % w, h * .45, 255, 220, 170, 160); break;
          case 'stone': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (y < h * .5) continue; const n = (Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1, v = Math.abs(n); const row = ((y / 4) | 0), off = row % 2 ? 4 : 0, mortar = (y % 4 === 0) || ((x + off) % 8 === 0); put(x, y, mortar ? 70 : 140 + v * 50, mortar ? 72 : 145 + v * 50, mortar ? 76 : 150 + v * 50, 235); } break;
          case 'eraser': { const bar = (t * 0.6) % (w + 20) - 10; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x > bar) { const n = Math.abs((Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1); if (n > .72) put(x, y, cr, cg, cb, 40 + n * 70); } } for (let y = 0; y < h; y++) put(bar, y, 255, 255, 255, 200); break; }
          case 'shoot': for (const q of s.p) { const r = 2.5, lip = Math.max(0, 1 - q.age / 140);
            if (q.age < 4) for (let k = 0; k < 10; k++) put(q.x + (R() - .5) * 9, q.y + (R() - .5) * 9, 255, 240, 180, 255);
            for (let yy = -4; yy <= 4; yy++) for (let xx = -4; xx <= 4; xx++) { const dd = Math.hypot(xx, yy); if (dd <= r) put(q.x + xx, q.y + yy, 8, 6, 5, 255); else if (dd <= r + 1.6) { const fl = R(); put(q.x + xx, q.y + yy, 255, 110 + fl * 120, 30, 255 * lip * (0.6 + fl * .4)); } } } break;
          case 'blast': { const rr = s.ring; for (let k = 0; k < 60; k++) { const an = k / 60 * TAU; put(w / 2 + Math.cos(an) * rr, h / 2 + Math.sin(an) * rr * .8, 255, 200, 120, Math.max(0, 200 - rr * 8)); }
            for (const q of s.p) put(q.x, q.y, 255, 120 + q.life * 120, 40, 255 * q.life); break; }
          case 'fracture': for (const c of s.cracks || []) for (const [x, y] of c.pts) { put(x, y, 200, 240, 255, 255); put(x + 1, y, 120, 190, 230, 110); } break;
          case 'knife': { const p = (t % 60) / 30; if (p < 1.2) for (let k = 0; k < w; k++) { const x = k, y = h - k * h / w; if (k / w < p) put(x, y, 255, 255, 255, 255 * Math.max(0, 1 - (p - k / w) * 1.5)); } break; }
          case 'laser': { const fl = 0.7 + R() * 0.3; for (let x = 0; x < w * .78; x++) { put(x, h / 2, 255, 220, 220, 255 * fl); put(x, h / 2 - 1, 255, 70, 90, 160 * fl); put(x, h / 2 + 1, 255, 70, 90, 160 * fl); }
            for (const q of s.p) put(q.x, q.y, 255, 180, 80, 255 * q.life); break; }
          case 'wind': for (const q of s.p) for (let k = 0; k < q.l; k++) put(q.x - k, q.y, 210, 235, 255, 200 * (1 - k / q.l)); break;
          case 'weight': { const bx = s.box; for (let y = 0; y < 8; y++) for (let x = -5; x <= 5; x++) put(w / 2 + x, bx.y + y, 170 + (y === 0 ? 50 : 0), 175 + (y === 0 ? 50 : 0), 165, 255);
            for (const q of s.p) put(q.x, q.y, 200, 190, 170, 220 * q.life); break; }
          case 'gravity': case 'hole': { for (const q of s.p) { const x = w / 2 + Math.cos(q.an) * q.r, y = h / 2 + Math.sin(q.an) * q.r * .8; put(x, y, cr, cg, cb, Math.min(255, 60 + (1 - q.r / 40) * 220)); }
            if (s.kind === 'hole') for (let yy = -3; yy <= 3; yy++) for (let xx = -3; xx <= 3; xx++) if (xx * xx + yy * yy <= 9) put(w / 2 + xx, h / 2 + yy, 0, 0, 0, 255); break; }
          case 'lights': { const pu = 0.5 + 0.5 * Math.sin(t * 0.08); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dd = Math.hypot(x - w / 2, (y - h * .4) * 1.2) / (w * .5); if (dd < 1) put(x, y, 255, 220, 120, 140 * (1 - dd) * pu); } break; }
          case 'heat': for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.2 + t * 0.05) * Math.cos(y * 0.25 - t * 0.04); put(x, y, 80 + v * 175, 40 + v * 100 * (1 - v), 160 * (1 - v), 90); } break;
          default: for (const q of s.p) put(q.x, q.y, cr, cg, cb, 150 + 100 * Math.sin(t * 0.1 + q.ph));
        }
      }

      return { I, makeSim, stepSim, paintSim };
    })();
    // label in the toolbar → [icon, colour, tiny world, one line, short name]
    const RING_META = {
      'Shoot':['physical','#ff6b5e','shoot','Punches burnt holes'], 'Weight':['weight','#cfd3c8','weight','Drops a heavy block'],
      'Grab':['grab','#e8d4a8','motes','Pick up and fling'], 'Dent':['dent','#9fc6ff','motes','Pushes the page in'], 'Release':['release','#b8e0a2','motes','Lets pieces fall'],
      'Fracture':['fracture','#a8e6ff','fracture','Cracks into shards'], 'Blast':['destruction','#ffb347','blast','Blows a hole'],
      'Laser heat':['laser','#ff5a6e','laser','Melts a line','Laser'], 'Cut':['knife','#dfe3da','knife','Drag to cut'], 'Ignite':['ignite','#ff8a3d','fire','Sets things alight'],
      'Fire':['materials','#ff7a3d','fire','Spreads and burns'], 'Lightning':['bolt','#ffe14d','bolt','Strikes down'], 'Firework':['spark','#ff6bd6','firework','Bursts in colour'],
      'Snow':['snow','#f2f6ff','snow','Settles and drifts'], 'Water':['drop','#5ab8ff','water','Pools, puts out fire'], 'Lava':['lava','#ff5a2a','lava','Melts through'],
      'Ice':['ice','#a8e6ff','ice','Freezes solid'], 'Sand':['sand','#e8c37a','sand','Piles up'], 'Holly':['leaf','#5fd17a','holly','Grows'],
      'Acid':['acid','#9cff57','acid','Eats through'], 'Gunpowder':['powder','#b9bfc9','powder','Explodes in fire','Powder'], 'Holo':['holo','#b48cff','holo','Glows'],
      'Oil':['oil','#c9a868','oil','Floats and burns'], 'Wood':['wood','#d09a64','wood','Builds a beam'], 'Steam':['steam','#d6dee2','steam','Rises and cools'],
      'Stone':['stone','#aab0b6','stone','Builds a wall'], 'Dirt':['dirt','#b08456','sand','Turns to mud when wet'], 'Mud':['mud','#8a6040','oil','Heavy things sink in'], 'Gravel':['gravel','#b4aea4','sand','Piles steep'], 'Eraser':['eraser','#eae9df','eraser','Clears matter'],
      'Snowfall':['environment','#e8f2ff','snow','Snow from above'], 'Storm':['storm','#9fb7ff','storm','Rain and wind'], 'Wind':['wind','#cfe8ff','wind','Blows sideways: tap to change'],
      'Black hole':['hole','#e0a8ff','hole','Swallows everything'], 'Wrecking ball':['ball','#d4d8de','weight','Swings on a chain','Ball'], 'Roller':['roller','#f2c14a','weight','Drives along, flattens ground'], 'Digger':['digger','#f2a33a','sand','Click to scoop, again to dump'], 'Gravity':['gravity','#c6a8ff','gravity','Pulls to the pointer'],
      'Heat view':['thermo','#ff9a7a',null,'Shows temperature'], 'Look: sharp or pixel':['eye','#cfe8ff',null,'Sharp or pixel','Look'], 'Sound':['sound','#d9ee9d',null,'On or off'],
      'Pause':['pause','#eae9df',null,'Freezes time'], 'Rebuild the page':['rebuild','#9fe0d0',null,'Puts the page back','Rebuild'], 'Exit (Esc)':['exit','#ff8a7a',null,'Leaves the world','Exit'],
      'Toolbar':['controls','#d9ee9d',null,'Shows the full toolbar']
    };
    let closeLab,profiles,radial=null;
    // The Well (2026-12-25, with the user): the wheel is a hole punched through the page, drawn in 3D by well-wheel.mjs and the files
    // beside it. It needs a graphics card and loads once, after the page is up; without one, or if it can't load, the flat wheel
    // further down opens instead. One is kept for the life of the page, and wellOpts is pointed at each new world.
    const wellOpts={lost:()=>{well=null;}};let well=null,wellP=null;
    const loadWell=()=>wellP||(wellP=softwareGL()?Promise.resolve(null):import(new URL('well-wheel.mjs',here).href).then(async m=>{well=await m.makeWellWheel(wellOpts);well.css=m.WELL_CSS;const {makeSounds}=await import(new URL('well-sound.mjs',here).href);wellOpts.sound=makeSounds(()=>Sound.on&&Sound.ctx?{ctx:Sound.ctx,out:Sound.master}:null);return well;}).catch(e=>{console.warn('Havoc: the 3D wheel is not available here, using the flat one.',e?.message||e);return well=null;}));
    // Right-click ring (2026-12-21, user: "what if right click opened a radial ... so it's a clean screen", then
    // "disappear"): on a computer the playground hides its toolbar and every tool lives in a wheel that opens where you
    // aim. 2026-12-22 the wheel was redesigned with the user (A3 on the design canvas): groups on the inner ring, the open
    // group's tools wrapped round the outside, each tile running a tiny world of what the tool does, quiet until you
    // point at it. The wheel sets the size. Phones keep their bar, because pressing and holding already pours. The lab
    // keeps its bar as well.
    const RADIAL_CSS=`
    .rad-back{position:fixed;inset:0;pointer-events:auto;z-index:20}
    .rad{position:fixed;z-index:21;pointer-events:auto;font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif;color:#eae9df;transform:scale(.9);opacity:0;transition:transform .2s cubic-bezier(.2,.9,.3,1.15),opacity .14s ease-out;user-select:none;-webkit-user-select:none}
    .rad.in{transform:none;opacity:1}
    .rad svg,.rad canvas{position:absolute;inset:0;pointer-events:none}
    .rad .lift{transition:transform .16s cubic-bezier(.2,.9,.3,1.25)}
    .rad .tring.enter{animation:radIn .3s cubic-bezier(.22,.8,.3,1) both;transform-box:view-box;transform-origin:50% 50%}
    @keyframes radIn{from{opacity:0;transform:scale(.97) rotate(var(--spin,-5deg))}}
    .rad button{position:absolute;pointer-events:auto;transform:translate(-50%,-50%);border-radius:50%;border:0;background:transparent;color:transparent;font-size:1px;cursor:pointer;padding:0;overflow:hidden}
    .rad button:focus-visible{outline:2px solid #d9ee9d;outline-offset:2px}
    .rad-hint{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);padding:9px 15px;border-radius:12px;background:#0f1110e6;border:1px solid #ffffff1f;color:#eae9df;font:600 13px ui-sans-serif,system-ui,sans-serif;pointer-events:none;transition:opacity .6s;box-shadow:0 6px 18px #0007}
    .rad-hint kbd{font:inherit;color:#d9ee9d}
    .hud.gone{display:none}
    @media (prefers-reduced-motion: reduce){.rad,.rad .lift{transition:none}.rad .tring.enter{animation:none}}`;
    function setupRadial(tray){
      const st=document.createElement('style');st.textContent=RADIAL_CSS;root.append(st);
      const hideBar=!document.querySelector('#experiment')&&!PHONE;   // a phone keeps its bottom bar, with a button for the wheel   // the lab is an instrument panel: its bar stays
      if(hideBar){
        hud.classList.add('gone');
        const hint=document.createElement('div');hint.className='rad-hint';hint.setAttribute('data-havoc-ignore','');
        hint.innerHTML='<kbd>Right-click</kbd> for tools · <kbd>Esc</kbd> puts the page back';root.append(hint);
        setTimeout(()=>{hint.style.opacity='0';setTimeout(()=>hint.remove(),700);},4200);
      }
      const {I,makeSim,stepSim,paintSim}=RING, TAU=Math.PI*2;
      const NAMES=['Physical','Wreck','Materials','World','Forces','Controls'], GICON=['physical','destruction','materials','environment','forces','controls'];
      // a way back to the full bar, for Settings and the Engine lab
      const barBtn=document.createElement('button');barBtn.setAttribute('aria-label','Toolbar');barBtn.onclick=()=>hud.classList.remove('gone','tucked');
      // wind is a slider in the bar; in the ring a tap steps it: calm, a breeze, a gale, back the other way
      const windBtn=document.createElement('button');windBtn.setAttribute('aria-label','Wind');
      windBtn.onclick=()=>{const windIn=hud.querySelector('input.wind');if(!windIn)return;const v=+windIn.value,steps=[0,8,16,-8];let near=0;steps.forEach((s,i)=>{if(Math.abs(s-v)<Math.abs(steps[near]-v))near=i;});const k=(near+1)%steps.length;windIn.value=steps[k];windIn.dispatchEvent(new Event('input',{bubbles:true}));};
      const label=b=>(b.getAttribute('aria-label')||b.textContent||'').trim();
      const toolsOf=i=>i===5?[...hud.querySelectorAll('.actions button[data-id]')].filter(b=>['heat','look','sound','pause','reset','close'].includes(b.dataset.id)).concat(hideBar?[barBtn]:[])
        :i===3?[...tray.children].filter(b=>b.tagName==='BUTTON'&&+b.dataset.group===3).concat(hud.querySelector('input.wind')?[windBtn]:[])
        :[...tray.children].filter(b=>b.tagName==='BUTTON'&&+b.dataset.group===i);
      const groupOf=src=>src.dataset&&src.dataset.group!=null?+src.dataset.group:src.closest&&src.closest('.actions')?5:null;
      const meta=src=>{const n=label(src),m=RING_META[n]||RING_META[n.replace(/^Play$/,'Pause')]||['physical','#d9ee9d','motes',''];return {src,group:groupOf(src),name:m[4]||n.replace(/ \(Esc\)$/,''),full:n,icon:I[m[0]]||I.physical,color:m[1],kind:m[2],desc:m[3]};};
      const f=n=>n.toFixed(1);
      // closing, the wheel breaks back into the matter it was made of: bits fly off, fall, land on the page and fade
      function close(quiet){if(!radial)return;cancelAnimationFrame(radial.raf);if(!quiet&&arsenal&&radial.geo)arsenal.burst(radial.geo);radial.back.remove();radial.el.remove();radial=null;}
      function select(src){close();src.click();}
      function open(x,y){
        close(true);
        // the design is 688px across; smaller windows get a smaller wheel
        const K=Math.min(.82,(Math.min(innerWidth,innerHeight)-24)/688), SZ=Math.round(688*K), C=SZ/2;
        const R0=122*K,R1=214*K,T0=226*K,T1=334*K,OUT=344*K;
        x=Math.min(Math.max(x,C+6),innerWidth-C-6);y=Math.min(Math.max(y,C+6),innerHeight-C-6);
        const back=document.createElement('div');back.className='rad-back';
        const el=document.createElement('div');el.className='rad';el.setAttribute('role','menu');el.setAttribute('aria-label','Havoc tools');
        Object.assign(el.style,{left:(x-C)+'px',top:(y-C)+'px',width:SZ+'px',height:SZ+'px'});
        const under=document.createElementNS('http://www.w3.org/2000/svg','svg'), over=document.createElementNS('http://www.w3.org/2000/svg','svg');
        for(const s of [under,over]){s.setAttribute('width',SZ);s.setAttribute('height',SZ);s.setAttribute('viewBox',`0 0 ${SZ} ${SZ}`);s.setAttribute('aria-hidden','true');}
        const fxc=document.createElement('canvas'),dpr=Math.min(2,devicePixelRatio||1);fxc.width=SZ*dpr;fxc.height=SZ*dpr;fxc.style.width=fxc.style.height=SZ+'px';
        const ctx=fxc.getContext('2d');
        el.append(under,fxc,over);
        const pt=(r,a)=>[C+Math.cos(a)*r,C+Math.sin(a)*r];
        const wedge=(r0,r1,a0,a1)=>{const [x0,y0]=pt(r1,a0),[x1,y1]=pt(r1,a1),[x2,y2]=pt(r0,a1),[x3,y3]=pt(r0,a0),big=a1-a0>Math.PI?1:0;return `M${f(x0)} ${f(y0)}A${f(r1)} ${f(r1)} 0 ${big} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${f(r0)} ${f(r0)} 0 ${big} 0 ${f(x3)} ${f(y3)}Z`;};
        const arc=(r,a0,a1)=>{const [x0,y0]=pt(r,a0),[x1,y1]=pt(r,a1);return `M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${a1-a0>Math.PI?1:0} 1 ${f(x1)} ${f(y1)}`;};
        const span=TAU/6, ang=i=>-Math.PI/2+i*span;
        const on=()=>hud.querySelector('.tooltray .on');
        const st={hot:on()?+on().dataset.group:0,hover:null,tiles:[],enter:true};
        const sims={};
        function layout(){
          const list=toolsOf(st.hot).map(meta),m=list.length,mid=ang(st.hot);
          // each tool gets a comfortable slice and the group's tools fan out around it: sharing the whole ring, a group of
          // five had huge tiles whose little worlds ran under their neighbours' names, and seventeen were cramped
          const step=Math.min(TAU/m,TAU/7.5);
          const s0=mid-(m*step)/2;
          // elastic: the tile under the pointer swells and its neighbours squeeze aside, on springs (st.wt eases each frame)
          if(!st.wt||st.wt.length!==m)st.wt=new Array(m).fill(1);
          const sum=st.wt.reduce((a,b)=>a+b,0);let acc=s0;
          st.tiles=list.map((t,k)=>{const w=step*m*st.wt[k]/sum,a0=acc,a1=acc+w;acc=a1;const c=(a0+a1)/2,push=st.hover===k?9*K:0,[cx,cy]=pt((T0+T1)/2,c);
            return {...t,k,a0,a1,c,cx,cy,dx:Math.cos(c)*push,dy:Math.sin(c)*push,d:wedge(T0,T1,a0+3/T0,a1-3/T0)};});
        }
        const icon=(ic,col,sw,at,halo)=>`<g transform="${at}">${halo?`<path d="${ic.s}" fill="none" stroke="#0b0d0c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>`:''}${ic.f?`<path d="${ic.f}" fill="${col}" fill-opacity=".28"/>`:''}<path d="${ic.s}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
        const F=Math.max(PHONE?.78:1,K/.82), isc=1.25*F;   // text and icons: at least the designed size, bigger on big wheels
        function draw(){
          layout();
          const sel=on();
          let u=`<defs><radialGradient id="rg" cx="${C}" cy="${C}" r="${OUT}" gradientUnits="userSpaceOnUse"><stop offset=".3" stop-color="#202421"/><stop offset="1" stop-color="#151816"/></radialGradient><radialGradient id="rgOn" cx="${C}" cy="${C}" r="${OUT}" gradientUnits="userSpaceOnUse"><stop offset=".3" stop-color="#3a4a33"/><stop offset="1" stop-color="#2b3527"/></radialGradient><filter id="rsoft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="${10*K}" stdDeviation="${16*K}" flood-color="#000" flood-opacity=".7"/></filter></defs>`;
          u+=`<circle cx="${C}" cy="${C}" r="${f(OUT)}" fill="#0c0e0d" fill-opacity=".86" filter="url(#rsoft)"/><circle cx="${C}" cy="${C}" r="${f(OUT-3*K)}" fill="none" stroke="#ffffff10"/><circle cx="${C}" cy="${C}" r="${f(T0-6*K)}" fill="none" stroke="#d9ee9d1a"/>`;
          if(st.tiles.length){const t0=st.tiles[0],tl=st.tiles[st.tiles.length-1],gap=TAU-(tl.a1-t0.a0);if(gap>.05)u+=`<path d="${wedge(T0+18*K,T1-18*K,tl.a1+6/T0,tl.a1+gap-6/T0)}" fill="#0f1211" fill-opacity=".55"/>`;}
          for(const t of st.tiles){const s=sel===t.src,h=st.hover===t.k;u+=`<g class="lift" transform="translate(${f(t.dx)} ${f(t.dy)})"><path d="${t.d}" fill="${s?'#1f281d':h?'#202620':'#121513'}"/></g>`;}
          NAMES.forEach((n,i)=>{const mid=ang(i),o=i===st.hot,[cx,cy]=pt((R0+R1)/2,mid),p=o?5*K:0,ink=o?'#e4f6b5':'#d8dbd1';
            u+=`<g class="lift" transform="translate(${f(Math.cos(mid)*p)} ${f(Math.sin(mid)*p)})"><path d="${wedge(R0,R1,mid-span/2+4/R0,mid+span/2-4/R0)}" fill="url(#${o?'rgOn':'rg'})" stroke="${o?'#d9ee9d':'#ffffff14'}" stroke-width="${o?2:1}"/>`
              +icon(I[GICON[i]],ink,2,`translate(${f(cx-12*isc)} ${f(cy-24*isc)}) scale(${f(isc)})`)
              +`<text x="${f(cx)}" y="${f(cy+20*F)}" text-anchor="middle" font-size="${f(Math.min(15*F,(R0+R1)/2*span*.56/(n.length*.6)))}" font-weight="700" fill="${ink}">${n}</text></g>`;});   // sized to its wedge: "Destruction" ran over the edge
          u+=`<circle cx="${C}" cy="${C}" r="${f(112*K)}" fill="#141715" fill-opacity=".42" stroke="#ffffff1f" stroke-width="1.5"/>`;   // the hub is a window onto the spot you opened it over: the tool's preview plays there
          under.innerHTML=u;
          const show=st.hover!=null?st.tiles[st.hover]:st.tiles.find(t=>t.src===sel)||(sel&&meta(sel))||st.tiles[0];
          let o=`<defs><filter id="rglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs><g class="tring${st.enter?' enter':''}">`;
          // labels fit their tile: a crowded ring (Materials has 17) gets smaller type instead of words running into each other
          const arcW=st.tiles.length?(T0+T1)/2*(st.tiles[0].a1-st.tiles[0].a0)*.9:100, tisc=st.tiles.length>12?1.12*F:1.3*F;
          for(const t of st.tiles){const s=sel===t.src,h=st.hover===t.k,ink=s?'#e4f6b5':'#f6f6ef',fs=Math.max(11.5*F,Math.min(14*F,arcW/(t.name.length*.58)));
            o+=`<g class="lift" transform="translate(${f(t.dx)} ${f(t.dy)})">${s||h?`<path d="${t.d}" fill="none" stroke="${h?t.color:'#d9ee9d'}" stroke-width="${h?9:6}" stroke-opacity="${h?.55:.35}" filter="url(#rglow)"/>`:''}<path d="${t.d}" fill="none" stroke="${h?t.color:s?'#d9ee9d':'#ffffff14'}" stroke-width="${s||h?2:1}"/>`
              +`<path d="${arc(T1-7*K,t.a0+14/T1,t.a1-14/T1)}" fill="none" stroke="${t.color}" stroke-width="3" stroke-linecap="round" opacity="${s?1:h?.9:.45}"/>`
              +icon(t.icon,t.color,2,`translate(${f(t.cx-12*tisc)} ${f(t.cy-22*tisc)}) scale(${f(tisc)})`,true)
              +`<text x="${f(t.cx)}" y="${f(t.cy+18*F)}" text-anchor="middle" font-size="${f(fs)}" font-weight="700" fill="${ink}" stroke="#0b0d0c" stroke-width="4" stroke-opacity=".85" paint-order="stroke" stroke-linejoin="round">${t.name}</text></g>`;}
          o+='</g>';
          // the hub: what's in hand (or under the pointer), and the size as 16 ticks
          for(let k=0;k<16;k++){const a=-Math.PI/2+k/16*TAU+.12,[x0,y0]=pt(100*K,a),[x1,y1]=pt(106*K,a);o+=`<path d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}" stroke="${k<S_brush()?'#d9ee9d':'#ffffff1f'}" stroke-width="4" stroke-linecap="round"/>`;}
          if(show){const ic=show.icon||I.physical,cy=C-50*F;
            o+=`<circle cx="${C}" cy="${f(cy)}" r="${f(19*F)}" fill="#0d0f0ecc" stroke="${show.color}" stroke-opacity=".4"/>`+icon(ic,show.color,2,`translate(${f(C-12*F)} ${f(cy-12*F)}) scale(${f(F)})`)
              +`<g stroke="#0b0d0c" stroke-opacity=".9" stroke-width="5" paint-order="stroke" stroke-linejoin="round"><text x="${C}" y="${f(C-14*F)}" text-anchor="middle" font-size="${f(10*F)}" font-weight="700" letter-spacing=".14em" fill="#a3a79d">${NAMES[show.group??st.hot].toUpperCase()}</text>`
              +`<text x="${C}" y="${f(C+9*F)}" text-anchor="middle" font-size="${f(22*F)}" font-weight="800" fill="#f3f2ea">${show.name}</text>`
              +`<text x="${C}" y="${f(C+28*F)}" text-anchor="middle" font-size="${f(12.5*F)}" font-weight="600" fill="#d0d3c9">${show.desc||''}</text>`
              +`<text x="${C}" y="${f(C+50*F)}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${f(10.5*F)}" font-weight="700" letter-spacing=".08em" fill="#d9ee9d">SIZE ${S_brush()} · SCROLL</text></g>`;}
          over.innerHTML=o; st.enter=false;
          // focusable buttons over every wedge, for keyboards, screen readers and tests
          if(st.btnHot===st.hot)return; st.btnHot=st.hot;   // buttons only change with the group, so hovering never swaps them under the pointer
          for(const b of el.querySelectorAll('button'))b.remove();
          NAMES.forEach((n,i)=>{const [bx,by]=pt((R0+R1)/2,ang(i)),b=document.createElement('button');b.className='g';b.textContent=n;b.setAttribute('aria-haspopup','menu');
            Object.assign(b.style,{left:bx+'px',top:by+'px',width:70*K+'px',height:70*K+'px'});b.onfocus=()=>show_(i);b.onpointerenter=()=>aim(i);b.onclick=e=>{e.stopPropagation();show_(i);};el.append(b);});
          for(const t of st.tiles){const b=document.createElement('button');b.className='t';b.setAttribute('role','menuitem');b.setAttribute('aria-label',t.full);b.title=t.desc?t.full+': '+t.desc:t.full;
            Object.assign(b.style,{left:t.cx+'px',top:t.cy+'px',width:76*K+'px',height:76*K+'px'});
            b.onpointerenter=()=>hover(t.k);b.onfocus=()=>hover(t.k);b.onclick=e=>{e.stopPropagation();select(t.src);};
            b.onpointerup=e=>{if(e.button===2){e.stopPropagation();select(t.src);}};el.append(b);}
        }
        const S_brush=()=>S.brush;
        function show_(i){clearTimeout(st.intent);st.want=null;if(st.hot===i)return;
          // the new ring swings in from the side the group is on, and the little worlds fade up with it
          const turn=((i-st.hot+9)%6)-3;el.style.setProperty('--spin',(turn<0?8:-8)+'deg');
          st.hot=i;st.hover=null;st.enter=true;st.switched=performance.now();draw();}
        // passing over a group on the way out to a tool shouldn't swap the ring: only a pause on it does
        function aim(i){if(st.hot===i||st.want===i){if(st.hot===i){clearTimeout(st.intent);st.want=null;}return;}clearTimeout(st.intent);st.want=i;st.intent=setTimeout(()=>{if(radial&&radial.el===el&&st.want===i)show_(i);},170);}
        function hover(k){if(st.hover===k)return;st.hover=k;draw();}
        const wantW=k=>st.hover==null?1:k===st.hover?1.7:Math.abs(k-st.hover)===1?.92:1;
        function springs(){if(!st.wt)return false;let moving=false;st.wv=st.wv||new Array(st.wt.length).fill(0);if(st.wv.length!==st.wt.length)st.wv=new Array(st.wt.length).fill(0);
          for(let k=0;k<st.wt.length;k++){const f=(wantW(k)-st.wt[k])*.22;st.wv[k]=st.wv[k]*.62+f;st.wt[k]+=st.wv[k];if(Math.abs(st.wv[k])>.002||Math.abs(wantW(k)-st.wt[k])>.004)moving=true;}
          return moving;}
        // pointing anywhere inside a wedge counts, not just at its button
        el.addEventListener('pointermove',e=>{
          const r=el.getBoundingClientRect(),dx=e.clientX-r.left-C,dy=e.clientY-r.top-C,d=Math.hypot(dx,dy);
          let a=Math.atan2(dy,dx);
          if(d>=R0&&d<=R1){let g=Math.round((a+Math.PI/2)/span);g=((g%6)+6)%6;aim(g);}
          else if(d>=T0&&d<=T1+10*K){clearTimeout(st.intent);st.want=null;const t=st.tiles.find(t=>{let x=a;while(x<t.a0)x+=TAU;while(x>t.a0+TAU)x-=TAU;return x<=t.a1;});hover(t?t.k:null);}
          else if(st.hover!=null)hover(null);
        });
        el.addEventListener('click',e=>{if(e.target.tagName!=='BUTTON'&&st.hover!=null)select(st.tiles[st.hover].src);});
        back.addEventListener('pointerdown',e=>{if(e.button!==2)close();});
        back.addEventListener('contextmenu',e=>{e.preventDefault();open(e.clientX,e.clientY);});
        el.addEventListener('contextmenu',e=>e.preventDefault());
        const wheel=e=>{e.preventDefault();S.brush=Math.min(16,Math.max(1,S.brush+(e.deltaY<0?1:-1)));const big=hud.querySelector('.size input');if(big)big.value=S.brush;draw();};
        back.addEventListener('wheel',wheel,{passive:false});el.addEventListener('wheel',wheel,{passive:false});
        root.append(back,el);
        // the page behind reacts to what you point at: the tool's little world, blown up and faint, spilling out round the
        // wheel (snow drifting past, embers rising, water lapping); and the wheel opens with a ring of light and sparks
        const aura=document.createElement('canvas'),AS=.5;aura.width=Math.ceil(innerWidth*AS);aura.height=Math.ceil(innerHeight*AS);
        Object.assign(aura.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',imageRendering:'pixelated'});back.append(aura);
        const actx=aura.getContext('2d'),wx=x,wy=y;let auraA=0,auraKey=null;
        st.opened=performance.now();const burst=[];{const cols=['#d9ee9d','#ff9f43','#6ec3ff','#c58bff','#ff6b5e','#ffe27a'];for(let k=0;k<54;k++){const an=Math.random()*TAU,sp=(2.5+Math.random()*5)*K;burst.push({an,r:R0*.9,sp,col:cols[k%cols.length],s:(1.5+Math.random()*2.5)*K});}}
        // opening, matter tears in from round the pointer and packs itself into the ring before the wheel resolves
        const PAL=['#2a302c','#343b36','#1d221f','#d9ee9d','#9fb87a','#ff9f43','#6ec3ff','#c58bff','#ff6b5e'];
        const gather=[];for(let n=0;n<340;n++){const a=Math.random()*TAU,r=R0*.6+Math.random()*(OUT-R0*.6),fa=a+(Math.random()-.5)*1.6,fr=OUT*(.9+Math.random()*.5);gather.push({tx:C+Math.cos(a)*r,ty:C+Math.sin(a)*r,sx:C+Math.cos(fa)*fr*(.3+Math.random()*.7),sy:C+Math.sin(fa)*fr*(.3+Math.random()*.7),d:Math.random()*.35,col:n%9<3?PAL[n%3]:PAL[n%9],s:(1+Math.random()*2.2)*K});}
        const still0=matchMedia('(prefers-reduced-motion: reduce)').matches;if(!still0){under.style.opacity='0';over.style.opacity='0';}
        radial={el,back,close,raf:0,geo:{x:x-C,y:y-C,C,R0,OUT,PAL}};
        draw();
        requestAnimationFrame(()=>el.classList.add('in'));
        // the tiny worlds: faint at rest, full under the pointer, a bigger one in the hub
        const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
        const soften=(s,W,H,inner=.35)=>{if(!s.fx){s.fx=document.createElement('canvas');s.fx.width=W;s.fx.height=H;}const g=s.fx.getContext('2d');
          g.globalCompositeOperation='copy';g.imageSmoothingEnabled=false;g.drawImage(s.can,0,0,W,H);g.globalCompositeOperation='destination-in';
          const m=g.createRadialGradient(W/2,H/2,Math.min(W,H)*inner*.5,W/2,H/2,Math.max(W,H)*.5);m.addColorStop(0,'#000');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over';};
        const glow=(s,W,H)=>{const w=Math.max(4,Math.round(W/8)),h=Math.max(4,Math.round(H/8));if(!s.gl||s.gl.width!==w||s.gl.height!==h){s.gl=document.createElement('canvas');s.gl.width=w;s.gl.height=h;}const g=s.gl.getContext('2d');g.globalCompositeOperation='copy';g.imageSmoothingEnabled=true;g.drawImage(s.fx,0,0,w,h);return s.gl;};
        const world=(key,kind,w,h,color)=>{const s=sims[key]||(sims[key]=makeSim(kind,w,h,color));if(!s.img){s.img=ctx.createImageData(w,h);s.can=document.createElement('canvas');s.can.width=w;s.can.height=h;}return s;};
        const frame=(steps=1)=>{
          if(!radial||radial.el!==el)return;
          if(springs())draw();
          ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,SZ,SZ);ctx.imageSmoothingEnabled=false;
          const sel=on(), cell=2*K/.82;
          for(const t of st.tiles){if(!t.kind)continue;
            // the world is as wide as the tile's arc, so a big tile (few tools) is filled, not just its middle
            const arcLen=(t.a1-t.a0)*(T0+T1)/2, w=Math.max(56,Math.min(150,Math.round(arcLen*.8/(cell*1.25)))), h=52, s=world(st.hot+':'+t.k+':'+w,t.kind,w,h,t.color);
            for(let n=0;n<steps;n++)stepSim(s);paintSim(s,s.img);s.can.getContext('2d').putImageData(s.img,0,0);
            const W=w*cell*1.25,H=h*cell*1.25;soften(s,Math.round(W),Math.round(H),.55);
            const al=(st.hover===t.k?1:sel===t.src?.62:.4)*Math.min(1,(performance.now()-(st.switched||0))/300);
            ctx.save();ctx.translate(t.dx,t.dy);ctx.clip(new Path2D(t.d));
            // big tiles: turn the world with the tile, so its floor sits on the outer rim all the way round
            if(arcLen>220){ctx.translate(t.cx,t.cy);ctx.rotate(t.c+Math.PI/2);ctx.translate(-t.cx,-t.cy);}
            ctx.globalCompositeOperation='lighter';ctx.globalAlpha=al*.55;ctx.imageSmoothingEnabled=true;ctx.drawImage(glow(s,W,H),t.cx-W*.55,t.cy-H*.55,W*1.1,H*1.1);ctx.imageSmoothingEnabled=false;
            ctx.globalCompositeOperation='source-over';ctx.globalAlpha=al;ctx.drawImage(s.fx,t.cx-W/2,t.cy-H/2);ctx.restore();}
          const show=st.hover!=null?st.tiles[st.hover]:st.tiles.find(t=>t.src===sel)||(sel&&meta(sel));
          if(show&&show.kind){const hs=world('hub:'+show.full,show.kind,96,96,show.color);for(let n=0;n<steps;n++)stepSim(hs);paintSim(hs,hs.img);hs.can.getContext('2d').putImageData(hs.img,0,0);
            const D=Math.round(222*K);soften(hs,D,D,.62);
            ctx.save();ctx.beginPath();ctx.arc(C,C,110*K,0,TAU);ctx.clip();
            ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.35;ctx.imageSmoothingEnabled=true;ctx.drawImage(glow(hs,D,D),C-D*.56,C-D*.56,D*1.12,D*1.12);ctx.imageSmoothingEnabled=false;
            ctx.globalCompositeOperation='source-over';ctx.globalAlpha=st.hover!=null?.85:.5;ctx.drawImage(hs.fx,C-D/2,C-D/2);ctx.restore();}
          // opening: a ring of light runs out past the rim and sparks fly off it
          const age=performance.now()-st.opened;
          if(age<720&&!still){const k0=Math.min(1,age/560);
            for(const p of gather){const k=Math.max(0,Math.min(1,(k0-p.d)/(1-p.d))),e=1-Math.pow(1-k,3);const px=p.sx+(p.tx-p.sx)*e,py=p.sy+(p.ty-p.sy)*e;ctx.globalAlpha=Math.min(1,k*3)*(age<560?1:1-(age-560)/160);ctx.fillStyle=p.col;ctx.fillRect(px-p.s/2,py-p.s/2,p.s,p.s);}
            ctx.globalAlpha=1;const op=Math.max(0,Math.min(1,(age-300)/300)).toFixed(3);under.style.opacity=op;over.style.opacity=op;}
          else if(under.style.opacity!==''){under.style.opacity='';over.style.opacity='';}
          if(age<650&&!still){const k=age/650,e=1-(1-k)*(1-k);ctx.save();ctx.globalCompositeOperation='lighter';
            ctx.strokeStyle=`rgba(217,238,157,${.55*(1-k)})`;ctx.lineWidth=(10-8*k)*K;ctx.beginPath();ctx.arc(C,C,R0+(OUT-R0+20*K)*e,0,TAU);ctx.stroke();
            for(const b of burst){b.r+=b.sp*(1-k);b.an+=.004;const [bx,by]=pt(b.r,b.an);if(b.r>OUT)continue;ctx.globalAlpha=1-k;ctx.fillStyle=b.col;ctx.beginPath();ctx.arc(bx,by,b.s,0,TAU);ctx.fill();}
            ctx.restore();}
          {const t=st.hover!=null?st.tiles[st.hover]:null;const want=t&&t.kind?1:0;auraA+=(want-auraA)*.12;
            actx.setTransform(1,0,0,1,0,0);actx.clearRect(0,0,aura.width,aura.height);
            if(t&&t.kind)auraKey=t;
            if(auraA>.02&&auraKey){const a=world('aura:'+auraKey.full,auraKey.kind,110,70,auraKey.color);for(let n=0;n<steps;n++)stepSim(a);paintSim(a,a.img);a.can.getContext('2d').putImageData(a.img,0,0);
              const D=OUT*3.4*AS,Wd=D,Hd=D*70/110;soften(a,Math.round(Wd),Math.round(Hd),.25);
              actx.globalCompositeOperation='lighter';actx.imageSmoothingEnabled=true;actx.globalAlpha=auraA;actx.drawImage(glow(a,Wd,Hd),wx*AS-Wd*.53,wy*AS-Hd*.53,Wd*1.06,Hd*1.06);actx.imageSmoothingEnabled=false;actx.globalAlpha=auraA*.9;actx.drawImage(a.fx,wx*AS-Wd/2,wy*AS-Hd/2);actx.globalCompositeOperation='source-over';
              actx.globalCompositeOperation='destination-out';actx.globalAlpha=1;actx.beginPath();actx.arc(wx*AS,wy*AS,(OUT-4*K)*AS,0,TAU);actx.fill();actx.globalCompositeOperation='source-over';}}
          if(!still)radial.raf=requestAnimationFrame(()=>frame());
        };
        frame(still?90:1);
      }
      Object.assign(wellOpts,{
        host:root,groups:NAMES.map((name,i)=>({name,icon:I[GICON[i]]})),tools:i=>toolsOf(i).map(meta),current:()=>{const b=hud.querySelector('.tooltray .on');return b?meta(b):null;},
        size:{get:()=>S.brush,set:n=>{S.brush=n;const big=hud.querySelector('.size input');if(big)big.value=n;}},pick:t=>t.src.click(),closed:()=>{radial=null;},
        pageColor:()=>textureBackdrop,page:pageAt,spill:b=>arsenal?.spill(b),rubble:(x,y,r0,r1,hit,tones)=>arsenal?.rubble(x,y,r0,tones,hit?.color),
        shake:(x,y)=>{for(const c of [cv,textureCanvas,airCv])if(c)c.style.transform=x||y?`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`:'';}});
      const wellCss=()=>{if(well&&!root.querySelector('style[data-well]'))root.append(Object.assign(document.createElement('style'),{textContent:well.css}));const s=root.lastElementChild;if(s?.tagName==='STYLE')s.dataset.well='';};
      setTimeout(loadWell,350);
      async function openWheel(x,y){
        // asked for before it has loaded: give it a moment rather than show a different wheel once
        if(!well&&!softwareGL())await Promise.race([loadWell(),new Promise(r=>setTimeout(r,1500))]);
        if(!api.active||!root)return;
        if(!well)return open(x,y);
        wellCss();radial=null;well.open(x,y);radial={close:()=>well?.close()};
      }
      cv.addEventListener('contextmenu',e=>{e.preventDefault();openWheel(e.clientX,e.clientY);});
      api.openRadial=(x=innerWidth/2,y=innerHeight/2)=>openWheel(x,y);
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
      const maps={shoot:0,weight:0,ball:3,roller:3,dig:3,grab:0,drop:0,dent:0,fracture:1,blast:1,cut:1,heat:1,pull:4,sink:4};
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
        if(id?.startsWith('t') && /^t\d+$/.test(id))group=['t32','t33','t34'].includes(id)?3:2;   // earth goes with the weather, in World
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
      S.worldTool=['shoot',1];S.worldName='shoot';S.worldLabel='Shoot';   // the phone's bar names what's in hand
      selectGroup(0);
      setupRadial(tools);   // on a phone it opens from the Tool wheel button on the bar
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
        + (cfg.materialAware?'<div class="modes" style="flex-wrap:wrap">'+(cfg.rigid?'<button data-world="shoot">Shoot</button><button data-world="weight">Weight</button><button data-world="grab">Grab</button><button data-world="dent">Dent</button><button data-world="fracture">Fracture</button><button data-world="sink">Black hole</button><button data-world="ball">Wrecking ball</button><button data-world="roller">Roller</button><button data-world="dig">Digger</button>':'')+'<button data-world="blast">Blast</button><button data-world="pull">Gravity</button><button data-world="heat">Laser heat</button><button data-world="cut">Cut</button><button data-world="drop">Release</button></div>':'')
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
        if(b.dataset.world){S.worldName=b.dataset.world;S.worldLabel=b.textContent.trim()||S.worldLabel;if(PHONE)hud.classList.remove('open');S.worldTool=({dent:['dent',1],fracture:['fracture',1],grab:['grab',1],shoot:['shoot',1],weight:['weight',1],ball:['ball',1],roller:['roller',1],dig:['dig',1],sink:['sink',1],blast:['blast',1],pull:['force',-6],heat:['heat',1000],cut:['cut',1],drop:['drop',1]})[b.dataset.world];syncHud();return;}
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
          + (held ? '' : '<span class="gap"></span>') + (api.openRadial ? btn('wheel', 'Tool wheel', '#d9ee9d', '', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>') : '') + btn('more', 'All tools', '#fff', '', ICONS.more) + btn('pause', 'Pause', '#fff', '', ICONS.pause) + btn('close', 'Exit', '#fff', '', ICONS.close);
      }
      cv?.classList.toggle('aim',S.worldTool?.[0]==='shoot');cv?.classList.toggle('gun',S.worldTool?.[0]==='shoot'&&cfg.materialAware&&!AMBIENT);
      hud.querySelectorAll('[data-world]').forEach(b=>{const k=({dent:'dent',fracture:'fracture',grab:'grab',shoot:'shoot',weight:'weight',ball:'ball',roller:'roller',dig:'dig',sink:'sink',blast:'blast',pull:'force',heat:'heat',cut:'cut',drop:'drop'})[b.dataset.world];const on=S.worldTool?.[0]===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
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
      if (e.key === 'Escape' || (e.key.toLowerCase() === 'h' && e.shiftKey)) {
        e.preventDefault();
        if (!e.repeat) stop();
        return;
      }
      const t = TOOLS.find(t => t.key && t.key === e.key);
      if (t) { S.worldTool=null; S.tool = t.id; e.preventDefault(); syncHud(); return; }
      const k = e.key.toLowerCase(), map = { i: 'ignite', s: 'snowfall', p: 'look', t: 'storm', v: 'heat' };
      if (map[k]) { act(map[k]); return; }
      if (e.key === ' ') { e.preventDefault(); act('pause'); }
      else if (e.key === '[') S.brush = Math.max(1, S.brush - 1);
      else if (e.key === ']') S.brush = Math.min(16, S.brush + 1);
    }
    // Keep the worker, its grid and its rigid bodies in the capture's coordinate
    // system. Only the projection changes when the browser or lab stage moves.
    let surface, backing, labStage, stageObserver, capture, anchors;
    const view = { x:0, y:0, sx:1, sy:1 };
    const gridX = x => (x - view.x) / (CELL * view.sx);
    const gridY = y => (y - view.y) / (CELL * view.sy);
    const screenX = x => view.x + x * CELL * view.sx;
    const screenY = y => view.y + y * CELL * view.sy;
    const cell = (x,y) => [Math.floor(gridX(x)), Math.floor(gridY(y))];
    const toGrid = e => cell(e.clientX, e.clientY);
    // Keep Living World emitters on their captured cards as the page reflows.
    function sceneRect(el) {
      if (!anchors) return el.getBoundingClientRect();
      if (!anchors.has(el)) anchors.set(el,el.getBoundingClientRect());
      const r=anchors.get(el), {x,y,sx,sy}=view;
      return {left:x+r.left*sx, right:x+r.right*sx, top:y+r.top*sy,
        bottom:y+r.bottom*sy, width:r.width*sx, height:r.height*sy, sx, sy};
    }
    function paintBacking() {
      // Normally the real DOM supplies the pristine pixels. Once it reflows,
      // use the captured textures behind the live damage and debris instead.
      const g = backing.getContext('2d');
      g.setTransform(DPR,0,0,DPR,0,0);
      g.drawImage(pageBack,0,0,W*CELL,H*CELL);
      for (const t of textureAtlas) {
        if (detachedIds.has(t.id)) continue;
        g.drawImage(t.canvas,t.x*CELL,t.y*CELL,t.canvas.width/DPR,t.canvas.height/DPR);
      }
    }
    function fitScene() {
      if (!ready || !capture || !surface) return;
      const r = labStage?.getBoundingClientRect();
      if (!innerWidth || !innerHeight || (r && (!r.width || !r.height))) return;
      const sx = r ? r.width/capture.width : Math.min(innerWidth/capture.width,innerHeight/capture.height);
      const sy = r ? r.height/capture.height : sx;
      const x = r ? r.left-capture.left*sx : (innerWidth-capture.width*sx)/2;
      const y = r ? r.top-capture.top*sy : (innerHeight-capture.height*sy)/2;
      Object.assign(view,{x,y,sx,sy});
      surface.style.transform = 'translate('+x+'px,'+y+'px) scale('+sx+','+sy+')';
      const moved = x!==0 || y!==0 || sx!==1 || sy!==1;
      if (moved && !backing && pageBack && textureAtlas) {
        backing = document.createElement('canvas');
        backing.width = cv.width; backing.height = cv.height;
        backing.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        paintBacking();
        surface.prepend(backing);
      }
      if (backing) backing.hidden = !moved;
      if (!labStage) {
        // Keep the original aspect ratio even when a phone rotates.
        host.style.setProperty('background',moved && backing ? 'rgb('+textureBackdrop.join(',')+')' : 'none','important');
        host.style.setProperty('pointer-events',moved ? 'auto' : 'none','important');
      }
    }
    function mountScene() {
      anchors = new WeakMap();
      capture = labStage?.getBoundingClientRect() || {left:0,top:0,width:innerWidth,height:innerHeight};
      surface = document.createElement('div');
      surface.style.cssText='position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none';
      surface.style.width=W*CELL+'px';
      surface.style.height=H*CELL+'px';
      root.insertBefore(surface,airCv);
      surface.append(cv);
      if (textureCanvas) surface.insertBefore(textureCanvas,cfg.rigid ? null : cv);
      if (labStage) {
        const r = capture;
        surface.style.clipPath='inset('+[r.top,W*CELL-r.right,H*CELL-r.bottom,r.left].map(n=>Math.max(0,n)+'px').join(' ')+')';
        stageObserver=new ResizeObserver(fitScene);
        stageObserver.observe(labStage);
        addEventListener('scroll',fitScene,true);
      }
      fitScene();
    }

    /* ---------------- start / stop ---------------- */
    let locked = [], resizeT = 0;
    const onResize = () => {
      if (!AMBIENT) {
        radial?.close();
        sizeAir();
        fitScene();
        if(S.paused)arsenal?.still();
        return;
      }
      clearTimeout(resizeT);
      resizeT = setTimeout(async () => {
        if (!api.active) return;
        CELL = cfg.cell || CELL; sizeAir();
        const my = run, L = await rasterize(my);
        if (!L || !api.active || my!==run) return;
        sendInit(L, lay);
        dispatchEvent(new CustomEvent('elements:ready',{detail:{world:api}}));
      },350);
    };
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
      labStage = cfg.materialAware && !AMBIENT && document.querySelector('#experiment') ? document.querySelector('#stage') : null;
      if (AMBIENT) { cv.style.pointerEvents = 'none'; cv.style.cursor = 'default'; }
      const busyEl = document.createElement('div'); busyEl.className = 'busy'; busyEl.textContent = AMBIENT ? '' : 'MATERIALISING';
      arsenal=makeArsenal();root.append(cv, airCv, arsenal.el, busyEl);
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
      if (!AMBIENT) mountScene();
      addEventListener('pointermove', onMouse, { passive: true });
      addEventListener('resize', onResize);
      if (!AMBIENT) {
        cv.addEventListener('pointerdown', e => { if (e.button === 2) return; down = true; holdN = 1; try { cv.setPointerCapture(e.pointerId); } catch (_) {} [px, py] = toGrid(e); if(S.worldTool){const [kind,power]=S.worldTool;if(kind==='cut'&&cfg.rigid){q(['slice',px,py,px,py]);return;}if(kind==='dig'){digToggle(px,py,e);return;}if(kind==='shoot'&&arsenal&&cfg.materialAware&&!AMBIENT){arsenal.trigger(e.clientX,e.clientY,e.pointerType==='touch');return;}if(kind==='shoot'){const r=document.createElement('div');r.className='reticle';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';root.append(r);setTimeout(()=>r.remove(),500);}api.worldEffect(kind,e.clientX,e.clientY,Math.max(18,S.brush*CELL*3),power);return;} if (S.tool === FIREWORK) q(['launch', px, py]); else if (S.tool === LIGHTNING) q(['strike', px, py]); else q(['paint', px, py, px, py, S.tool, S.brush]); });
        // a quick swipe with no button held ploughs settled snow aside
        let lastPlough=null;
        cv.addEventListener('pointermove', e => { arsenal?.move(e.clientX,e.clientY); if(!down&&cfg.materialAware&&!AMBIENT){const [gx,gy]=toGrid(e);if(lastPlough&&!S.paused){const ddx=gx-lastPlough[0],ddy=gy-lastPlough[1];if(Math.hypot(ddx,ddy)>=3)q(['plough',gx,gy,ddx,ddy]);}lastPlough=[gx,gy];}
          if (down && S.worldTool?.[0]==='grab') q(['worldEffect','drag',...toGrid(e),1,1]);
          if (down && S.worldTool?.[0]==='cut') { const [x, y] = toGrid(e); if (Math.abs(x - px) + Math.abs(y - py) >= 1) { q(['slice', px, py, x, y]); px = x; py = y; } return; }
          if (!down || S.worldTool) return; const [x, y] = toGrid(e); if (S.tool !== FIREWORK && S.tool !== LIGHTNING) q(['paint', px, py, x, y, S.tool, S.brush]); px = x; py = y; });
        const up = () => { arsenal?.release(); if(cfg.rigid)q(['worldEffect','letGo',0,0,1,1]); down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        cv.addEventListener('contextmenu', e => e.preventDefault());
        // hold the page still underneath while it's matter
        locked = [document.documentElement, document.body].map(el => [el, el.style.overflow]);
        locked.forEach(([el]) => { el.style.overflow = 'hidden'; });
        buildHud();
      }
      lastT = performance.now(); raf = requestAnimationFrame(loop);
      dispatchEvent(new CustomEvent('elements:ready', { detail: { world: api } }));
    }
    function stop(rebuilding = false) {
      if (!api.active) return;
      clearTimeout(resizeT);
      stageObserver?.disconnect();
      removeEventListener('scroll',fitScene,true);
      surface=backing=labStage=stageObserver=capture=anchors=pageBack=null;
      Object.assign(view,{x:0,y:0,sx:1,sy:1});
      arsenal?.release();
      inputQ = []; busy = pending = sleeping = false;
      lastFrame = bufs = redraw = null; lastSent = simDebt = 0;
      S.paused = needsFrame = false; stepsRequested = 0;
      closeLab?.();
      well?.close(true); radial = null; api.openRadial = null;
      gun3?.stow();
      api.active = false; run++; cancelAnimationFrame(raf); down = false; ready = false;
      if (!AMBIENT) document.documentElement.classList.remove('havoc-open');
      if (unTilt) { const u = unTilt; unTilt = null; u(); }
      removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); removeEventListener('pointermove', onMouse);
      locked.forEach(([el, v]) => { el.style.overflow = v; if (!el.getAttribute('style')) el.removeAttribute('style'); }); locked = [];
      Sound.disable(); S.sound = false;
      watchLedges(false);
      restoreSources(); showBucket(false); digFull=false;
      textureAtlas=textureMask=textureCanvas=textureOwners=null;
      host && host.remove(); host = null; hud = null; cv = null; comp = null; flakes = []; cinematic.length=0;lensCanvas=null;
      if (port) { port.kill(); port = null; }   // a fresh engine next time
      // unanswered questions would hang, or be answered by the next world
      for (const w of [...statsWaiters.splice(0), ...countWaiters.values()]) w(null);
      countWaiters.clear();
      // The engine owns the exit path. Hosts should not guess from keys,
      // since Escape can also mean closing the wheel or a settings panel.
      if (!AMBIENT && !rebuilding) {
        api.settingsPanel = null;
        dispatchEvent(new CustomEvent('elements:stopped', { detail: { world: api } }));
      }
    }
    api.start = start; api.stop = () => stop();
    api.stats_ = () => new Promise(res => { if (!port) return res(null); statsWaiters.push(res); port.post({ t: 'stats' }); });

    /* ---------------- what the rest of Cadence can ask of a world (ambient) ---------------- */
    Object.assign(api, {
      M,
      sceneRect,
      // drop matter at a screen point (life range for fire-like things)
      sparks(x, y, n = 6, width = 20) { if (!ready) return; const [cx, cy] = cell(x, y); q(['sparks', cx, cy, n | 0, Math.max(1, width / CELL)]); },
      spawn(x, y, m, r = 2, chance = 0.6, lo = 10, hi = 30) { if (!ready) return; const [cx, cy] = cell(x, y); q(['spawn', cx, cy, m, r, chance, lo | 0, Math.max(lo + 1, hi | 0)]); },
      // Cadence: tilt to pour, -1 (left) … 1 (right); 0 is level
      tilt(v) { if (port) port.post({ t: 'opt', key: 'tilt', value: v }); },
      heatAt(x, y, t, rad = 1) { if (!ready) return; const [cx, cy] = cell(x, y); q(['heat', cx, cy, t, rad]); },
      // melt snow and ice around a point (px): r up/down, rx sideways (defaults to r)
      melt(x, y, r = 40, rx = r) { if (!ready) return; const [cx, cy] = cell(x, y); q(['melt', cx, cy, Math.max(1, Math.round(r / CELL)), Math.max(1, Math.round(rx / CELL))]); },
      // { snow, everywhere, wind, rain, storm, lights: 'twinkle'|'chase'|'steady'|null, palette }
      set(o) {
        if ('paused' in o) setOpt('paused', !!o.paused);
        if (('renderStyle' in o && o.renderStyle !== S.renderStyle) || ('glow' in o && o.glow !== S.glow)) invalidate();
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
      // Havoc's words as page pixels (Cadence, 2026-11-19): rgba and bgIdx are one value per cell for the cellsW × cellsH
      // area at page left/top; bgCols is [r, g, b, …] for the bgIdx values. unstamp(rect) lets go of a thrown word
      // (no rect: everything Havoc stamped)
      stamp(left, top, cellsW, cellsH, rgba, bgIdx, bgCols) { if (!ready) return; const [x0, y0] = cell(left, top); q(['stamp', x0, y0, cellsW, cellsH, rgba, bgIdx, bgCols]); },
      unstamp(rc) { if (!ready) return; if (!rc) return q(['unstamp', -1]); q(['unstamp', ...cell(rc.left,rc.top), Math.ceil(gridX(rc.right)), Math.ceil(gridY(rc.bottom))]); },
      // what's at these page points: a Uint8Array of materials, one per point (Cadence, 2026-11-19, for Havoc's words)
      probe(xy) { return new Promise(res => { if (!port || !ready) return res(null); const id = ++countId, pts = new Int32Array(xy.length); for (let k = 0; k < xy.length; k++) pts[k] = Math.floor(k%2 ? gridY(xy[k]) : gridX(xy[k])); countWaiters.set(id, res); port.post({ t: 'probe', id, pts }, [pts.buffer]); }); },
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
      singleStep() { setOpt('paused',true); stepsRequested++; wake(); },
      dropAt(x,y,vx=0,vy=0,spin=0) { const [cx,cy]=cell(x,y); q(['dropAt',cx,cy,vx,vy,spin]); },
      clearAt(x, y, r) { const [cx, cy] = cell(x, y); q(['clearAt', cx, cy, Math.ceil(r / CELL)]); },
      // how many cells of a material are inside a screen rect (async: the engine has the grid)
      // Cadence: how many fish are swimming (the deep-pool ecosystems)
      // Cadence: something landed in the water at (x, y): fish nearby jump
      splash(x, y) { if (!ready) return; const [cx, cy] = cell(x, y); q(['splash', cx, cy]); },
      // Cadence: what's living in the pools, { fish, frogs, pads, jumping }
      life() { return new Promise(res => { if (!port) return res(null); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'life', id }); }); },
      fish() { return new Promise(res => { if (!port) return res(0); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'fish', id }); }); },
      count(rc, m) { return new Promise(res => { if (!port) return res(0); const id = ++countId; countWaiters.set(id, res); port.post({ t: 'count', id, m, rect: [...cell(rc.left,rc.top), Math.ceil(gridX(rc.right)), Math.ceil(gridY(rc.bottom))] }); }); },
      // counts of every material (async): { [material]: cells }
      counts() { return api.stats_().then(s => (s && s.counts) || {}); },
    });
    // Object.assign evaluates getters once, leaving callers with stale options.
    Object.defineProperties(api, {
      options: { enumerable:true, get: () => ({ ...S }) },
      CELL: { enumerable:true, get: () => CELL },
      cellSize: { enumerable:true, get: () => CELL }
    });
    // Cadence: the tools, for the phone controller (havoc.js)
    api.toolList = () => [...TOOLS.filter(t => t.key).map(t => ({ key: t.key, name: t.name, id: String(t.id), color: t.color })),
      { key: 'i', name: 'Ignite', id: 'ignite', color: '#ff7a1f' }, { key: 's', name: 'Snowfall', id: 'snowfall', color: '#dfe8f7' }, { key: 't', name: 'Storm', id: 'storm', color: '#9fb4ff' }, { key: ' ', name: 'Pause', id: 'pause', color: '#ffffff' }];
    return api;
  }
  window.ElementsWorld = { create: createWorld, M };
})();
