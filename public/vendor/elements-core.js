/* Elements engine core — Nick's engine (Ember & Frost, v5), kept as close to his file as possible so new versions drop in.
   It runs in a Web Worker when this file is loaded as one, or on the page (window.ElementsENGINE) as a fallback.
   It only talks through messages: init, opt, frame, save, stats, count. Cadence additions are marked "Cadence". */
function ENGINE(env) {
  'use strict';
  const E=0, SAND=1, WATER=2, ICE=3, FIRE=4, WOOD=5, STEAM=6, STONE=7, OIL=8, LAVA=9, EMBER=10, ASH=11, SMOKE=12, SNOW=13,
        PAGE=14, GLASS=15, WIRE=16, BULB=17, PLANT=18, ACID=19, FUME=20, POWDER=21, BOLT=22, SURF=23,   // SURF: Cadence, invisible ledge
        PIXEL=24, DRIP=25,   // Cadence (2026-11-19): a picture's own pixels, as grains that pour (PIXEL) and, melted, a coloured liquid (DRIP)
        KELP=26,
        PAD=27, HOLO=28;    // Cadence (2026-11-20): a lily pad, floating on the surface of a deep pool   // Cadence (2026-11-19): weed that grows up from the floor of a deep pool   // Cadence (2026-11-19): a picture's own pixels, as grains that pour (PIXEL) and, melted, a coloured liquid (DRIP)
  const FIREWORK=30, LIGHTNING=31;
  // IDs 32–255 in a headless checkpoint belong to the fixed-solid registry.
  // The yard has its own page-only terrain. Never apply its rules (including
  // reactions initiated by a neighbouring liquid) to a registered support.
  const headless = !!env.headless;
  const firstFixed = headless ? env.firstFixed : 256;
  const MUD=32, GRAVEL=33, DIRT=34;
  const fluid = new Uint8Array(40), gas = new Uint8Array(40), dens = new Uint8Array(40);
  fluid[WATER]=fluid[OIL]=fluid[LAVA]=fluid[ACID]=1; gas[STEAM]=gas[FIRE]=gas[SMOKE]=gas[FUME]=1;
  dens[OIL]=1; dens[WATER]=2; dens[ACID]=2; dens[LAVA]=3; dens[SAND]=4; dens[ASH]=4; dens[POWDER]=4; dens[SNOW]=1;
  fluid[DRIP]=1; dens[PIXEL]=4; dens[DRIP]=3;
  if (!headless) { dens[MUD]=4; dens[GRAVEL]=6; dens[DIRT]=4; }
  // soft: a falling body sinks into it and pushes it aside instead of landing on top (snow, and now mud: that's a rut)
  const soft = new Uint8Array(40); soft[SNOW]=1; if (!headless) soft[MUD]=1;
  // drawn by the page as smooth shapes in Havoc (the cells still do the physics)
  const SMOOTH = new Uint8Array(40); SMOOTH[SNOW]=SMOOTH[WATER]=SMOOTH[SAND]=SMOOTH[DIRT]=SMOOTH[GRAVEL]=SMOOTH[MUD]=1;
  // Cadence (2026-11-25): holo glitter. Grains that pile like sand; each frame their colour is read from a foil sheet that
  // holospot rendered (msg 'holo'), at a spot that drifts with time and with tilt, so the pile shimmers
  dens[HOLO]=4; let holoSheet = null, holoSize = 0, holoShift = 0;
  const R = env.random ?? Math.random, rr = (a, b) => a + ((R() * (b - a)) | 0);
  const CARDINAL = [[0,-1],[-1,0],[1,0],[0,1]];
  const N8 = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
  const UP5 = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0]];
  // Cadence adds: lights (hang them or not), palette, compact (a slim string for the ambient layer), rain (drops per frame), floor (false: things fall out of the window)
  const opts = { snowing: false, storm: false, windBase: 0.3, lightMode: 0, heatView: false, snowEverywhere: false, sharp: true, paused: false, reduced: false, lights: true, palette: 'classic', compact: false, rain: 0, floor: true };

  let W = 0, H = 0, N = 0, gen = 0;
  let grid, life, shade, stamp, owner, colR, colG, colB, pristine, layer, boxOf, initGrid;
  const bucket = [];   // what the digger is carrying: material, life, material, life…
  let back = null;   // the backdrop's colour per cell (big page containers included)
  // when the page hides a fallen letter's own text (a CSS highlight), its empty cells are drawn see-through, not covered
  let hideGone = false, origOwner = null, glyphEl = null;
  let els = [null], boxCol = [], boxGone = new Uint8Array(0), bodyBg = [12, 17, 28];
  const HB = 4; let HW = 0, HH = 0, T, T2;
  let spR, spG, spB, emR, emG, emB, opq, trn, inR, inG, inB, outR, outG, outB;
  const CS = 5, CSZ = 32; let CW = 0, CH = 0, awake, awakeNext;
  let depthA, liqA, depthB, liqB, rendered, mark, hole, burntAt;   // burntAt: the step a cell of the page burnt out (0: never)
  let tick = 1, fc = 0, wind = 0, gust = 0, gustT = 0, gustTarget = 0;
  let parts = [], sprites = [], flash = 0, shake = 0, events = [], view = { top: 0, viewH: 400 }, fireCount = 0;
  let buf, lbuf, ovb, heatb, solid;
  let stepMs = 0, renderMs = 0;
  const AMBL = 0.9;

  // ---------- helpers ----------
  function wakeAt(i) {
    const y = (i / W) | 0, cx = (i - y * W) >> CS, cy = y >> CS;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = cy + dy; if (yy < 0 || yy >= CH) continue;
      const row = yy * CW;
      for (let dx = -1; dx <= 1; dx++) { const c = cx + dx; if (c >= 0 && c < CW) { awake[row + c] = 1; awakeNext[row + c] = 1; } }
    }
  }
  let moisture = null;
  let textureSource = null;
  let buriedLayers=new Map(), exposedLayers=new Map();
  // panels that are back walls (see the engine's capture): their open background is air, drawn as the panel
  let wallBox = new Uint8Array(1);
  const onWall = i => layer[i] === 1 && wallBox[boxOf[i]] && !hole[i] && !boxGone[boxOf[i]];
  // the wall a box sits in, if any: when the box goes, its cells show that wall again instead of a hole
  let inWall = new Uint16Array(1);
  // a cell knocked out of a box: show the wall behind if the box sits in one, otherwise a hole
  // (a wall's own open background has nothing to knock out: only its rim makes a hole)
  const knock = i => { if (layer[i] === 1 && wallBox[boxOf[i]]) { if (rimCell[i]) hole[i] = 1; } else if (layer[i] === 1) vacate(i); else if (!(layer[i] === 2 && wallBox[boxOf[i]] && !boxGone[boxOf[i]])) hole[i] = 1; };   // a letter shot off a wall leaves the wall, not a hole
  // the panel's own backing: bare wall, or the patch behind a letter that has gone (left out, burnt titles stayed as faint ghosts)
  const backing = i => grid[i] !== PAGE && !hole[i] && (layer[i] === 1 || layer[i] === 2) && wallBox[boxOf[i]] && !boxGone[boxOf[i]];
  let rimCell = new Uint8Array(1);
  const vacate = i => { const w = inWall[boxOf[i]]; if (w && !boxGone[w]) { boxOf[i] = w; layer[i] = 1; } else hole[i] = 1; };
  function set(x, y, m, l) {
    const i = y * W + x;
    if (headless) {
      grid[i] = m; life[i] = l || 0; stamp[i] = tick; fv[i] = 0;
      wakeAt(i);
      return;
    }
    const o = owner[i];
    if (moisture) moisture[i]=0;
    if(textureSource) textureSource[i]=-1;
    if(opts.materialAware && layer[i]===1 && grid[i]===PAGE && m!==PAGE) { if (wallBox[boxOf[i]]) hole[i]=1; else vacate(i); }
    if (o) { const e = els[o]; if (e) e.lost++; owner[i] = 0; }
    grid[i] = m; life[i] = l || 0; shade[i] = (R() * 256) | 0; stamp[i] = tick; pristine[i] = 0;
    if(opts.materialAware && m===E && o && buriedLayers.has(i)){
      const stack=buriedLayers.get(i), below=stack.pop();
      if(!stack.length)buriedLayers.delete(i);
      const e=els[below[0]];
      if(e){grid[i]=PAGE;owner[i]=below[0];colR[i]=below[1];colG[i]=below[2];colB[i]=below[3];life[i]=0;e.cells.push(i);e.total++;exposedLayers.set(i,below[0]);}
    }else if(m!==PAGE)exposedLayers.delete(i);
    wakeAt(i);
  }
  const setI = (j, m, l) => set(j % W, (j / W) | 0, m, l);
  function swap(i, j) {
    let t = grid[i]; grid[i] = grid[j]; grid[j] = t;
    t = life[i]; life[i] = life[j]; life[j] = t;
    if (headless) {
      stamp[i] = stamp[j] = tick;
      wakeAt(i); wakeAt(j);
      return;
    }
    t = shade[i]; shade[i] = shade[j]; shade[j] = t;
    t = owner[i]; owner[i] = owner[j]; owner[j] = t;
    t = colR[i]; colR[i] = colR[j]; colR[j] = t;
    t = colG[i]; colG[i] = colG[j]; colG[j] = t;
    t = colB[i]; colB[i] = colB[j]; colB[j] = t;
    if(textureSource){t=textureSource[i];textureSource[i]=textureSource[j];textureSource[j]=t;}
    if(moisture){
      t=moisture[i];moisture[i]=moisture[j];moisture[j]=t;
      if(rigid && (t || moisture[i])){
        for(const k of [i,j])if(grid[k]===PAGE && moisture[k])damp.add(k);else damp.delete(k);
      }
    }
    stamp[i] = stamp[j] = tick;
    pristine[i] = pristine[j] = 0;
    wakeAt(i);
    // Cadence: moving material must also wake its destination across chunk boundaries.
    wakeAt(j);
  }
  function randN(x, y) {
    const d = N8[(R() * 8) | 0], nx = x + d[0], ny = y + d[1];
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) return -1;
    return ny * W + nx;
  }
  const char = (j, amt) => {
    const before=life[j];
    life[j]=Math.min(255,before+amt);
    if (rigid && before<110 && life[j]>=110 && grid[j]===PAGE) {
      const e=els[owner[j]];
      if(e?.material==='paper' && e.lost)e.checked=-1;
      // burnt through, it crumbles from its open edges instead of hanging on as a speckled black cloud
    }
  };
  // temperature read smoothly between the 4×4 heat squares
  function tAt(x, y) {
    const fx = x / HB - 0.5, fy = y / HB - 0.5;
    let x0 = Math.floor(fx), y0 = Math.floor(fy);
    const ux = Math.min(1, Math.max(0, fx - x0)), uy = Math.min(1, Math.max(0, fy - y0));
    x0 = x0 < 0 ? 0 : x0 >= HW ? HW - 1 : x0; y0 = y0 < 0 ? 0 : y0 >= HH ? HH - 1 : y0;
    const x1 = x0 + 1 < HW ? x0 + 1 : x0, y1 = y0 + 1 < HH ? y0 + 1 : y0;
    return (T[y0 * HW + x0] * (1 - ux) + T[y0 * HW + x1] * ux) * (1 - uy) + (T[y1 * HW + x0] * (1 - ux) + T[y1 * HW + x1] * ux) * uy;
  }
  const heatTo = (x, y, target, rate) => { const b = (y >> 2) * HW + (x >> 2); T[b] += (target - T[b]) * rate; };
  const windSide = () => R() < 0.5 + Math.max(-0.42, Math.min(0.42, wind * 0.3)) ? 1 : -1;

  const MATERIALS = Object.freeze(Object.fromEntries(Object.entries({
    legacy:[1,1,1,4,.3,2.6],paper:[.8,1.4,1.2,1,.08,4],ink:[1.1,1.7,1.4,1,.25,2.6],glass:[2.5,.08,.12,2,.12,1.5],plastic:[.95,.65,.8,4,.25,2.6],metal:[7.8,.025,.08,20,.38,5.5],wood:[.65,.55,.65,5,.22,3.5],panel:[.85,.75,.8,4,.25,2.6],stone:[2.7,.015,.05,20,.18,4.5]
  }).map(([name,[density,burn,char,strength,restitution,fracture]])=>[name,Object.freeze({density,burn,char,strength,restitution,fracture})])));
  let profiles={};
  const materialOf=name=>profiles[name]||MATERIALS[name]||MATERIALS.legacy;
  const PAGE_PROPERTIES=Object.fromEntries(Object.entries(MATERIALS).map(([name,m])=>[name,[m.burn,m.char]]));
  let bodySequence=0, simulationSteps=0;
  function heat(j, t, k) {
    if (headless && t === WOOD) return; // Managed by the fixed-solid fuel model.
    if (t === POWDER) { explode(j % W, (j / W) | 0, 4); return; }
    if (t === PIXEL) { if (rigid && moisture[j] > 30) { moisture[j]--; return; } if (k >= 3 && R() < 0.5) { grid[j] = DRIP; life[j] = rr(90, 220); wakeAt(j); return; } if (R() < 0.01 * k) setI(j, EMBER, rr(30, 90)); else char(j, 5 * k); return; }
    if (t === PLANT) { if (R() < 0.08 * k) setI(j, EMBER, rr(25, 60)); return; }
    const c = life[j] / 255;
    if (t === PAGE) {
      if (shielded(j)) return;
      const material = els[owner[j]]?.material || 'legacy', p = PAGE_PROPERTIES[material] || PAGE_PROPERTIES.legacy;
      if (opts.materialAware) {
        const x=j%W,y=(j/W)|0;
        let wet=0; for(const [dx,dy] of N8){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H&&grid[ny*W+nx]===WATER)wet++;}
        if(wet && !rigid) moisture[j]=Math.min(255,moisture[j]+wet*12);
        if(moisture[j]){heatTo(x,y,100,0.04);k*=1/(1+moisture[j]/32+(moisture[j]/80)**2);moisture[j]=Math.max(0,moisture[j]-1);if(k<0.5)return;}
        if(material==='metal'){
          const temp=tAt(x,y);
          for(const [dx,dy] of [[-4,0],[4,0],[0,-4],[0,4]]){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H&&els[owner[ny*W+nx]]?.material==='metal')heatTo(nx,ny,temp,.08);}
          return;
        }
        if(material==='stone')return;
        if(material==='glass'){
          const temp=tAt(x,y);let gradient=0;
          for(const [dx,dy] of [[-4,0],[4,0],[0,-4],[0,4]]){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H)gradient=Math.max(gradient,Math.abs(temp-tAt(nx,ny)));}
          if(gradient>65){char(j,Math.min(20,Math.ceil(gradient/20)));if(life[j]>110){const id=owner[j];setI(j,E);for(const [dx,dy] of [[-1,-1],[1,1],[1,-1],[-1,1]]){for(let d=1;d<=3;d++){const nx=x+dx*d,ny=y+dy*d;if(nx<0||nx>=W||ny<0||ny>=H)break;const q=ny*W+nx;if(owner[q]!==id||grid[q]!==PAGE)break;char(q,18);wakeAt(q);}}}}
          return;
        }
        // Accumulate visible scorch before allowing a cell to disintegrate.
        char(j, Math.max(1, Math.round(1.5 * k * p[1])));
        if (life[j] < 95) return;
        if (material === 'plastic' && life[j] > 160 && R() < 0.015*k) { setI(j, DRIP, rr(90,220)); return; }
        if (R() < 0.025 * k * p[0] * (life[j]/255)) { setI(j, EMBER, rigid ? 24 : rr(40,110)); if (rigid) edge[j] = 1; }
        return;
      }
      if (material === 'plastic' && life[j] > 110 && R() < 0.04*k) { setI(j, DRIP, rr(90,220)); return; }
      if (R() < (0.012 + c * 0.14) * k * p[0]) setI(j, EMBER, rr(40, 110)); else char(j, 4 * k * p[1]);
    }
    else { if (R() < (0.006 + c * 0.06) * k) setI(j, EMBER, rr(140, 250)); else char(j, 2 * k); }
  }
  // Rigid worlds only: the page burns from an edge. Cells ahead of it brown, then blacken with distance; the edge
  // itself glows for as long as it touches dry fuel, climbs faster than it sinks, and follows the grain of the fuel.
  const flying = [], bodyGlow = [];
  let fuel = null, edge = null;   // fuel: how readily each cell burns. edge: embers that were page
  function growFuel() {
    fuel = new Float32Array(N); edge = new Uint8Array(N);
    for (const [size, weight] of [[14, 0.65], [5, 0.35]]) {
      const w = Math.ceil(W / size) + 2, h = Math.ceil(H / size) + 2, knots = Float32Array.from({ length: w * h }, () => R());
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const fx = x / size, fy = y / size, x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, k = y0 * w + x0;
        fuel[y * W + x] += weight * ((knots[k] * (1 - u) + knots[k + 1] * u) * (1 - v) + (knots[k + w] * (1 - u) + knots[k + w + 1] * u) * v);
      }
    }
    for (let i = 0; i < N; i++) fuel[i] = 0.12 + 2.2 * fuel[i] * fuel[i] * fuel[i] * 2;
  }
  const grain = i => { const burnt = life[i]; setI(i, PIXEL, Math.min(210, burnt)); knock(i); };
  // ---------- tearing and cracking ----------
  // Paper rips along wandering, ragged lines. Cards, glass and stone crack in kinked lines from the point of impact,
  // and the sectors between the cracks break out. Wood splinters along its grain. Metal only dents.
  const SOFT = { paper: 1, ink: 1 }, RAG = { paper: [5, 13, 1.6], ink: [4, 11, 1.4], panel: [3, 11, 0.5], legacy: [3, 11, 0.5], plastic: [2.5, 12, 0.5], wood: [2, 6, 1.2], stone: [3.5, 8, 0.9], glass: [1.5, 17, 0.1], metal: [1, 12, 0.2] };
  let lastShot = null;
  const fray = [];   // [cell, kind] since the last frame: 1 paper, 2 crack, 3 wood, 4 glass, 5 shadow, 6–9 metal relief
  const frayAt = (i, kind) => { if (i >= 0) fray.push(i, kind); };
  // A crumb that comes off towards you: it drops in front of the page and lies where it lands.
  function fling(x, y, cr, cg, cb, cx, cy, power, wait = 0) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, v = power * (0.3 + R()) * Math.max(0.15, 1 - d / 60);
    const p = spark(x, y, dx / d * v + (R() - 0.5) * 0.5, dy / d * v - R() * 0.9, [cr, cg, cb], 900, 9);
    if (p) p.y0 = y;
    if (p && wait) { p.wait = wait; p.vx *= 0.15; p.vy = Math.max(0, p.vy * 0.1); }   // hangs in its place, then drops
    return p;
  }
  // After a hit the torn edge keeps letting go of a pixel here and there for a couple of seconds.
  let loose = [];
  // Char left in the air (2026-12-22, user: burnt bits of a header hung on as a speckled black cloud after the rest had
  // gone): after a while it crumbles from its open edges, where it meets clean air, and drifts down as ash. Char that
  // still touches the page or a standing bit of panel stays, so a burn in a panel keeps its charred rim.
  let crumbs = [];
  function crumbleChar() {
    if (!crumbs.length) return;
    const keep = [];
    for (const i of crumbs) {
      if (!burntAt[i]) continue;
      if (grid[i] !== E) { keep.push(i); continue; }   // smoke drifting over it, or a flake landed on it: later
      if (((simulationSteps - burntAt[i]) & 0xffff) < 600) { keep.push(i); continue; }
      const x = i % W, y = i / W | 0; let open = 0, held = false;
      // flecks of panel left standing among the char (the burn takes most of a patch, not all of it) go with it: a bit of
      // wall mostly surrounded by burnt or open cells is not holding anything up
      for (const j of [i - 1, i + 1, i - W, i + W]) if (j > W && j < N - W && grid[j] === E && backing(j)) {
        let c = 0; for (const n of N8) { const k = j + n[1] * W + n[0]; if (hole[k] || layer[k] === 0) c++; }
        if (c >= (layer[j] === 2 ? 3 : 5) && R() < 0.05) { hole[j] = 1; wakeAt(j); if (layer[j] === 2) { burntAt[j] = burntAt[i]; keep.push(j); } }
      }
      for (const j of [i - 1, i + 1, i - W, i + W]) { if (j < 0 || j >= N) continue; if (grid[j] === PAGE || onWall(j)) held = true; else if (grid[j] === E && !burntAt[j]) open++; }
      if (!held && open && R() < 0.02 + open * 0.015) {
        burntAt[i] = 0; wakeAt(i);
        if (R() < 0.25) spark(x + 0.5, y + 0.5, (R() - 0.5) * 0.3, R() * 0.2, R() < 0.5 ? [74, 70, 68] : [38, 35, 34], rr(60, 140), 7);
      } else keep.push(i);
    }
    crumbs = keep;
  }
  function shed() {
    if (!loose.length) return;
    const keep = [];
    for (const [i, until] of loose) {
      if (simulationSteps > until || grid[i] !== PAGE) continue;
      const x = i % W, y = i / W | 0;
      const nOpen = (grid[i - 1] === E) + (grid[i + 1] === E) + (grid[i - W] === E) + (grid[i + W] === E), open = nOpen > 0;
      // a crumb with little left around it goes much sooner than an edge of a sheet
      if (open && R() < (nOpen >= 3 ? 0.08 : life[i] >= 110 ? 0.03 : 0.012)) {
        fling(x + 0.5, y + 0.5, colR[i], colG[i], colB[i], x, y - 1, 0.2);
        setI(i, PIXEL); setI(i, E); knock(i);
        for (const j of [i - 1, i + 1, i + W, i - W]) if (grid[j] === PAGE && (R() < 0.35 || life[j] >= 110)) keep.push([j, until]);
      } else keep.push([i, until]);
    }
    loose = keep.length > 6000 ? keep.slice(-6000) : keep;
  }
  // An irregular offset along a line: [amplitude, distance between kinks, roughness]
  function ragged(material) {
    const [amp, span, rough] = RAG[material] || RAG.legacy, knots = new Map();
    const knot = k => { if (!knots.has(k)) knots.set(k, (R() * 2 - 1) * amp); return knots.get(k); };
    return t => { const k = Math.floor(t / span), u = t / span - k, f = Math.floor(t / 3) * 7919 + 5e6; return knot(k) * (1 - u) + knot(k + 1) * u + (rough ? knot(f) / amp * rough : 0); };
  }
  const lipKind = mat => SOFT[mat] ? 1 : mat==='wood' ? 3 : mat==='glass' ? 4 : 2;
  // Fixed metal keeps its backing. Record a shaded indentation in texture
  // coordinates so the relief follows the panel when it later comes loose.
  function stampMetal(x,y,r,id){
    const radius=Math.ceil(r);
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      const i=(y+dy)*W+x+dx,d=Math.hypot(dx,dy)/r;
      if(x+dx<0 || x+dx>=W || owner[i]!==id || grid[i]!==PAGE || d>1)continue;
      const lit=dy+.55*dx>0;
      frayAt(textureSource[i],d>.83 ? (lit?6:9) : d<.34 ? 7 : lit?8:6);
    }
  }
  function cut(x, y, crumbs) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x;
    if (grid[i] !== PAGE || els[owner[i]]?.material === 'metal') { if (grid[i] === E && layer[i] === 2) knock(i); return; }
    const mat=els[owner[i]]?.material, soft=SOFT[mat];
    // every cell that comes out falls as its own colour: near the hit it flies, further off it lets go a moment later
    const far = Math.hypot(x - lastShot.x, y - lastShot.y);
    if (R() < crumbs * Math.max(0.2, 1 - far / 40)) fling(x, y, colR[i], colG[i], colB[i], lastShot.x, lastShot.y, 1.6 * lastShot.energy);
    else fling(x + 0.5, y + 0.5, colR[i], colG[i], colB[i], lastShot.x, lastShot.y, 0.3, 1 + (R() * (4 + far * 0.9)) | 0);
    setI(i, PIXEL); setI(i, E); knock(i);   // through PIXEL: what lies under a picture goes with it
    for (const [dx, dy] of N8) {
      const j = i + dx + dy * W;
      if (x+dx<0 || x+dx>=W || grid[j]!==PAGE) continue;
      if (dx*.5+dy<0) { frayAt(j,5); continue; }
      if (!soft || R() < 0.6) frayAt(j,lipKind(mat));
      if (soft && R() < 0.15 && grid[j + dx + dy * W] === PAGE) frayAt(j + dx + dy * W, 1);
      if (soft && loose.length < 6000) loose.push([j, simulationSteps + 90 + rr(0, 60)]);
    }
  }
  function rip(x, y, angle, length, soft, width, crumbs) {
    const path = [], heading = angle; let next = 0;
    for (let d = 0; d < length; d += 0.7) {
      if (soft) { if (d >= next) { next = d + 3 + R() * 7; angle = heading + (R() - 0.5) * 1.5; } }   // short jerks, always back to the same heading
      else if (d >= next) { next = d + 6 + R() * 8; if (d) { angle += (R() - 0.5) * 1.1; if (R() < 0.22 && length - d > 10) rip(x, y, angle + (R() < 0.5 ? -0.8 : 0.8), (length - d) * 0.55, soft, 1, crumbs); } }
      x += Math.cos(angle) * 0.7; y += Math.sin(angle) * 0.7;
      const jag = soft ? (R() - 0.5) * 1.3 : 0, nx = -Math.sin(angle), ny = Math.cos(angle);
      cut(x + nx * jag, y + ny * jag, crumbs); cut(x, y, crumbs);
      for (let w = 1; w < width * (1 - d / length) * 1.7; w++) cut(x + nx * w, y + ny * w, crumbs);
      path.push([x, y]);
    }
    return path;
  }
  function join(a, b, material, crumbs) {
    const [ax, ay] = a, dx = b[0] - ax, dy = b[1] - ay, len = Math.hypot(dx, dy), off = ragged(material); if (len < 2) return;
    let px = ax, py = ay;
    for (let d = 0; d <= len; d += 0.6) {
      const fade = Math.min(1, d / 6, (len - d) / 6), o = off(d) * fade, x = ax + dx * d / len - dy / len * o, y = ay + dy * d / len + dx / len * o;
      for (let k = 0, n = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) * 1.5) || 1; k <= n; k++) cut(px + (x - px) * k / n, py + (y - py) * k / n, crumbs);
      px = x; py = y;
    }
  }
  // The knife: a thin line cut along the drag. What it cuts out drops in its own colours; a part cut free falls away.
  function slice(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)), hit = new Set();
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n);
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const i = y * W + x; if (grid[i] !== PAGE) continue;
      const e = els[owner[i]] || els[boxOf[i]];
      if (!e || e.glyph || e.bodyIdentity) continue;
      if (e.material === 'metal' || e.material === 'stone') { char(i, 60); pristine[i] = 0; wakeAt(i); continue; }   // too hard: a scratch
      lastShot = { x, y, step: simulationSteps, energy: 0.3 };
      cut(x, y, 0.1);
      hit.add(e);
    }
    for (const e of hit) e.checked = -1;
  }
  function wound(x, y, energy, crack = false) {
    const id = owner[y * W + x] || 0, e = els[id] || els[boxOf[y * W + x]], material = e?.material;
    if (!e || e.glyph || e.bodyIdentity) return false;
    if (material==='metal') { stampMetal(x,y,6*Math.sqrt(energy),id); return true; }
    lastShot = { x, y, step: simulationSteps, energy };
    const soft = !crack && !!SOFT[material], wood = material === 'wood', size = Math.sqrt(energy), crumbs = soft ? 0.55 : 0.4;
    const rx = (soft ? 6 + R() * 3 : wood ? 8 : crack ? 1.6 : 3.5) * size, ry = wood ? 3 * size : rx, rim = Array.from({ length: 9 }, () => 0.65 + R() * 0.6);
    for (let dy = -Math.ceil(ry * 1.3); dy <= ry * 1.3; dy++) for (let dx = -Math.ceil(rx * 1.3); dx <= rx * 1.3; dx++) {
      const t = (Math.atan2(dy, dx) / 6.2832 + 1) % 1 * 9, k = t | 0, r = rim[k] * (1 - t + k) + rim[(k + 1) % 9] * (t - k);
      if (Math.hypot(dx / rx, dy / ry) < r) cut(x + dx, y + dy, crumbs);
    }
    if (wood) {
      // Tapering slivers along the same grain on both sides of the hit.
      for(const side of [-1,1]){
        const length=Math.round((18+R()*20)*size),slope=(R()-.5)*.14;
        for(let d=0;d<=length;d++){
          const cx=x+side*d,cy=y+Math.round(d*slope+.45*Math.sin(d*.5));
          const width=Math.round(ry*(1-d/length));
          if(cx<0 || cx>=W || (d>rx && owner[cy*W+cx]!==id))break;
          for(const sign of [-1,1])cut(cx,cy+sign*width,crumbs);
        }
      }
    }
    else {
      const n = soft ? 3 + rr(0, 2) : 5 + rr(0, 3), start = R() * 6.283;
      const paths = Array.from({ length: n }, (_, k) => rip(x, y, start + (k + (R() - 0.5) * 0.5) * 6.283 / n, (soft ? 30 + R() * 34 : 28 + R() * 46) * size, soft, soft ? 2 : 1, crumbs));
      const at = (path, d) => path[Math.min(path.length - 1, Math.max(0, d / 0.7 | 0))];
      if (soft) for (let k = rr(0, n), m = rr(2, n); m > 0; m--, k++) { const p = paths[k % n], q = paths[(k + 1) % n]; join(at(p, p.length * 0.7 * 0.62), at(q, q.length * 0.7 * 0.62), material, crumbs); }
      else for (const [from, to, chance] of [[8, 15, 0.75], [20, 32, 0.4]]) {
        const d = (from + R() * (to - from)) * size;
        for (let k = 0; k < n; k++) if (R() < chance) join(at(paths[k], d), at(paths[(k + 1) % n], d), material, crumbs);
      }
    }
    for (let k = 0; k < 10 * size; k++) spark(x, y, (R() - 0.5) * 2.4, -R() * 1.6, [colR[y * W + x], colG[y * W + x], colB[y * W + x]], rr(25, 60), 7);
    e.checked = -1;
    events.push(['crack']);
    return true;
  }
  // A shot through paper or a card: a hole the size of the brush, its pixels dropping out, the lip glowing and creeping a
  // little way outwards before it goes out (a damp ring further off, invisible, stops it). False where it cracks instead.
  function burnHole(x, y, rad) {
    const at = y * W + x, e = els[owner[at]] || els[boxOf[at]], material = e?.material;
    if (grid[at] !== PAGE || !e || e.glyph || e.bodyIdentity || material === 'metal' || material === 'glass' || material === 'stone' || material === 'wood') return false;
    lastShot = { x, y, step: simulationSteps, energy: 1 };
    const ownerAtHit=owner[at],axis=R()*Math.PI, stretch=1.1+R()*(material==="paper" ? .42 : .26);
    const rim = Array.from({ length: 11 }, () => 0.75 + R() * 0.45), reach = Math.ceil(rad * 1.25 * stretch + 8);
    const stop = 3 + rad * 0.45;   // how far the fire may creep
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const cx = x + dx, cy = y + dy; if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
      const i = cy * W + cx; if (grid[i] !== PAGE || owner[i]!==ownerAtHit) continue;
      const d = Math.hypot(dx, dy), t = (Math.atan2(dy, dx) / 6.2832 + 1) % 1 * 11, q = t | 0;
      const lip = Math.max(1, rad * (1+(stretch-1)*Math.cos(2*(t*6.2832/11-axis))) * (rim[q] * (1 - t + q) + rim[(q + 1) % 11] * (t - q)));
      const burnable = materialOf(els[owner[i]]?.material).burn > 0.3;
      if (d <= lip) {
        const sc = d > lip - 1.6 ? 0.82 : 1;   // the lip is a little scorched
        if (d < lip * 0.5) fling(cx + 0.5, cy + 0.5, colR[i] * sc, colG[i] * sc, colB[i] * sc, x, y, 1.4);
        else fling(cx + 0.5, cy + 0.5, colR[i] * sc, colG[i] * sc, colB[i] * sc, x, y, 0.3, 1 + (R() * (3 + d * 1.5)) | 0);
        setI(i, PIXEL); setI(i, E); knock(i); pristine[i] = 0;
      } else if (d <= lip + 1.1 && burnable && rim[q]>1.02) {
        setI(i, EMBER, 24); edge[i] = 1; pristine[i] = 0; wakeAt(i);
      } else if (d <= lip + 1.4 && ((i*31+x*7)%11)<7) {
        // Expose broken fibres on just the surviving rim. Only the
        // sectors struck by hot ejecta start to char.
        frayAt(textureSource[i],dy+dx*.45<0 ? 5 : lipKind(material));
        if (burnable && rim[q]>.97) char(i,55+Math.floor(42*(1-(d-lip)/1.4)));
        pristine[i] = 0; wakeAt(i);
      }
      if (burnable && d > lip + stop && d <= lip + stop + 4) shieldCell(i, 1500);
    }
    for (let k = 0; k < 6 + rad; k++) spark(x, y, (R() - 0.5) * 2, -R() * 1.4, [255, 150 + R() * 80, 60], rr(10, 30));
    e.checked = -1;
    events.push(['crack']);
    return true;
  }
  // A ring a shot's fire may not cross: for a while these cells neither heat up nor catch (a damp ring dried out in the heat).
  let shield = null;
  function shieldCell(i, steps) { if (!shield || shield.length !== N) shield = new Uint32Array(N); shield[i] = Math.max(shield[i], simulationSteps + steps); }
  const shielded = j => shield !== null && shield[j] > simulationSteps;
  const burns = j => grid[j] === PAGE && materialOf(els[owner[j]]?.material).burn > 0.3 && moisture[j] < 60 && !shielded(j);
  let hissAfter=0;
  function hiss() {
    if (simulationSteps<hissAfter) return;
    events.push(['hiss']);
    hissAfter=simulationSteps+10;
  }
  // A splash cools a short connected run of fibres. Steam may cover the
  // surface, but a solid barrier or a gap always stops conduction.
  function quench(i, reach=3) {
    const x=i%W, y=(i/W)|0, fibre=rigid && edge[i];
    if (fibre) { edge[i]=0; hole[i]=1; }
    setI(i,reach===3 ? STEAM : E,reach===3 ? rr(64,116) : 0);
    heatTo(x,y,60,.35);
    hiss();
    if (!fibre) return;
    for (const j of [i-W,i+W,x ? i-1 : -1,x+1<W ? i+1 : -1]) {
      if (grid[j]===PAGE) shieldCell(j,90);
      else if (reach && grid[j]===EMBER && edge[j]) quench(j,reach-1);
    }
  }
  // Water finds its own level inside things too (2027-01-01, user's screenshot: whole burning fronts glowing under a lake, each
  // sealed from it by a crust of char or a heap of rubble). Every 20 steps, while something burns and there is a real pool, water is
  // followed from the pool through crumbs, char, paper, loose pieces and trapped gaps, never above the pool's own level and
  // never across open air. What it reaches is sunk: fire in there goes out unless open air is right beside it.
  const SUNK_POOL = 120, SUNK_AIR = 1500, SUNK_REACH = 64;
  let sunk = null, openAir = null, sunkQ = null, sunkSeen = null, sunkLevel = null, sunkOn = false;
  function seep() {
    if (!rigid || !opts.materialAware || simulationSteps % 20) return;
    sunkOn = false;
    if (!fireCount && !sprites.some(s => s.embers?.size)) return;
    if (grid.indexOf(WATER) < 0) return;
    if (!sunk || sunk.length !== N) { sunk = new Uint8Array(N); openAir = new Uint8Array(N); sunkSeen = new Uint8Array(N); sunkQ = new Int32Array(N); sunkLevel = new Int16Array(N); }
    sunk.fill(0); openAir.fill(0); sunkSeen.fill(0);
    const q = sunkQ, airy = t => t === E || t === FIRE || gas[t], layers = Array.from({ length: SUNK_REACH + 1 }, () => []);
    // gather one connected patch, from cell i: 1 is air, 2 is water
    const patch = (i, kind) => {
      const is = kind === 1 ? j => airy(grid[j]) : j => grid[j] === WATER; let head = 0, tail = 0; q[tail++] = i; sunkSeen[i] = 1;
      while (head < tail) {
        const c = q[head++], x = c % W;
        if (x > 0 && !sunkSeen[c - 1] && is(c - 1)) { sunkSeen[c - 1] = 1; q[tail++] = c - 1; }
        if (x < W - 1 && !sunkSeen[c + 1] && is(c + 1)) { sunkSeen[c + 1] = 1; q[tail++] = c + 1; }
        if (c >= W && !sunkSeen[c - W] && is(c - W)) { sunkSeen[c - W] = 1; q[tail++] = c - W; }
        if (c + W < N && !sunkSeen[c + W] && is(c + W)) { sunkSeen[c + W] = 1; q[tail++] = c + W; }
      }
      return tail;
    };
    let pools = 0;
    for (let i = 0; i < N; i++) {
      if (sunkSeen[i]) continue; const t = grid[i];
      if (airy(t)) { const n = patch(i, 1); if (n >= SUNK_AIR || i < W) for (let k = 0; k < n; k++) openAir[q[k]] = 1; }   // a smaller gap is a pocket: water gets into it
      else if (t === WATER) {
        const n = patch(i, 2); if (n < SUNK_POOL) continue; pools++;
        // its level: where most of its surface lies, so a splash or a trickle down a wall doesn't raise it
        const tops = []; let high = H; for (let k = 0; k < n; k++) { const c = q[k], y = (c / W) | 0; if (y < high) high = y; if (c >= W && airy(grid[c - W])) tops.push(y); }
        tops.sort((a, b) => a - b); const level = tops.length > 3 ? tops[tops.length * .3 | 0] : high;
        for (let k = 0; k < n; k++) { const c = q[k]; if (((c / W) | 0) >= level) { sunkLevel[c] = level; layers[0].push(c); } }
      }
    }
    if (!pools) return;
    // how hard each thing is to soak through; 0 is a wall
    const cost = j => { const t = grid[j]; if (openAir[j]) return 0; if (t === PAGE) return shielded(j) || materialOf(els[owner[j]]?.material).burn <= .3 ? 0 : life[j] > 150 ? 1 : 2; return t === PIXEL || t === ASH || t === EMBER || t === SAND || t === DRIP || t === SURF || airy(t) ? 1 : 0; };
    sunkSeen.fill(0); for (const c of layers[0]) sunkSeen[c] = 1;
    for (let d = 0; d < SUNK_REACH; d++) for (const c of layers[d]) {
      const x = c % W, level = sunkLevel[c];
      for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c + W < N ? c + W : -1, ((c / W) | 0) > level ? c - W : -1]) {
        if (j < 0 || sunkSeen[j]) continue; const k = cost(j); if (!k) continue;
        sunkSeen[j] = 1; sunk[j] = 1; sunkLevel[j] = level; if (d + k <= SUNK_REACH) layers[d + k].push(j);
      }
    }
    sunkOn = true;
  }
  function underPool(x, y) {
    if (!sunkOn || !sunk[y * W + x]) return false;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < W && ny >= 0 && ny < H && openAir[ny * W + nx]) return false; }
    return true;
  }
  // Fire put out by the water in the heap around it: a black coal, and soaked paper beside it that won't catch again
  function smother(i) {
    const x = i % W; edge[i] = 0; hole[i] = 1; setI(i, PIXEL, rr(170, 215)); colR[i] = 58; colG[i] = 52; colB[i] = 48; moisture[i] = 200; hiss();
    for (const j of [x ? i - 1 : -1, x + 1 < W ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && grid[j] === PAGE) { moisture[j] = Math.max(moisture[j], 150); damp.add(j); }
  }
  // Fire needs air. An ember walled in by paper or char with water a cell or two away was still glowing at the bottom of a
  // flooded page (2026-12-23): water close by and no open air beside it puts it out.
  function drowned(x, y) {
    if (!opts.materialAware || ((x * 7 + y * 13 + simulationSteps) & 7)) return false;   // looked at every eighth step: a burning page has thousands of embers
    let air = false, wet = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const t = grid[ny * W + nx], near = dx >= -1 && dx <= 1 && dy >= -1 && dy <= 1;
      if (t === WATER) { if (dx * dx + dy * dy <= 4) return true; wet++; }
      else if (near && (t === E || gas[t])) air = true;
    }
    return !air && wet >= 3;
  }
  function burnEdge(i, x, y) {
    if (underPool(x, y)) { if (R() < .15) smother(i); return; }   // a front goes dark over a moment, not all at once
    if (drowned(x, y)) { quench(i); return; }
    if (rigid) for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j >= 0 && j < N && grid[j] === PAGE && moisture[j] > 90) {   // the paper beside it is soaked: out, with a hiss of steam
        edge[i] = 0; hole[i] = 1; setI(i, PIXEL, rr(170, 215)); colR[i] = 70; colG[i] = 62; colB[i] = 56;
        if (R() < 0.3 && y > 0 && grid[i - W] === E) setI(i - W, STEAM, rr(40, 90));
        return;
      }
    }
    fireCount++;
    heatTo(x, y, 260, 0.02);
    let feeding = false;
    for (const [dx, dy] of N8) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const j = ny * W + nx, t = grid[j];
      if (t === WATER && (opts.materialAware || !dx || !dy)) { quench(i); return; }   // in the playground water at a corner counts too: it no longer boils off first
      if (t === PAGE) feeding ||= burns(j);
      else if (R() < 0.05) {
        if (t === WOOD || t === PLANT || t === POWDER || t === PIXEL) heat(j, t, 2);
        else if (t === OIL) setI(j, FIRE, rr(30, 60));
        else if (t === ICE || t === SNOW) setI(j, WATER);
      }
    }
    if (feeding) life[i] = 24;
    else if (life[i] <= 1) {
      if (R() < 0.16) setI(i, PIXEL, rr(120, 215)); else setI(i, E);
      edge[i] = 0; hole[i] = 1; burntAt[i] = (simulationSteps & 0xffff) || 1;   // what's left is char, not a hole
      if (rigid && crumbs.length < 30000) crumbs.push(i);
      // where a letter or a crumb has already left, the paper behind it has gone too
      for (const j of [i - 1, i + 1, i - W, i + W, i - 2, i + 2, i - 2 * W, i + 2 * W]) if (j >= 0 && j < N && grid[j] !== PAGE) hole[j] = 1;
      if (R() < 0.3) spark(x, y, (R() - 0.5) * 0.4, -0.2 - R() * 0.5, R() < 0.5 ? [74, 70, 68] : [38, 35, 34], rr(50, 130), 7);
      return;
    } else life[i] -= 1 + (R() * 1.6 | 0);
    // the cell it catches next
    const j = randN(x, y);
    if (j >= 0 && grid[j] === PAGE) {
      if (!burns(j)) { if (R() < 0.3 && !shielded(j)) heat(j, PAGE, 2); }
      else if (life[j] < 150) char(j, 24);
      else {
        const up = j < i - 1 ? 1.7 : j > i + 1 ? 0.6 : 1;
        // The driest fibres run ahead while damp patches smoulder.
        const feed = Math.min(1.8, fuel[j] * (.65 + .35 * fuel[j])) * (1 - moisture[j]/70);
        if (R() < 0.1 * up * feed * materialOf(els[owner[j]].material).burn * Math.sqrt(intensityScale())) { setI(j, EMBER, 24); edge[j] = 1; }
      }
      pristine[j] = 0; wakeAt(j);
    }
    // Smouldering pockets radiate less heat into distant fibres.
    const flare=coal(x,y,life[i],fuel[i]);
    // browning ahead of the edge
    for (let k = 0; k < 2+3*flare; k++) {
      const a = R() * 6.283, d = 1 + (3+6*flare) * R() * R(), nx = Math.round(x + Math.cos(a) * d), ny = Math.round(y + Math.sin(a) * d);
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const q = ny * W + nx; if (!burns(q)) continue;
      const most = 215 * Math.pow(Math.max(0, 1 - d / 10.5), 1.2) * (0.75 + fuel[q] * 0.3);
      if (life[q] < most) { life[q] = Math.min(most, life[q] + 14); pristine[q] = 0; }
    }
    if (feeding && y > 0 && !opts.reduced) {
      const open = grid[i - W] === E;
      if (R() < .095*flare) spark(x + R(), y, (R() - 0.5) * 0.3 + wind * 0.2, -0.35 - R() * 0.75, [255, 170, 60], rr(8, 20), 8);
      if (open && R() < .045 * flare) set(x, y - 1, FIRE, rr(9, 26));
      if (R() < 0.0012) spark(x, y - 1, (R() - 0.5) * 1.4, -0.8 - R(), [255, 160, 70], rr(25, 55), 8);
      if (R() < .014) { const q = i - W; if (grid[q] === E) set(x, y - 1, SMOKE, rr(40, 100)); }
    }
  }
  function melt(j, a) { life[j] = Math.min(255, life[j] + a); if (life[j] >= 200 && R() < 0.3) set(j % W, (j / W) | 0, GLASS, 255); }

  // ---------- movement ----------
  function fall(i, m, nx, ny) {
    if (nx < 0 || nx >= W || ny >= H) return false;
    const j = ny * W + nx, t = grid[j];
    if (t === E || ((fluid[t] || gas[t]) && dens[t] < dens[m] && R() < 0.7)) { swap(i, j); return true; }
    return false;
  }
  // Tilt to pour (2026-11-24, a setting, off by default): opts.tilt (-1 left … 1 right) leans which way grains and
  // liquids prefer to go, and a steep tilt lets them slide sideways on their own, so the low side fills up.
  // Splashes (2026-11-24, user picked "splashes and arcs"): falling water remembers how far it has fallen (fv); landing
  // hard, it and a little of the surface around it jump up as droplets (kind 6 sparks) that come down as water again.
  let fv = null;
  function drop(x, y, vx, vy) { return spark(x + 0.5, y + 0.5, vx, vy, [92, 150, 235], 240, 6); }
  // Ripples: a height for every column of the screen, travelling sideways and dying away. Only drawn on water surfaces.
  let waveH = null, waveV = null, waveOn = 0;
  function ripple(x, amp) {
    if (!rigid) return;
    if (!waveH || waveH.length !== W) { waveH = new Float32Array(W); waveV = new Float32Array(W); }
    for (let k = -4; k <= 4; k++) { const c = x + k; if (c > 0 && c < W - 1) waveV[c] -= amp * Math.exp(-k * k / 6); }
    waveOn = 240;
  }
  function stepWaves() {
    if (!waveOn || !waveH) return; waveOn--;
    for (let pass = 0; pass < 2; pass++) {
      for (let x = 1; x < W - 1; x++) waveV[x] = (waveV[x] + (waveH[x - 1] + waveH[x + 1] - 2 * waveH[x]) * 0.22 - waveH[x] * 0.012) * 0.985;
      for (let x = 1; x < W - 1; x++) waveH[x] += waveV[x];
    }
    if (!waveOn) { waveH.fill(0); waveV.fill(0); }
  }
  function splashAt(i, x, y, v) {
    if (rigid) ripple(x, Math.min(3, v * 0.08));
    if (R() > 0.4 || (opts.materialAware && R() > 0.25)) return;
    const k = Math.min(1, (v - 6) / 18), n = opts.materialAware ? 1 : 1 + ((k * 3) | 0);
    if(rigid?.sealed){
      // A sealed tank keeps splash mass in the grid, even at particle limits.
      let j=i;
      for(let h=0;h<Math.min(14,v*.4)&&j>=W&&grid[j-W]===E;h++)j-=W;
      if(j!==i){swap(i,j);fv[j]=0;}
      return;
    }
    grid[i] = E; life[i] = 0; wakeAt(i);
    drop(x, y - 1, (R() - 0.5) * 1.4, -(0.6 + k * (rigid ? .85 : 1.6) + R() * 0.6));
    for (let c = 0; c < n; c++) {   // a little of the surface goes up too
      const sx = x + (R() < 0.5 ? -1 : 1) * (1 + ((R() * 3) | 0)); if (sx < 0 || sx >= W) continue;
      let sy = y; while (sy > 0 && grid[(sy - 1) * W + sx] === WATER) sy--;
      const j = sy * W + sx; if (grid[j] !== WATER || sy < 1 || grid[j - W] !== E) continue;
      grid[j] = E; wakeAt(j); drop(sx, sy - 1, (sx - x) * 0.25 + (R() - 0.5) * 0.6, -(0.5 + k * 1.3 + R() * 0.5));
    }
  }
  const leanDir = () => { const t = opts.tilt || 0; return R() < 0.5 + t * 0.45 ? 1 : -1; };
  function powder(i, x, y, m) {
    if (fall(i, m, x, y + 1)) return;
    const d = leanDir();
    if (fall(i, m, x + d, y + 1)) return;
    if (fall(i, m, x - d, y + 1)) return;
    const t = opts.tilt || 0; if (Math.abs(t) > 0.35 && R() < Math.abs(t) - 0.3) fall(i, m, x + (t > 0 ? 1 : -1), y);
  }
  function liquid(i, x, y, m, spread) {
    if (fall(i, m, x, y + 1)) { if (m === WATER && fv) { const j = i + W; if (grid[j] === WATER) { fv[j] = fv[i] < 250 ? fv[i] + 1 : 250; fv[i] = 0; } } return; }
    if (m === WATER && fv && fv[i]) { const v = fv[i]; fv[i] = 0; if (rigid && v > 3 && grid[i - W] !== WATER) ripple(x, Math.min(1.6, v * 0.06)); if (v > (opts.materialAware ? 17 : 7)) { splashAt(i, x, y, v); if (grid[i] !== WATER) return; } }
    // tilted: water on top climbs toward the low side, so the surface leans and the pool piles up there
    const tl = opts.tilt || 0;
    if (Math.abs(tl) > 0.15 && y > 0 && grid[i - W] === E && R() < (Math.abs(tl) - 0.1) * 0.6) {
      const sx = x + (tl > 0 ? 1 : -1);
      if (sx >= 0 && sx < W && grid[y * W + sx] !== E && fall(i, m, sx, y - 1)) return;
    }
    const d = leanDir();
    // in Havoc, liquid can't squeeze diagonally between two solid cells: it leaked out of a panel through the stair-step
    // of its rounded corner, so a card never filled
    const diag = dd => { const sx = x + dd; if (sx < 0 || sx >= W) return false; if (opts.materialAware) { const t = grid[i + dd]; if (t !== E && !fluid[t] && !gas[t]) return false; } return fall(i, m, sx, y + 1); };
    if (diag(d)) return;
    if (diag(-d)) return;
    // Prefer an open downhill route; a blocked random direction must not strand liquid.
    let dir = d;
    // Under tilt, do not undo the gravity bias by flowing uphill when blocked.
    if (Math.abs(tl) <= 0.15 && (x + dir < 0 || x + dir >= W || grid[i + dir] !== E)) dir = -dir;
    if (Math.abs(tl) > 0.15) dir = tl > 0 ? 1 : -1;
    else if (rigid && m === WATER) {
      // Look beyond one step on a ledge, but travel only a few cells per tick.
      // Stop at the first opening on each side, including one-cell cracks.
      const ledge = y+1 < H && grid[i+W] !== WATER;
      const search = ledge ? spread*3 : spread;
      let nearest = search+1;
      for (const dd of [dir, -dir]) {
        for (let step=1; step<nearest; step++) {
          const nx=x+step*dd, j=i+step*dd;
          if (nx<0 || nx>=W || grid[j]!==E) break;
          if (grid[j+W]===E) { nearest=step; dir=dd; break; }
        }
      }
      if (ledge) spread = grid[i-W]===WATER ? 5 : 3;
      if (nearest > search) {
        if (R() > (grid[i-W]===E ? .18 : .04)) return;
        if (ledge) spread=1;
      }
    }
    let ci = i, cx = x;
    for (let s = 0; s < spread; s++) {
      const nx = cx + dir;
      if (nx < 0 || nx >= W) break;
      const j = y * W + nx;
      if (grid[j] !== E) break;
      swap(ci, j); ci = j; cx = nx;
      if (fall(ci, m, cx, y + 1)) return;
    }
  }
  function rise(i, m, nx, ny) {
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) return false;
    const j = ny * W + nx, t = grid[j];
    if (t === E || (t === SMOKE && m !== SMOKE && R() < 0.5) || (m === STEAM && fluid[t] && R() < 0.3)) { swap(i, j); return true; }
    return false;
  }
  // Smoke that curls (2026-11-24, user picked it): a slow, smooth field of sideways currents that changes with height,
  // place and time; smoke, steam and fumes climbing through it get carried left and right, so plumes bend and curl.
  let swT = 0;
  const swirl = (x, y) => (Math.sin(x * 0.09 + swT * 0.013) + Math.sin(y * 0.11 - swT * 0.017 + x * 0.03) + Math.sin((x - y) * 0.05 + swT * 0.009)) / 3;
  function gasMove(i, x, y, m, up) {
    const c = swirl(x, y);
    if (R() < Math.abs(c) * (rigid && m === SMOKE ? .94 : .6) && rise(i, m, x + (c > 0 ? 1 : -1), y - (R() < 0.5 ? 1 : 0))) return;
    const d = windSide();
    if (Math.abs(wind) > 0.15 && R() < Math.abs(wind) * 0.25 && rise(i, m, x + (wind > 0 ? 1 : -1), y)) return;
    if (R() < up) { if (rise(i, m, x, y - 1)) return; if (rise(i, m, x + d, y - 1)) return; }
    rise(i, m, x + d, y);
  }

  // ---------- one simulation step ----------
  const KEEP = new Uint8Array(40);
  KEEP[FIRE] = KEEP[EMBER] = KEEP[STEAM] = KEEP[SMOKE] = KEEP[FUME] = KEEP[BOLT] = KEEP[LAVA] = KEEP[BULB] = KEEP[PLANT] = KEEP[ACID] = KEEP[MUD] = 1;
  // Cadence (2026-11-19, user: "black holes should suck up fire and stuff just everything"): Havoc's black holes pull
  // every loose cell (fire, smoke, sand, water, ash, a picture's pixels, burnt page) and every flying spark round and
  // into the middle, where it's gone. Untouched page and the hidden ledges stay.
  let sinks = [];
  // Cadence (2026-11-19, user: "if the water gets deep enough little ecosystems should pop up, fish, veg, etc"):
  // a pool that stays deep (about 14 cells of water over a solid floor) grows kelp up from its floor, then fish turn
  // up and swim in it. Drain the pool and the fish flop and are gone; fire, lava and acid get them; black holes too.
  let fish = [], kelp = [], frogs = [], ecoT = 0;
  // 2026-11-20 (user picked "more life in the pools"): fish nibble the weed, lily pads float on the surface (some
  // flower), a frog turns up and hops between pads and the edge, fish jump when something splashes in, and a pool
  // that has been there a while grows a second, coppery weed.
  const FISH_COLS = [[240, 140, 50], [250, 200, 70], [170, 200, 225], [235, 105, 95], [120, 190, 175]];
  const isW = (x, y) => x >= 0 && x < W && y >= 0 && y < H && grid[y * W + x] === WATER;
  const at = (x, y) => (x >= 0 && x < W && y >= 0 && y < H) ? grid[y * W + x] : STONE;
  const firm = t => t !== E && t !== WATER && t !== FIRE && t !== SMOKE && t !== STEAM && t !== FUME && t !== ACID && t !== LAVA && t !== OIL;
  function poolAt(x, y) {   // water depth through (x, y), and the floor cell, or null if it isn't a deep pool
    let top = y, bot = y;
    while (top > 0 && grid[(top - 1) * W + x] === WATER) top--;   // right to the top and the floor: a 60-cell limit made weeds sprout in mid-water in a deep pool
    while (bot + 1 < H && grid[(bot + 1) * W + x] === WATER) bot++;
    if (bot - top + 1 < 9 || bot + 1 >= H) return null;   // was 14: most pools never got deep enough to come alive
    const f = grid[(bot + 1) * W + x]; if (f === E || f === FIRE || f === LAVA || f === ACID || f === SURF && !(bot + 2 < H && firm(grid[(bot + 2) * W + x]) && grid[(bot + 2) * W + x] !== SURF)) return null;   // nor on something adrift
    return { top, bot };
  }
  function ecoStep() {
    if (rigid?.sealed || ++ecoT % (opts.smooth ? 30 : 45)) return;   // Havoc pages: every 30 steps, so a new pool comes alive sooner (the lab keeps 45)   // was every 45 steps: a new pool took too long to come alive
    // weed grows a cell at a time while there's water above its tip; the coppery kind is short and bushy
    for (const k of kelp) {
      // Each remembers where its stalk runs. With its floor gone, or its tip out of the water, it comes down from the top, a
      // few cells at a time. (It used to look for its tip above its root, missed a stalk that had wandered, and stood in the air.)
      const xs = k.xs || (k.xs = [k.x]), floor = k.y + 1 < H ? grid[(k.y + 1) * W + k.x] : STONE, tipX = xs[k.h], tipY = k.y - k.h;
      const loose = grid[k.y * W + k.x] !== KELP || !firm(floor), dry = !isW(tipX, tipY - 1) && !(isW(tipX - 1, tipY) && isW(tipX - 2, tipY)) && !(isW(tipX + 1, tipY) && isW(tipX + 2, tipY));
      if (loose || dry) {
        for (let n = 0; n < 3 && !k.dead; n++) {
          const tx = xs[k.h], ty = k.y - k.h, tj = ty * W + tx;
          if (grid[tj] === KELP) { setI(tj, isW(tx - 1, ty) || isW(tx + 1, ty) ? WATER : E); if (R() < 0.5) spark(tx + 0.5, ty + 0.5, (R() - 0.5) * 0.6, 0.1, k.kind ? [170, 100, 60] : [60, 140, 70], rr(30, 60), 7); }
          if (k.h) { k.h--; xs.length = k.h + 1; k.x2 = xs[k.h]; } else k.dead = true;
        }
        continue;
      }
      if (k.h >= k.max || R() > 0.5) continue;
      const ty = k.y - k.h - 1; if (ty < 0) continue;
      const side = k.kind ? 0.55 : 0.25, tx = (k.x2 ?? k.x) + (R() < side ? (R() < 0.5 ? -1 : 1) : 0), j = ty * W + tx;
      if (isW(tx, ty) && isW(tx, ty - 1)) { setI(j, KELP); shade[j] = ((R() * 64) | 0) | (k.kind ? 128 : 0); k.h++; k.x2 = tx; xs.push(tx); }
    }
    if (kelp.length) kelp = kelp.filter(k => !k.dead);
    for (let n = 0; n < 300; n++) {
      const i = (R() * N) | 0; if (grid[i] !== WATER) continue;
      const x = i % W, y = (i / W) | 0, pool = poolAt(x, y); if (!pool) continue;
      const here = kelp.filter(k => Math.abs(k.x - x) < 40 && k.y > pool.top && k.y <= pool.bot + 1);
      const near = here.length, old = here.some(k => ecoT - k.born > 2700);   // about 45 seconds
      const r = R();
      if (near < 6 && kelp.length < 70 && r < 0.45) {
        const fy = pool.bot; if (!isW(x, fy - 1)) break;
        const kind = old && R() < 0.5 ? 1 : 0;
        setI(fy * W + x, KELP); shade[fy * W + x] = ((R() * 64) | 0) | (kind ? 128 : 0);
        kelp.push({ x, y: fy, h: 0, born: ecoT, kind, max: kind ? Math.max(3, (Math.min(90, pool.bot - pool.top) * (0.15 + R() * 0.2)) | 0) : Math.max(3, (Math.min(90, pool.bot - pool.top) * (0.3 + R() * 0.45)) | 0) });
      } else if (near && r < 0.7) {
        // a lily pad on the surface above, if there's open water there and not too many already
        const sy = pool.top; let pads = 0;
        for (let xx = Math.max(0, x - 30); xx < Math.min(W, x + 30); xx++) if (grid[sy * W + xx] === PAD) pads++;
        // just a few pads, spaced apart (user: not a chain of them along the surface like a floating vine)
        let close = false; for (let xx = Math.max(0, x - 10); xx < Math.min(W, x + 10); xx++) if (grid[sy * W + xx] === PAD) { close = true; break; }
        if (pads < 8 && !close && at(x, sy - 1) === E) {
          const w = 3 + ((R() * 2) | 0), flower = R() < 0.3;
          for (let k = 0; k < w; k++) { const xx = x + k - (w >> 1); if (isW(xx, sy) && at(xx, sy - 1) === E) { const j = sy * W + xx; setI(j, PAD); shade[j] = (flower && k === (w >> 1)) ? 255 : (R() * 64) | 0; } }
        }
      } else if (near && fish.length < 30 && fish.filter(f => Math.abs(f.x - x) < 50 && Math.abs(f.y - y) < 30).length < 4 && r < 0.9) {
        const fy = pool.top + 2 + ((R() * (pool.bot - pool.top - 3)) | 0);
        if (isW(x, fy) && isW(x - 2, fy) && isW(x + 2, fy)) fish.push({ x: x + 0.5, y: fy + 0.5, dir: R() < 0.5 ? -1 : 1, sp: 0.12 + R() * 0.15, col: FISH_COLS[(R() * FISH_COLS.length) | 0], flop: 0, vy: 0, jump: false });
      } else if (near && frogs.length < 3 && !frogs.some(f => Math.abs(f.x - x) < 60)) {
        // a frog sits on a pad on this pool
        for (let xx = Math.max(0, x - 30); xx < Math.min(W, x + 30); xx++) if (grid[pool.top * W + xx] === PAD && at(xx, pool.top - 1) === E && at(xx, pool.top - 2) === E) { frogs.push({ x: xx + 0.5, y: pool.top - 0.5, dir: R() < 0.5 ? -1 : 1, rest: 120 + R() * 240, hop: null, wet: 0 }); break; }
      }
      break;
    }
  }
  function puff(x, y) { for (let k = 0; k < 4; k++) spark(x, y, (R() - 0.5) * 1.5, -R() * 1.5, [200, 200, 210], rr(8, 16)); }
  const hot = (x, y) => { for (const [dx, dy] of N8) { const t = at(x + dx, y + dy); if (t === FIRE || t === LAVA || t === ACID || t === BOLT) return true; } return false; };
  function fishStep() {
    if (!fish.length) return;
    const out = [];
    for (const f of fish) {
      const x = f.x | 0, y = f.y | 0;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      if (hot(x, y)) { puff(f.x, f.y); continue; }
      if (f.dash) {   // racing up to the surface
        f.y -= 0.9; f.x += f.dir * 0.3;
        if (!isW(f.x | 0, (f.y | 0) - 2)) { f.dash = false; if (at(f.x | 0, (f.y | 0) - 2) === E || at(f.x | 0, (f.y | 0) - 1) === E) { f.jump = true; f.vy = -(1.3 + R() * 0.6); } }
        out.push(f); continue;
      }
      if (f.jump) {   // a leap out of the water and back
        // keep the arc over water: if there's no water below where it's heading, it turns back
        const ax = (f.x + f.dir * 3) | 0; let over = false;
        for (let yy = f.y | 0; yy < Math.min(H, (f.y | 0) + 30); yy++) { const t = at(ax, yy); if (t === WATER) { over = true; break; } if (firm(t) && t !== PAD) break; }
        if (!over) f.dir = -f.dir;
        f.x += f.dir * 0.3; f.y += f.vy; f.vy += 0.09;
        if (f.vy > 0 && isW(f.x | 0, f.y | 0)) { f.jump = false; f.vy = 0; if (R() < 0.6) spark(f.x, f.y - 1, 0, -0.6, [200, 230, 255], rr(10, 20)); }
        else if (f.vy > 3) f.jump = false;   // missed the water: it flops below
        out.push(f); continue;
      }
      if (grid[y * W + x] !== WATER) {   // out of water: flop down, then gone
        f.flop++; if (f.flop > 180) continue;
        if (y + 1 < H && grid[(y + 1) * W + x] === E) f.y += 0.6; else if (R() < 0.08) f.dir = -f.dir;
        out.push(f); continue;
      }
      f.flop = 0;
      const nx = f.x + f.dir * f.sp;
      if (!isW((nx + f.dir) | 0, y) || R() < 0.003) f.dir = -f.dir; else f.x = nx;
      if (R() < 0.02) { const ny = y + (R() < 0.5 ? -1 : 1); if (isW(x, ny) && isW(x, ny - 1)) f.y = ny + 0.5; }
      if (R() < 0.004) spark(f.x + f.dir, f.y - 1, 0, -0.35, [190, 225, 255], rr(20, 40));   // a little bubble
      // a nibble of weed now and then (it grows back)
      if (R() < 0.01) { const tx = x + f.dir; if (at(tx, y) === KELP) { setI(y * W + tx, WATER); spark(tx, y, f.dir * 0.2, -0.2, [120, 190, 120], rr(10, 20)); } }
      for (const h of sinks) { const dx = h.x - f.x, dy = h.y - f.y, d = Math.hypot(dx, dy) || 1; if (d < h.r) { f.x += dx / d * 1.2 - dy / d; f.y += dy / d * 1.2 + dx / d; if (d < 3) f.gone = true; } }
      if (!f.gone) out.push(f);
    }
    fish = out;
  }
  function splash(x, y) {
    // a crown of droplets from the surface where it went in
    for (let c = 0; c < 10; c++) {
      const sx = x + ((R() - 0.5) * 14) | 0; if (sx < 0 || sx >= W) continue;
      let sy = Math.max(1, y - 8); while (sy < H - 1 && grid[sy * W + sx] !== WATER) sy++; if (sy >= H - 1 || sy > y + 10) continue;
      const j = sy * W + sx; if (grid[j - W] !== E) continue;
      grid[j] = E; wakeAt(j); drop(sx, sy - 1, (sx - x) * 0.18 + (R() - 0.5) * 0.5, -(1.2 + R() * 1.4));
    }
    // fish nearby dart up to the surface and leap out
    for (const f of fish) if (!f.jump && !f.dash && Math.abs(f.x - x) < 60 && Math.abs(f.y - y) < 50 && R() < 0.75) { f.dash = true; f.dir = f.x < x ? -1 : 1; }
    for (const fr of frogs) if (!fr.hop && Math.abs(fr.x - x) < 40) fr.rest = 0;   // frogs startle too
  }
  function frogStep() {
    if (!frogs.length) return;
    const out = [];
    for (const f of frogs) {
      const x = f.x | 0, y = f.y | 0;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      if (hot(x, y)) { puff(f.x, f.y); continue; }
      let gone = false;
      for (const h of sinks) { const dx = h.x - f.x, dy = h.y - f.y, d = Math.hypot(dx, dy) || 1; if (d < h.r) { f.hop = null; f.x += dx / d * 1.2 - dy / d; f.y += dy / d * 1.2 + dx / d; if (d < 3) gone = true; } }
      if (gone) continue;
      if (f.hop) {
        const hp = f.hop; hp.t++; const k = Math.min(1, hp.t / hp.n);
        f.x = hp.x0 + (hp.x1 - hp.x0) * k; f.y = hp.y0 + (hp.y1 - hp.y0) * k - Math.sin(k * Math.PI) * hp.h;
        if (k >= 1) { f.hop = null; f.rest = 150 + R() * 300; }
        out.push(f); continue;
      }
      const below = at(x, y + 1);
      if (below === WATER) {   // in the water: paddle up and to an edge or pad, or give up after a while
        f.wet++; if (f.wet > 600) continue;
        if (isW(x, y - 1) || at(x, y - 1) === E) f.y -= 0.15;
        f.x += f.dir * 0.1; if (firm(at((f.x + f.dir) | 0, y))) { f.y -= 1; }
        out.push(f); continue;
      }
      f.wet = 0;
      if (!firm(below)) { f.y += 0.8; out.push(f); continue; }   // nothing under it: drop
      if (--f.rest > 0) { if (R() < 0.004) f.dir = -f.dir; out.push(f); continue; }
      // hop: look for a pad or firm ground a little way off with room above it
      let best = null;
      for (let tries = 0; tries < 12 && !best; tries++) {
        const tx = x + ((R() * 34) | 0) - 17; if (Math.abs(tx - x) < 4) continue;
        for (let ty = y - 10; ty < y + 10; ty++) { const g = at(tx, ty + 1); if (at(tx, ty) === E && at(tx, ty - 1) === E && (g === PAD || (firm(g) && g !== PAGE))) { best = [tx, ty]; break; } }
      }
      if (best) { f.dir = best[0] > x ? 1 : -1; f.hop = { x0: f.x, y0: f.y, x1: best[0] + 0.5, y1: best[1] + 0.5, h: 5 + Math.abs(best[0] - x) * 0.25, t: 0, n: 22 + Math.abs(best[0] - x) }; }
      else f.rest = 120;
      out.push(f);
    }
    frogs = out;
  }
  // what a black hole swallows colours its glow: the page draws the disc from the last few things it ate
  const DIET = { [WATER]: [70, 150, 230], [SNOW]: [235, 242, 255], [SAND]: [214, 182, 112], [FIRE]: [255, 140, 40], [EMBER]: [255, 110, 30], [LAVA]: [255, 90, 20], [ACID]: [140, 255, 70], [OIL]: [90, 70, 40], [STEAM]: [200, 210, 220], [SMOKE]: [90, 90, 95], [ASH]: [110, 105, 100], [PLANT]: [60, 160, 70], [ICE]: [170, 215, 240], [DIRT]: [130, 96, 62], [MUD]: [80, 58, 38], [GRAVEL]: [128, 124, 118], [FUME]: [150, 235, 90] };
  function eat(h, i) {
    const g = grid[i], c = g === PAGE || g === PIXEL || g === DRIP ? [colR[i] | 0, colG[i] | 0, colB[i] | 0] : DIET[g] || [190, 180, 255];
    if (!h.diet) h.diet = []; if ((h.ate & 3) === 0) { h.diet.push(c); if (h.diet.length > 24) h.diet.shift(); }
    setI(i, E); h.ate++;
  }
  function sinkStep() {
    for (const h of sinks) {
      h.t++; h.r = Math.min(h.max, h.r + h.grow);
      const r = h.r | 0, x0 = Math.max(0, h.x - r), x1 = Math.min(W - 1, h.x + r), y0 = Math.max(0, h.y - r), y1 = Math.min(H - 1, h.y + r), r2 = r * r;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = h.x - x, dy = h.y - y, d2 = dx * dx + dy * dy; if (d2 > r2) continue;
        const i = y * W + x, g = grid[i];
        if (g === E || g === SURF || g === WIRE || g === BULB || stamp[i] === tick || (g === PAGE && pristine[i])) continue;
        const d = Math.sqrt(d2);
        if (d < 2.5) { eat(h, i); continue; }
        if (R() > 0.3 + 8 / d) continue;   // the pull gets stronger nearer the middle
        const sp = d < 12 ? 1 : d < 40 ? 2 : 3, ux = dx / d, uy = dy / d;
        const tx = Math.round(x + (ux - uy * 0.85) * sp), ty = Math.round(y + (uy + ux * 0.85) * sp);
        if (tx < 0 || tx >= W || ty < 0 || ty >= H) continue;
        const j = ty * W + tx;
        if (grid[j] === E) swap(i, j);
        else if (R() < 0.08) eat(h, i);   // packed in tight: some just vanish on the way
      }
      for (const p of parts) {
        const dx = h.x - p.x, dy = h.y - p.y, d = Math.hypot(dx, dy) || 1; if (d > h.r) continue;
        const f = Math.min(1.2, 9 / d); p.vx = p.vx * 0.92 + (dx / d - dy / d * 0.9) * f; p.vy = p.vy * 0.92 + (dy / d + dx / d * 0.9) * f;
        if (d < 3) { p.life = 0; p.kind = 0; }   // gone: no landing, no firework burst
      }
    }
    if (sinks.length) sinks = sinks.filter(h => h.t < h.life);
  }  // Water finds its level (2026-11-20, user picked "water that slopes"): cells only spread along their own surface,
  // so a pool split by a word or a shelf but joined underneath stayed slanted. A few times a step, a cell on top of
  // some water looks through the water it's joined to (a small flood search) for the lowest open surface; if that's
  // at least two cells lower, the cell moves there. Over a few seconds both sides even out, and nothing is added or lost.
  let lvSeen = null, lvGen = 0, lvQ = null, lvMoves = 0, lvSteps = 0, lvMiss = 0;
  function levelStep() {
    lvSteps++;
    if (Math.abs(opts.tilt || 0) > 0.1) return;   // tilted on purpose: let it lean
    // calm water (searches keep finding nothing): look only every 8th step until something moves again
    if (lvMiss > 6 && (lvSteps & 7)) return;
    if (!lvSeen || lvSeen.length !== N) { lvSeen = new Uint32Array(N); lvQ = new Int32Array(2048); lvGen = 0; }
    for (let tries = 0, found = 0; tries < 300 && found < 2; tries++) {
      // a random cell; if it's water, climb to the top of that water (under a lily pad counts: the pad settles a little)
      const r0 = (R() * N) | 0; if (grid[r0] !== WATER) continue;
      const x0 = r0 % W; let y0 = (r0 / W) | 0;
      while (y0 > 1 && grid[(y0 - 1) * W + x0] === WATER) y0--;
      const up = grid[(y0 - 1) * W + x0]; if (y0 < 1 || (up !== E && up !== PAD)) continue;
      found++;
      // flood through the water joined to this cell (up to 2048 cells) and find the lowest open surface
      if (++lvGen === 0xffffffff) { lvSeen.fill(0); lvGen = 1; }
      const src = y0 * W + x0; let qh = 0, qt = 0, best = -1, bestY = y0 + 1;
      lvQ[qt++] = src; lvSeen[src] = lvGen;
      while (qh < qt) {
        const i = lvQ[qh++], y = (i / W) | 0, x = i - y * W;
        if (y > bestY && grid[i - W] === E) { best = i; bestY = y; }
        if (qt > 2044) continue;
        if (x > 0 && grid[i - 1] === WATER && lvSeen[i - 1] !== lvGen) { lvSeen[i - 1] = lvGen; lvQ[qt++] = i - 1; }
        if (x < W - 1 && grid[i + 1] === WATER && lvSeen[i + 1] !== lvGen) { lvSeen[i + 1] = lvGen; lvQ[qt++] = i + 1; }
        if (y < H - 1 && grid[i + W] === WATER && lvSeen[i + W] !== lvGen) { lvSeen[i + W] = lvGen; lvQ[qt++] = i + W; }
        if (y > 1 && grid[i - W] === WATER && lvSeen[i - W] !== lvGen) { lvSeen[i - W] = lvGen; lvQ[qt++] = i - W; }
      }
      if (best < 0) { lvMiss++; continue; }
      lvMiss = 0;
      const a = best - W;
      grid[a] = WATER; life[a] = life[src]; shade[a] = shade[src]; pristine[a] = 0; wakeAt(a);
      grid[src] = E; life[src] = 0; wakeAt(src); lvMoves++;
    }
  }
  // Rigid worlds only. levelStep's short search can't see across a wide pool, so a displaced hump stayed for minutes.
  // Flood the whole body of water and move its highest surface cells onto its lowest ones: nothing is added or lost.
  let poolSeen = null, poolQ = null, poolGen = 0, poolCalm = false;
  function levelPool() {
    if (Math.abs(opts.tilt || 0) > 0.1 || simulationSteps % (poolCalm ? 15 : 2)) return;
    if (!poolSeen || poolSeen.length !== N) { poolSeen = new Uint32Array(N); poolQ = new Int32Array(N); poolGen = 0; }
    let src = -1;
    for (let n = 0; n < 300 && src < 0; n++) { const i = (R() * N) | 0; if (grid[i] === WATER) src = i; }
    if (src < 0) { poolCalm = true; return; }
    poolGen++;
    const tops = []; let head = 0, tail = 0;
    const visit = i => { if (grid[i] === WATER && poolSeen[i] !== poolGen) { poolSeen[i] = poolGen; poolQ[tail++] = i; } };
    visit(src);
    while (head < tail) {
      const i = poolQ[head++], x = i % W;
      if (x > 0) visit(i - 1);
      if (x < W - 1) visit(i + 1);
      if (i + W < N) visit(i + W);
      if (i >= W) { visit(i - W); if (grid[i - W] === E) tops.push([((i / W) | 0) + R() * 0.9, i]); }
    }
    tops.sort((a, b) => a[0] - b[0]);
    let moves = 0;
    // Water thrown up by a floating body runs off its top, back into the pool around it.
    const level = tops.length ? tops[tops.length >> 1][0] | 0 : 0;
    for (const i of rigid.footprint) {
      if (moves >= 48 || tops.length < 2) break;
      if (grid[i] !== SURF || i < 4 * W || grid[i - W] !== WATER) continue;
      let j = i - W; while (i - j < 3 * W && grid[j - W] === WATER) j -= W;
      if (grid[j - W] !== E || ((j / W) | 0) >= level) continue;
      const to = tops.pop()[1] - W;
      if (grid[to] === E && to !== j - W) { swap(j, to); moves++; }
    }
    for (let hi = 0, lo = tops.length - 1; hi < lo && moves < 48; hi++, lo--) {
      if ((tops[lo][0] | 0) - (tops[hi][0] | 0) < 2) break;
      swap(tops[hi][1], tops[lo][1] - W); moves++;
    }
    poolCalm = !moves;
  }
  // Rigid worlds only: a lump of ice that nothing holds up falls in one piece. Ice touching the page, a wire or
  // the stage stays (icicles, frost); ice on water floats where it is.
  let iceFalling = false, iceSpeed = 0, iceSeen = null;
  // Water sinks into the crumbs and ash under it, down to the page below, and puts out what glows in there.
  function soak() {
    if (simulationSteps % 4) return;
    const contact = new Set();
    for (let w=grid.indexOf(WATER); w>=0; w=grid.indexOf(WATER,w+1)) {
      const x=w%W, i=w+W;
      if (x && grid[w-1]===PAGE) contact.add(w-1);
      if (x<W-1 && grid[w+1]===PAGE) contact.add(w+1);
      if (grid[w-W]===PAGE) contact.add(w-W);
      if (grid[i]===PAGE) contact.add(i);
      const t = grid[i]; if (t !== PIXEL && t !== ASH && t !== EMBER) continue;
      for (let j = i, d = 0; j < N && d < 60; j += W, d++) {
        const m = grid[j];
        if (m === EMBER) { if (R() < 0.5) { edge[j] = 0; hole[j] = 1; setI(j, PIXEL, rr(170, 215)); colR[j] = 70; colG[j] = 62; colB[j] = 56; if (R() < 0.25) spark(j % W, i / W | 0, 0, -0.5, [190, 195, 200], rr(20, 50), 7); } }
        else if (m === PAGE) { contact.add(j); break; }
        else if (m !== PIXEL && m !== ASH && m !== WATER) break;
        if (m !== WATER) moisture[j] = Math.min(255, moisture[j] + 70);
      }
    }
    // One dose per exposed cell, including corners.
    for (const i of contact) {
      const rate = UPTAKE[els[owner[i]]?.material];
      if (!rate) continue;
      moisture[i] = Math.min(255, moisture[i] + Math.ceil(rate * (1 - Math.max(0,moisture[i]-(rate===8?128:0))/320)));
      damp.add(i);
    }
    // Loose crumbs and ash dry independently of the page.
    for (let k = N >> 6; k > 0; k--) {
      const j = (R()*N)|0;
      if (grid[j] !== PAGE && moisture[j]) moisture[j] = Math.max(0,moisture[j]-12);
    }
    if (simulationSteps % 8) return;
    // Transfer moisture down the gradient, debiting the donor. Apply together
    // so a splash cannot travel multiple cells in a single pass.
    const delta = new Map();
    for (const i of damp) {
      if (grid[i] !== PAGE || !moisture[i]) { damp.delete(i); continue; }
      const x = i % W, m = moisture[i];
      if (m < 16) continue;
      for (const [dx,dy] of N8) {
        if (x+dx < 0 || x+dx >= W) continue;
        const j = i+dx+dy*W;
        if (grid[j] !== PAGE || owner[j] !== owner[i]) continue;
        const flux = Math.floor((m-moisture[j]) / (dx && dy ? 32 : 16));
        if (flux <= 0) continue;
        delta.set(i,(delta.get(i)||0)-flux);
        delta.set(j,(delta.get(j)||0)+flux);
      }
    }
    for (const [i,change] of delta) { moisture[i] += change; damp.add(i); }
    const list = [];
    for (const i of damp) {
      if (!contact.has(i)) moisture[i]--;
      if (!moisture[i]) damp.delete(i);
      else if (moisture[i] >= 32 && list.length < 120000) list.push(i*16+(moisture[i]>>4));
    }
    if (list.length || wetCells.length) { wetCells = list; wetFresh = true; }
  }
  const UPTAKE = { paper: 8, ink: 6, panel: 4, legacy: 5, wood: 2 };
  const damp = new Set();
  let wetCells = [], wetFresh = false;
  function iceStep() {
    if (!iceFalling && simulationSteps % 12) return;
    if (!iceSeen || iceSeen.length !== N) iceSeen = new Uint8Array(N);
    const lumps = [];
    for (let i0 = grid.indexOf(ICE); i0 >= 0; i0 = grid.indexOf(ICE, i0 + 1)) {
      if (grid[i0] !== ICE || iceSeen[i0]) continue;
      const lump = [i0]; iceSeen[i0] = 1; let held = false;
      for (let q = 0; q < lump.length; q++) {
        const i = lump[q], x = i % W;
        if (i + W >= N) held = true;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j < 0 || j >= N) continue;
          const t = grid[j];
          if (t === ICE) { if (!iceSeen[j]) { iceSeen[j] = 1; lump.push(j); } }
          else if (t !== E && !gas[t] && (j === i + W || !(fluid[t] || soft[t]))) held = true;
        }
      }
      if (!held) lumps.push(lump);
      else for (const i of lump) iceSeen[i] = 2;
    }
    iceSeen.fill(0);
    iceFalling = lumps.length > 0;
    iceSpeed = iceFalling ? Math.min(6, iceSpeed + 0.12) : 0;
    for (const lump of lumps) {
      lump.sort((a, b) => b - a);
      for (let n = Math.max(1, Math.round(iceSpeed)); n > 0; n--) {
        if (lump.some(i => i + W >= N || (grid[i + W] !== E && grid[i + W] !== ICE && !gas[grid[i + W]]))) break;
        for (let k = 0; k < lump.length; k++) { swap(lump[k], lump[k] + W); lump[k] += W; }
      }
    }
  }
  // Cadence (2026-11-20): Havoc's fan. A cone of air from (x, y) along (dx, dy): loose matter in it (fire, smoke, snow,
  // sand, water, ash, pixels, burnt page) is pushed a cell along, more often near the fan; flying sparks speed up.
  let gusts = [];
  const STILL = new Uint8Array(40);
  function gustStep() {
    STILL[E] = STILL[SURF] = STILL[WIRE] = STILL[BULB] = STILL[STONE] = STILL[WOOD] = STILL[GLASS] = STILL[KELP] = STILL[PLANT] = 1;
    for (const g of gusts) {
      g.t++;
      const L = g.len, x0 = Math.max(0, Math.floor(Math.min(g.x, g.x + g.dx * L) - L * 0.6)), x1 = Math.min(W - 1, Math.ceil(Math.max(g.x, g.x + g.dx * L) + L * 0.6));
      const y0 = Math.max(0, Math.floor(Math.min(g.y, g.y + g.dy * L) - L * 0.6)), y1 = Math.min(H - 1, Math.ceil(Math.max(g.y, g.y + g.dy * L) + L * 0.6));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W + x, m = grid[i]; if (STILL[m] || stamp[i] === tick || (m === PAGE && pristine[i])) continue;
        const rx = x - g.x, ry = y - g.y, along = rx * g.dx + ry * g.dy; if (along < 0 || along > L) continue;
        const side = Math.abs(-rx * g.dy + ry * g.dx); if (side > g.wid * (0.35 + along / L)) continue;
        const light = gas[m] || m === FIRE || m === SNOW || m === ASH || m === EMBER;
        if (R() > (light ? 0.9 : 0.35) * (1 - along / L * 0.7)) continue;
        const tx = Math.round(x + g.dx * (light ? 2 : 1) + (R() - 0.5) * 0.8), ty = Math.round(y + g.dy * (light ? 2 : 1) + (R() - 0.5) * 0.8);
        if (tx < 0 || tx >= W || ty < 0 || ty >= H) continue;
        const j = ty * W + tx; if (grid[j] === E) swap(i, j);
      }
      for (const p of parts) {
        const rx = p.x - g.x, ry = p.y - g.y, along = rx * g.dx + ry * g.dy; if (along < 0 || along > L) continue;
        if (Math.abs(-rx * g.dy + ry * g.dx) > g.wid * (0.35 + along / L)) continue;
        p.vx += g.dx * 0.35; p.vy += g.dy * 0.35;
      }
    }
    if (gusts.length) gusts = gusts.filter(g => g.t < g.life);
  }
  function step() {
    tick = (tick % 255) + 1; swT++;
    const ltr = tick & 1;
    seep();
    fireCount = 0;
    if (sinks.length) sinkStep();
    if (gusts.length) gustStep();
    if (!headless) { ecoStep(); fishStep(); frogStep(); }
    if (rigid) { levelPool(); iceStep(); soak(); shed(); crumbleChar(); } else levelStep();
    for (let y = H - 1; y >= 0; y--) {
      const rowC = (y >> CS) * CW;
      for (let kc = 0; kc < CW; kc++) {
        const cx = ltr ? kc : CW - 1 - kc, ci = rowC + cx;
        if (!awake[ci]) continue;
        const x0 = cx << CS, x1 = Math.min(W, x0 + CSZ);
        for (let kk = x0; kk < x1; kk++) {
          const x = ltr ? kk : x1 - 1 - (kk - x0), i = y * W + x, m = grid[i];
          if (m === E || m >= firstFixed || m === STONE || m === WOOD || m === PAGE || m === WIRE || m === SURF || stamp[i] === tick) continue;
          if (KEEP[m] || (life[i] && (m === SAND || m === GLASS))) {
            awakeNext[ci] = 1; if (cx > 0) awakeNext[ci - 1] = 1; if (cx < CW - 1) awakeNext[ci + 1] = 1; if (ci >= CW) awakeNext[ci - CW] = 1;
          }
          switch (m) {
            case SAND: {
              if (tAt(x, y) > 900 && R() < 0.02) { set(x, y, GLASS, 255); break; }
              if (life[i] > 60) heatTo(x, y, 150 + life[i] * 2, 0.01);
              if (life[i]) {
                life[i] = life[i] > 2 ? life[i] - 2 : 0;
                if (life[i] > 110) { const j = randN(x, y); if (j >= 0 && grid[j] === SAND) melt(j, life[i] >> 4); }
              }
              powder(i, x, y, m); break;
            }
            case ASH: powder(i, x, y, m); break;
            case DIRT: {
              // dry earth: piles like sand, and soaks up water it touches into mud
              const j = randN(x, y);
              if (j >= 0 && grid[j] === WATER && R() < 0.25) { if (R() < 0.7) setI(j, E); set(x, y, MUD, 255); break; }
              // damp from wet mud next to it: rain soaks in a few cells, not just the top crust
              if (j >= 0 && grid[j] === MUD && life[j] > 200 && R() < 0.02) { set(x, y, MUD, life[j] - 70); break; }
              powder(i, x, y, m); break;
            }
            case GRAVEL: {
              // loose stones: heavy, sink through water, and pile steeper than sand because they lock together
              if (fall(i, m, x, y + 1)) break;
              if (R() < 0.45) break;
              const d = leanDir(); if (fall(i, m, x + d, y + 1)) break; fall(i, m, x - d, y + 1); break;
            }
            case MUD: {
              // wet earth: life is how wet it is. Water keeps it wet, warmth and time dry it back to earth.
              const j = randN(x, y), t = j >= 0 ? grid[j] : E;
              if (t === WATER) {
                life[i] = 255;
                // it drinks the water and passes it down: the dirt under a wet patch turns to mud too, so rain soaks in
                if (R() < 0.06) { setI(j, E); for (let k = 1; k <= 4 && y + k < H; k++) { const jj = i + k * W, tt = grid[jj]; if (tt === DIRT) { setI(jj, MUD, 230); break; } if (tt !== MUD) break; } }
              }
              else if (t === FIRE || t === LAVA || t === EMBER) { life[i] = life[i] > 12 ? life[i] - 12 : 0; }
              else if (R() < 0.06) { const warm = tAt(x, y); life[i] = life[i] > 0 ? life[i] - (warm > 40 ? 3 : 1) : 0; }
              if (life[i] === 0) { set(x, y, DIRT, 0); break; }
              // thick: it falls, slumps slowly, and only creeps sideways while it's really wet
              if (R() < 0.35) break;
              if (fall(i, m, x, y + 1)) break;
              const d = leanDir();
              if (R() < 0.3 && fall(i, m, x + d, y + 1)) break;
              if (life[i] > 170 && R() < 0.05 && y + 1 < H && grid[i + W] !== E) fall(i, m, x + d, y);
              break;
            }
            case WATER: {
              // over a burnt-through patch of a wall, water seeps out the back of the page
              if (opts.materialAware && burntAt[i] && layer[i] === 1 && wallBox[boxOf[i]] && R() < 0.08) { set(x, y, E); break; }   // was .015: a burnt hole held water like a tray
              // water soaks into dry earth it touches (from this side too: a settled heap of dirt is asleep)
              // Keep the same random draw for seeded worlds without yard terrain.
              { const j = randN(x, y); if (!headless && j >= 0 && grid[j] === DIRT && R() < 0.2) { setI(j, MUD, 255); if (R() < 0.7) { set(x, y, E); break; } } }
              // Rain on snow (2026-12-22, user: melt it): water soaks down into a drift and melts what it touches, and the
              // meltwater runs off. Before, rain sat on top of the snow like a blue blanket and mixed into confetti.
              // Each drop carries a little warmth (life counts what it has used): it melts at most three cells, and meltwater
              // is born cold, or one shower turned a whole drift to water in seconds.
              if (opts.materialAware && y + 1 < H && life[i] < 3) {
                const b = i + W;
                if (grid[b] === SNOW) { if (R() < 0.3) { setI(b, WATER, 3); life[i]++; wakeAt(b); } else if (R() < 0.4) { swap(i, b); break; } }
                else { const j = randN(x, y); if (j >= 0 && grid[j] === SNOW && R() < 0.1) { setI(j, WATER, 3); life[i]++; wakeAt(j); } }
              }
              const t = tAt(x, y);
              // A lot of water beats a fire: in the playground each cell soaks up heat as it falls, so a stream
              // cools the air ahead of it and lands, instead of boiling away at the first touch.
              if (t > 100 && opts.materialAware) { heatTo(x, y, 70, 0.22); if (R() < 0.012) { set(x, y, STEAM, rr(120, 220)); break; } }
              else if (t > 100 && R() < 0.06) { set(x, y, STEAM, rr(120, 220)); heatTo(x, y, t - 60, 0.2); break; }
              if (t > 30) heatTo(x, y, 20, 0.004);
              if (t < -3 && R() < 0.01) { const j = randN(x, y); if (j >= 0 && (grid[j] === ICE || (grid[j] === SNOW && !opts.materialAware))) { set(x, y, ICE); break; } }   // Havoc: water running into a drift melts it rather than freezing into a hanging slab of ice (2026-12-23 recording)
              if (!rigid?.sealed && y > 0 && grid[i - W] === E && R() < 0.0004) { grid[i] = E; break; }
              if (opts.snowing && y > 0 && y < H - 1 && grid[i + W] === E && R() < 0.15 && hangsFromLights(x, y)) { set(x, y, ICE); break; }
              // Interior cells still exchange heat and change phase. No
              // contact, splash or movement is possible inside a full pool.
              if (rigid && !fv[i] && x>0 && x+1<W &&
                  grid[i-W]===WATER && grid[i+W]===WATER &&
                  grid[i-1]===WATER && grid[i+1]===WATER &&
                  grid[i+W-1]===WATER && grid[i+W+1]===WATER) break;
              if(opts.materialAware){
                for(const [dx,dy] of CARDINAL){const nx=x+dx,ny=y+dy;if(nx<0||nx>=W||ny<0||ny>=H)continue;const j=ny*W+nx;
                  if(grid[j]===EMBER||grid[j]===FIRE){quench(j);break;}
                  if(!rigid && grid[j]===PAGE)moisture[j]=Math.min(255,moisture[j]+8);
                }
              }
              liquid(i, x, y, m, 8); break;
            }
            case BULB: {
              const br = bulbs[life[i]] ? bulbs[life[i]].br : 0;
              if (br > 0.4) heatTo(x, y, 34, 0.0006);
              if (br > 0.4 && R() < 0.02) { const j = randN(x, y); if (j >= 0 && grid[j] === SNOW && R() < 0.25) setI(j, WATER); }
              break;
            }
            case OIL: liquid(i, x, y, m, 3); break;
            case GLASS: {
              if (life[i]) {
                heatTo(x, y, 100 + life[i] * 2, 0.01);
                if (life[i] > 140) { const j = randN(x, y); if (j >= 0 && grid[j] === SAND) melt(j, 9); }
                life[i] = life[i] > 2 ? life[i] - 2 : 0;
              }
              break;
            }
            case SNOW: {
              const j = randN(x, y);
              if (j >= 0) {
                const t = grid[j];
                if ((t === FIRE || t === EMBER || t === LAVA) && R() < 0.3) { set(x, y, WATER); break; }
                if (t === STEAM && R() < 0.1) { set(x, y, WATER); break; }
                // snow sitting in water goes slushy and melts (slowly), so a drift in a puddle doesn't float about as confetti
                if (t === WATER && R() < (opts.materialAware ? 0.05 : 0.004)) { set(x, y, WATER, 3); break; }
              }
              // Havoc: snow piled on a pool sinks into it as slush and melts there, so a drift doesn't stand on the water like a
              // mountain (2026-12-23)
              if (opts.materialAware && y + 1 < H && grid[i + W] === WATER) { if (R() < 0.12) { set(x, y, WATER, 3); break; } if (R() < 0.35) { swap(i, i + W); break; } }
              { const t = tAt(x, y); if (t > 2 && R() < (t - 2) * 0.0004) { set(x, y, WATER); break; } }
              if (!opts.materialAware && y > 2 && grid[i - W] === SNOW && grid[i - 2 * W] === SNOW && grid[i - 3 * W] === SNOW && R() < 0.00025) { set(x, y, ICE); break; }   // Havoc draws snow as smooth drifts: ice specks inside them looked like stubble
              // a pillar with open air three cells down beside it always slides, whatever the dice say: a tall column of
              // snow used to stand forever, because a pile that isn't moving goes to sleep before a rare slump comes up
              { let slid = false; for (const dd of [1, -1]) { const nx = x + dd; if (nx >= 0 && nx < W && y + 4 < H && grid[i + dd] === E && grid[i + W + dd] === E && grid[i + 2 * W + dd] === E && grid[i + 3 * W + dd] === E && grid[i + W] !== E && fall(i, m, nx, y + 1)) { slid = true; break; } } if (slid) break; }
              // A face of poured snow tumbles: a cell on a slope with open air beside and below it rolls down the slope
              // instead of creeping one diagonal step. Creeping, a tall heap took minutes to settle and looked like a tower;
              // the chunk stays awake while it can still roll, since a quiet step would put a steep face to sleep.
              if (opts.materialAware && y >= 3 && y + 1 < H && grid[i + W] !== E) {
                const sd = x > 0 && grid[i - 1] === E && grid[i + W - 1] === E ? (x + 1 < W && grid[i + 1] === E && grid[i + W + 1] === E && R() < 0.5 ? 1 : -1)
                  : x + 1 < W && grid[i + 1] === E && grid[i + W + 1] === E ? 1 : 0;
                // only on a slope that goes on up: the pile stands at least three cells higher two cells in. A thin cap on a ledge
                // keeps its sticky edge
                const ix = x - 2 * sd;
                if (sd && ix >= 0 && ix < W && grid[i - 3 * W - 2 * sd] === SNOW) {
                  awakeNext[ci] = 1; if (cx > 0) awakeNext[ci - 1] = 1; if (cx < CW - 1) awakeNext[ci + 1] = 1; if (ci >= CW) awakeNext[ci - CW] = 1;
                  if (R() < 0.8) { let px = x, py = y, at = i;
                    for (let k = 0; k < 16 && py + 1 < H; k++) {
                      const dn = at + W, dg = at + W + sd;
                      if (grid[dn] === E) { swap(at, dn); at = dn; py++; }
                      else if (px + sd >= 0 && px + sd < W && grid[dg] === E && grid[at + sd] === E) { swap(at, dg); at = dg; py++; px += sd; }
                      else break;
                    }
                    break; }
                }
              }
              if (R() < (opts.materialAware ? 0.2 : 0.45)) break;
              if (life[i] === 1 && y + 1 < H && (grid[i + W] === WIRE || grid[i + W] === BULB) && R() < (opts.snowEverywhere ? 0.85 : 0.35)) {
                let moved = false;
                for (let k = 2; k < 14 && y + k < H; k++) { const jj = i + k * W, t = grid[jj]; if (t === E) { swap(i, jj); moved = true; break; } if (t !== WIRE && t !== BULB) break; }
                if (moved) break;
              }
              const d = windSide();
              if (Math.abs(wind) > 0.15 && R() < Math.abs(wind) * 0.3) {
                const nx = x + (wind > 0 ? 1 : -1);
                if (nx >= 0 && nx < W && grid[y * W + nx] === E) { swap(i, y * W + nx); break; }
              }
              if (R() < 0.35 && fall(i, m, x + d, y + 1)) break;
              if (fall(i, m, x, y + 1)) break;
              // Snow sloughs down either exposed slope, not just the windward side, but it's sticky: packed in by
              // neighbours it holds a steeper face than sand, so it caps ledges and builds drifts instead of flattening
              const packed = (x > 0 && grid[i - 1] === SNOW) + (x + 1 < W && grid[i + 1] === SNOW);
              // Havoc's piles are made by pouring, not by a light fall, so there an open face gives way much sooner:
              // sticky enough to cap a ledge, not enough to stand as a tower
              const slump = opts.materialAware ? (packed === 2 ? 0.07 : packed === 1 ? 0.6 : 0.9) : (packed === 2 ? 0.07 : packed === 1 ? 0.2 : 0.45);
              if (R() < slump && fall(i, m, x + d, y + 1)) break;
              if (R() < slump * 0.8 && fall(i, m, x - d, y + 1)) break;
              if (life[i] === 1 && !opts.snowEverywhere && y > lightsBottom) { grid[i] = E; break; }
              const wy = wireY[x];
              if (wy > 0 && y < wy && wy - y > (opts.snowEverywhere ? 9 : 5) && R() < 0.15) {
                // Shed excess snow down the sides instead of deleting it in the air.
                if (!fall(i, m, x + d, y + 1)) fall(i, m, x - d, y + 1);
              }
              break;
            }
            case ICE: {
              { const t = tAt(x, y); if (t > 6 && R() < (t - 6) * 0.0002) { set(x, y, WATER); break; } }
              const j = randN(x, y);
              if (j >= 0 && grid[j] === WATER && (!opts.materialAware || tAt(j%W,Math.floor(j/W))<0) && R() < 0.004) setI(j, ICE);
              break;
            }
            case FIRE: {
              if (underPool(x, y)) { set(x, y, STEAM, rr(40, 90)); break; }
              fireCount++;
              if (opts.materialAware && backing(i)) {
                // the panel behind is fuel: it feeds the flame, catches next door, and chars through to the page behind
                if (life[i] < 34 && R() < 0.55) life[i]++;
                if (R() < 0.07) { const n = N8[(R() * 8) | 0], nx = x + n[0], ny = y + n[1]; if (nx >= 0 && nx < W && ny >= 0 && ny < H) { const j = ny * W + nx; if (grid[j] === E && backing(j)) setI(j, FIRE, rr(18, 36)); } }
                if (R() < 0.05) {
                  // char spreads as a patch, not a sprinkle: the cell goes, and so do most of its wall neighbours
                  hole[i] = 1; burntAt[i] = (simulationSteps & 0xffff) || 1; if (crumbs.length < 30000) crumbs.push(i);
                  for (const n of N8) { const nx = x + n[0], ny = y + n[1]; if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue; const j = ny * W + nx; if (backing(j) && R() < 0.6) { hole[j] = 1; burntAt[j] = burntAt[i]; wakeAt(j); if (crumbs.length < 30000) crumbs.push(j); } }
                  // fill the pinholes: a bit of wall mostly surrounded by char goes too, so the burn reads as one sheet
                  for (let yy = Math.max(1, y - 3); yy <= Math.min(H - 2, y + 3); yy++) for (let xx = Math.max(1, x - 3); xx <= Math.min(W - 2, x + 3); xx++) {
                    const j = yy * W + xx; if (!backing(j)) continue;
                    let c = 0; for (const n of N8) if (burntAt[j + n[1] * W + n[0]]) c++;
                    if (c >= 4) { hole[j] = 1; burntAt[j] = burntAt[i]; wakeAt(j); if (crumbs.length < 30000) crumbs.push(j); }
                  }
                  // the burn eats through the panel's rim too, so a patch that reaches the edge opens the tray and it spills
                  for (const n of N8) for (let k = 1; k <= 2; k++) { const nx = x + n[0] * k, ny = y + n[1] * k; if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                    const j = ny * W + nx; if (grid[j] === PAGE && layer[j] === 1 && wallBox[boxOf[j]] && R() < 0.7) { set(nx, ny, E); burntAt[j] = burntAt[i]; if (crumbs.length < 30000) crumbs.push(j); } }
                }
              }
              if (life[i] <= 1) { if (R() < 0.3) set(x, y, SMOKE, rr(60, 150)); else grid[i] = E; break; }
              life[i]--;
              heatTo(x, y, 650, 0.04);
              let out = false;
              for (let n = 0; n < 8; n++) {
                const nx = x + N8[n][0], ny = y + N8[n][1];
                if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
                const j = ny * W + nx, t = grid[j];
                if (t === WOOD || t === PAGE || t === PLANT || t === POWDER || t === PIXEL) heat(j, t, 1);
                else if (t === OIL && R() < 0.25) set(nx, ny, FIRE, rr(30, 60));
                else if (t === ICE && R() < 0.05) set(nx, ny, WATER);
                else if (t === SAND) melt(j, 12);
                else if (t === SNOW && R() < 0.15) set(nx, ny, WATER);
                else if (t === WATER && opts.materialAware) { if (R() < 0.05) { set(nx, ny, STEAM, rr(150, 250)); heatTo(nx, ny, 100, 0.12); } out = true; break; }   // the playground: water wins, the flame goes out and most of the water stays
                else if (t === WATER && R() < (opts.compact ? 0.03 : 0.25)) { set(nx, ny, STEAM, rr(150, 250)); heatTo(nx, ny, 100, 0.12); out = true; break; }   // ambient (compact): meltwater runs off instead of boiling
              }
              if (out) { if (opts.materialAware) hiss(); set(x, y, STEAM, rr(60, 120)); break; }
              gasMove(i, x, y, m, 0.75);
              break;
            }
            case EMBER: {
              if (rigid && edge[i]) { burnEdge(i, x, y); break; }
              if (underPool(x, y)) { if (R() < .15) smother(i); break; }
              if (drowned(x, y)) { set(x, y, R() < 0.5 ? ASH : E); if (R() < 0.3 && y > 0 && grid[i - W] === E) set(x, y - 1, STEAM, rr(40, 90)); hiss(); break; }
              fireCount++;
              if (life[i] <= 1) { if (R() < 0.3) set(x, y, ASH); else grid[i] = E; break; }
              life[i]--;
              heatTo(x, y, 600, 0.03);
              if (R() < (opts.materialAware ? .16 : .45)) {
                const d = UP5[(R() * 5) | 0], nx = x + d[0], ny = y + d[1];
                if (nx >= 0 && nx < W && ny >= 0 && grid[ny * W + nx] === E) {
                  if (R() < 0.05) set(nx, ny, SMOKE, rr(60, 150)); else set(nx, ny, FIRE, rr(10, 30));
                }
              }
              for (let k2 = 0; k2 < 2; k2++) {
                const j = randN(x, y); if (j < 0) continue;
                const t = grid[j];
                if (t === WOOD || t === PAGE || t === PLANT || t === POWDER || t === PIXEL) heat(j, t, 2);
                else if (t === OIL && R() < 0.4) setI(j, FIRE, rr(30, 60));
                else if (t === SAND) melt(j, 10);
                else if ((t === ICE && R() < 0.1) || (t === SNOW && R() < 0.4)) setI(j, WATER);
                else if (t === WATER && R() < 0.3) { setI(j, STEAM, rr(150, 250)); set(x, y, WOOD, 230); break; }
              }
              break;
            }
            case STEAM: {
              if (life[i] <= 1) { if (R() < 0.45) set(x, y, WATER); else grid[i] = E; break; }
              life[i]--;
              const temp = tAt(x, y);
              if (temp < 15 && life[i] > 2) life[i]--;
              // Condense on cold solid surfaces; the resulting drop uses ordinary liquid physics.
              if (temp < 25 && y > 0 && R() < 0.035) {
                const ceiling = grid[i - W];
                if (ceiling === GLASS || ceiling === STONE || ceiling === ICE || ceiling === PAGE || ceiling === WOOD) { set(x, y, WATER); break; }
              }
              const j = randN(x, y);
              if (j >= 0 && (grid[j] === ICE || grid[j] === SNOW) && R() < 0.15) { set(x, y, WATER); break; }
              gasMove(i, x, y, m, 0.8);
              break;
            }
            case SMOKE: {
              if (life[i] <= 1) { grid[i] = E; break; }
              life[i]--;
              if (R() < 0.6) gasMove(i, x, y, m, rigid ? .72 : .55);
              break;
            }
            case PLANT: {
              const j = randN(x, y); if (j < 0) break;
              const t = grid[j];
              if (t === WATER) { setI(j, E); life[i] = Math.min(80, life[i] + 14); }
              else if (t === SNOW && R() < 0.3) { setI(j, E); life[i] = Math.min(80, life[i] + 6); }
              else if (t === PLANT) { const a = (life[i] + life[j]) >> 1; life[j] = life[i] + life[j] - a; life[i] = a; }
              else if (t === E && life[i] >= 2 && R() < 0.08 && canHold(j)) {
                const give = (life[i] - 1) >> 1; life[i] -= give + 1;
                setI(j, PLANT, give); if (R() < 0.05) shade[j] = 255;
              }
              break;
            }
            case ACID: {
              const j = randN(x, y);
              if (j >= 0) {
                const t = grid[j];
                // acid meets fire (2026-12-23, user: they should react to something really messed up): a green fireball,
                // burning acid flung everywhere, then poison smoke rolling off
                if (opts.materialAware && (t === FIRE || t === EMBER || t === LAVA) && R() < 0.4) { toxicFlash(x, y); break; }
                const eats = t === PAGE || t === WOOD || t === PLANT || t === KELP || t === SNOW || t === ICE || t === ASH || t === POWDER || t === PIXEL || t === DRIP || (t === SAND && R() < 0.3) || (t === STONE && R() < 0.12);
                if (eats && R() < (opts.materialAware&&t===PAGE?(({glass:.005,metal:.025,stone:.01,plastic:.08,wood:.25,paper:.5,ink:.5})[els[owner[j]]?.material]??.3):.3)) { setI(j, R() < 0.5 ? FUME : E, rr(40, 90)); if (R() < 0.3) { set(x, y, FUME, rr(40, 90)); break; } }
                else if (t === WATER && R() < 0.004) { set(x, y, WATER); break; }
              }
              liquid(i, x, y, m, 4); break;
            }
            case FUME: { if (life[i] <= 1) { grid[i] = E; break; } life[i]--;
              // thick poison smoke blackens and eats at what it drifts over
              if (opts.materialAware && life[i] > 90 && R() < 0.05) { const j = randN(x, y); if (j >= 0) { const t = grid[j]; if (t === PAGE) { char(j, 3); pristine[j] = 0; wakeAt(j); } else if ((t === PLANT || t === KELP) && R() < 0.3) setI(j, E); } }
              if (R() < 0.7) gasMove(i, x, y, m, life[i] > 120 ? 0.35 : 0.6); break; }
            case POWDER: { if (tAt(x, y) > 220 && R() < 0.3) { explode(x, y, 4); break; } powder(i, x, y, m); break; }
            // Cadence: a picture's pixels pour like sand; very hot ones melt into colour that runs, and set again as it cools
            case PIXEL: { if (tAt(x, y) > 420 && R() < 0.2) { grid[i] = DRIP; life[i] = rr(90, 220); wakeAt(i); break; }
              // falling, a picture's pixels scatter a little sideways: straight down, a face poured off in vertical stripes
              if (opts.materialAware && y + 1 < H && grid[i + W] === E && R() < 0.22) { const d = R() < 0.5 ? -1 : 1; if (fall(i, m, x + d, y + 1)) break; }
              powder(i, x, y, m); break; }
            case HOLO: { powder(i, x, y, m); if (R() < 0.02) wakeAt(i); break; }   // stays awake a little, so it keeps catching the light
            case PAD: {   // Cadence: a lily pad rides the surface: it drops when the water goes, bobs up when it's covered
              if (y + 1 < H && grid[i + W] === E) { swap(i, i + W); break; }
              if (y > 0 && grid[i - W] === WATER) { swap(i, i - W); break; }
              break;
            }
            case DRIP: { if (life[i] > 0) life[i]--; if (life[i] === 0 && R() < 0.05) { grid[i] = PIXEL; wakeAt(i); break; } liquid(i, x, y, m, 2); break; }
            case BOLT: { heatTo(x, y, 3000, 0.3); if (life[i] <= 1) grid[i] = E; else life[i]--; break; }
            case LAVA: {
              heatTo(x, y, 1100, 0.03);
              let cooled = false;
              for (let k2 = 0; k2 < 2; k2++) {
                const j = randN(x, y); if (j < 0) continue;
                const t = grid[j];
                if (t === WATER) { setI(j, STEAM, rr(150, 250)); heatTo(j % W, (j / W) | 0, 100, 0.15); if (R() < 0.5) { set(x, y, STONE); cooled = true; break; } }
                else if (t === SAND) melt(j, 25);
                else if (t === SNOW) setI(j, R() < 0.5 ? STEAM : WATER, rr(100, 200));
                else if (t === ICE && R() < 0.2) { setI(j, WATER); if (R() < 0.05) { set(x, y, STONE); cooled = true; break; } }
                else if (t === WOOD || t === PAGE || t === PLANT || t === POWDER || t === PIXEL) heat(j, t, 3);
                else if (t === OIL && R() < 0.5) setI(j, FIRE, rr(30, 60));
              }
              if (cooled) break;
              if (y > 0 && grid[i - W] === E && R() < 0.004) set(x, y - 1, R() < 0.5 ? SMOKE : FIRE, rr(10, 40));
              if (tick % 3 === 0) liquid(i, x, y, m, 1);
              break;
            }
          }
        }
      }
    }
    const t = awake; awake = awakeNext; awakeNext = t; awakeNext.fill(0);
  }

  function canHold(j) {
    const x = j % W, y = (j / W) | 0;
    for (let n = 0; n < 8; n++) {
      const nx = x + N8[n][0], ny = y + N8[n][1];
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const t = grid[ny * W + nx];
      if (t === PAGE || t === WIRE || t === BULB || t === STONE || t === WOOD || t === GLASS || t === ICE) return true;
    }
    return y + 1 < H && grid[j + W] === PLANT && R() < 0.2;
  }

  // ---------- explosions, fireworks, lightning ----------
  const intensityScale=()=>opts.materialAware?Math.max(0,Math.min(1,Number.isFinite(opts.intensity)?opts.intensity:.6))/.6:1;
  // Bounded, local displacement: preserve material and never tunnel through solid cells.
  function environmentalImpulse(cx,cy,r,power){
    if(!power)return;
    const radius=Math.min(100,Math.ceil(r)), candidates=[];
    for(let y=Math.max(0,Math.floor(cy-radius));y<=Math.min(H-1,Math.ceil(cy+radius));y++)
      for(let x=Math.max(0,Math.floor(cx-radius));x<=Math.min(W-1,Math.ceil(cx+radius));x++){
        const i=y*W+x,m=grid[i],d=Math.hypot(x-cx,y-cy);
        if(d>.5&&d<=radius&&(m===SNOW||m===ASH||m===SAND||m===PIXEL||fluid[m]||gas[m]))candidates.push([i,d,m]);
      }
    candidates.sort((a,b)=>power>0?b[1]-a[1]:a[1]-b[1]);
    const moved=new Set();let budget=2400;
    for(const [i,d,m] of candidates){
      if(budget<=0)break;if(moved.has(i)||grid[i]!==m)continue;
      const x=i%W,y=Math.floor(i/W),sign=Math.sign(power),falloff=1-d/radius;
      const mobility=m===SNOW||m===ASH||gas[m]?1:fluid[m]?.7:.45;
      const steps=Math.min(6,Math.floor(Math.abs(power)*falloff*mobility+R()));
      let dest=i;
      for(let k=1;k<=steps;k++){
        const nx=Math.round(x+(x-cx)/d*k*sign),ny=Math.round(y+(y-cy)/d*k*sign);
        if(nx<0||nx>=W||ny<0||ny>=H)break;
        const j=ny*W+nx;if(j===dest)continue;if(grid[j]!==E)break;dest=j;
      }
      if(dest!==i){swap(i,dest);wakeAt(i);wakeAt(dest);moved.add(dest);budget--;}
    }
  }
  function radialImpulse(cx,cy,r,power){
    if(!opts.materialAware)return;
    power*=intensityScale();if(!power)return;
    environmentalImpulse(cx,cy,r,power);
    for(const s of sprites){const dx=s.x-cx,dy=s.y-cy,d=Math.hypot(dx,dy);if(d>r+s.maxR||d<.01)continue;
      const falloff=Math.max(0,1-Math.max(0,d-s.maxR)/Math.max(1,r));
      const impulse=Math.min(6,power*falloff/Math.sqrt(materialOf(s.material).density));
      s.vx=Math.max(-6,Math.min(6,s.vx+dx/d*impulse));s.vy=Math.max(-6,Math.min(6,s.vy+dy/d*impulse));
    }
  }
  function explode(cx, cy, r) {
    const scale=intensityScale();if(!scale)return;
    r=Math.max(1,Math.min(100,Math.round(r*Math.sqrt(scale))));
    radialImpulse(cx,cy,r*2,5);
    shake = Math.min(14, shake + r * 1.2); flash = Math.max(flash, 0.12);
    events.push(['explode', r]);
    const cells = [], rim = Array.from({ length: 11 }, () => 0.72 + R() * 0.42);
    for (let dy = -Math.ceil(r * 1.15) - 3; dy <= r * 1.15 + 3; dy++) for (let dx = -Math.ceil(r * 1.15) - 3; dx <= r * 1.15 + 3; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const d = Math.hypot(dx, dy); if (d <= r * 1.15 + 3) cells.push([d, x, y, dx, dy]);
    }
    cells.sort((a, b) => b[0] - a[0]);
    for (const [d, x, y, dx, dy] of cells) {
      const i = y * W + x, m = grid[i];
      if (m === WIRE || m === BULB || m === SURF) continue;
      if (rigid && m === PAGE && d > r * 0.35 && els[owner[i]]?.material !== 'metal') {
        // a picture bursts into its own pixels out to a ragged edge: the inner ones scorched by the flash, the outer ones as they were
        const t0 = (Math.atan2(dy, dx) / 6.2832 + 1) % 1 * 11, q = t0 | 0, edge = r * (rim[q] * (1 - t0 + q) + rim[(q + 1) % 11] * (t0 - q));
        if (d <= edge) {
          const t = Math.min(1, (edge - d) / (edge * 0.65)), k = 1 - 0.45 * t;
          fling(x + 0.5, y + 0.5, colR[i] * k + 12 * t, colG[i] * k, colB[i] * k, cx, cy, 2.2 + 2.2 * t);
          setI(i, PIXEL); setI(i, E); knock(i); pristine[i] = 0;
        } else if (d <= edge + 2.5) { char(i, 30 + (edge + 2.5 - d) * 20); pristine[i] = 0; if (loose.length < 6000) loose.push([i, simulationSteps + 120]); }
        continue;
      }
      if (d <= r) {
        if (m === POWDER) set(x, y, FIRE, rr(10, 30));
        else if (m === E) { if (d < r * 0.75 && R() < 0.7) set(x, y, FIRE, rr(6, 22)); }
        else if (m === PAGE || m === WOOD || m === PLANT) { if (R() < 0.4) set(x, y, R() < 0.5 ? EMBER : E, rr(30, 80)); else { char(i, 120); pristine[i] = 0; wakeAt(i); } }
        else if (m === SNOW || m === ICE) set(x, y, R() < 0.5 ? STEAM : WATER, rr(60, 140));
        else if (m === WATER || m === ACID) set(x, y, STEAM, rr(80, 160));
        else if (m === GLASS && R() < 0.5) set(x, y, SAND);
        else if (m === STONE && d < r * 0.6 && R() < 0.3) set(x, y, SAND);
      }
      const g2 = grid[i];
      if (g2 === SAND || g2 === ASH || g2 === SNOW || g2 === WATER || g2 === ACID || g2 === OIL || g2 === POWDER || g2 === PIXEL || g2 === DRIP) {
        const k = (r + 4 - d) / (d || 1), tx = Math.round(x + dx * k), ty = Math.round(y + dy * k - 1);
        if (tx >= 0 && tx < W && ty >= 0 && ty < H && grid[ty * W + tx] === E) swap(i, ty * W + tx);
      }
    }
    for (let dy = -r; dy <= r; dy += 4) for (let dx = -r; dx <= r; dx += 4) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < W && y >= 0 && y < H) heatTo(x, y, 1200, 0.6); }
    for (let n = 0; n < 10; n++) spark(cx, cy, (R() - 0.5) * 4, -R() * 3.5, [255, 170 + R() * 60, 60], rr(15, 35));
  }
  const FW_COLS = [[255, 70, 60], [80, 255, 120], [90, 150, 255], [255, 210, 70], [255, 110, 230], [240, 245, 255]];
  function toxicFlash(cx, cy) {
    let fuel = 1; set(cx, cy, E);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue; if (grid[y * W + x] === ACID && R() < 0.5) { set(x, y, E); fuel++; } }
    flash = Math.max(flash, Math.min(0.35, 0.08 + fuel * 0.02)); shake = Math.max(shake, Math.min(4, 1 + fuel * 0.3));
    // the fireball: green flame in front of the page, flung out in a ball
    for (let k = 0; k < 10 + fuel * 3; k++) { const an = R() * 6.283, sp = 0.4 + R() * 1.3; const p = spark(cx + 0.5, cy + 0.5, Math.cos(an) * sp, Math.sin(an) * sp - 0.3, [160, 255, 80], rr(18, 40), 8); if (p) p.tox = 1; }
    // burning acid: droplets that eat what they land on
    for (let k = 0; k < 3 + fuel * 2; k++) { const an = -Math.PI * (0.1 + R() * 0.8), sp = 0.7 + R() * 1.5; spark(cx + 0.5, cy + 0.5, Math.cos(an) * sp, Math.sin(an) * sp, [150, 255, 70], rr(60, 120), 3); }
    // and the smoke: thick, long-lived, sickly green
    for (let dy = -3; dy <= 1; dy++) for (let dx = -3; dx <= 3; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H || grid[y * W + x] !== E || R() > 0.55) continue; set(x, y, FUME, rr(140, 240)); }
    heatTo(cx, cy, 400, 0.4); events.push(['crack']);
  }
  function landAcid(p) {
    for (let k = 0; k < 4; k++) { const x = p.x | 0, y = (p.y | 0) - k; if (x < 0 || x >= W || y < 0 || y >= H) return; const i = y * W + x; if (grid[i] === E) { set(x, y, ACID); if (y > 0 && grid[i - W] === E && R() < 0.5) set(x, y - 1, FUME, rr(60, 140)); return; } }
  }
  function spark(x, y, vx, vy, col, lf, kind = 0) { if (parts.length < (kind >= 5 ? 6000 : 2500)) { const p = { x, y, vx, vy, col, life: lf, max: lf, kind }; parts.push(p); return p; } return null; }
  function launch(x, y) {
    const p = spark(x, y, (R() - 0.5) * 0.6, -3.2 - R() * 1.2, FW_COLS[(R() * FW_COLS.length) | 0], rr(28, 50), 1);
    if (p) { p.c2 = FW_COLS[(R() * FW_COLS.length) | 0]; events.push(['launch']); }
  }
  function burst(p) {
    const n = rr(70, 110), ring = R() < 0.4;
    for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, sp = ring ? 2.3 + R() * 0.3 : 0.5 + R() * 2.2;
      spark(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp - 0.4, R() < 0.5 ? p.col : p.c2, rr(40, 80), 2);
    }
    flash = Math.max(flash, 0.08); heatTo(p.x | 0, p.y | 0, 320, 0.3);
    events.push(['burst']);
  }
  function updateParts() {
    const out = [];
    for (let n = 0; n < parts.length; n++) {
      const p = parts[n];
      p.life--;
      if (p.kind === 9) {   // a crumb in front of the page: only the floor, or whatever lies loose, stops it
        if (p.wait > 0) { p.wait--; out.push(p); continue; }
        p.vy += 0.08; p.vx *= 0.992; p.x += p.vx; p.y += p.vy;
        const x = p.x | 0, y = p.y | 0; if (x < 0 || x >= W) continue;
        if (y < 0) { out.push(p); continue; }
        const m = y < H ? grid[y * W + x] : SURF;
        // once clear of where it came from, it settles on the first ledge below: an open cell with something under it
        if (rigid && m === E && y > (p.y0 ?? -1) + 2 && y + 1 < H && !hole[y * W + x]) {
          const u = grid[(y + 1) * W + x];
          if (u !== E && !gas[u] && u !== FIRE && u !== EMBER && u !== WATER && u !== WIRE) { landPixel(p); continue; }
        }
        if (y >= H - 1 || (m !== E && m !== PAGE && !gas[m] && m !== FIRE && m !== EMBER && m !== WIRE)) { p.y = Math.min(p.y, H - 1); landPixel(p); } else if (p.life > 0) out.push(p);
        continue;
      }
      if (p.kind >= 7) {   // ash (7) and flames (8) pass in front of the page
        if (p.life <= 0) continue;
        if (p.kind === 7) { p.vx += swirl(p.x, p.y) * 0.02 + wind * 0.003; p.vy += 0.006; p.vx *= 0.97; } else { p.vx += swirl(p.x * 2, p.y * 2) * 0.05; p.vy *= 0.985; }
        p.x += p.vx; p.y += p.vy;
        if (p.x >= 0 && p.x < W && p.y >= 0 && p.y < H) out.push(p);
        continue;
      }
      if (p.kind === 1) { spark(p.x, p.y + 1, (R() - 0.5) * 0.4, 0.3 + R() * 0.5, [255, 190, 90], rr(6, 14)); p.vx += wind * 0.01; }
      else if (p.kind === 5 || p.kind === 6 || p.kind === 3) { p.vy += 0.09; p.vx *= 0.99; if (p.kind === 3 && R() < 0.3) { const q = spark(p.x, p.y, (R() - 0.5) * 0.2, -0.2, [140, 255, 70], rr(6, 14), 8); if (q) q.tox = 1; } }
      else { p.vy += p.kind === 2 ? 0.03 : 0.05; p.vx *= 0.985; p.vy *= 0.985; p.vx += wind * 0.004; }
      const nx = p.x + p.vx, ny = p.y + p.vy, x = nx | 0, y = ny | 0;
      if (nx < 0 || x >= W || y >= H) continue;
      if ((p.kind === 5 || p.kind === 6) && ny < 0) { p.x = nx; p.y = ny; out.push(p); continue; }   // flung above the top: still coming down
      if (ny < 0) continue;
      const i = y * W + x, m = grid[i];
      if (m !== E && !gas[m]) {
        if (p.kind === 1) { burst(p); continue; }
        if (p.kind === 5) { landPixel(p); continue; }
        if (p.kind === 6) { landDrop(p); continue; }
        if (p.kind === 3) { landAcid(p); continue; }
        if (m === SNOW && R() < 0.5) set(x, y, WATER);
        else if (m === WATER && R() < 0.2) set(x, y, STEAM, rr(60, 120));
        else if (m === PAGE || m === WOOD) { if (opts.materialAware && m === PAGE) heat(i, PAGE, p.kind === 2 ? 1 : 2); else { char(i, p.kind === 2 ? 4 : 12); pristine[i] = 0; if (R() < (p.kind === 2 ? 0.003 : 0.006)) set(x, y, EMBER, rr(30, 70)); } wakeAt(i); }
        else if (m === PLANT && R() < 0.04) set(x, y, EMBER, rr(20, 50));
        else if (m === POWDER) explode(x, y, 4);
        continue;
      }
      p.x = nx; p.y = ny;
      if (p.life <= 0) { if (p.kind === 1) burst(p); else if (p.kind === 5) landPixel(p); else if (p.kind === 6) landDrop(p); else if (p.kind === 3) landAcid(p); continue; }
      out.push(p);
    }
    parts = out;
  }
  function landDrop(p) {
    for (let k = 0; k < 4; k++) { const x = p.x | 0, y = (p.y | 0) - k; if (x < 0 || x >= W || y < 0 || y >= H) return; const i = y * W + x; if (grid[i] === E) { set(x, y, WATER); return; } }
  }
  // Cadence: a pixel in flight comes to rest as a grain of its own colour where it was (or just above, if that's taken)
  function landPixel(p) {
    for (let k = 0; k < 4; k++) {
      const x = p.x | 0, y = (p.y | 0) - k; if (x < 0 || x >= W || y < 0 || y >= H) return;
      const i = y * W + x; if (grid[i] !== E) continue;
      set(x, y, PIXEL); colR[i] = p.col[0]; colG[i] = p.col[1]; colB[i] = p.col[2]; return;
    }
  }
  // Cadence: a picture bursts into its pixels. ['pixels', x0, y0, w, h, cx, cy, power, rgba] in cells: the ones near the
  // blast fly, the rest crumble where they are and pour
  function pixels(x0, y0, w, h, cx, cy, power, px) {
    const reach = Math.max(w, h) * 0.75 + 6;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const k = (yy * w + xx) * 4; if (px[k + 3] < 120) continue;
      const x = x0 + xx, y = y0 + yy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const col = [px[k], px[k + 1], px[k + 2]], dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / reach);
      if (f > 0.15 && R() < 0.35 + f * 0.6) { const v = power * (0.4 + f) * (0.6 + R() * 0.8); spark(x + 0.5, y + 0.5, dx / d * v + (R() - 0.5) * 0.8, dy / d * v - R() * 1.6 * power * f, col, 900, 5); continue; }
      const i = y * W + x; if (grid[i] !== E && grid[i] !== SURF) continue;
      set(x, y, PIXEL); colR[i] = col[0]; colG[i] = col[1]; colB[i] = col[2];
    }
  }
  function strike(tx, ty) {
    const top = view.top;
    let x = Math.max(0, Math.min(W - 1, tx + rr(-30, 31))), y = top, hit = -1, dir = 0, seg = 0;
    const path = [], forks = [];
    while (y < H) {
      const i = y * W + x, m = grid[i];
      const passes = m === WIRE || m === BULB || y < ty || (y <= lightsBottom && (m === SNOW || m === ICE || m === WATER));
      if (m !== E && !gas[m] && !passes) { hit = i; break; }
      if (m === E || gas[m]) path.push(i);
      if (--seg <= 0) { seg = rr(2, 7); dir = Math.max(-2, Math.min(2, rr(-2, 3) + (y < ty ? Math.sign(tx - x) : 0))); }
      for (let k = 1; k <= Math.abs(dir); k++) {
        const sx = x + Math.sign(dir) * k; if (sx >= 0 && sx < W && (grid[y * W + sx] === E || gas[grid[y * W + sx]])) path.push(y * W + sx);
      }
      x = Math.max(0, Math.min(W - 1, x + dir)); y++;
      if (R() < 0.035 && path.length > 8) forks.push([x, y, dir || (R() < 0.5 ? -1 : 1)]);
    }
    for (const i of path) {
      if (grid[i] === E || gas[grid[i]]) set(i % W, (i / W) | 0, BOLT, rr(6, 12));
      const j = i + 1; if (R() < 0.5 && j % W && (grid[j] === E || gas[grid[j]])) set(j % W, (j / W) | 0, BOLT, rr(3, 8));
    }
    for (let [fx, fy, fd] of forks) {
      const len = rr(10, 35);
      for (let k = 0; k < len; k++) { fx += fd + rr(-1, 2); fy++; if (fx < 0 || fx >= W || fy >= H || grid[fy * W + fx] !== E) break; set(fx, fy, BOLT, rr(3, 7)); }
    }
    if (hit >= 0) {
      const hx = hit % W, hy = (hit / W) | 0;
      if (grid[hit] === SAND) {
        let gx = hx, gy = hy;
        for (let k = 0; k < 40 && gy < H; k++) {
          const j = gy * W + gx; if (grid[j] !== SAND && grid[j] !== GLASS) break;
          set(gx, gy, GLASS, 255); if (R() < 0.5 && gx + 1 < W && grid[j + 1] === SAND) set(gx + 1, gy, GLASS, 255);
          gy++; gx = Math.max(0, Math.min(W - 1, gx + rr(-1, 2)));
        }
      }
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        if (dx * dx + dy * dy > 16) continue;
        const x2 = hx + dx, y2 = hy + dy; if (x2 < 0 || x2 >= W || y2 < 0 || y2 >= H) continue;
        const j = y2 * W + x2, t = grid[j];
        if (t === SAND && R() < 0.6) set(x2, y2, GLASS, 255);
        else if (t === PAGE || t === WOOD || t === PLANT) { if (R() < 0.5) set(x2, y2, EMBER, rr(40, 100)); else { char(j, 160); pristine[j] = 0; wakeAt(j); } }
        else if (t === WATER || t === ACID) set(x2, y2, STEAM, rr(100, 200));
        else if (t === SNOW || t === ICE) set(x2, y2, R() < 0.5 ? STEAM : WATER, rr(80, 160));
        else if (t === POWDER) explode(x2, y2, 5);
        else if (t === E && R() < 0.3) set(x2, y2, FIRE, rr(5, 15));
      }
      for (let k = 0; k < 14; k++) spark(hx, hy - 1, (R() - 0.5) * 3, -R() * 3, [220, 230, 255], rr(8, 20));
    }
    // the light string flickers: hard near the strike, briefly everywhere
    for (const b of bulbs) b.flick = Math.max(b.flick, Math.abs(b.x - tx) < 160 ? rr(14, 32) : rr(2, 7));
    flash = 1; shake = Math.max(shake, 5);
    events.push(['strike', tx]);
  }

  // ---------- temperature and wind ----------
  function heatStep() {
    const amb = opts.snowing ? -8 : -3;
    for (let by = 0; by < HH; by++) for (let bx = 0; bx < HW; bx++) {
      const i = by * HW + bx, c = T[i];
      const l = bx > 0 ? T[i - 1] : c, rt = bx < HW - 1 ? T[i + 1] : c, u = by > 0 ? T[i - HW] : c, d = by < HH - 1 ? T[i + HW] : c;
      const v = c + ((l + rt) * 0.25 + u * 0.18 + d * 0.32 - c) * 0.22;
      T2[i] = v + (amb - v) * 0.008;
    }
    const t = T; T = T2; T2 = t;
  }
  function heatEffects() {
    for (let b = 0; b < HW * HH; b++) {
      const t = T[b];
      if (t > 2) { const c = (((b / HW) | 0) >> 3) * CW + ((b % HW) >> 3); awake[c] = 1; }
      if (t < 160) continue;
      const bx = (b % HW) * HB, by = ((b / HW) | 0) * HB;
      for (let k = 0; k < 2; k++) {
        const x = bx + ((R() * HB) | 0), y = by + ((R() * HB) | 0); if (x >= W || y >= H) continue;
        const i = y * W + x, m = grid[i];
        if (headless && m === WOOD) continue;
        if (m === PAGE || m === WOOD) {
          if (R() < (t - 160) / 400) { if (opts.materialAware && m === PAGE) heat(i, PAGE, 1); else { char(i, 1 + (((t - 160) * 0.02) | 0)); pristine[i] = 0; } wakeAt(i); }
          if (t > (m === PAGE ? 330 : 380) && R() < 0.01) { if (m === PAGE && els[owner[i]]?.material && els[owner[i]].material !== 'legacy') heat(i, PAGE, 2); else set(x, y, EMBER, m === PAGE ? rr(40, 110) : rr(140, 250)); }
        } else if (m === PLANT && t > 220 && R() < 0.05) set(x, y, EMBER, rr(20, 50));
      }
    }
  }
  function windStep() {
    if (--gustT <= 0) { gustT = rr(90, 420); gustTarget = (R() * 2 - 1) * (0.2 + Math.abs(opts.windBase) * 0.7) * (R() < 0.25 ? 2 : 1); }
    gust += (gustTarget - gust) * 0.01; wind = opts.windBase + gust;
  }

  // ---------- light that casts shadows ----------
  const OPQ = new Float32Array(40);
  OPQ[HOLO] = 1;
  OPQ[MUD] = OPQ[GRAVEL] = OPQ[DIRT] = OPQ[PAGE] = OPQ[STONE] = OPQ[WOOD] = OPQ[SAND] = OPQ[POWDER] = OPQ[PIXEL] = OPQ[DRIP] = 1; OPQ[ASH] = 0.9; OPQ[SNOW] = 0.85; OPQ[PLANT] = 0.75; OPQ[OIL] = 0.6;
  OPQ[WIRE] = 0.5; OPQ[SMOKE] = 0.4; OPQ[ICE] = 0.35; OPQ[WATER] = OPQ[ACID] = 0.3; OPQ[GLASS] = OPQ[STEAM] = OPQ[FUME] = 0.12;
  const EMS = new Float32Array(40 * 3);
  const em = (m, r, g, b) => { EMS[m * 3] = r; EMS[m * 3 + 1] = g; EMS[m * 3 + 2] = b; };
  em(FIRE, 0.12, 0.066, 0.018); em(EMBER, 0.1, 0.04, 0.01); em(LAVA, 0.1, 0.035, 0.005); em(BOLT, 0.7, 0.75, 0.9); em(ACID, 0.004, 0.012, 0.003);
  function sweepLight() {
    const n = HW * HH;
    for (let i = 0; i < n; i++) {
      trn[i] = 1 - Math.min(1, opq[i] / 16);
      inR[i] = inG[i] = inB[i] = 0;
      outR[i] = Math.min(2, emR[i] + spR[i]); outG[i] = Math.min(2, emG[i] + spG[i]); outB[i] = Math.min(2, emB[i] + spB[i]);
    }
    const D1 = 0.82, D2 = 0.75;
    const pull = (i, a, d) => {
      let v = outR[a] * d; if (v > inR[i]) inR[i] = v;
      v = outG[a] * d; if (v > inG[i]) inG[i] = v;
      v = outB[a] * d; if (v > inB[i]) inB[i] = v;
    };
    const pass = i => { const t = trn[i]; let v = inR[i] * t; if (v > outR[i]) outR[i] = v; v = inG[i] * t; if (v > outG[i]) outG[i] = v; v = inB[i] * t; if (v > outB[i]) outB[i] = v; };
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) {
      const i = y * HW + x;
      if (x > 0) pull(i, i - 1, D1);
      if (y > 0) { pull(i, i - HW, D1); if (x > 0) pull(i, i - HW - 1, D2); if (x < HW - 1) pull(i, i - HW + 1, D2); }
      pass(i);
    }
    for (let y = HH - 1; y >= 0; y--) for (let x = HW - 1; x >= 0; x--) {
      const i = y * HW + x;
      if (x < HW - 1) pull(i, i + 1, D1);
      if (y < HH - 1) { pull(i, i + HW, D1); if (x < HW - 1) pull(i, i + HW + 1, D2); if (x > 0) pull(i, i + HW - 1, D2); }
      pass(i);
    }
  }

  // ---------- Christmas lights: indestructible, they sway, flicker and sag ----------
  const BULB_SHAPE = ['.CCC.', '.CCC.', '.BBB.', 'BHBBB', 'BBBBB', 'BBBBB', '.BBB.', '..B..'];
  const PALETTES = { classic: [[255, 48, 40], [40, 225, 80], [60, 120, 255], [255, 175, 30], [255, 80, 205]], warm: [[255, 214, 150], [255, 200, 120], [255, 226, 170]], candy: [[255, 40, 50], [255, 245, 240]] };
  let BCOL = PALETTES.classic;
  const HALO = [];
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const d = Math.hypot(dx, dy * 0.85);
    if (d < 3.5) HALO.push([dx, dy, 0.6, 0]); else if (d < 5.5) HALO.push([dx, dy, 0.32, 0]); else if (d < 7.5) HALO.push([dx, dy, 0.16, 1]);
  }
  let TOP = 7, SAG = 16;
  let bulbs = [], wireY = new Int16Array(0), wireCells = [], segN = 2, segW = 1, sagExtra = new Float32Array(2), lightsBottom = 0;
  const canLight = i => { const t = grid[i]; return t === E || t === WIRE || t === SURF || gas[t] || t === SNOW || t === WATER || t === ICE; };
  function wireYAt(x) {
    const s = Math.min(segN - 1, Math.max(0, (x / segW) | 0)), t = (x - s * segW) / segW;
    return Math.round(TOP + (SAG + sagExtra[s]) * 4 * t * (1 - t));
  }
  function placeWire() {
    for (const i of wireCells) if (grid[i] === WIRE) { grid[i] = E; wakeAt(i); }
    wireCells = [];
    const put = (x, y) => { if (x < 0 || x >= W || y < 0 || y >= H) return; const i = y * W + x; if (!canLight(i)) return; grid[i] = WIRE; owner[i] = 0; life[i] = 0; pristine[i] = 0; shade[i] = (R() * 16) | 0; wireCells.push(i); wakeAt(i); };
    let prev = wireYAt(0);
    for (let x = 0; x < W; x++) { const y = wireYAt(x); wireY[x] = y; for (let yy = Math.min(prev, y); yy <= Math.max(prev, y); yy++) put(x, yy); prev = y; }
    for (let s = 0; s <= segN; s++) {
      const hx = Math.min(W - 1, Math.round(s * segW));
      for (let yy = TOP - 4; yy < TOP; yy++) put(hx, yy);
      put(hx - 1, TOP - 4); put(hx + 1, TOP - 4);
    }
  }
  function placeBulb(b) {
    for (const i of b.cells) if (grid[i] === BULB && life[i] === b.k) { grid[i] = E; wakeAt(i); }
    b.cells = [];
    const y = wireYAt(b.x) + 1;
    BULB_SHAPE.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]; if (ch === '.') continue;
      const gx = (ry < 2 ? b.x : b.x + b.ox) - 2 + rx, gy = y + ry;
      if (gx < 0 || gx >= W || gy < 0 || gy >= H) continue;
      const i = gy * W + gx; if (!canLight(i) && grid[i] !== BULB) continue;
      grid[i] = BULB; owner[i] = 0; life[i] = b.k; pristine[i] = 0; shade[i] = ch === 'C' ? 0 : ch === 'H' ? 2 : 1; b.cells.push(i); wakeAt(i);
    } });
    b.cx = b.x + b.ox; b.cy = y + 4;
  }
  function removeLights() {
    for (const i of wireCells) if (grid[i] === WIRE) { grid[i] = E; wakeAt(i); }
    for (const b of bulbs) for (const i of b.cells) if (grid[i] === BULB) { grid[i] = E; wakeAt(i); }
    wireCells = []; bulbs = []; wireY = new Int16Array(W); lightsBottom = 0;
  }
  function buildLights() {
    if (!opts.lights) return;
    BCOL = PALETTES[opts.palette] || PALETTES.classic;
    if (opts.compact) { TOP = 4; SAG = 8; } else { TOP = 7; SAG = 16; }
    segN = Math.max(2, Math.round(W / 120)); segW = W / segN; sagExtra = new Float32Array(segN);
    lightsBottom = TOP + SAG + 6 + 12;
    wireY = new Int16Array(W); wireCells = [];
    placeWire();
    bulbs = [];
    let k = 0;
    for (let x = 9; x < W - 4 && k < 255; x += 13) {
      const t = (x % segW) / segW; if (t < 0.07 || t > 0.93) continue;
      const b = { k, x, ox: 0, cells: [], col: BCOL[k % BCOL.length], br: 0, flick: 0, cx: x, cy: 0 };
      bulbs.push(b); placeBulb(b); k++;
    }
  }
  function updateBulbs() {
    const lm = opts.lightMode;
    for (const b of bulbs) {
      let v = lm === 0 ? 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(fc * 0.035 + b.k * 2.39))
            : lm === 1 ? (((b.k + ((fc / 14) | 0)) % 3) === 0 ? 1 : 0.16)
            : lm === 2 ? 0.93 + 0.07 * R() : 0;
      if (b.flick > 0) { b.flick--; if (lm !== 3) v = R() < 0.5 ? 0.05 : 1; }
      b.br = v;
    }
  }
  function lightsReact() {
    // sway: bulbs swing up to 2 cells with the wind
    if (fc % 6 === 0) for (const b of bulbs) {
      const o = opts.reduced ? 0 : Math.max(-2, Math.min(2, Math.round(wind * 1.1 + Math.sin(fc * 0.06 + b.k) * Math.min(1, Math.abs(wind)) * 0.7)));
      if (o !== b.ox) { b.ox = o; placeBulb(b); }
    }
    // sag: heavy snow on a stretch of wire pulls it down a few cells
    if (fc % 30 === 0) {
      let changed = false;
      for (let s = 0; s < segN; s++) {
        let n = 0; const xa = Math.round(s * segW), xb = Math.min(W, Math.round((s + 1) * segW));
        for (let x = xa; x < xb; x++) { const wy = wireY[x]; for (let y = Math.max(0, wy - 8); y < wy; y++) if (grid[y * W + x] === SNOW) n++; }
        const want = Math.min(5, Math.floor(n / 70));
        if (Math.abs(want - sagExtra[s]) >= 1) {
          // A loaded cable bends gradually; unloading springs it back one cell at a time.
          sagExtra[s] += Math.sign(want - sagExtra[s]); changed = true;
        }
      }
      if (changed) { placeWire(); for (const b of bulbs) placeBulb(b); }
    }
  }
  function hangsFromLights(x, y) {
    for (let k = 1; k <= 5; k++) {
      if (y - k < 0) return false;
      const t = grid[(y - k) * W + x];
      if (t === WIRE || t === BULB) return true;
      if (t !== ICE) return false;
    }
    return false;
  }

  // ---------- page pieces: break loose, tumble, bounce, crack, and settle ----------
  function checkStructures(){
    if(!opts.materialAware || !els.some(e=>e&&e.structure))return;
    const groups=new Map();
    for(let id=1;id<els.length;id++){const e=els[id];if(!e||!e.structure)continue; if(!groups.has(e.structure))groups.set(e.structure,[]);groups.get(e.structure).push(id);}
    for(const ids of groups.values()){
      // Check actual occupancy as well as accounting: direct grid mutations must not hide a severed support.
      if(!ids.some(id=>{const e=els[id];return e.lost!==e.structureChecked || e.cells.reduce((n,i)=>n+(grid[i]===PAGE&&owner[i]===id?1:0),0)!==e.structureRemaining;}))continue;
      const cells=new Set(), anchors=new Set();
      for(const id of ids){const e=els[id];e.structureChecked=e.lost;e.structureRemaining=e.cells.reduce((n,i)=>n+(grid[i]===PAGE&&owner[i]===id?1:0),0);
        for(const i of e.cells){if(grid[i]!==PAGE||owner[i]!==id)continue;cells.add(i);if(e.anchor&&Math.floor(i/W)>=e.supportY-1)anchors.add(i);}
        for(const child of e.children){const ce=els[child];if(ce)for(const i of ce.cells)if(grid[i]===PAGE&&owner[i]===child)cells.add(i);}
      }
      const neighbors=i=>[i%W>0?i-1:-1,i%W<W-1?i+1:-1,i-W,i+W];
      const supported=[...anchors];for(const i of supported)cells.delete(i);
      for(let q=0;q<supported.length;q++)for(const j of neighbors(supported[q]))if(cells.delete(j))supported.push(j);
      while(cells.size){const first=cells.values().next().value,part=[first];cells.delete(first);
        for(let q=0;q<part.length;q++)for(const j of neighbors(part[q]))if(cells.delete(j))part.push(j);
        for(const i of part){const e=els[owner[i]];if(e)e.lost++;hole[i]=1;}
        const s=makeSprite(part,0,els[ids[0]].material);
        // Start with pure gravity: random rotation of a wide beam can collide with its former support before it has moved a single cell.
        s.vx=0;s.va=0;s.hasTexture=rigid && captured.has(ids[0]);
      }
    }
  }
  // Rigid worlds only: a deck carries its own weight and whatever rests on it. Too long a span for its depth
  // cracks from the stretched side until it parts, and a piece that no longer balances on its posts falls.
  let zone = null;
  // Bend a part towards the sag it should have, one cell per column per check; columns spring back when unloaded.
  // Each column's cells keep showing their own part of the picture as they move.
  function sagPart(deck, part, sagTo) {
    if (!deck.sagAt) deck.sagAt = new Map();
    const cols = new Map();
    for (const i of part) { const x = i % W; if (!cols.has(x)) cols.set(x, []); cols.get(x).push(i); }
    const moved = new Map();
    for (const [x, cells] of cols) {
      const cur = deck.sagAt.get(x) || 0, want = sagTo.get(x) || 0;
      if (want === cur) continue;
      cells.sort((a, b) => b - a);   // bottom first
      if (want > cur) {
        const below = cells[0] + W;
        if (below >= N || (grid[below] !== E && !gas[grid[below]])) continue;   // something under it: it rests there
        for (const i of cells) { swap(i, i + W); moved.set(i, i + W); }
        deck.sagAt.set(x, cur + 1);
      } else {
        const above = cells[cells.length - 1] - W;
        if (above < 0 || (grid[above] !== E && !gas[grid[above]])) continue;
        for (let k = cells.length - 1; k >= 0; k--) { swap(cells[k], cells[k] - W); moved.set(cells[k], cells[k] - W); }
        deck.sagAt.set(x, cur - 1);
      }
    }
    if (!moved.size) return;
    const touched = new Set(); for (const [i] of moved) { const e = els[owner[i]] || els[owner[moved.get(i)]]; if (e) touched.add(e); }
    for (const e of touched) e.cells = e.cells.map(i => moved.has(i) ? moved.get(i) : i);   // the element follows its cells
  }
  function checkLoads() {
    if (simulationSteps % 4) return;
    const groups = new Map();
    for (let id = 1; id < els.length; id++) { const e = els[id]; if (e?.structure) { if (!groups.has(e.structure)) groups.set(e.structure, []); groups.get(e.structure).push(id); } }
    for (const ids of groups.values()) {
      const deck = ids.map(id => els[id]).find(e => !e.anchor);
      if (!deck || !ids.some(id => els[id].anchor)) continue;
      if (!deck.cracking && simulationSteps % 12) continue;
      if (!zone || zone.length !== N) zone = new Uint8Array(N);
      const loose = [], posts = [];
      for (const id of ids) {
        const e = els[id];
        for (const i of e.cells) if (grid[i] === PAGE && owner[i] === id) { zone[i] = 1; loose.push(i); if (e.anchor && ((i / W) | 0) >= e.supportY - 1) { zone[i] = 2; posts.push(i); } }
        for (const cid of e.children) for (const i of els[cid]?.cells || []) if (grid[i] === PAGE && owner[i] === cid) { zone[i] = 1; loose.push(i); }
      }
      for (let q = 0; q < posts.length; q++) {   // a post counts as far up as it is still connected to its foot
        const i = posts[q], x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
          if (j >= 0 && j < N && zone[j] === 1 && owner[j] === owner[i]) { zone[j] = 2; posts.push(j); }
      }
      let worst = null;
      for (const i0 of loose) {
        if (zone[i0] !== 1) continue;
        const part = [i0], depth = new Map(), weakness = new Map(), under = new Set(); zone[i0] = 3;
        let sum = 0, left = W, right = 0, top = H;
        for (let q = 0; q < part.length; q++) {
          const i = part[q], x = i % W, y = (i / W) | 0;
          // A hot or saturated outer fibre weakens the section before it disappears.
          const mat=els[owner[i]]?.material;
          const loss=mat==='paper' ? moisture[i]/255*.70 + life[i]/255*.45 :
            mat==='wood' ? moisture[i]/255*(profiles.wood?.wetLoss??.22) + life[i]/255*.4 + moisture[i]*life[i]/65025*.12 : 0;
          if(loss)weakness.set(x,Math.max(weakness.get(x)||0,Math.min(.75,loss)));
          sum += x; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); depth.set(x, (depth.get(x) || 0) + 1);
          if (i + W < N && zone[i + W] === 2) under.add(x);
          for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && zone[j] === 1) { zone[j] = 3; part.push(j); }
        }
        const feet = [...under].sort((a, b) => a - b);
        if (!feet.length) continue;   // nothing holds it: checkStructures lets it go
        const centre = sum / part.length;
        if (centre < feet[0] - 1 || centre > feet[feet.length - 1] + 1) {
          // what is left of a cut post drops off separately
          const stub = part.filter(i => els[owner[i]]?.anchor), rest = part.filter(i => !els[owner[i]]?.anchor);
          for (const i of part) { const e = els[owner[i]]; if (e) e.lost++; hole[i] = 1; }
          for (const cells of [rest, stub]) if (cells.length) { const s = makeSprite(cells, 0, deck.material); s.vx = 0; s.va = 0; s.hasTexture = captured.has(ids[0]); }
          continue;
        }
        const thick = deck.depth || (deck.depth = depth.get(feet[0]) || 1);
        // [from, to, length factor, where it bends most]: spans between posts, then the overhang at each end
        const spans = [[left, feet[0], 1.5, 1], [feet[feet.length - 1], right, 1.5, 0]];
        for (let k = 1; k < feet.length; k++) if (feet[k] - feet[k - 1] > 2) spans.push([feet[k - 1], feet[k], 1, 0.5]);
        const sagTo = new Map();   // how far each column of this part would bend down under what it carries
        for (const [a, b, factor, at] of spans) {
          if (b - a < 6) continue;
          let load = 0;
          for (const s of sprites) {   // each span takes its share of a body lying across it
            const share = (Math.min(b, s.x + s.maxR) - Math.max(a, s.x - s.maxR)) / (2 * s.maxR || 1);
            if (share > 0 && s.y < top && Math.abs(s.vy) < 1 && s.y + s.maxR > top - 4) load += share * s.n * materialOf(s.material).density;
          }
          const length = (b - a) * factor * Math.sqrt(1 + load / ((b - a) * thick * materialOf(deck.material).density));
          for (let x = a; x <= b; x++) {   // sagging before it cracks: deeper the longer and more loaded the span, for its depth
            const t = (x - a) / (b - a), bend = at === 0.5 ? 4 * t * (1 - t) : at ? t * t : (1 - t) * (1 - t);
            if (!under.has(x)) sagTo.set(x, Math.max(sagTo.get(x) || 0, Math.min(7, Math.round(0.45 * Math.max(0, length / (1-(weakness.get(x)||0)) - 3 * thick) * bend / thick))));
          }
          for (let x = a + 2; x <= b - 2; x++) {
            const t = (x - a) / (b - a), bend = at === 0.5 ? 4 * t * (1 - t) : at ? t * t : (1 - t) * (1 - t);
            const strain = length * Math.sqrt(bend) / (Math.max(1, depth.get(x) || 1)*(1-(weakness.get(x)||0)));
            if (!worst || strain > worst.strain) worst = { strain, x, below: at === 0.5, part, depth, thick };
          }
        }
        sagPart(deck, part, sagTo);
      }
      for (const i of loose) zone[i] = 0;
      if (!worst || worst.strain < 10) { deck.cracking = null; continue; }
      if (!deck.cracking) { deck.cracking = { x: worst.x }; events.push(['crack']); }
      const inPart = new Set(worst.part), zoned = i => inPart.has(i);
      const c = deck.cracking; let tip = -1;
      for (const i of worst.part) if (i % W === c.x && grid[i] === PAGE && (tip < 0 || (worst.below ? i > tip : i < tip))) tip = i;
      if (tip < 0) { deck.cracking = null; continue; }
      // wide enough that the two ends can turn past each other instead of locking into an arch
      for (let i = tip - 2; i <= tip + 2; i++) if (grid[i] === PAGE && zoned(i)) { setI(i, E); if (R() < 0.3) spark(i % W, (i / W) | 0, (R() - 0.5) * 0.6, 0, [150, 105, 65], rr(20, 40)); }
      const next = Math.max(3, Math.min(W - 4, c.x + rr(-1, 2)));
      if ((worst.depth.get(next) || 0) <= worst.thick) c.x = next;
    }
  }
  // Settled bodies remain gravity-sensitive: removal of their external contact
  // releases the surviving material, even when the body itself was not damaged.
  function wakeUnsupportedBodies(){
    if(!opts.materialAware)return;
    const limit=els.length;
    // Resolve support chains from the floor/static world upward; floating bodies cannot support each other.
    const grounded=new Set(), links=new Map();
    for(let id=1;id<limit;id++){
      const e=els[id];if(!e?.dynamicBody)continue;
      const contacts=new Map();links.set(id,contacts);
      for(const i of e.cells){if(grid[i]!==PAGE||owner[i]!==id)continue;const j=i+W,t=grid[j],other=owner[j];
        if(j>=N){contacts.set(0,(contacts.get(0)||0)+1);continue;}
        if(other===id||t===E||gas[t]||fluid[t]||soft[t])continue;
        const key=els[other]?.dynamicBody?other:0;contacts.set(key,(contacts.get(key)||0)+1);
      }
    }
    let changed=true;
    while(changed){changed=false;for(const [id,contacts] of links){if(grounded.has(id))continue;if([...contacts.keys()].some(k=>k===0||grounded.has(k))){grounded.add(id);changed=true;}}}
    for(let id=1;id<limit;id++){
      const e=els[id];if(!e?.dynamicBody)continue;
      if(fc-(e.settledAt||0)<20 || fc%6!==id%6)continue;
      const cells=e.cells.filter(i=>grid[i]===PAGE&&owner[i]===id);
      if(!cells.length){els[id]=null;continue;}
      const unseen=new Set(cells),parts=[];
      while(unseen.size){
        const first=unseen.values().next().value,part=[first];unseen.delete(first);
        for(let q=0;q<part.length;q++){
          const i=part[q],x=i%W;
          for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W,x>0?i-W-1:-1,x<W-1?i-W+1:-1,x>0?i+W-1:-1,x<W-1?i+W+1:-1])
            if(unseen.delete(j))part.push(j);
        }
        parts.push(part);
      }
      const kept=[];let inherited=false;
      for(const part of parts){
        let sum=0,min=Infinity,max=-Infinity;
        for(const i of part){
          const x=i%W;sum+=x;
          const j=i+W,t=grid[j];
          if(j>=N||(owner[j]!==id&&t!==E&&!gas[t]&&!fluid[t]&&!soft[t]&&(!els[owner[j]]?.dynamicBody||grounded.has(owner[j])))){
            min=Math.min(min,x);max=Math.max(max,x);
          }
        }
        const cx=sum/part.length;
        if(cx>=min-1.5&&cx<=max+1.5){for(const i of part)kept.push(i);continue;}
        const s=makeSprite(part,0,e.material);if(!inherited&&parts.length===1){s.bodyIdentity=e.bodyIdentity||s.bodyIdentity;inherited=true;}else{s.parentIdentity=e.bodyIdentity;}s.vx=0;
        s.va=min===Infinity?0:Math.max(-.025,Math.min(.025,(cx-(min+max)/2)*.001));
      }
      if(!kept.length)els[id]=null;
      else {e.cells=kept;e.total=kept.length;e.lost=0;e.checked=0;}
    }
  }
  // A torn sheet can hang by a narrow strip. Only soaked strips with a
  // downward load and air on both sides can fail under their own weight.
  function tearWetPaper(){
    const torn=new Set();
    for(const i of damp){
      const id=owner[i],e=els[id];
      if(moisture[i]<125 || !e?.lost || e.structure || e.material!=='paper' || torn.has(id))continue;
      const x=i%W;
      if(x<3 || x>=W-3 || owner[i-1]===id || owner[i-W]!==id)continue;
      let width=1;
      while(width<=3 && owner[i+width]===id)width++;
      if(width>3 || owner[i-1] || owner[i+width])continue;
      let load=0;
      for(let j=i+W;j<N && owner[j]===id && load<36;j+=W)load++;
      if(load*moisture[i]<1500*width)continue;
      for(let k=0;k<width;k++)grain(i+k);
      e.checked=-1;torn.add(id);events.push(['crack']);
    }
  }
  function sliver(e,id) {
    if(e.framed===false)return false;
    let x0=W,x1=0,y0=H,y1=0,touch=0;
    for(const c of e.cells){
      const x=c%W,y=(c/W)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      for(const j of [x?c-1:-1,x+1<W?c+1:-1,c-W,c+W])if(j>=0 && j<N && grid[j]===PAGE && owner[j]!==id){touch++;break;}
    }
    const thin=Math.min(x1-x0,y1-y0)<2 && Math.max(x1-x0,y1-y0)>=12, held=touch>e.cells.length*.2;
    if(e.framed===undefined){e.framed=thin && touch>e.cells.length*.5;return false;}   // only one that started out beside something
    return thin && !held;
  }
  function checkReleases() {
    checkStructures();
    if(rigid){
      checkLoads();
      if(simulationSteps%24===0)tearWetPaper();
    }
    wakeUnsupportedBodies();
    for (let id = 1; id < els.length; id++) {
      if (rigid && els[id]?.lost && simulationSteps % 30 === id % 30 && !els[id].structure && !els[id].cells.some(c => owner[c] === id)) {
        for (const cid of els[id].children) if (els[cid]) release(cid);
        els[id] = null; boxGone[id] = 1;
        for (let i = 0; i < N; i++) if (boxOf[i] === id) { vacate(i); wakeAt(i); }
        continue;
      }
      const e = els[id]; if (!e || e.total === 0 || e.structure || (opts.materialAware&&e.dynamicBody)) continue;
      // Photos have no stiff frame. Let a partially burnt sheet fall
      // while enough of the original image remains to recognise it.
      const limit=rigid && e.material==='paper' && !e.isBox ? .46 : e.isBox ? .72 : .62;
      // What broke away counts as gone too, not only what burnt: a scrap of a card, a twentieth of it, hung on in mid-air or
      // mid-water with a heap of rubble on it (2027-01-01, user's screenshot).
      const gone=rigid ? Math.max(e.lost,e.total-e.cells.length) : e.lost;
      if (gone > e.total * (opts.materialAware ? Math.max(e.thresh??0,limit) : e.thresh)) { release(id); continue; }
      // the sliver of a card that showed at the side of its picture falls once the picture has gone
      if (rigid && e.isBox && !e.divider && e.total<400 && simulationSteps%60===id%60 && sliver(e,id)) { release(id); continue; }
      // a big piece (image, card) that has been cut in two: the smaller part breaks off and falls
      if ((!opts.materialAware || e.isBox || e.material!=='ink') && e.total > (opts.materialAware ? 240 : 1500) && (!opts.materialAware || e.lost > 0) && e.lost !== e.checked && fc - (e.checkedAt || 0) > 8) { e.checked = e.lost; e.checkedAt = fc; splitOff(id); }
    }
  }
  // A narrow, charred ligament can no longer carry a heavy sheet.
  // Check only damaged sheets already scheduled for a connectivity scan.
  function tearScorchedPaper(cells) {
    let top=H, bottom=-1;
    const width=new Uint32Array(H), hot=new Uint32Array(H);
    for(const i of cells){
      const y=(i/W)|0;
      top=Math.min(top,y);bottom=Math.max(bottom,y);
      width[y]++;
      if(life[i]>=110)hot[y]++;
    }
    let above=0;
    for(let y=top;y<bottom;y++){
      const n=width[y], below=cells.length-above-n;
      if(n && n<=6 && hot[y]*2>=n && above>=60 && below>=120*n){
        for(const i of cells)if(((i/W)|0)===y)grain(i);
        events.push(['crack']);
        return true;
      }
      above+=n;
    }
    return false;
  }
  function splitOff(id) {
    const e = els[id];
    let cells = e.cells.filter(c => owner[c] === id);
    if(rigid && e.material==='paper' && e.lost>=e.total*.08 && tearScorchedPaper(cells))
      cells=cells.filter(c=>owner[c]===id);
    e.cells = cells;
    if (cells.length < 2) return;
    for (const c of cells) mark[c] = 1;
    const comps = [];
    for (const c0 of cells) {
      if (mark[c0] !== 1) continue;
      const comp = [c0]; mark[c0] = 2;
      for (let q = 0; q < comp.length; q++) {
        const c = comp[q], x = c % W;
        if (x > 0 && mark[c - 1] === 1) { mark[c - 1] = 2; comp.push(c - 1); }
        if (x < W - 1 && mark[c + 1] === 1) { mark[c + 1] = 2; comp.push(c + 1); }
        if (c >= W && mark[c - W] === 1) { mark[c - W] = 2; comp.push(c - W); }
        if (c + W < N && mark[c + W] === 1) { mark[c + W] = 2; comp.push(c + W); }
      }
      comps.push(comp);
    }
    for (const c of cells) mark[c] = 0;
    if (opts.materialAware && e.isBox && e.supportY>=0 && !cells.some(c=>((c/W)|0)>=e.supportY-1)) { release(id); return; }
    if (comps.length < 2) return;
    if(opts.materialAware && e.isBox){
      // Keep the component connected to the original lower support, not simply the largest piece.
      const bottom=e.supportY ?? cells.reduce((y,c)=>Math.max(y,(c/W)|0),-1);
      const support=a=>a.reduce((n,c)=>n+(((c/W)|0)>=bottom-1?1:0),0);
      comps.sort((a,b)=>support(b)-support(a)||b.length-a.length);
    }else comps.sort((a, b) => b.length - a.length);
    e.cells = comps[0];
    for (let k = 1; k < comps.length; k++) {
      const comp = comps[k];
      if (rigid && e.isBox && !['glass','wood'].includes(e.material) && e.lost > 0) {   // a hairline of border cut off from its card is not a piece: as a body it would carry fire along the whole edge
        let x0 = W, x1 = 0, y0 = H, y1 = 0;
        for (const c of comp) { const x = c % W, y = (c / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (comp.length < 2.5 * Math.max(x1 - x0 + 1, y1 - y0 + 1) && comp.length > 20) { if (lastShot && simulationSteps - lastShot.step < 30) for (const c of comp) if (R() < 0.6) fling(c % W, (c / W) | 0, colR[c], colG[c], colB[c], lastShot.x, lastShot.y, 1); for (const c of comp) setI(c, E); continue; }
      }
      // Crumbs: bits big enough to tumble do, up to a limit. The rest pours down as grains of the picture.
      if (rigid && comp.length < 40 && (comp.length < 8 || sprites.length > 90)) { for (const c of comp) grain(c); continue; }
      if (rigid && comp.length < 400) for (const c of comp) knock(c);
      if (e.isBox) {   // the part of a card that breaks off takes the words sitting on it, and leaves the page background behind
        let x0 = W, x1 = 0, y0 = H, y1 = 0;
        for (const c of comp) { const x = c % W, y = (c / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (boxOf[i] === id && layer[i] === 2) hole[i] = 1; }
        for (const cid of e.children) {
          const ch = els[cid]; if (!ch) continue;
          const keep = [];
          for (const c of ch.cells) {
            if (owner[c] !== cid) continue;
            const x = c % W, y = (c / W) | 0;
            if (x >= x0 && x <= x1 && y >= y0 && y <= y1) { owner[c] = 0; comp.push(c); } else keep.push(c);
          }
          ch.cells = keep;
        }
      }
      for (const c of comp) owner[c] = 0;
      const piece = makeSprite(comp, 0, e.material);
      if (rigid) {
        piece.hasTexture = captured.has(id);
        piece.shard = true;
      }
      if (lastShot && simulationSteps - lastShot.step < 30) {
        if (Math.hypot(piece.x - lastShot.x, piece.y - lastShot.y) < 60 * Math.sqrt(lastShot.energy) && piece.n < 4000) piece.front = true;   // it falls in front of the page
        const dx = piece.x - lastShot.x, dy = piece.y - lastShot.y, d = Math.hypot(dx, dy) || 1, push = Math.max(0, 1 - d / 70) * lastShot.energy * (piece.n < 900 ? 2.4 : 0.8);
        piece.vx += dx / d * push; piece.vy += dy / d * push - push * 0.35; const scale=Math.min(1.8,16/Math.sqrt(piece.n));
        piece.va += (R()-.5)*.08*push*scale;
        if(e.material==='glass')piece.vx*=1.22;
      }
      events.push(['crack']);
    }
  }
  function release(id) {
    const e = els[id]; if (!e) return;
    for (const cid of e.children) {
      const c = els[cid]; if (!c) continue;
      for (const k of c.cells) if (owner[k] === cid) { owner[k] = id; e.cells.push(k); }
      els[cid] = null; boxGone[cid] = 1;
    }
    const cells = e.cells.filter(c => owner[c] === id);
    // a long thin rule (an underline, a border) breaks into a few lengths as it comes away, instead of falling as one bar
    // right across the screen (2026-12-23, user's recording)
    if (rigid && cells.length > 40 && !e.glyph) {
      let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const c of cells) { const x = c % W, y = (c / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, horiz = w >= 40 && h <= 5, vert = h >= 40 && w <= 5;
      if (horiz || vert) {
        const len = horiz ? w : h, cuts = [0]; while (cuts[cuts.length - 1] < len) cuts.push(cuts[cuts.length - 1] + 14 + ((R() * 16) | 0));
        const parts = cuts.slice(0, -1).map(() => []);
        for (const c of cells) { const v = horiz ? (c % W) - x0 : ((c / W) | 0) - y0; let k = 0; while (k + 1 < cuts.length - 1 && v >= cuts[k + 1]) k++; parts[k].push(c); }
        let first = true;
        for (const part of parts) if (part.length) { const s = makeSprite(part, 0, e.material); s.hasTexture = captured.has(id); if (first && e.bodyIdentity) s.bodyIdentity = e.bodyIdentity; else if (e.bodyIdentity) s.parentIdentity = e.bodyIdentity; s.va += (R() - 0.5) * 0.02; first = false; }
        els[id] = null; boxGone[id] = 1;
        if (opts.materialAware && e.isBox) for(let i=0;i<N;i++) if(boxOf[i]===id) {vacate(i);wakeAt(i);}
        return;
      }
    }
    if (cells.length) {const s=makeSprite(cells, 0, e.material);s.hasTexture=rigid && captured.has(id);if(rigid && e.glyph && !e.lost){s.glyph=id;s.originX=s.x;s.originY=s.y;}if(e.bodyIdentity)s.bodyIdentity=e.bodyIdentity;}
    els[id] = null; boxGone[id] = 1;
    if (opts.materialAware && e.isBox) for(let i=0;i<N;i++) if(boxOf[i]===id) {vacate(i);wakeAt(i);}
  }
  function makeSprite(cells, depth, material = 'legacy') {
    let sx = 0, sy = 0;
    for (const i of cells) { sx += i % W; sy += (i / W) | 0; }
    const n = cells.length, cx = sx / n, cy = sy / n;
    const s = { x: cx, y: cy, vx: (R() - 0.5) * 0.3, vy: 0, a: 0, va: n < 25000 ? (R() - 0.5) * 0.012 : 0, n, depth, material, bounces: 0,
      dx: new Float32Array(n), dy: new Float32Array(n), cr: new Uint8Array(n), cg: new Uint8Array(n), cb: new Uint8Array(n), cl: new Uint8Array(n), cm: new Uint8Array(n), edge: null, maxR: 0 };
    if(textureSource) s.uv=new Int32Array(n).fill(-1);
    const seen = new Set(cells);
    const edge = [];
    for (let k = 0; k < n; k++) {
      const i = cells[k], x = i % W, y = (i / W) | 0;
      s.dx[k] = x - cx; s.dy[k] = y - cy; s.cr[k] = colR[i]; s.cg[k] = colG[i]; s.cb[k] = colB[i]; s.cl[k] = life[i]; s.cm[k] = grid[i]; if(s.uv){s.uv[k]=textureSource[i];textureSource[i]=-1;}
      s.maxR = Math.max(s.maxR, Math.hypot(s.dx[k], s.dy[k]));
      if (x === 0 || x === W - 1 || !seen.has(i - 1) || !seen.has(i + 1) || !seen.has(i - W) || !seen.has(i + W)) edge.push(k);
      if(opts.materialAware && (layer[i]===1 && !wallBox[boxOf[i]] || layer[i]===2 && boxGone[boxOf[i]]))vacate(i); else if(opts.materialAware && layer[i]===1 && rimCell[i])hole[i]=1;
      grid[i] = E; owner[i] = 0; pristine[i] = 0; life[i] = 0; wakeAt(i);
    }
    s.edge = Int32Array.from(edge);
    if(rigid && n>=60 && materialOf(material).burn>.3)for(const k of edge){
      const i=cells[k];
      for(const j of [i-1,i+1,i-W,i+W])if(j>=0 && j<N && grid[j]===EMBER && !seen.has(j)){igniteBody(s,k);break;}
    }
    if(opts.materialAware)s.bodyIdentity=++bodySequence;
    sprites.push(s);
    return s;
  }
  // ---------- loose pieces burn from an edge too ----------
  // Cells keep their index while the piece burns: burnt ones are marked dead, so the renderer only repaints what changed.
  const key=(x,y)=>(x+4096)*8192+y+4096;
  function lattice(s){
    if(s.cells)return s.cells;
    s.ox=s.dx[0];s.oy=s.dy[0];s.lx=new Int16Array(s.n);s.ly=new Int16Array(s.n);
    s.cells=new Map();s.dead=new Uint8Array(s.n);s.alive=s.n;s.embers=new Map();s.changed=new Set();
    for(let k=0;k<s.n;k++){s.lx[k]=Math.round(s.dx[k]-s.ox);s.ly[k]=Math.round(s.dy[k]-s.oy);s.cells.set(key(s.lx[k],s.ly[k]),k);}
    return s.cells;
  }
  function igniteBody(s,k){
    lattice(s);
    if(!s.dead[k] && !s.embers.has(k)){s.embers.set(k,24);s.cl[k]=255;s.changed.add(k);}
  }
  function burnBody(s){
    const m=materialOf(s.material),co=Math.cos(s.a),si=Math.sin(s.a),heatUp=Math.sqrt(intensityScale());
    const at=(x,y)=>{const k=s.cells.get(key(x,y));return k===undefined||s.dead[k]?-1:k;};
    for(const [k,left] of [...s.embers]){
      const lx=s.lx[k],ly=s.ly[k],wx=s.x+co*s.dx[k]-si*s.dy[k],wy=s.y+si*s.dx[k]+co*s.dy[k];
      // Heat transfers only at the edge of the fragment. Water quenches
      // a submerged coal before it can ignite another surface.
      const px=Math.round(wx),py=Math.round(wy),contact=py*W+px;
      if(px>=0 && px<W && py>=0 && py<H && grid[contact]===WATER){
        s.embers.delete(k);s.changed.add(k);
        hiss();
        if (!rigid?.sealed && grid[contact-W]===E && R()<.25) setI(contact,STEAM,rr(60,95));
        continue;
      }
      if(px>=0 && px<W && py>=0 && underPool(px,Math.min(H-1,py))){
        if(R()<.15){s.embers.delete(k);s.cl[k]=Math.max(s.cl[k],215);s.changed.add(k);hiss();}
        continue;
      }
      if(!s.front && heatUp && px>=0 && px<W && py>=0 && py<H && (simulationSteps+k)%6===0){
        for(const [dx,dy] of N8){
          if(px+dx<0 || px+dx>=W || at(lx+dx,ly+dy)>=0)continue;
          const j=contact+dy*W+dx;
          if(!burns(j))continue;
          char(j,18); pristine[j]=0;wakeAt(j);
          if(life[j]>=180 && moisture[j]<16 && R()<.18*heatUp){
            setI(j,EMBER,24);edge[j]=1;
          }
          break;
        }
      }
      let feeding=false;
      for(const [dx,dy] of N8){const q=at(lx+dx,ly+dy);if(q>=0 && !s.embers.has(q)){feeding=true;break;}}
      if(!feeding && left<=1){
        s.embers.delete(k);s.dead[k]=1;s.alive--;s.unshaped=true;s.changed.add(k);if(s.uv)s.uv[k]=-1;
        if(R()<.12)crumbAt(s,k,Math.round(wx),Math.round(wy));
        else if(R()<.25)spark(wx,wy,(R()-.5)*.4+s.vx,-.2-R()*.5,R()<.5?[74,70,68]:[38,35,34],rr(50,130),7);
        continue;
      }
      s.embers.set(k,feeding?24:left-1-(R()*1.6|0));
      if(!feeding)continue;
      const [dx,dy]=N8[R()*8|0],q=at(lx+dx,ly+dy);
      if(q>=0 && !s.embers.has(q)){
        if(s.cl[q]<150){s.cl[q]+=24;s.changed.add(q);}
        else{
          const rise=-(si*dx+co*dy);   // which way is up once the piece has turned
          const grain=.55+.9*Math.abs(Math.sin(s.lx[q]*.31+Math.sin(s.ly[q]*.23)*2.1)*Math.cos(s.ly[q]*.27+s.lx[q]*.11));
          if(R()<.075*(1+.65*rise)*grain*m.burn*heatUp)igniteBody(s,q);
        }
      }
      for(let n=0;n<4;n++){
        const a=R()*6.283,d=1+9*R()*R(),c=at(Math.round(lx+Math.cos(a)*d),Math.round(ly+Math.sin(a)*d));
        if(c<0 || s.embers.has(c))continue;
        const most=215*Math.pow(Math.max(0,1-d/10.5),1.2);
        if(s.cl[c]<most){s.cl[c]=Math.min(most,s.cl[c]+16);s.changed.add(c);}
      }
      if(!opts.reduced && R()<.05)spark(wx,wy,(R()-.5)*.3+s.vx*.5,-.35-R()*.75,[255,170,60],rr(8,20),8);
      const x=Math.round(wx),y=Math.round(wy);
      if(x>=0&&x<W&&y>0&&y<H){heatTo(x,y,260,.02);if(R()<.02 && grid[(y-1)*W+x]===E)set(x,y-1,FIRE,rr(8,22));}
    }
  }
  function crumbAt(s,k,x,y){
    if(x<0||x>=W||y<0||y>=H||grid[y*W+x]!==E)return;
    const i=y*W+x;set(x,y,PIXEL,Math.min(215,s.cl[k]));colR[i]=s.cr[k];colG[i]=s.cg[k];colB[i]=s.cb[k];
  }
  // Flood the living cells: [largest, others…]
  function bodyParts(s){
    const seen=new Uint8Array(s.n),parts=[];
    for(let k0=0;k0<s.n;k0++){
      if(seen[k0]||s.dead[k0])continue;
      const part=[k0];seen[k0]=1;
      for(let q=0;q<part.length;q++){
        const x=s.lx[part[q]],y=s.ly[part[q]];
        for(const [dx,dy] of CARDINAL){const k=s.cells.get(key(x+dx,y+dy));if(k!==undefined&&!seen[k]&&!s.dead[k]){seen[k]=1;part.push(k);}}
      }
      parts.push(part);
    }
    return parts.sort((a,b)=>b.length-a.length);
  }
  function subBody(s,part){
    const n=part.length,co=Math.cos(s.a),si=Math.sin(s.a);let mx=0,my=0;
    for(const k of part){mx+=s.dx[k];my+=s.dy[k];}
    mx/=n;my/=n;
    const p={...s,x:s.x+co*mx-si*my,y:s.y+si*mx+co*my,n,cells:null,pose:null,rested:null,still:0,rest:null,revision:0,sentRevision:undefined,maxR:0,depth:s.depth+1,
      bodyIdentity:++bodySequence,parentIdentity:s.bodyIdentity,whole:!s.bent && s.whole!==false};
    for(const a of ['dx','dy','cr','cg','cb','cl','cm','uv'])if(s[a])p[a]=s[a].constructor.from(part,k=>s[a][k]);
    for(let q=0;q<n;q++){p.dx[q]-=mx;p.dy[q]-=my;p.maxR=Math.max(p.maxR,Math.hypot(p.dx[q],p.dy[q]));}
    lattice(p);
    part.forEach((k,q)=>{if(s.embers.has(k))p.embers.set(q,s.embers.get(k));});
    p.edge=livingEdge(p);
    return p;
  }
  function livingEdge(s){
    const out=[],live=(x,y)=>{const k=s.cells.get(key(x,y));return k!==undefined&&!s.dead[k];};
    for(let k=0;k<s.n;k++)if(!s.dead[k]&&(!live(s.lx[k]-1,s.ly[k])||!live(s.lx[k]+1,s.ly[k])||!live(s.lx[k],s.ly[k]-1)||!live(s.lx[k],s.ly[k]+1)))out.push(k);
    return Int32Array.from(out);
  }
  function spriteHits(s, x, y, a) {
    const c = Math.cos(a), sn = Math.sin(a), list = s.edge;
    for (let q = 0; q < list.length; q++) {
      const k = list[q];
      const px = Math.round(x + c * s.dx[k] - sn * s.dy[k]), py = Math.round(y + sn * s.dx[k] + c * s.dy[k]);
      if (py >= H || px < 0 || px >= W) return true;
      if (py < 0) continue;
      const t = grid[py * W + px];
      if (t !== E && !gas[t] && !fluid[t] && !(opts.materialAware && soft[t])) return true;
    }
    return false;
  }
  // Estimate the contact lever arm from the actual fragment silhouette.
  function contactArm(s,x,y,a) {
    const co=Math.cos(a),si=Math.sin(a);let sum=0,n=0;
    for(const k of s.edge){
      const rx=co*s.dx[k]-si*s.dy[k],ry=si*s.dx[k]+co*s.dy[k];
      const px=Math.round(x+rx),py=Math.round(y+ry);
      if(px<0||px>=W||py<0)continue;
      const t=py>=H?STONE:grid[py*W+px];
      if(t!==E&&!gas[t]&&!fluid[t]&&!soft[t]){sum+=rx;n++;}
    }
    return n?sum/n:0;
  }
  function displaceFragment(s) {
    const co=Math.cos(s.a),si=Math.sin(s.a),stride=Math.max(1,Math.ceil(s.edge.length/48));
    for(let q=0;q<s.edge.length;q+=stride){
      const k=s.edge[q],x=Math.round(s.x+co*s.dx[k]-si*s.dy[k]),y=Math.round(s.y+si*s.dx[k]+co*s.dy[k]);
      if(x<0||x>=W||y<0||y>=H)continue;
      const i=y*W+x;if(!fluid[grid[i]]&&!soft[grid[i]])continue;
      const side=s.dx[k]<0?-1:1;
      for(const [dx,dy] of [[side,0],[side*2,0],[0,-1],[-side,0]]){
        const nx=x+dx,ny=y+dy;if(nx<0||nx>=W||ny<0||ny>=H)continue;
        const j=ny*W+nx;if(grid[j]===E){swap(i,j);break;}
      }
    }
  }
  function transferDebris(s,x,y,a,density,next){
    const co=Math.cos(a),si=Math.sin(a),ids=new Set();
    const speed=Math.hypot(s.vx,s.vy);
    if(speed<.35)return false;
    for(const k of s.edge){
      const px=Math.round(x+co*s.dx[k]-si*s.dy[k]),py=Math.round(y+si*s.dx[k]+co*s.dy[k]);
      if(px<0||px>=W||py<0||py>=H)continue;
      const i=py*W+px,id=owner[i],e=els[id];
      if(grid[i]===PAGE&&e?.dynamicBody&&e.total<s.n*.35)ids.add(id);
    }
    let moved=false;
    for(const id of ids){
      const e=els[id];if(!e)continue;
      const cells=e.cells.filter(i=>owner[i]===id&&grid[i]===PAGE);
      if(!cells.length)continue;
      const d=materialOf(e.material).density;
      const ratio=cells.length*d/Math.max(1,s.n*density);
      if(ratio>.35)continue;
      const p=makeSprite(cells,0,e.material);sprites.pop();els[id]=null;
      p.bodyIdentity=e.bodyIdentity||p.bodyIdentity;
      const impulse=Math.min(3,speed/(1+ratio));
      p.vx=(p.x<s.x?-1:1)*impulse*.65;p.vy=Math.max(-1,s.vy*.25);p.va=p.vx*.015;
      s.vx*=1-ratio*.5;s.vy*=1-ratio*.5;next.push(p);moved=true;
    }
    return moved;
  }
  // Bounded silhouette contact between airborne bodies, with mass-weighted impulses.
  function collideMovingBodies() {
    
    const bodies=sprites.slice(0,128);
    const masks=bodies.map(s=>{const cells=new Set(),co=Math.cos(s.a),si=Math.sin(s.a);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;for(let k=0;k<s.n;k++){const x=Math.round(s.x+co*s.dx[k]-si*s.dy[k]),y=Math.round(s.y+si*s.dx[k]+co*s.dy[k]);if(x<0||x>=W||y<0||y>=H)continue;cells.add(y*W+x);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}return {cells,minX,maxX,minY,maxY};});
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j],A=masks[i],B=masks[j];
      if(A.maxX+1<B.minX||B.maxX+1<A.minX||A.maxY+1<B.minY||B.maxY+1<A.minY)continue;
      let cx=0,cy=0,n=0;const small=A.cells.size<B.cells.size?A.cells:B.cells,large=small===A.cells?B.cells:A.cells;
      for(const k of small){if(large.has(k)){cx+=k%W;cy+=(k/W)|0;if(++n>=64)break;}}
      if(!n)continue;cx/=n;cy/=n;
      let nx=b.x-a.x,ny=b.y-a.y,d=Math.hypot(nx,ny);if(d<.001){nx=0;ny=1;d=1;}nx/=d;ny/=d;
      const ia=1/Math.max(1,a.n*materialOf(a.material).density),ib=1/Math.max(1,b.n*materialOf(b.material).density);
      const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if(rel<0){const impulse=-1.2*rel/(ia+ib);a.vx-=impulse*ia*nx;a.vy-=impulse*ia*ny;b.vx+=impulse*ib*nx;b.vy+=impulse*ib*ny;
        a.va=Math.max(-.08,Math.min(.08,a.va-impulse*ia*((cx-a.x)*ny-(cy-a.y)*nx)/Math.max(4,a.maxR*a.maxR*.35)));
        b.va=Math.max(-.08,Math.min(.08,b.va+impulse*ib*((cx-b.x)*ny-(cy-b.y)*nx)/Math.max(4,b.maxR*b.maxR*.35)));}
      const correction=Math.min(2,Math.max(.3,Math.sqrt(n)*.2))/(ia+ib);
      const ax=a.x-nx*correction*ia,ay=a.y-ny*correction*ia,bx=b.x+nx*correction*ib,by=b.y+ny*correction*ib;
      if(!spriteHits(a,ax,ay,a.a)){a.x=ax;a.y=ay;}if(!spriteHits(b,bx,by,b.a)){b.x=bx;b.y=by;}
    }
  }
  // Only detached bodies belong to Matter. The page and loose matter stay
  // authoritative in the grid. No second integration or settling pass.
  let rigid, captured;
  function createRigidWorld() {
    if (!globalThis.Matter && typeof importScripts === 'function') importScripts('matter.min.js', 'glyph-physics.js');
    const Matter = globalThis.Matter;
    const { Engine, Bodies, Body, Composite, Constraint } = Matter;
    const links = [];   // the wrecking ball's chain: joints between bodies, dropped once either end has left the world
    const engine = Engine.create();
    engine.gravity.scale = .00042;
    const world = engine.world, registry = new Map(), terrain = new Map();
    const wall = (x,y,w,h) => Bodies.rectangle(x,y,w,h,{isStatic:true});
    Composite.add(world, [wall(-11,H/2,21,H+60), wall(W+10,H/2,21,H+60),
      wall(W/2,H+10,W+60,21), wall(W/2,-11,W+60,21)]);
    // The grid's border is two cells thick: a heavy load could squeeze small pieces through it.
    function bounds(x0,y0,x1,y1) {
      const t=60,w=x1-x0+2*t,h=y1-y0+2*t,cx=(x0+x1)/2,cy=(y0+y1)/2;
      Composite.add(world,[wall(x0+1.5-t/2,cy,t,h),wall(x1-1.5+t/2,cy,t,h),wall(cx,y0+1.5-t/2,w,t),wall(cx,y1-1.5+t/2,w,t)]);
    }
    let sink = null, grab = null;
    const covered = new Int32Array(N); let coveredCount = 0;   // every cell a piece lies on this step, once each

    // Merge identical horizontal runs vertically. Reconcile changed spans
    // before every solve so a released support cannot leave a collider.
    let rowSpans=[];
    // What each owner is to the walls, looked up once instead of per cell: 1 solid, 2 a glyph (solid only
    // while its box stands), 0 a divider. Burning pages rescan many rows every step, so this matters.
    let ownerKind=null;
    function syncTerrain() {
      if(rowSpans.length!==H)rowSpans=Array(H).fill(null);
      // During a big fire the walls follow the page every other step: a burning page changes rows every step,
      // and rebuilding the walls was the biggest single cost of a big fire. A piece meets a new hole one step late at most.
      if((simulationSteps&1) && fireCount>250 && rowSpans[0]!==null)return;   // only while a big fire is changing rows everywhere
      if(!ownerKind||ownerKind.length!==els.length){ownerKind=new Uint8Array(els.length);for(let k=0;k<els.length;k++){const e=els[k];ownerKind[k]=!e?1:e.divider?0:e.glyph?2:1;}}
      let same=true;
      for (let y=0; y<H; y++) {
        const old=rowSpans[y];
        if(old && ((y+simulationSteps)&3)){   // a sleeping row is still looked at every fourth step
          const row=(y>>CS)*CW;let busy=false;
          for(let c=row;c<row+CW && !busy;c++)busy=!!(awake[c]||awakeNext[c]);
          if(!busy)continue;
        }
        const found=[];
        for (let x=0; x<W;) {
          const start=x;
          while (x<W) {
            const i=y*W+x, m=grid[i];
            if (m===PAGE) { const k=ownerKind[owner[i]]; if (!(k===1 || (k===2 && layer[i]===2 && !boxGone[boxOf[i]]))) break; }
            else if (!(m===STONE || m===ICE || m===GLASS || m===WOOD || m===SURF || m===DIRT || m===GRAVEL)) break;   // packed earth and stones hold a body up; mud doesn't, so it sinks in
            x++;
          }
          if (start===x) { x++; continue; }
          found.push(start,x);
        }
        if(!old || old.length!==found.length || found.some((v,k)=>v!==old[k])){rowSpans[y]=found;same=false;}
      }
      if(same)return;
      const spans = new Map();
      for (let y=0; y<H; y++) {
        for (let n=0; n<rowSpans[y].length; n+=2) {
          const start=rowSpans[y][n],x=rowSpans[y][n+1];
          const key=start*W+x;
          let rows=spans.get(key);
          if (!rows) spans.set(key, rows=[]);
          const last=rows[rows.length-1];
          if (last && last.end===y) last.end++;
          else rows.push({start,x,y,end:y+1});
        }
      }
      const keep=new Set();
      for (const rows of spans.values()) for (const {start,x,y,end} of rows) {
        const key=((y*W+start)*W+x)*(H+1)+end;   // a number: string keys were a cost of their own
        keep.add(key);
        if (terrain.has(key)) continue;
        const b=wall((start+x-1)/2,(y+end-1)/2,x-start,end-y);
        b.collisionFilter.category=2;   // the page itself: pieces in front of it pass by
        terrain.set(key,b);
        Composite.add(world,b);
      }
      // One pass over the world's bodies, rather than a search of the whole list for each wall that goes.
      const gone=new Set();
      for (const [key,b] of terrain) if (!keep.has(key)) { gone.add(b); terrain.delete(key); }
      if (gone.size) { world.bodies=world.bodies.filter(b=>!gone.has(b)); Composite.setModified(world,true,true,false); }
    }

    function register(s) {
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let k=0;k<s.n;k++){
        left=Math.min(left,s.dx[k]); right=Math.max(right,s.dx[k]);
        top=Math.min(top,s.dy[k]); bottom=Math.max(bottom,s.dy[k]);
      }
      const w=right-left+1,h=bottom-top+1,m=materialOf(s.material);
      // Matter's friction is not scaled by mass: bodies measured in small cells came out so light that
      // resting contacts jammed (a pushed domino leaned on the next one and stopped).
      // The square root keeps steel clearly heavier than timber without the extreme mass ratios
      // that make stacked bodies rock forever.
      const feel={density:Math.sqrt(m.density)*.3,restitution:0,friction:.8};
      if(s.shard || s.parentIdentity){
        if(s.material==='glass')feel.friction=.34;
        if(s.material==='paper')feel.frictionAir=.018+Math.min(.035,.45/Math.sqrt(s.n));
      }
      let boxes;
      if(s.glyph){
        const cols=Math.round(w),rows=Math.round(h),mask=new Uint8Array(cols*rows);
        for(let k=0;k<s.n;k++)mask[Math.round(s.dy[k]-top)*cols+Math.round(s.dx[k]-left)]=1;
        boxes=HavocGlyph.outline(mask,cols,rows,left-.5,top-.5,cols,rows);
      }
      const b=s.glyph ? HavocGlyph.body(Matter,s.x,s.y,w,h,s.a,feel,boxes)
        : s.round ? Bodies.circle(s.x,s.y,s.round,{...feel,angle:s.a})
        : Bodies.rectangle(s.x,s.y,w,h,{...feel,angle:s.a});
      if(s.chainGroup)b.collisionFilter.group=s.chainGroup;
      if(s.roller)b.roller=s.roller;
      if(s.wrecker)b.wrecker=true;
      if(!s.glyph && (s.parentIdentity || s.shard) && s.edge.length>=3){
        const co=Math.cos(s.a),sn=Math.sin(s.a);
        const hull=Matter.Vertices.hull(Array.from(s.edge,k=>({x:s.x+s.dx[k]*co-s.dy[k]*sn,y:s.y+s.dx[k]*sn+s.dy[k]*co})));
        if(hull.length>=3 && Matter.Vertices.area(hull)>1)Body.setVertices(b,hull);
      }
      Body.setMass(b,s.n*feel.density);
      b.weight=s.n*m.density;
      Body.setAngularVelocity(b,s.va);
      if(s.front)b.collisionFilter.mask=~2;
      registry.set(s.bodyIdentity,b);
      Composite.add(world,b);
      return b;
    }

    // Transform cell offsets in the body's frame, then rebuild its actual
    // collision hull. Rest coordinates limit accumulated plastic strain.
    function deform(s, x, y, energy, tension=false) {
      const compliance={metal:.12,plastic:.33,panel:.2,paper:.38,wood:.09}[s.material];
      if(!compliance || s.glyph || s.n<30)return;
      const co=Math.cos(s.a),sn=Math.sin(s.a);
      const u=(x-s.x)*co+(y-s.y)*sn,v=(y-s.y)*co-(x-s.x)*sn;
      if(!s.rest)s.rest={x:s.dx.slice(),y:s.dy.slice()};
      const radius=Math.max(3,s.maxR*.48);
      // Saturate successive loads smoothly instead of clipping individual cells.
      const amount=Math.min(.16,energy*compliance*.32);
      const blend=amount/.16;
      const load=Math.hypot(u,v)||1;
      const normalX=u/load,normalY=(v||(!u?1:0))/load;
      let mx=0,my=0;
      for(let k=0;k<s.n;k++){
        const px=s.rest.x[k],py=s.rest.y[k];
        const influence=Math.exp(-((px-u)**2+(py-v)**2)/(radius*radius));
        const strain=influence*amount;
        const along=px*normalX+py*normalY;
        const across=py*normalX-px*normalY;
        const stretch=tension ? amount*Math.max(0,along)*.28 : -strain*radius*.65;
        // Transverse buckling under compression, narrowing under tension.
        const buckle=tension ? -across*amount*.06 :
          Math.sin(along*3/radius)*across*strain*.12;
        s.dx[k]+=normalX*stretch-normalY*buckle-blend*(s.dx[k]-px);
        s.dy[k]+=normalY*stretch+normalX*buckle-blend*(s.dy[k]-py);
        mx+=s.dx[k];my+=s.dy[k];
      }
      mx/=s.n;my/=s.n;
      for(let k=0;k<s.n;k++){s.dx[k]-=mx;s.dy[k]-=my;}
      s.revision=(s.revision||0)+1;s.bent=true;
      s.strain=Math.min(1,(s.strain||0)+amount);
      const b=registry.get(s.bodyIdentity);
      if(b){
        const verts=Array.from(s.edge,k=>({x:s.x+s.dx[k]*co-s.dy[k]*sn,y:s.y+s.dx[k]*sn+s.dy[k]*co}));
        const hull=Matter.Vertices.hull(verts);
        if(hull.length>=3 && Matter.Vertices.area(hull)>1){
          const mass=b.mass;
          Body.setVertices(b,hull);
          Body.setMass(b,mass);
        }
      }
    }

    function fracture(s,speed,levels=1,hit){
      if(!s.uv || s.glyph || (s.alive??s.n)<48 || s.depth>=4 || sprites.length>120)return false;
      let pieces=[s];
      for(let i=0;i<levels;i++){
        const next=[];
        for(const p of pieces)if(p.depth>=4 || !crack(p,speed,next,i?undefined:hit))next.push(p);
        pieces=next;
      }
      if(pieces.length===1)return false;
      const b=registry.get(s.bodyIdentity);
      if(b)Composite.remove(world,b);
      if(grab?.hit===b)grab=null;
      registry.delete(s.bodyIdentity);
      sprites.splice(sprites.indexOf(s),1,...pieces);
      return true;
    }

    // Resolve fracture after Matter finishes traversing the contact pairs.
    const contacts=[];
    Matter.Events.on(engine,'collisionStart',({pairs})=>{
      for(const {collision:c} of pairs){
        const {parentA:a,parentB:b}=c;
        const {x,y}=c.supports[0];
        // Speed where they touch: the end of a swinging beam hits far harder than its middle moves.
        const at=p=>{
          const v=Body.getVelocity(p),w=Body.getAngularVelocity(p);
          return {x:v.x-w*(y-p.position.y),y:v.y+w*(x-p.position.x)};
        };
        const va=at(a),vb=at(b);
        const speed=Math.abs((va.x-vb.x)*c.normal.x+(va.y-vb.y)*c.normal.y);
        if(speed<1.25)continue;
        for(const [body,other] of [[a,b],[b,a]]){
          if(body.isStatic){
            for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
              const id=owner[(Math.round(y)+dy)*W+Math.round(x)+dx];
              if(els[id]?.material==='glass')contacts.push({id,x,y,speed});
            }
          }else {
            // A splinter bouncing off a steel block must not crush the block.
            const share=other.isStatic ? 1 : Math.min(1,2*other.weight/(body.weight+other.weight));
            contacts.push({body,x,y,speed:speed*share});
          }
        }
      }
    });
    function resolveContacts(){
      const handled=new Set();
      for(const {body,id,x,y,speed} of contacts){
        if(handled.has(body||id))continue;
        handled.add(body||id);
        if(id){
          if(!els[id])continue;
          const before=sprites.length;
          release(id);
          if(sprites.length>before)fracture(sprites[before],speed,4,{x,y});
          continue;
        }
        const s=sprites.find(p=>registry.get(p.bodyIdentity)===body);
        if(!s)continue;
        // Paper that lands crumples. It takes a much harder hit than that to tear it.
        const threshold=materialOf(s.material).fracture*(SOFT[s.material] ? 1.8 : 1);
        const secondary=s.n>360 && speed>threshold*1.6 && s.material!=='metal' && sprites.length<80;
        if(speed>threshold && fracture(s,speed,secondary ? 2 : 1,{x,y}))continue;
        if(speed>2)deform(s,x,y,speed*.4);
      }
      contacts.length=0;
    }

    // Exchange submerged cells with free volume above the surface. Mark
    // destinations outside every moving silhouette, never delete excess water.
    const occupied=new Uint8Array(N), submerged=[];
    let displaced=0;
    function excludeWater(){
      for(const i of submerged){
        if(grid[i]!==WATER)continue;
        // Water gets out of the way sideways and swells beside the body. Straight up, it would hang over it.
        // Of a few places to either side, it takes the one where the surface is lowest.
        const y=(i/W)|0,x=i%W;
        let best=-1;
        for(let k=0;k<6;k++){
          const s=k&1?1:-1;
          let to=x;
          while(to>0 && to<W-1 && occupied[y*W+to])to+=s;
          to+=s*(1+(R()*110|0));
          if(to<1 || to>=W-1 || grid[y*W+to]!==WATER || occupied[y*W+to])continue;
          let j=y*W+to;
          while(j>=W && grid[j]===WATER && !occupied[j])j-=W;
          if(grid[j]===E && !occupied[j] && ((j/W)|0)>((best/W)|0))best=j;
        }
        if(best>=0){swap(i,best);grid[i]=SURF;covered[coveredCount++]=i;displaced++;continue;}
        for(let j=i-W;j>=0;j-=W){
          if(grid[j]===WATER || occupied[j])continue;
          if(grid[j]===E){
            swap(i,j);grid[i]=SURF;covered[coveredCount++]=i;displaced++;
          }
          break;
        }
      }
      for(let n=0;n<coveredCount;n++)occupied[covered[n]]=0;
      for(const i of submerged)occupied[i]=0;
      submerged.length=0;
    }

    // Give a partly burnt piece its new outline, weight and balance, and part it where the fire has gone through.
    function reshape(s,b){
      s.unshaped=false;
      const parts=bodyParts(s);
      for(const part of parts.slice(1)){
        if(part.length>=40 || part.length>=10 && sprites.length<90){const p=subBody(s,part);sprites.push(p);register(p);}
        else for(const k of part){
          const x=Math.round(s.x+Math.cos(s.a)*s.dx[k]-Math.sin(s.a)*s.dy[k]),y=Math.round(s.y+Math.sin(s.a)*s.dx[k]+Math.cos(s.a)*s.dy[k]);
          crumbAt(s,k,x,y);
        }
        for(const k of part){s.dead[k]=1;s.alive--;s.embers.delete(k);s.changed.add(k);if(s.uv)s.uv[k]=-1;}
      }
      if(s.alive<(s.n<60 ? 6 : 24)){for(let k=0;k<s.n;k++)if(!s.dead[k])crumbAt(s,k,Math.round(s.x+Math.cos(s.a)*s.dx[k]-Math.sin(s.a)*s.dy[k]),Math.round(s.y+Math.sin(s.a)*s.dx[k]+Math.cos(s.a)*s.dy[k]));return false;}
      let mx=0,my=0;
      for(let k=0;k<s.n;k++)if(!s.dead[k]){mx+=s.dx[k];my+=s.dy[k];}
      mx/=s.alive;my/=s.alive;
      const co=Math.cos(s.a),sn=Math.sin(s.a);
      for(let k=0;k<s.n;k++){s.dx[k]-=mx;s.dy[k]-=my;}
      if(s.rest)for(let k=0;k<s.n;k++){s.rest.x[k]-=mx;s.rest.y[k]-=my;}
      s.x+=co*mx-sn*my;s.y+=sn*mx+co*my;s.pose=null;
      s.edge=livingEdge(s);s.maxR=0;
      for(const k of s.edge)s.maxR=Math.max(s.maxR,Math.hypot(s.dx[k],s.dy[k]));
      const hull=Matter.Vertices.hull(Array.from(s.edge,k=>({x:s.x+s.dx[k]*co-s.dy[k]*sn,y:s.y+s.dx[k]*sn+s.dy[k]*co})));
      const v=Body.getVelocity(b);
      Body.setPosition(b,{x:s.x,y:s.y});
      if(hull.length>=3 && Matter.Vertices.area(hull)>1)Body.setVertices(b,hull);
      Body.setMass(b,s.alive*Math.sqrt(materialOf(s.material).density)*.3);
      b.weight=s.alive*materialOf(s.material).density;
      Body.setVelocity(b,v);
      return true;
    }

    // Uneven heating strains glass until the pane breaks into bodies.
    // Sampling keeps the cost of a large pane bounded.
    function thermalFracture(){
      if(simulationSteps%6)return;
      for(let id=1;id<els.length;id++){
        const e=els[id];
        if(e?.material!=='glass' || e.cells.length<48)continue;
        let low=Infinity,high=-Infinity;
        for(let k=0;k<e.cells.length;k+=Math.ceil(e.cells.length/600)){
          const i=e.cells[k];
          if(grid[i]!==PAGE || owner[i]!==id)continue;
          const t=tAt(i%W,(i/W)|0);
          low=Math.min(low,t);high=Math.max(high,t);
        }
        e.stress=Math.max(0,(e.stress||0)+(high-low>130 ? (high-low)/130 : -.5));
        if(e.stress<8)continue;
        const before=sprites.length;
        release(id);
        if(sprites.length===before)continue;
        sprites[before].thermal=true;
        fracture(sprites[before],1,4);
      }
    }

    function remove(x,y){
      const hit=Matter.Query.point([...registry.values()],{x,y}).pop();
      const s=sprites.find(p=>hit && registry.get(p.bodyIdentity)===hit);
      if(s?.material!=='wood')return;
      Composite.remove(world,hit);registry.delete(s.bodyIdentity);
      if(grab?.hit===hit)grab=null;
      sprites.splice(sprites.indexOf(s),1);
    }

    // A shot bites a ragged hole out of a loose piece; enough of them, and it breaks through there.
    const TOUGH={glass:1,paper:1,ink:1,wood:3,stone:4};
    function shootBody(x,y,energy){
      const hit=Matter.Query.point([...registry.values()],{x,y}).pop();
      const s=sprites.find(p=>hit && registry.get(p.bodyIdentity)===hit);
      if(!s || s.glyph || !s.uv)return !!s;
      if(s.material==='metal'){deform(s,x,y,energy*2);return true;}
      lattice(s);
      const c=Math.cos(s.a),sn=Math.sin(s.a),hx=(x-s.x)*c+(y-s.y)*sn,hy=(y-s.y)*c-(x-s.x)*sn,r=(SOFT[s.material] ? 4.5 : 3)*Math.sqrt(energy);
      let gone=0;
      for(let k=0;k<s.n;k++)if(!s.dead[k] && Math.hypot(s.dx[k]-hx,s.dy[k]-hy)<r*(.7+R()*.5)){
        const [wx,wy]=worldOf(s,k);
        if(R()<.6)fling(wx,wy,s.cr[k],s.cg[k],s.cb[k],x,y,1.6*energy);
        for(const [ox,oy] of N8){const q=s.cells.get(key(s.lx[k]+ox,s.ly[k]+oy));if(q!==undefined && !s.dead[q]){frayAt(s.uv[q],lipKind(s.material));s.changed.add(q);}}
        s.dead[k]=1;s.alive--;s.embers.delete(k);s.changed.add(k);s.uv[k]=-1;gone++;
      }
      if(gone && !reshape(s,hit)){s.damage=255;return true;}
      s.hits=(s.hits||0)+energy;
      if(s.hits>=(TOUGH[s.material]||2)*.95){s.hits=0;fracture(s,2,s.material==='glass' ? 3 : 1,{x,y});}
      return true;
    }

    function effect(kind,x,y,r,hole=0) {
      if(kind==='letGo'){grab=null;return;}
      if(kind==='drag' && grab){grab.x=x;grab.y=y;return;}
      if(kind==='grab'){
        const hit=Matter.Query.point([...registry.values()],{x,y}).pop();
        grab=hit ? {hit,x,y} : null;
        return;
      }
      const energy=intensityScale();
      if (!energy) return;
      if(kind==='dent'||kind==='fracture'){
        const hit=Matter.Query.point([...registry.values()],{x,y}).pop();
        let s=sprites.find(p=>hit && registry.get(p.bodyIdentity)===hit);
        if(!s && kind==='fracture' && grid[y*W+x]===PAGE && wound(x,y,energy*Math.max(.5,Math.min(5,(r/18)**2)),true))return;   // the page cracks where it is hit; shards cracked loose fall
        if(!s){
          const i=y*W+x,id=els[boxOf[i]] ? boxOf[i] : owner[i];
          if(!els[id])return;
          const before=sprites.length;
          release(id);
          s=sprites[before];
          if(!s)return;
          register(s);
        }
        if(kind==='fracture')fracture(s,energy*3,2,{x,y});
        else deform(s,x,y,energy*3);
        return;
      }
      if (kind==='ball' || kind==='roller') {
        // a disc of metal cells: the wrecking ball (on a chain from the top of the screen) or the roller (a drum that drives itself)
        const R0=kind==='ball'?10:9, disc=(cx,cy,rad,shade)=>{
          const s={x:cx,y:cy,n:0,material:'metal',bodyIdentity:++bodySequence,a:0,va:0,vx:0,vy:0,dx:[],dy:[],edge:[],cr:[],cg:[],cb:[],maxR:rad,round:rad};
          for(let v=-rad;v<=rad;v++)for(let u=-rad;u<=rad;u++){const d=Math.hypot(u,v);if(d>rad+.3)continue;
            s.dx.push(u);s.dy.push(v);if(d>rad-1)s.edge.push(s.n);
            const lit=Math.max(0,1-Math.hypot(u+rad*.35,v+rad*.35)/(rad*1.3)),l=shade(u,v,d,lit);s.cr.push(l[0]);s.cg.push(l[1]);s.cb.push(l[2]);s.n++;}
          s.cl=new Uint8Array(s.n);return s;};
        if(kind==='roller'){
          const dir=x<W/2?1:-1, s=disc(x,y,R0,(u,v,d,lit)=>{const band=d>R0-2?60:(Math.abs(u)<1.2||Math.abs(v)<1.2)?120:96;const l=band+lit*90;return [l+40,l+30,l-20];});
          s.roller=dir;s.vx=dir*1.5;sprites.push(s);register(s);events.push(['horn']);return;
        }
        // the wrecking ball: pinned at the top of the screen above where you click, let go from up to the side
        // the ball starts where you click (open space, presumably) and the pivot is up and across from it, so it swings
        // down and through towards the middle of the screen
        // clicked on something solid? start just above it instead, or the ball begins stuck inside a panel
        const solidAt=(cx,cy)=>{for(let v=-R0;v<=R0;v+=2)for(let u=-R0;u<=R0;u+=2){if(u*u+v*v>R0*R0)continue;const xx=Math.round(cx+u),yy=Math.round(cy+v);if(xx<0||xx>=W||yy<0||yy>=H)return true;const t=grid[yy*W+xx];if(t===PAGE||t===STONE||t===WOOD||t===GLASS||t===ICE)return true;}return false;};
        if(solidAt(x,y)){let best=null;for(let r=2;r<80&&!best;r+=2)for(let k=0;k<16&&!best;k++){const a=k/16*Math.PI*2,cx=Math.round(x+Math.cos(a)*r),cy=Math.round(y+Math.sin(a)*r);if(cy>R0+8&&cy<H-R0-2&&cx>R0&&cx<W-R0&&!solidAt(cx,cy))best=[cx,cy];}if(best){x=best[0];y=best[1];}}
        const py=3, side=x<W/2?1:-1, drop=Math.max(20,y-py), px=Math.max(4,Math.min(W-4,x+side*drop*0.9));
        const L=Math.hypot(x-px,y-py), th=Math.atan2(x-px,y-py);
        const bx=x, by=y, group=-(bodySequence+1);
        const ball=disc(bx,by,R0,(u,v,d,lit)=>{const l=40+lit*150+(d>R0-1?-12:0);return [l,l+4,l+10];});ball.chainGroup=group;ball.wrecker=true;
        const n=Math.max(4,Math.floor((L-R0)/5)), dxu=Math.sin(th), dyu=Math.cos(th), step=(L-R0)/n;
        const bodies=[];
        for(let k=0;k<n;k++){
          const cx=px+dxu*step*(k+.5), cy=py+dyu*step*(k+.5), s={x:cx,y:cy,n:0,material:'metal',bodyIdentity:++bodySequence,a:-th,va:0,vx:0,vy:0,dx:[],dy:[],edge:[],cr:[],cg:[],cb:[],maxR:3,chainGroup:group,front:true};   // the chain hangs in front of the page; the ball hits it
          for(let v=-2;v<=2;v++)for(let u=-1;u<=1;u++){s.dx.push(u);s.dy.push(v);if(Math.abs(u)===1||Math.abs(v)===2)s.edge.push(s.n);const l=(k%2?92:120)+(u===-1?24:0);s.cr.push(l);s.cg.push(l+3);s.cb.push(l+8);s.n++;}
          s.cl=new Uint8Array(s.n);sprites.push(s);bodies.push(register(s));
        }
        sprites.push(ball);const bb=register(ball);
        const half={x:dxu*step/2,y:dyu*step/2};
        const join=(o)=>{const c=Constraint.create({stiffness:.95,damping:.05,...o});Composite.add(world,c);links.push(c);};
        join({pointA:{x:px,y:py},bodyB:bodies[0],pointB:{x:-half.x,y:-half.y},length:0});
        for(let k=0;k+1<n;k++)join({bodyA:bodies[k],pointA:{x:half.x,y:half.y},bodyB:bodies[k+1],pointB:{x:-half.x,y:-half.y},length:.3});
        join({bodyA:bodies[n-1],pointA:{x:half.x,y:half.y},bodyB:bb,pointB:{x:-dxu*R0,y:-dyu*R0},length:.3});
        return;
      }
      if (kind==='weight') {
        // Keep mass predictable. Vary machining marks and the brushed finish.
        const w=24,h=14,n=w*h, finish=bodySequence%3;
        const s={x,y,n,material:'metal',bodyIdentity:++bodySequence,a:0,va:0,vx:0,vy:energy,
          dx:[],dy:[],edge:[],cr:[],cg:[],cb:[],cl:new Uint8Array(n),maxR:14};
        for(let k=0;k<n;k++){
          const u=k%w,v=Math.floor(k/w);
          s.dx.push(u-(w-1)/2); s.dy.push(v-(h-1)/2);
          if(!u||!v||u===w-1||v===h-1)s.edge.push(k);
          const bevel=Math.min(u,v,w-1-u,h-1-v);
          const grain=((u*7+v*19+finish*11)%13)-6;
          const groove=v>3 && v<h-4 && Math.abs(u-w/2)===3+finish;
          const l=!bevel ? (!v||!u ? 204 : 48) : (bevel===1 ? 100 : 154-v*5+grain)-(groove ? 38 : 0);
          s.cr.push(l);s.cg.push(l+6);s.cb.push(l+13);
        }
        sprites.push(s);
        return;
      }
      // the black hole pulls the loose world in too (snow, water, fire, debris), not only bodies and words, so what you see
      // spiralling into it is the page's own matter
      if(kind==='sink'){sink={x,y,r:r*2,life:150};sinks.push({x,y,r:2,max:Math.min(90,r*2),grow:Math.min(90,r*2)/40,t:0,life:150,ate:0});}
      if(kind!=='shoot' && kind!=='sink')return;
      let nearest=Infinity, word;
      const ids=new Set();
      for(let yy=Math.max(0,y-r);yy<=Math.min(H-1,y+r);yy++)
        for(let xx=Math.max(0,x-r);xx<=Math.min(W-1,x+r);xx++){
          const id=owner[yy*W+xx];
          const distance=(xx-x)**2+(yy-y)**2;
          if(!els[id]?.glyph || distance>r*r)continue;
          if(distance<nearest){nearest=distance;word=els[id].glyph;}
          ids.add(id);
        }
      if(kind==='shoot' && word){
        ids.clear();
        for(let id=1;id<els.length;id++)if(els[id]?.glyph===word)ids.add(id);
      }
      for(const id of ids){
        const before=sprites.length;
        release(id);
        if(before===sprites.length)continue;
        const s=sprites[before], b=register(s);
        HavocGlyph.kick(Body,b,s.x-x,s.y-y,0,-1.3*energy,0,0,(a,z)=>(a+R()*(z-a))*energy);
        ({x:s.vx,y:s.vy}=Body.getVelocity(b)); s.va=Body.getAngularVelocity(b);
      }
      if(kind==='shoot'){
        if(!word && !shootBody(x,y,energy)){
          const scale=Math.sqrt(energy);
          if(!hole || !burnHole(x,y,(1.2+Math.max(0,hole-9)*.45)*scale))
            wound(x,y,energy*(hole ? Math.max(.5,Math.min(3,hole/18)) : 1));
        }
        radialImpulse(x,y,r,1.6);
      }
    }

    function wakeCells(at) {   // neighbouring cells nearly always share a chunk
      for(let k=0,last=-1;k<at.length;k++){
        const i=at[k],near=i>>2;
        if(i>=0 && near!==last){last=near;wakeAt(i);}
      }
    }
    function cover() {
      for(const s of sprites) {
        // Keep a resting body's footprint still. Sub-cell jitter otherwise pumps water over it on every step.
        const alive=s.alive??s.n;
        s.moved=!s.pose || s.covered!==alive || Math.abs(s.x-s.pose.x)+Math.abs(s.y-s.pose.y)+Math.abs(s.a-s.pose.a)*s.maxR>.6;
        if(s.moved){
          // The grid cells it lies on. Worked out again only when it moves: most pieces are at rest most of the time.
          s.pose={x:s.x,y:s.y,a:s.a};s.covered=alive;
          if(s.at)wakeCells(s.at);   // what it leaves behind is open again
          const c=Math.cos(s.a),sn=Math.sin(s.a);
          if(!s.at || s.at.length!==s.n)s.at=new Int32Array(s.n);
          for(let k=0;k<s.n;k++){
            const x=Math.round(s.x+c*s.dx[k]-sn*s.dy[k]),y=Math.round(s.y+sn*s.dx[k]+c*s.dy[k]);
            s.at[k]=x<0||x>=W||y<0||y>=H || s.dead && s.dead[k] ? -1 : y*W+x;
          }
          wakeCells(s.at);
        }
        let wet=0,hot=false;
        const creeps=!s.glyph && s.n>=60 && materialOf(s.material).burn>.3;
        for(let k=0;k<s.n;k++){
          const i=s.at[k];
          if(i<0)continue;
          const t=grid[i];
          if(t===WATER || grid[i+W]===WATER || grid[i-W]===WATER ||
             (grid[i-1]===WATER && i%W!==0) || (grid[i+1]===WATER && i%W!==W-1))wet++;
          if(t===FIRE||t===EMBER||t===LAVA||grid[i+W]===FIRE||grid[i-W]===FIRE){if(!creeps)hot=true;else if(R()<(t===LAVA?.2:.02))igniteBody(s,k);}
          if(t===E){grid[i]=SURF;occupied[i]=1;covered[coveredCount++]=i;}
          else if(t===WATER&&!occupied[i]){occupied[i]=1;submerged.push(i);}
          else if(t===SNOW&&opts.materialAware&&s.moved){
            // Snow (2026-12-22, user: weights went straight through it): a body ploughs it aside, out to the side it is
            // on or up over itself, and only if there's nowhere to go is it packed away
            const x=i%W,side=s.dx[k]<0?-1:1;let to=-1;
            for(let d=1;d<=5&&to<0;d++)for(const [dx,dy] of [[side*d,0],[side*d,-1],[0,-d],[-side*d,0]]){const nx=x+dx,ny=((i/W)|0)+dy;if(nx<0||nx>=W||ny<0)continue;const j=ny*W+nx;if(grid[j]===E&&!occupied[j]){to=j;break;}}
            if(to>=0)swap(i,to);else setI(i,E);
            grid[i]=SURF;occupied[i]=1;covered[coveredCount++]=i;
          }
        }
        // and it doesn't sink to the bottom: the snow under it is pressed into a hard crust it comes to rest on. A fast,
        // heavy drop sinks further before the crust holds.
        if(opts.materialAware&&s.moved){
          const sp=Math.hypot(s.vx||0,s.vy||0),hold=Math.max(.06,.45-sp*.08-Math.min(.2,s.n/6000));
          for(let k=0;k<s.n;k++){const i=s.at[k];if(i<0||i+W>=N)continue;if(grid[i+W]===SNOW&&R()<hold){setI(i+W,ICE);life[i+W]=0;}}
        }
        // After volume exclusion the interior is dry. Estimate the immersed
        // fraction from the waterline at both flanks instead of counting only
        // the single wet layer on the underside.
        s.wet=wet/s.n;
        if(wet && !s.inWater && simulationSteps>30)ripple(Math.round(s.x),Math.min(3,.5+Math.hypot(s.vx,s.vy)*.5+Math.sqrt(s.n)*.01)); s.inWater=wet>0;
        const body=registry.get(s.bodyIdentity);
        if(wet && body){
          const {min,max}=body.bounds;
          let immersion=0,samples=0;
          for(const x of [Math.floor(min.x)-1,Math.ceil(max.x)+1]){
            if(x<0 || x>=W)continue;
            let y=Math.min(H-1,Math.ceil(max.y));
            while(y>=0 && y>=min.y && grid[y*W+x]!==WATER)y--;
            if(y<min.y || y<0)continue;
            while(y>min.y && grid[(y-1)*W+x]===WATER)y--;
            immersion+=Math.min(1,(max.y-y+1)/Math.max(1,max.y-min.y));
            samples++;
          }
          if(samples)s.wet=Math.max(s.wet,immersion/samples);
        }
        if(hot && materialOf(s.material).burn>.3)s.burning=true;
        if(s.wet>.1)s.burning=false;
        // Record direct contact before volume exclusion moves the water.
        if(wet && s.embers?.size){
          for(const k of s.embers.keys()){
            const i=s.at[k];
            if(i<0)continue;
            const x=i%W;
            if(grid[i]===WATER || grid[i+W]===WATER || grid[i-W]===WATER ||
               (x && grid[i-1]===WATER) || (x+1<W && grid[i+1]===WATER)){
              s.embers.delete(k);s.changed.add(k);hiss();
            }
          }
        }
      }
      excludeWater();
    }
    // A hot contact needs both a Matter contact and adjacent occupied cells.
    // Sample before igniting anything so heat cannot cascade across a pile in one tick.
    function conduct(touching){
      if(simulationSteps%6 || !touching.size || !intensityScale())return;
      const hot=new Map();
      for(const s of sprites){
        if(!s.embers?.size || !s.at)continue;
        const b=registry.get(s.bodyIdentity);
        if(!touching.has(b))continue;
        for(const k of s.embers.keys()){
          const i=s.at[k];
          if(i>=0 && grid[i]!==WATER)hot.set(i,b);
        }
      }
      if(!hot.size)return;
      for(const s of sprites){
        const contacts=touching.get(registry.get(s.bodyIdentity));
        if(!contacts || !s.at || s.glyph || s.wet>.1 || materialOf(s.material).burn<=.3)continue;
        for(const k of s.edge){
          const i=s.at[k];
          if(i<0 || grid[i]===WATER || s.dead?.[k] || s.embers?.has(k))continue;
          const x=i%W;
          for(const [dx,dy] of N8){
            if(x+dx<0 || x+dx>=W)continue;
            const source=hot.get(i+dx+dy*W);
            if(!source || !contacts.includes(source))continue;
            lattice(s);
            s.cl[k]=Math.min(255,s.cl[k]+Math.ceil(32*materialOf(s.material).burn));
            s.changed.add(k);
            if(s.cl[k]>=180)igniteBody(s,k);
            break;
          }
        }
      }
    }
    // Rubble lying on a piece weighs it down (a floating splinter held up a whole heap), and soaked char is heavier than
    // water. Burnt crust has no strength left: in water it washes off in crumbs, and a piece that is mostly char falls apart.
    const RUBBLE=new Uint8Array(256);for(const m of [PIXEL,ASH,SAND,SNOW,DIRT,GRAVEL,MUD])RUBBLE[m]=1;
    function burden(s){
      let load=0,burnt=0;
      for(const k of s.edge){
        const i=s.at[k];if(s.cl[k]>=200)burnt++;
        if(i<W)continue;
        for(let j=i-W,d=0;j>=0 && d<60 && RUBBLE[grid[j]];j-=W,d++)load++;
      }
      s.load=load;s.burnt=s.edge.length ? burnt/s.edge.length : 0;
      if(s.wet>.3)s.soaked=Math.min(1,(s.soaked||0)+.04);
    }
    function crumble(s){
      if(s.glyph || s.embers?.size || !s.burnt || materialOf(s.material).burn<=.3)return;
      const wet=s.wet>.2;if(!wet && s.burnt<.6)return;
      lattice(s);
      const co=Math.cos(s.a),si=Math.sin(s.a),odds=wet ? .07 : .02;
      for(let n=Math.min(s.edge.length,500);n>0;n--){
        const k=s.edge[R()*s.edge.length|0];
        if(s.dead[k] || s.cl[k]<200 || R()>odds)continue;
        s.dead[k]=1;s.alive--;s.unshaped=true;s.changed.add(k);if(s.uv)s.uv[k]=-1;
        if(R()<.6)crumbAt(s,k,Math.round(s.x+co*s.dx[k]-si*s.dy[k]),Math.round(s.y+si*s.dx[k]+co*s.dy[k]));
      }
    }
    function solve() {
      for(let n=0;n<coveredCount;n++)if(grid[covered[n]]===SURF)grid[covered[n]]=E;
      coveredCount=0;
      if(sink && --sink.life<=0)sink=null;
      if(sink && sink.life%4===0)environmentalImpulse(sink.x,sink.y,Math.min(80,sink.r),-3*intensityScale());
      thermalFracture();
      if(!sprites.length)return;
      syncTerrain();
      const tears=[], disturbed=new Set(), grounded=new Set(), touching=new Map();
      for(const {isActive,collision:{parentA:a,parentB:b}} of engine.pairs.list){
        if(!isActive)continue;
        if(a.isStatic)grounded.add(b);
        else if(b.isStatic)grounded.add(a);
        else for(const [p,q] of [[a,b],[b,a]]){if(!touching.has(p))touching.set(p,[]);touching.get(p).push(q);}
      }
      conduct(touching);
      for(const p of grounded)for(const q of touching.get(p)||[])grounded.add(q);
      for(const {isActive,collision:{parentA:a,parentB:b}} of engine.pairs.list)
        if(isActive && !a.isStatic && !b.isStatic && !(a.still && b.still)){
          // a splinter can't keep a steel block awake
          if(b.weight>.2*a.weight)disturbed.add(a);
          if(a.weight>.2*b.weight)disturbed.add(b);
        }
      const current=sprites;sprites=[];   // pieces that part while burning are added here
      const kept=current.filter(s=>{
        const b=registry.get(s.bodyIdentity)||register(s);
        const dx=sink?sink.x-s.x:0,dy=sink?sink.y-s.y:0,d=Math.hypot(dx,dy);
        if(grab?.hit===b){
          const distance=Math.hypot(grab.x-s.x,grab.y-s.y);
          if(distance>18 && simulationSteps%5===0 && !s.glyph){
            deform(s,grab.x,grab.y,Math.min(2,distance/45),true);
            if(s.strain>.65 && ['paper','plastic','panel'].includes(s.material))tears.push(s);
          }
          const clamp=v=>Math.max(-7,Math.min(7,v));
          s.vx=clamp(.48*s.vx+.15*(grab.x-s.x));
          s.vy=clamp(.48*s.vy+.15*(grab.y-s.y))-.117;
        }
        if(sink && d<sink.r){
          const pull=1.4*intensityScale()*(1-d/sink.r)/Math.max(1,d);
          s.vx=s.vx*.89+dx*pull;s.vy=s.vy*.89+dy*pull-.117;
        }
        if(s.burning){
          s.damage=(s.damage||0)+2*materialOf(s.material).burn;
          for(let k=0;k<s.n;k++){
            s.cl[k]=Math.max(s.cl[k],Math.min(255,s.damage));
            if(R()>Math.min(.008,5/s.n) && s.damage<255)continue;
            const x=Math.round(s.x+Math.cos(s.a)*s.dx[k]-Math.sin(s.a)*s.dy[k]);
            const y=Math.round(s.y+Math.sin(s.a)*s.dx[k]+Math.cos(s.a)*s.dy[k]);
            if(x>=0&&x<W&&y>=0&&y<H&&grid[y*W+x]===E)
              set(x,y,s.damage>=255?(R()<Math.min(.03,12/s.n)?EMBER:ASH):FIRE,rr(10,24));
          }
        }
        if(s.at && (simulationSteps+(s.bodyIdentity||0))%10===0)burden(s);
        if(s.burnt && (simulationSteps+(s.bodyIdentity||0))%6===0)crumble(s);
        if(s.embers?.size)burnBody(s);
        // Rebuild only after actual material loss, even if the last
        // ember went out between scheduled geometry updates.
        if(s.unshaped && simulationSteps%12===0 && !reshape(s,b))s.damage=255;
        // A chip under something many times its weight is ground to crumbs, or a block rolls on it forever.
        const trapped=!s.glyph && s.n<=32 && grounded.has(b) &&
          (touching.get(b)||[]).some(o=>o.weight>(SOFT[s.material] ? 32 : 100)*b.weight && o.position.y<s.y);
        s.pressed=trapped ? (s.pressed||0)+1 : 0;
        if(s.pressed>24){
          const c=Math.cos(s.a),sn=Math.sin(s.a);
          for(let k=0;k<s.n;k++)if(!(s.dead && s.dead[k]))fling(s.x+c*s.dx[k]-sn*s.dy[k],s.y+sn*s.dx[k]+c*s.dy[k],s.cr[k],s.cg[k],s.cb[k],s.x,s.y,.4);
          s.damage=255;
        }
        if((sink && d<Math.max(5,s.maxR*.45)) || s.damage>=255){
          if(grab?.hit===b)grab=null;
          Composite.remove(world,b); registry.delete(s.bodyIdentity);return false;
        }
        const wet=s.wet||0;
        if(!wet && Math.hypot(s.vx,s.vy)>.3)displaceFragment(s);
        // Only a real impact bounces. Resting contacts with bounce never come to rest.
        b.restitution=Math.hypot(s.vx,s.vy)>1.2 ? (s.material==='metal' ? .14 : materialOf(s.material).restitution) : 0;
        if(simulationSteps%15===0){
          const p=s.rested;
          s.still=p && Math.hypot(s.x-p.x,s.y-p.y)+Math.abs(s.a-p.a)*s.maxR<(s.still>1 ? 5 : 2) ? (s.still||0)+1 : 0;
          s.rested={x:s.x,y:s.y,a:s.a};
        }
        // Calm a body that isn't going anywhere, unless something still moving is leaning on it.
        // A slow but steady lean is a real fall starting: jitter keeps changing direction.
        // Something falling with nothing under it is never at rest, however slowly it starts.
        s.lean=(s.lean||0)*.9+Math.sign(Math.abs(s.va)>1e-6 ? s.va : 0)*.1;
        b.still=s.still>1 && Math.abs(s.lean)<.9 && grounded.has(b);
        if(b.still && !disturbed.has(b) && grab?.hit!==b && Math.hypot(s.vx,s.vy)<.6){
          s.vx*=.6;s.vy*=.6;Body.setAngularVelocity(b,s.va*.6);
        }
        Body.setVelocity(b,{x:s.vx*(1-.12*wet),y:s.vy*(1-.15*wet)-.117*wet/(materialOf(s.material).density+(wet ? 1.1*(s.soaked||0)*(s.burnt||0)+1.6*(s.load||0)/Math.max(1,s.alive??s.n) : 0))});
        return true;
      });
      sprites=kept.concat(sprites);
      // Short steps keep heavy loads on thin pieces from being thrown off again.
      if(links.length && simulationSteps%20===0){const live=new Set(world.bodies);for(let k=links.length-1;k>=0;k--){const c=links[k];if((c.bodyA&&!live.has(c.bodyA))||(c.bodyB&&!live.has(c.bodyB))){Composite.remove(world,c);links.splice(k,1);}}}
      // the roller drives itself along
      for(const b of world.bodies)if(b.roller){
        Body.setAngularVelocity(b,b.roller*.09);if(Math.abs(b.velocity.x)<1.2)Body.setVelocity(b,{x:b.velocity.x+b.roller*.08,y:b.velocity.y});
        // and flattens the ground in front of it: loose earth above where the drum touches down is cut off and pressed into
        // the dips just ahead, and snow under it packs into ice
        const r=b.circleRadius||9, cx=Math.round(b.position.x), bot=Math.round(b.position.y+r), dir=b.roller;
        let carry=[];
        for(let dx=r-2;dx<=r+1;dx++){const x=cx+dir*dx;if(x<0||x>=W)continue;
          for(let y=Math.max(0,bot-2*r);y<bot-1&&y<H;y++){const i=y*W+x,m=grid[i];if(m===DIRT||m===MUD||m===SAND||m===GRAVEL||m===SNOW||m===ASH){carry.push([m,life[i]]);set(x,y,E);}}}
        for(let dx=r;dx<=r+6&&carry.length;dx++){const x=cx+dir*dx;if(x<0||x>=W)continue;
          for(let y=bot;y<Math.min(H,bot+4)&&carry.length;y++){const i=y*W+x;if(grid[i]===E){const [m,l]=carry.pop();set(x,y,m,l);}}}
        for(let dx=-r+2;dx<=r-2;dx++){const x=cx+dx;if(x<0||x>=W||bot>=H)continue;const i=bot*W+x;if(grid[i]===SNOW)set(x,bot,ICE);}
      }
      // the wrecking ball breaks what it hits: small things come loose and fly, big panels crumble where it strikes
      for(const b of world.bodies)if(b.wrecker){
        const sp=Math.hypot(b.velocity.x,b.velocity.y);if(sp<1.1)continue;
        const r=(b.circleRadius||10)+2, cx=b.position.x, cy=b.position.y, hit=new Set();
        for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(H-1,Math.ceil(cy+r));y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(W-1,Math.ceil(cx+r));x++){
          if((x-cx)**2+(y-cy)**2>r*r)continue;const i=y*W+x;if(grid[i]!==PAGE)continue;const id=owner[i],e=els[id];if(!e||e.structure)continue;
          if(e.total<1500&&!e.wall)hit.add(id);else if(R()<Math.min(.9,sp*.25))grain(i);
        }
        for(const id of hit){const before=sprites.length;release(id);for(let k=before;k<sprites.length;k++){const p=sprites[k];const dx=p.x-cx,dy=p.y-cy,d=Math.hypot(dx,dy)||1;p.vx=b.velocity.x*.8+dx/d*sp*.6;p.vy=b.velocity.y*.8+dy/d*sp*.6-.5;p.va=(R()-.5)*.1;}}
        if(hit.size)events.push(['crack']);
      }
      for(let k=0;k<4;k++)Engine.update(engine,1000/240);
      for(const s of sprites){
        const b=registry.get(s.bodyIdentity);
        s.x=b.position.x;s.y=b.position.y;s.a=b.angle;s.va=Body.getAngularVelocity(b);
        ({x:s.vx,y:s.vy}=Body.getVelocity(b));
      }
      resolveContacts();
      for(const s of tears)if(registry.has(s.bodyIdentity))fracture(s,1,1,grab ? {x:grab.x,y:grab.y} : undefined);
    }
    // the Cut tool through the wrecking ball's chain: the joint it crosses lets go
    function cutChain(x0,y0,x1,y1){
      const dx=x1-x0,dy=y1-y0,l2=dx*dx+dy*dy||1;
      for(let k=links.length-1;k>=0;k--){const c=links[k];if(!c.bodyB)continue;const p=Constraint.pointBWorld(c),t=Math.max(0,Math.min(1,((p.x-x0)*dx+(p.y-y0)*dy)/l2));
        if(Math.hypot(x0+dx*t-p.x,y0+dy*t-p.y)<4.5){Composite.remove(world,c);links.splice(k,1);events.push(['clank']);}}
    }
    return {cutChain,cover,solve,effect,bounds,get footprint(){return covered.subarray(0,coveredCount);},remove,get displaced(){return displaced;},get sink(){return sink;}};
  }

  function updateSprites() {
    const next = [];
    for (const s of sprites) {
      // Sample the fragment boundary rather than scanning every textured cell.
      let wet = 0, samples = 0;
      if (opts.materialAware) {
        const stride = Math.max(1, Math.ceil(s.edge.length / 32));
        const co = Math.cos(s.a), si = Math.sin(s.a);
        for(let q=0;q<s.edge.length;q+=stride){
          const k=s.edge[q], x=Math.round(s.x+co*s.dx[k]-si*s.dy[k]), y=Math.round(s.y+si*s.dx[k]+co*s.dy[k]);
          if(x<0||x>=W||y<0||y>=H)continue;
          samples++; if(grid[y*W+x]===WATER)wet++;
        }
      }
      if(opts.materialAware && Math.abs(s.vy)+Math.abs(s.vx)>.3)displaceFragment(s);
      const immersion = wet / Math.max(1,samples);
      const density = materialOf(s.material).density;
      s.vy = Math.min(s.vy + 0.18 - immersion*0.24/(opts.materialAware ? density : 1), 6); s.vx *= 0.995-immersion*0.12; s.vy *= 1-immersion*0.12; if(opts.materialAware)s.va*=1-immersion*.15;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(s.vy), Math.abs(s.vx), Math.abs(s.va) * s.maxR)));
      let alive = true;
      for (let st = 0; st < steps; st++) {
        const nx = s.x + s.vx / steps, ny = s.y + s.vy / steps;
        let na = s.a + s.va / steps;
        if (!opts.materialAware && Math.abs(na) > 0.35) { na = Math.sign(na) * 0.35; s.va = 0; }
        if (spriteHits(s, nx, ny, na)) {
          if(opts.materialAware&&transferDebris(s,nx,ny,na,density,next)&&!spriteHits(s,nx,ny,na)){s.x=nx;s.y=ny;s.a=na;continue;}
          const impact = s.vy;
          if(opts.materialAware&&impact>2.5){
            const co=Math.cos(na),si=Math.sin(na),budget=Math.min(12,Math.ceil(impact*density));
            let hits=0;
            for(const k of s.edge){if(hits>=budget)break;const x=Math.round(nx+co*s.dx[k]-si*s.dy[k]),y=Math.round(ny+si*s.dx[k]+co*s.dy[k]);if(x<0||x>=W||y<0||y>=H)continue;
              const j=y*W+x;if(grid[j]!==PAGE)continue;
              const mat=els[owner[j]]?.material, strength=materialOf(mat).strength;
              if(impact*density>strength){setI(j,E);hits++;}
            }
          }
          if(opts.materialAware && impact>=0){
            const arm=contactArm(s,nx,ny,na);
            // Off-centre upward contact generates angular impulse; centred support stays stable.
            const inertia=Math.max(4,s.maxR*s.maxR*.35);
            const torque=-arm*Math.max(.18,impact)/inertia;
            s.va=Math.max(-.08,Math.min(.08,s.va*.65+torque));
            if(impact<1.1 && Math.abs(arm)>Math.max(2,s.maxR*.12)){
              const turn=Math.sign(s.va)*Math.min(Math.abs(s.va),.6/Math.max(1,s.maxR));
              let tipped=false;
              for(const lift of [0,.25,.5,1]){
                if(!spriteHits(s,s.x,s.y-lift,s.a+turn)){
                  s.y-=lift;s.a+=turn;s.vy=0;tipped=true;break;
                }
              }
              if(tipped){s.tipFrames=(s.tipFrames||0)+1;if(s.tipFrames<180)break;}
            }
          }
          if (impact > (opts.materialAware ? materialOf(s.material).fracture : 2.6) && s.n > 80 && s.depth < 2 && crack(s, impact, next)) { alive = false; break; }
          if (impact > 1.1 && s.bounces < 2) {
            s.vy = -impact * (opts.materialAware?materialOf(s.material).restitution:.3); s.vx = opts.materialAware?s.vx*.72:s.vx+(R()-.5)*.6; if (s.n < 25000) s.va += (R() - 0.5) * 0.02; s.bounces++;
            crumble(s, 0.01);
          } else { settle(s); alive = false; }
          break;
        }
        s.x = nx; s.y = ny; s.a = na;
      }
      if (alive) next.push(s);
    }
    sprites = next;
    if(opts.materialAware && sprites.length>1)collideMovingBodies();
  }
  function worldOf(s, k) {
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    return [s.x + c * s.dx[k] - sn * s.dy[k], s.y + sn * s.dx[k] + c * s.dy[k]];
  }
  function split(s, impact, out, hit) {
    lattice(s);
    // On a moving pane the primary split follows the impact radius in local space.
    const axis=hit ? Math.atan2(hit.y-s.y,hit.x-s.x)-s.a+Math.PI/2 : 0;
    const th = s.thermal ? R() * Math.PI : s.material === 'glass' ? axis+(R() - 0.5) * 1.5 : s.material === 'wood' ? Math.PI / 2 + (R() - 0.5) * 0.3 : hit && SOFT[s.material] ? axis+(R()-.5)*.9 : R() * Math.PI;
    const nx = Math.cos(th), ny = Math.sin(th), off = ragged(s.material);
    let at = (R() - 0.5) * s.maxR * 0.4;
    if (hit) { const c = Math.cos(s.a), sn = Math.sin(s.a), hx = hit.x - s.x, hy = hit.y - s.y; at = (hx * c + hy * sn) * nx + (hy * c - hx * sn) * ny; at = Math.max(-s.maxR * 0.5, Math.min(s.maxR * 0.5, at)); }
    const A = [], B = [];
    for (let k = 0; k < s.n; k++) if (!s.dead[k]) {
      const d = s.dx[k] * nx + s.dy[k] * ny - at - off(s.dy[k] * nx - s.dx[k] * ny);
      (d > 0 ? A : B).push(k);
      if (s.uv && Math.abs(d) < (SOFT[s.material] ? 0.8 + R() : 0.6)) frayAt(s.uv[k],lipKind(s.material));
    }
    if (A.length < 12 || B.length < 12) return false;
    // the break sheds crumbs of the piece itself
    for (let q = 0, n = Math.min(26, s.edge.length); q < n; q++) { const k = A[R() * A.length | 0]; if (Math.abs(s.dx[k] * nx + s.dy[k] * ny - at) < 8) { const [x, y] = worldOf(s, k); fling(x, y, s.cr[k], s.cg[k], s.cb[k], s.x, s.y, 0.5); } }
    // Each split inherits the velocity at each new centre. Equal and opposite
    // impulses along the line of centres separate the pieces without torque.
    const a=subBody(s,A), b=subBody(s,B);
    const dx=a.x-b.x,dy=a.y-b.y;
    const rebound={glass:1.4,stone:.75,wood:.6,paper:.25,panel:.4,metal:.2};
    const speed=(rebound[s.material]??.5)*Math.min(2,Math.sqrt(impact));
    const scale=speed/((Math.hypot(dx,dy)||1)*(a.n+b.n));
    for(const [p,otherMass] of [[a,b.n],[b,-a.n]]){
      p.vx=s.vx-s.va*(p.y-s.y)+dx*scale*otherMass;
      p.vy=s.vy+s.va*(p.x-s.x)+dy*scale*otherMass;
      p.va=s.va;
      p.bounces=0;p.hits=0;
      out.push(p);
    }
    events.push(['crack']);
    return true;
  }
  function crumble(s, frac) {   // a few crumbs break off the edges as it hits
    for (let q = 0; q < s.edge.length; q++) {
      if (R() > frac) continue;
      const [wx, wy] = worldOf(s, s.edge[q]), x = Math.round(wx), y = Math.round(wy) - 1;
      if (x >= 0 && x < W && y >= 0 && y < H && grid[y * W + x] === E) set(x, y, ASH);
    }
  }
  function crack(s, impact, out, hit) {
    if (rigid) return split(s, impact, out, hit);
    const th = s.thermal ? R()*Math.PI : rigid && s.material==='glass' ? (R()-.5)*1.5 : opts.materialAware&&s.material==='wood'?Math.PI/2+(R()-.5)*.3:R()*Math.PI, nx = Math.cos(th), ny = Math.sin(th), off = (R() - 0.5) * s.maxR * 0.4;
    const A = [], B = [];
    for (let k = 0; k < s.n; k++) if (!s.dead?.[k]) (s.dx[k] * nx + s.dy[k] * ny > off ? A : B).push(k);
    if (A.length < 12 || B.length < 12) return false;
    crumble(s, 0.05);
    for (const [grp, sign] of [[A, 1], [B, -1]]) {
      const m = grp.length; let sx = 0, sy = 0;
      const wxs = new Float32Array(m), wys = new Float32Array(m);
      for (let q = 0; q < m; q++) { const [wx, wy] = worldOf(s, grp[q]); wxs[q] = wx; wys[q] = wy; sx += wx; sy += wy; }
      const cx = sx / m, cy = sy / m;
      const p = { x: cx, y: cy - 0.5, vx: s.vx + sign * nx * (0.4 + R() * 0.4), vy: -impact * 0.25, a: 0, va: m < 25000 ? sign * (0.01 + R() * 0.015) : 0, n: m, depth: s.depth + 1, material: s.material, bounces: 0,
        dx: new Float32Array(m), dy: new Float32Array(m), cr: new Uint8Array(m), cg: new Uint8Array(m), cb: new Uint8Array(m), cl: new Uint8Array(m), cm: new Uint8Array(m), edge: null, maxR: 0 };
      p.hasTexture=s.hasTexture;p.thermal=s.thermal;
      if(s.uv)p.uv=new Int32Array(m).fill(-1);
      const key = new Set(); const pos = [];
      for (let q = 0; q < m; q++) {
        const k = grp[q];
        p.dx[q] = wxs[q] - cx; p.dy[q] = wys[q] - cy; p.cr[q] = s.cr[k]; p.cg[q] = s.cg[k]; p.cb[q] = s.cb[k]; p.cl[q] = s.cl[k]; p.cm[q] = s.cm[k]; if(p.uv)p.uv[q]=s.uv[k];
        p.maxR = Math.max(p.maxR, Math.hypot(p.dx[q], p.dy[q]));
        const kx = Math.round(p.dx[q]), ky = Math.round(p.dy[q]); pos.push([kx, ky]); key.add(kx + ',' + ky);
      }
      const edge = [];
      for (let q = 0; q < m; q++) { const [kx, ky] = pos[q]; if (!key.has((kx - 1) + ',' + ky) || !key.has((kx + 1) + ',' + ky) || !key.has(kx + ',' + (ky - 1)) || !key.has(kx + ',' + (ky + 1))) edge.push(q); }
      p.edge = Int32Array.from(edge);
      if(opts.materialAware){p.bodyIdentity=++bodySequence;p.parentIdentity=s.bodyIdentity;}
      out.push(p);
    }
    events.push(['crack']);
    return true;
  }
  function settle(s) {   // turn back into page cells where it landed; a new piece that can break loose again
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    els.push({ cells: [], total: 0, lost: 0, children: [], thresh: 0.35, isBox: false, material: s.material || 'legacy' });
    const id = els.length - 1;
    const e = els[id];
    let samples=null;
    if(opts.materialAware && s.n>0){
      // Inverse sample the rotated footprint instead of rounding forward into duplicate cells.
      const ox=s.dx[0],oy=s.dy[0],lookup=new Map();
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      for(let k=0;k<s.n;k++){
        lookup.set(Math.round(s.dx[k]-ox)+','+Math.round(s.dy[k]-oy),k);
        const x=s.x+c*s.dx[k]-sn*s.dy[k],y=s.y+sn*s.dx[k]+c*s.dy[k];
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
      samples=[];
      for(let y=Math.max(0,Math.floor(minY));y<=Math.min(H-1,Math.ceil(maxY));y++)for(let x=Math.max(0,Math.floor(minX));x<=Math.min(W-1,Math.ceil(maxX));x++){
        const u=c*(x-s.x)+sn*(y-s.y),v=-sn*(x-s.x)+c*(y-s.y);
        const k=lookup.get(Math.round(u-ox)+','+Math.round(v-oy));
        if(k!==undefined&&Math.abs(u-s.dx[k])<=.72&&Math.abs(v-s.dy[k])<=.72)samples.push([k,x,y]);
      }
    }
    for (let q = 0; q < (samples?samples.length:s.n); q++) {
      const k=samples?samples[q][0]:q;
      const x = samples?samples[q][1]:Math.round(s.x + c * s.dx[k] - sn * s.dy[k]), y = samples?samples[q][2]:Math.round(s.y + sn * s.dx[k] + c * s.dy[k]);
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const i = y * W + x, t = grid[i];
      if (t !== E && !gas[t] && !fluid[t] && !(opts.materialAware && soft[t])) continue;
      if(opts.materialAware && (fluid[t]||soft[t])) { let dest=-1; for(let d=1;d<=4&&dest<0;d++){for(const [dx,dy] of [[-d,0],[d,0],[0,-d],[0,d]]){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H&&grid[ny*W+nx]===E){dest=ny*W+nx;break;}}} if(dest<0)continue;swap(i,dest); }
      if(textureSource)textureSource[i]=s.uv?.[k]??-1;
      grid[i] = s.cm[k]; life[i] = s.cl[k]; colR[i] = s.cr[k]; colG[i] = s.cg[k]; colB[i] = s.cb[k]; shade[i] = (R() * 256) | 0;
      owner[i] = id < 65536 ? id : 0; pristine[i] = 0; stamp[i] = tick; wakeAt(i);
      if (owner[i]) e.cells.push(i);
    }
    e.total = e.cells.length;
    if(opts.materialAware){e.dynamicBody=true;e.bodyIdentity=s.bodyIdentity||id;e.settledAt=fc;e.supportY=e.cells.reduce((y,i)=>Math.max(y,Math.floor(i/W)),-1);}
    if (e.total === 0 || id >= 65536) els[id] = null;
    events.push(['land', s.n]);
  }

  // ---------- painting and input ----------
  function paint(cx, cy, tool, brush) {
    if (tool < 0 || tool === FIREWORK || tool === LIGHTNING) return;
    const r = brush;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = cx + dx, y = cy + dy;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const i = y * W + x, cur = grid[i];
      if (cur === WIRE || cur === BULB || cur === SURF) continue;
      if (tool === E) { if (cur !== E) set(x, y, E); continue; }
      if (tool === FIRE) {
        if (cur === WOOD || cur === PAGE) { if (opts.materialAware && cur === PAGE) { heat(i,PAGE,3); heatTo(x,y,420,0.12); wakeAt(i); } else if (R() < 0.5) set(x, y, EMBER, cur === PAGE ? rr(40, 110) : rr(140, 250)); }
        else if (cur === OIL) set(x, y, FIRE, rr(30, 60));
        else if (cur === E && R() < 0.3) set(x, y, FIRE, rr(20, 45));
        continue;
      }
      if (cur !== E) continue;
      if (rigid && tool===WATER) {
        // Concentrate a held pour around its centre instead of spraying
        // independent pixels across the entire brush footprint.
        const distance=dx*dx+dy*dy;
        if(distance<=r*r*.46 || (distance<=r*r*.72 && R()<.22))set(x,y,WATER);
        continue;
      }
      const solidT = tool === WOOD || tool === STONE || tool === ICE;
      if (solidT || R() < (tool === SNOW || tool === PLANT ? 0.5 : 0.35)) set(x, y, tool, tool === STEAM ? rr(150, 250) : tool === PLANT ? 24 : tool === MUD ? 255 : 0);
    }
  }
  function line(x0, y0, x1, y1, tool, brush) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    // A moving pour lays down a narrow connected ribbon. Keep fast
    // gestures directional with occasional spray outside the stream.
    if (rigid && tool===WATER) {
      const dx=x1-x0, dy=y1-y0, length=Math.hypot(dx,dy);
      if (length<3) { paint(x1,y1,WATER,brush); return; }
      const radius=Math.max(0,Math.floor(brush*.19));
      const speed=Math.min(2.5,length*.14);
      for(let n=0;n<=steps;n++){
        const x=Math.round(x0+dx*n/steps), y=Math.round(y0+dy*n/steps);
        for(let k=-radius;k<=radius;k++){
          const u=x+Math.round(k*dy/length), v=y-Math.round(k*dx/length);
          if(u>=0 && u<W && v>=0 && v<H && grid[v*W+u]===E)set(u,v,WATER);
        }
        if(n%5===0 && !rigid.sealed && x>=0 && y>=0 && x<W && y<H && grid[y*W+x]===WATER)
          drop(x,y,speed*dx/length,speed*dy/length-.35);
      }
      return;
    }
    // flinging water: some of it flies off along the stroke and arcs down (2026-11-24)
    if (tool === WATER && steps >= 3) {
      const vx = Math.max(-3.5, Math.min(3.5, (x1 - x0) * 0.22)), vy = Math.max(-3, Math.min(2, (y1 - y0) * 0.22)) - 0.6;
      for (let s = 0; s <= steps; s++) { const x = Math.round(x0 + (x1 - x0) * s / steps), y = Math.round(y0 + (y1 - y0) * s / steps);
        for (let k = 0; k < Math.max(1, brush >> 1); k++) { const dx = x + (((R() - 0.5) * brush) | 0), dy = y + (((R() - 0.5) * brush) | 0); if (dx >= 0 && dx < W && dy >= 0 && dy < H && grid[dy * W + dx] === E && R() < 0.6) drop(dx, dy, vx + (R() - 0.5) * 0.6, vy + (R() - 0.5) * 0.6); } }
      return;
    }
    for (let s = 0; s <= steps; s++) paint(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), tool, brush);
  }
  function ignite() {
    const top = view.top, bot = top + view.viewH, cands = [];
    for (let id = 1; id < els.length; id++) {
      const e = els[id]; if (!e || !e.cells.length) continue;
      const y = (e.cells[0] / W) | 0; if (y > top && y < bot && owner[e.cells[0]] === id) cands.push(id);
    }
    for (let n = 0; n < 4 && cands.length; n++) {
      const e = els[cands.splice((R() * cands.length) | 0, 1)[0]];
      for (let k = 0; k < Math.min(6, e.cells.length); k++) { const c = e.cells[(R() * Math.min(40, e.cells.length)) | 0]; if (grid[c] === PAGE) setI(c, EMBER, rr(60, 120)); }
    }
  }
  function landSnow(x, y) {
    if (x < 0 || x >= W) return;
    for (let k = 0; k < 6; k++) {
      const yy = y - k; if (yy < 0 || yy >= H) break;
      const t = grid[yy * W + x];
      if (t === E) { set(x, yy, SNOW, 1); return; }
      if (t !== SNOW) return;
    }
  }
  function handleInput(ev) {
    switch (ev[0]) {
      case 'paint': line(ev[1], ev[2], ev[3], ev[4], ev[5], ev[6]); break;
      case 'launch': launch(ev[1], ev[2]); break;
      case 'strike': strike(ev[1], ev[2]); break;
      case 'ignite': ignite(); break;
      // glowing sparks only, no fire cells: the Living World's volcano smoulders without setting the page alight
      case 'sparks': { const [, x, y, n, w] = ev; for (let k = 0; k < Math.min(60, n); k++) spark(x + (R() - 0.5) * w, y, (R() - 0.5) * 0.5, -0.35 - R() * 0.9, [255, 120 + R() * 110, 40 + R() * 40], rr(30, 80)); break; }
      case 'snow': for (let k = 1; k < ev.length; k += 2) landSnow(ev[k], ev[k + 1]); break;
      case 'dig': {
        // the digger's bucket: scoop up the loose earth (and whatever's in it) under the click, keep it until the next click
        const [, x, y, r] = ev, rad = Math.max(3, Math.min(24, r | 0));
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad || bucket.length >= 2500) continue;
          const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const i = yy * W + xx, m = grid[i];
          if (m === DIRT || m === MUD || m === GRAVEL || m === SAND || m === SNOW || m === ASH || m === WATER || m === POWDER || m === HOLO) { bucket.push(m, life[i]); set(xx, yy, E); }
        }
        break;
      }
      case 'dump': {
        // tip it out: a loose, lumpy spill that pours down from where you click (a solid square of it hung in the air)
        const [, x, y] = ev, total = bucket.length / 2, rad = Math.max(3, Math.round(Math.sqrt(total / 1.4)));
        for (let tries = 0; tries < total * 6 && bucket.length; tries++) {
          const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad * (1 + tries / (total * 3)), xx = Math.round(x + Math.cos(a) * d), yy = Math.round(y + Math.sin(a) * d * 1.4);
          if (xx < 0 || xx >= W || yy < 0 || yy >= H || grid[yy * W + xx] !== E) continue;
          const l = bucket.pop(), m = bucket.pop(); set(xx, yy, m, l);
        }
        bucket.length = 0;
        break;
      }
      // Cadence: drop matter at a cell ([x, y, material, radius, chance, lifeLo, lifeHi])
      case 'spawn': {
        const [, cx, cy, m, r, chance, lo, hi] = ev;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue; const x = cx + dx, y = cy + dy;
          if (x < 0 || x >= W || y < 0 || y >= H || grid[y * W + x] !== E || R() > chance) continue;
          set(x, y, m, m === FIRE || m === EMBER || m === STEAM || m === SMOKE || m === PLANT ? rr(lo, hi) : 0);   // a planted seed brings the energy to grow
        }
        break;
      }
      case 'heat': { const [, x, y, t, rad] = ev; for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const xx = x + dx * HB, yy = y + dy * HB; if (xx >= 0 && xx < W && yy >= 0 && yy < H) { heatTo(xx, yy, t, 0.5); wakeAt(yy * W + xx); } } break; }
      // Cadence: warmth at the caret melts the snow and ice around it into water that runs off (typing fire)
      case 'plough': {
        // a quick swipe of the pointer shoves settled snow aside, in the direction it's moving, and kicks a little up
        const [, cx, cy, ddx, ddy] = ev, len = Math.hypot(ddx, ddy) || 1, ux = ddx / len, uy = ddy / len, r = 4;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const i = y * W + x; if (grid[i] !== SNOW) continue;
          let moved = false;
          for (let k = 2; k <= 6 && !moved; k++) { const nx = Math.round(x + ux * k), ny = Math.round(y + uy * k - 1); if (nx < 0 || nx >= W || ny < 0 || ny >= H) break; const j = ny * W + nx; if (grid[j] === E) { swap(i, j); moved = true; } }
          if (!moved && y > 0 && grid[i - W] === E && R() < 0.5) swap(i, i - W);
        }
        break;
      }
      case 'melt': {
        const [, cx, cy, r, rx] = ev, w = rx || r;
        for (let dy = -r; dy <= Math.ceil(r / 3); dy++) for (let dx = -w; dx <= w; dx++) {
          const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const i = y * W + x, m = grid[i]; if (m !== SNOW && m !== ICE) continue;
          const d = Math.sqrt((dx / w) * (dx / w) + (dy / r) * (dy / r)); if (d > 1 || R() > (1 - d) * (m === ICE ? 0.5 : 0.9)) continue;
          set(x, y, WATER); wakeAt(i);
        }
        break;
      }
      case 'explode': explode(ev[1], ev[2], ev[3]); break;
      case 'pixels': pixels(ev[1], ev[2], ev[3], ev[4], ev[5], ev[6], ev[7], ev[8]); break;
      // Cadence (2026-11-19): Havoc's words as the page itself, like the Elements mode reads it: ['stamp', x0, y0, w, h,
      // rgba, bgIdx, bgCols]. Ink cells become untouched PAGE (see-through: the real word shows), each knowing the colour
      // behind it, so what burns or melts away is painted over with that colour, pixel by pixel.
      case 'stamp': {
        const [, x0, y0, w, h, px, bgIdx, cols] = ev, base = boxCol.length;
        for (let k = 0; k + 2 < cols.length; k += 3) boxCol.push([cols[k], cols[k + 1], cols[k + 2]]);
        if (boxGone.length < boxCol.length + 1) { const g = new Uint8Array(boxCol.length + 64); g.set(boxGone); boxGone = g; }
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
          const k = yy * w + xx, bi = bgIdx[k]; if (bi === 255) continue; // 255: not part of a word box
          const x = x0 + xx, y = y0 + yy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const i = y * W + x; if (grid[i] !== E && grid[i] !== SURF) continue;
          // the whole word box is page, so a burn eats clean through (soft letter edges included); blank cells carry the background colour
          const ink = px[k * 4 + 3] >= 40, bc = boxCol[base + bi];
          if (!ink) continue; // Transparent glyph cells must not become solid page material.
          grid[i] = PAGE; life[i] = 0; pristine[i] = 1; owner[i] = 0; colR[i] = ink ? px[k * 4] : bc[0]; colG[i] = ink ? px[k * 4 + 1] : bc[1]; colB[i] = ink ? px[k * 4 + 2] : bc[2];
          layer[i] = 2; boxOf[i] = base + bgIdx[k];
        }
        break;
      }
      // a word left the page (thrown): its untouched cells go; ['unstamp', x0, y0, x1, y1] (all of them: -1)
      case 'unstamp': {
        const all = ev[1] < 0, x0 = all ? 0 : Math.max(0, ev[1]), y0 = all ? 0 : Math.max(0, ev[2]), x1 = all ? W : Math.min(W, ev[3]), y1 = all ? H : Math.min(H, ev[4]);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x;
          // everything: every stamped cell and every erased spot; one word: only its untouched cells
          const go = all ? layer[i] !== 0 : layer[i] === 2;
          // Release the old coverage mask even for damaged ink; preserve free particles.
          if (!go) continue;
          if (grid[i] === PAGE) grid[i] = E;
          layer[i] = 0; boxOf[i] = 0; pristine[i] = 0; hole[i] = 0; wakeAt(i); }
        break;
      }
      // the page's ledges moved: [x0, x1, y, x0, x1, y, …]; what rested on a ledge that's gone falls
      case 'surf': {
        for (let i = 0; i < N; i++) if (grid[i] === SURF) { grid[i] = E; wakeAt(i); }
        for (let k = 1; k + 2 < ev.length; k += 3) { const x0 = ev[k], x1 = ev[k + 1], y = ev[k + 2]; if (y < 1 || y >= H) continue; for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { const i = y * W + x; if (grid[i] === E) { grid[i] = SURF; wakeAt(i); } } }
        break;
      }
      // a glass jar, open at the top: [x0, y0, x1, y1]
      case 'removeSupport': {
        if(!rigid)break;
        const id=owner[ev[2]*W+ev[1]],e=els[id];
        if(!e)rigid.remove(ev[1],ev[2]);
        if(e?.material==='wood'){
          for(const i of e.cells)if(owner[i]===id)setI(i,E,0);
          els[id]=null;boxGone[id]=1;
          // The rest of its structure lost nothing itself: make it look for support again.
          if(e.structure)for(const other of els)if(other?.structure===e.structure)other.structureChecked=-1;
        }
        break;
      }
      case 'fillBasin': {
        if(!rigid)break;
        rigid.sealed=true;
        const [,left,top,right,bottom]=ev;
        for(let y=Math.max(0,top);y<=Math.min(H-1,bottom);y++)
          for(let x=Math.max(0,left);x<=Math.min(W-1,right);x++)
            if(grid[y*W+x]===E)set(x,y,WATER);
        break;
      }
      case 'labBounds': {
        if(!opts.materialAware)break;
        const [,x0,y0,x1,y1]=ev;
        rigid?.bounds(x0,y0,x1,y1);
        for(let y=Math.max(0,y0);y<=Math.min(H-1,y1);y++)for(let x=Math.max(0,x0);x<=Math.min(W-1,x1);x++){
          if(x>x0+1&&x<x1-1&&y>y0+1&&y<y1-1)continue;
          const i=y*W+x;if(grid[i]===E){grid[i]=SURF;wakeAt(i);}
        }
        break;
      }
      case 'jar': { const [, x0, y0, x1, y1] = ev; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (x < 0 || x >= W || y < 0 || y >= H) continue; if (x <= x0 + 1 || x >= x1 - 1 || y >= y1 - 1) { const i = y * W + x; grid[i] = GLASS; life[i] = 0; shade[i] = (R() * 16) | 0; owner[i] = 0; pristine[i] = 0; wakeAt(i); } } break; }
      case 'clear': { const m = ev[1]; if (m < 0 || m === WATER) fish = []; if (m < 0) { kelp = []; frogs = []; } for (let i = 0; i < N; i++) { const g = grid[i]; if (g !== SURF && g !== WIRE && g !== BULB && (m < 0 || g === m)) { setI(i,E,0); } } parts = []; loose = []; break; }
      // Cadence: a black hole at a cell, ['sink', x, y, maxR, steps]
      case 'splash': splash(ev[1], ev[2]); break;
      case 'sink': sinks.push({ x: ev[1], y: ev[2], r: ev[5] ? ev[3] : 2, max: ev[3], grow: ev[5] ? 0 : ev[3] / 100, t: 0, life: ev[4], ate: 0 }); break;   // ev[5]: full size at once (the vacuum)
      // Cadence: the fan's air, ['gust', x, y, dirX, dirY, length, width, steps]
      case 'gust': gusts.push({ x: ev[1], y: ev[2], dx: ev[3], dy: ev[4], len: ev[5], wid: ev[6], t: 0, life: ev[7] }); break;
      case 'worldEffect': {
        if(!opts.materialAware)break;
        const [,kind,x,y,r,power,hole]=ev;
        if(![x,y,r,power].every(Number.isFinite))break;
        const radius=Math.max(1,Math.min(80,Math.round(r)));
        rigid?.effect(kind,x,y,radius,Number.isFinite(hole)?hole:0);
        if(kind==='cut'&&intensityScale()>0){
          const rr=Math.max(1,Math.round(radius*.35*Math.sqrt(intensityScale())));
          for(let dy=-rr;dy<=rr;dy++)for(let dx=-rr;dx<=rr;dx++){const xx=Math.round(x+dx),yy=Math.round(y+dy);if(dx*dx+dy*dy>rr*rr||xx<0||xx>=W||yy<0||yy>=H)continue;const i=yy*W+xx;if(grid[i]===PAGE){const m=materialOf(els[owner[i]]?.material);if(m.strength<=5||intensityScale()>1.2)setI(i,E,0);else{char(i,Math.round(100*intensityScale()));pristine[i]=0;wakeAt(i);heatTo(xx,yy,900,.5);}}}
        }
        else if(kind==='blast')explode(Math.round(x),Math.round(y),radius);
        else if(kind==='force'){
          if(intensityScale()>0){
            const hits=new Map();
            for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=W||yy<0||yy>=H||dx*dx+dy*dy>radius*radius)continue;const i=yy*W+xx,id=owner[i];if(grid[i]===PAGE&&id&&els[id])hits.set(id,(hits.get(id)||0)+1);}
            for(const [id] of [...hits].sort((a,b)=>b[1]-a[1]).slice(0,6))if(els[id])release(id);
            radialImpulse(x,y,radius,Math.max(-6,Math.min(6,power)));
          }
        }
        else if(kind==='heat'&&intensityScale()>0)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const xx=Math.round(x+dx),yy=Math.round(y+dy),d2=dx*dx+dy*dy;if(d2<=radius*radius&&xx>=0&&xx<W&&yy>=0&&yy<H){const f=1-d2/(radius*radius);if(!(dx&1)&&!(dy&1))heatTo(xx,yy,Math.max(0,Math.min(1500,power*intensityScale()*(.4+.6*f))),.85);const i=yy*W+xx;if(grid[i]===PAGE){const c=Math.round(85*intensityScale()*f*(.85+.3*R()));if(c>2){char(i,c);pristine[i]=0;}}wakeAt(i);}}   // every cell, fading towards the edge (stepping by two left a grid of dots)
        break;
      }
      case 'slice': if(opts.materialAware){const [,x0,y0,x1,y1]=ev;if([x0,y0,x1,y1].every(Number.isFinite)){rigid?.cutChain?.(x0,y0,x1,y1);slice(x0,y0,x1,y1);}} break;
      case 'singleStep': opts.singleStep=true; break;
      case 'dropAt': { const [,x,y,vx,vy,va]=ev; if(!opts.materialAware||x<0||x>=W||y<0||y>=H)break; const id=owner[y*W+x]; if(!id||!els[id])break; const before=sprites.length; release(id); if(sprites.length>before){const s=sprites[sprites.length-1];s.vx=Math.max(-6,Math.min(6,vx||0));s.vy=Math.max(-6,Math.min(6,vy||0));s.va=Math.max(-.08,Math.min(.08,va||0));} break; }
      case 'clearAt': { const [, cx, cy, r] = ev; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r) continue; const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue; const i = y * W + x, g = grid[i]; if (g !== SURF && g !== WIRE && g !== BULB && g !== E) { setI(i,E,0); } } break; }
    }
  }

  function initFields() {
    HW = Math.ceil(W / HB); HH = Math.ceil(H / HB); const HN = HW * HH;
    T = new Float32Array(HN).fill(-3); T2 = new Float32Array(HN);
    CW = Math.ceil(W / CSZ); CH = Math.ceil(H / CSZ);
    awake = new Uint8Array(CW * CH).fill(1); awakeNext = new Uint8Array(CW * CH).fill(1);
  }

  // Exactly one simulation tick. The page adapter owns frame timing,
  // presentation, and the legacy cap on catch-up steps.
  function advanceTick() {
    opts.singleStep=false;simulationSteps++;
    if (opts.storm && view.top < H) {
      // rain starts at the first open cell from the top, so a site header across the top doesn't keep it all off the page
      for (let n = 0; n < 3; n++) { if (R() < 0.5) continue; const x = (R() * W) | 0; let y = view.top; const lim = Math.min(H - 1, view.top + (H >> 1)); while (y < lim && grid[y * W + x] !== E) y++; if (grid[y * W + x] === E) set(x, y, WATER); }
      if (R() < 0.006) strike((R() * W) | 0, Math.min(H - 1, view.top + rr(60, Math.max(61, view.viewH))));
    }
    if (opts.rain > 0 && view.top < H) for (let n = 0; n < opts.rain; n++) { const x = (R() * W) | 0, i = view.top * W + x; if (grid[i] === E) set(x, view.top, WATER); }
    windStep();
    rigid?.cover();
    step();
    heatStep();
    heatEffects();
    updateParts();
    if (headless) return;
    if (rigid) rigid.solve(); else updateSprites();
    checkReleases();
    lightsReact();
    if (!opts.floor) for (let x = 0, i = (H - 1) * W; x < W; x++, i++) { const m = grid[i]; if (m !== E && m !== SURF && m !== GLASS && m !== WIRE && m !== BULB && m !== PAGE) { grid[i] = E; wakeAt(i); } }   // falls out of the window
  }

  // Return before palette generation, rendering allocations and the
  // legacy message listener. Only the public module receives this handle.
  if (headless) {
    W = env.width; H = env.height; N = W * H;
    opts.lights = false;
    grid = new Uint8Array(N);
    life = new Uint8Array(N);
    stamp = new Uint8Array(N);
    fv = new Uint8Array(N);
    shade = new Uint8Array(N);
    pristine = new Uint8Array(N);
    initFields();
    return {
      grid, life, temperature: tAt,
      get tick() { return simulationSteps; },
      get heat() { return T; },
      get activeChunks() { return awake.reduce((sum, flag) => sum + flag, 0); },
      active: i => awake[((Math.floor(i/W)>>CS)*CW)+((i%W)>>CS)],
      put: setI,
      warm: heatTo,
      save() {
        // The other heat buffer is overwritten before use. Flood search
        // visitation stamps and queues are scratch, reset on a fresh world.
        return {drops:parts.map(p=>({...p,col:[...p.col]})),simulationSteps,tick,swT,wind,gust,gustT,gustTarget,lvMiss,lvSteps,
          grid:[...grid],life:[...life],stamp:[...stamp],fv:[...fv],
          awake:[...awake],awakeNext:[...awakeNext],heat:[...T]};
      },
      load(s) {
        if(!Array.isArray(s.drops)||s.drops.length>6000) throw Error('Invalid droplets');
        parts=s.drops.map(p=>{
          if(p.kind!==6||p.max!==240||!Number.isInteger(p.life)||p.life>240||p.life< -1000||
             ![p.x,p.y,p.vx,p.vy].every(n=>Number.isFinite(n)&&Math.abs(n)<1e6))
            throw Error('Invalid droplet');
          return {...p,col:[92,150,235]};
        });
        for(const [key,array] of Object.entries({grid,life,stamp,fv,awake,awakeNext,heat:T})) {
          const data=s[key], max=array===T?1e6:array===awake||array===awakeNext?1:255;
          if(!Array.isArray(data)||data.length!==array.length) throw Error('Invalid '+key);
          for(const v of data) if(!Number.isFinite(v)||v>max||
            (array===T?v< -1e6:!Number.isInteger(v)||v<0)) throw Error('Invalid '+key);
          array.set(data);
        }
        for(const k of ['simulationSteps','tick','swT','gustT','lvMiss','lvSteps'])
          if(!Number.isSafeInteger(s[k])||s[k]<0) throw Error('Invalid '+k);
        for(const k of ['wind','gust','gustTarget'])
          if(!Number.isFinite(s[k])||Math.abs(s[k])>10) throw Error('Invalid '+k);
        if(s.tick!==1+s.simulationSteps%255||s.swT!==s.simulationSteps||
          s.lvSteps!==s.simulationSteps||s.gustT>420) throw Error('Invalid simulation clocks');
        ({simulationSteps,tick,swT,wind,gust,gustT,gustTarget,lvMiss,lvSteps}=s);
      },
      advance() {
        events.length = 0;
        advanceTick();
      }
    };
  }

  // ---------- rendering into the shared buffers ----------
  const cl = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
  const rgba = (r, g, b, a) => (cl(a) << 24) | (cl(b) << 16) | (cl(g) << 8) | cl(r);
  const rgb = (r, g, b) => rgba(r, g, b, 255);
  const LB = c => c & 0x00ffffff;   // emissive colour without the mask bit
  const STOPS = [[0,[70,12,4]],[0.25,[190,40,6]],[0.5,[255,110,18]],[0.75,[255,190,60]],[1,[255,246,205]]];
  const FIREC = new Uint32Array(64);
  for (let n = 0; n < 64; n++) {
    const t = n / 63; let a = STOPS[0], b = STOPS[4];
    for (let s = 0; s < 4; s++) if (t >= STOPS[s][0] && t <= STOPS[s + 1][0]) { a = STOPS[s]; b = STOPS[s + 1]; break; }
    const u = (t - a[0]) / (b[0] - a[0] || 1);
    FIREC[n] = rgb(a[1][0] + (b[1][0] - a[1][0]) * u, a[1][1] + (b[1][1] - a[1][1]) * u, a[1][2] + (b[1][2] - a[1][2]) * u);
  }
  const EMB = [rgb(255, 170, 60), rgb(230, 80, 20), rgb(120, 28, 10)];
  // toxic flame: acid burning, deep green to sickly yellow-white
  const TOXC = new Uint32Array(64);
  for (let n = 0; n < 64; n++) { const t = n / 63; TOXC[n] = rgb(30 + t * t * 220, 90 + t * 165, 20 + t * t * t * 160); }
  const PR = new Float32Array(512), PG = new Float32Array(512), PB = new Float32Array(512);
  const pal = (m, r, g, b, v) => { for (let s = 0; s < 16; s++) { const k = (R() - 0.5) * v; PR[m*16+s] = r + k; PG[m*16+s] = g + k * 0.9; PB[m*16+s] = b + k * 0.8; } };
  pal(SAND, 214, 182, 112, 44); pal(ICE, 168, 214, 240, 22); pal(STONE, 96, 98, 106, 34); pal(ASH, 92, 90, 88, 26); pal(POWDER, 50, 48, 47, 20);
  let SR = 0, SG = 0, SB = 0;   // scorch() result, kept in variables to avoid making garbage per cell
  function scorch(r, g, b, lf) {
    const c = lf / 255;
    if (c > 0) {
      const c1 = Math.min(c * 2, 1), c2 = Math.max(c * 2 - 1, 0);
      r += (120 - r) * c1 * 0.7; g += (64 - g) * c1 * 0.7; b += (26 - b) * c1 * 0.7;
      r += (20 - r) * c2; g += (14 - g) * c2; b += (12 - b) * c2;
    }
    SR = r; SG = g; SB = b;
  }
  // a see-through colour over the page's cover colour (or over nothing, if nothing needs covering)
  function over(r, g, b, a, cr, cg, cb) { return cr >= 0 ? rgb(cr + (r - cr) * a, cg + (g - cg) * a, cb + (b - cb) * a) : rgba(r, g, b, a * 255); }

  // The top of the water, drawn after the cells: a lone cell sticking up is smoothed away, a one-cell gap filled, and the
  // surface lifted or lowered by the ripples. Thin films don't dip.
  const surf = [], underWater = []; let underCol = null, underAt = null, underTop = null;
  // What lies above a pool, upside down in it: page, pieces and air, tinted and fading with depth, bent by the ripples.
  let bodyRGB = null; const mirrored = new Map();   // piece -> the cells it was last written to
  function bodiesForMirror() {
    if (!bodyRGB || bodyRGB.length !== N) { bodyRGB = new Uint32Array(N); mirrored.clear(); }
    const alive = new Set(sprites);
    for (const [s, m] of mirrored) if (!alive.has(s)) { for (const i of m.cells) bodyRGB[i] = 0; mirrored.delete(s); }
    for (const s of sprites) {
      if (!s.at || !s.cr) continue;
      const old = mirrored.get(s), pose = s.pose;
      if (old && pose && old.x === pose.x && old.y === pose.y && old.a === pose.a && old.n === (s.alive ?? s.n)) continue;   // lying still
      if (old) for (const i of old.cells) bodyRGB[i] = 0;
      const cells = [];
      for (let k = 0; k < s.n; k++) { const i = s.at[k]; if (i >= 0) { bodyRGB[i] = rgb(s.cr[k], s.cg[k], s.cb[k]); cells.push(i); } }
      mirrored.set(s, { cells, x: pose?.x, y: pose?.y, a: pose?.a, n: s.alive ?? s.n });
    }
    // where one piece moved off another, the one still there writes itself again next time
    for (const [s, m] of mirrored) if (m.cells.length && !bodyRGB[m.cells[0]] ) m.x = NaN;
  }
  function mirror(x, top, wave) {
    const reach = Math.min(30, top - 1), slope = wave ? (waveH[x + 1] - waveH[x - 1]) : 0;
    for (let yy = top; yy <= Math.min(H - 1, top + reach + 1); yy += CSZ) awake[(yy >> CS) * CW + (x >> CS)] = 1;   // a reflecting pool is redrawn whole every frame
    for (let k = 1; k <= reach; k++) {
      const yy = top + k; if (yy >= H) break;
      const j = yy * W + x; if (grid[j] !== WATER) break;
      if (!rendered[(yy >> CS) * CW + (x >> CS)]) continue;   // only freshly drawn water, or it would keep darkening
      const a = 0.28 * Math.pow(1 - k / (reach + 1), 1.4); if (a < 0.03) break;
      const sx = Math.max(0, Math.min(W - 1, x + Math.round(Math.max(-6, Math.min(6, slope * k * 0.7)) + Math.sin(fc * 0.05 + k * 0.45 + x * 0.08) * k * 0.04)));
      const sy = top - k; if (sy < 0) break;
      const q = sy * W + sx, m = grid[q];
      let c;
      if (m === PAGE) c = rgb(colR[q], colG[q], colB[q]);
      else if (bodyRGB[q]) c = bodyRGB[q];
      else if (m === E || m === SURF || m === WATER || gas[m]) continue;   // empty air shows nothing; only things are reflected
      else c = buf[q];
      if (!c) continue;
      const w = buf[j], wr = w & 255, wg = (w >> 8) & 255, wb = (w >> 16) & 255;
      const cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255;
      // the reflection is tinted by the water: blue stays, warm colours are dimmed
      buf[j] = rgba(wr + (cr * 0.8 - wr) * a, wg + (cg * 0.9 - wg) * a, wb + (cb - wb) * a, (w>>>24)+(255-(w>>>24))*a);
    }
  }
  function waterSurface(markDrawn) {
    bodiesForMirror();
    // body cells beneath each surface, with how deep they lie; a column keeps its list for a few frames between redraws
    if (!underCol || underCol.length !== W) { underCol = Array(W).fill(null); underAt = new Int32Array(W); underTop = new Int32Array(W); }
    const seen = new Set();
    for (const i of surf) {
      const x = i % W; if (!seen.has(x)) { seen.add(x); underCol[x] = []; }
      const list = underCol[x];
      for (let yy = ((i / W) | 0) + 1, d = 1, wd = 1; yy < H && list.length < 400; yy++, d++) {
        const j = yy * W + x, m = grid[j];
        if (m === WATER) wd++;
        if (bodyRGB[j] && wd < 3) break;   // a few drops lying on a piece don't put it under water
        if (bodyRGB[j]) { list.push(j, wd); if (d === 1 || !(yy & (CSZ - 1))) { awake[(yy >> CS) * CW + (x >> CS)] = 1; awake[((i / W | 0) >> CS) * CW + (x >> CS)] = 1; } }
        else if (m !== WATER) break;
      }
      underAt[x] = fc; underTop[x] = i;
    }
    underWater.length = 0;
    for (let x = 0; x < W; x++) {
      const list = underCol[x]; if (!list || !list.length) continue;
      if (fc - underAt[x] > 6 || grid[underTop[x]] !== WATER || bodyRGB[underTop[x]]) { underCol[x] = null; continue; }   // its surface has gone
      for (let k = 0; k < list.length; k += 2) if (bodyRGB[list[k]]) underWater.push(list[k], list[k + 1]);
    }
    const wave = waveOn && waveH;
    for (const i of surf) {
      const x = i % W, y = (i / W) | 0;
      if (y < 3 || y >= H - 3 || x < 1 || x >= W - 2 || grid[i - W] !== E) continue;
      // A film has no submerged margin to redraw. Preserve the ledge below it.
      if (grid[i+W]!==WATER || grid[i+2*W]!==WATER) continue;
      const air = buf[i - W], top = buf[i], second = buf[i + W], body = grid[i + 2 * W] === WATER ? buf[i + 2 * W] : second;
      // the surface drawn at the average height of its neighbours, so steps a cell or two high melt into a line
      let sum = 0, n = 0;
      for (let k = -3; k <= 3; k++) {
        const c = x + k; if (c < 0 || c >= W) continue;
        for (let d = -3; d <= 3; d++) { const yy = y + d; if (yy < 1 || yy >= H) continue; const j = yy * W + c; if (grid[j] === WATER && grid[j - W] === E) { sum += yy; n++; break; } }
      }
      let t = n >= 3 ? Math.round(sum / n) : y;
      if (t < y && grid[(t) * W + x] !== E) t = y;
      if (t > y && grid[(t + 2) * W + x] !== WATER) t = y;
      const o = wave ? Math.max(-2, Math.min(2, Math.round(waveH[x]))) : 0;
      let nt = t - o;
      if (o > 0) for (let k = 1; k <= o; k++) if (grid[(t - k) * W + x] !== E) { nt = t - k + 1; break; }
      if (o < 0 && grid[(t + 3) * W + x] !== WATER) nt = t;
      // only a still pool reflects: a falling column would mirror a different thing in every column, in stripes
      if (grid[i + 5 * W] === WATER && grid[i - 1] === WATER && grid[i + 1] === WATER && !(fv && (fv[i] > 1 || fv[i + W] > 1 || fv[i + 3 * W] > 1))
        && grid[i - 2] === WATER && grid[i + 2] === WATER) mirror(x, nt, wave);
      if (nt === y) continue;
      if (nt < y) for (let yy = nt; yy < y; yy++) if (grid[yy * W + x] !== E) { nt = yy + 1; }
      if (nt === y || grid[(Math.max(t,nt)+1)*W+x]!==WATER) continue;
      for (let yy = Math.min(y, nt), end = Math.max(t, nt) + 1; yy <= end; yy++) {
        buf[yy * W + x] = yy < nt ? air : yy === nt ? top : yy === nt + 1 ? second : body;
      }
      markDrawn(x, Math.min(y, nt) - 1); markDrawn(x, Math.max(t, nt) + 2);
    }
    if (wave) for (const i of surf) markDrawn(i % W, (i / W) | 0);
    surf.length = 0;
  }
  let NEAR2 = null;
  // Neighbouring coals flare together. A spent edge contributes very little light.
  function coal(x,y,left,grain) {
    const wave = .5 + .5*Math.sin(x*.32 + y*.17 + Math.sin(y*.21-fc*.06)*2 + fc*.09);
    const heat = Math.min(1,left/24) * Math.min(1,.28+.42*grain);
    const pocket=.5+.5*Math.sin(x*.095-y*.13+Math.sin(y*.075)+fc*.046);
    return heat * (.07 + (.49*wave**2 + .42*wave**6)*(.22+.78*pocket));
  }
  function render() {
    if (!NEAR2 || NEAR2.w !== W) { NEAR2 = [-1, 1, -W, W, -2, 2, -2 * W, 2 * W, -W - 1, -W + 1, W - 1, W + 1]; NEAR2.w = W; }
    if (rigid) stepWaves();
    const relight = (fc & 1) === 0;
    if (relight) { sweepLight(); spR.fill(0); spG.fill(0); spB.fill(0); }
    for (let c = 0; c < CW * CH; c++) rendered[c] = (opts.materialAware && !rigid && sprites.length>0) || awake[c] || ((c + fc) & 3) === 0 ? 1 : 0;
    depthA.fill(0); liqA.fill(0);
    const toast = rigid ? 16 : 64;   // scorching lighter than this still shows the real page
    const sharp = opts.sharp, bgR = bodyBg[0], bgG = bodyBg[1], bgB = bodyBg[2];
    for (let y = 0; y < H; y++) {
      const cy = y >> CS, rowC = cy * CW, first = (y & (CSZ - 1)) === 0, last = (y & (CSZ - 1)) === CSZ - 1 || y === H - 1;
      for (let cx = 0; cx < CW; cx++) {
        const ci = rowC + cx, x0 = cx << CS, x1 = Math.min(W, x0 + CSZ);
        if (!rendered[ci]) {
          if (last) for (let x = x0; x < x1; x++) { depthA[x] = depthB[cy * W + x]; liqA[x] = liqB[cy * W + x]; }
          continue;
        }
        if (first) {
          const yb = Math.min(H, y + CSZ) - 1;
          for (let by = y >> 2; by <= yb >> 2; by++) for (let bx = x0 >> 2; bx <= (x1 - 1) >> 2; bx++) { const b = by * HW + bx; emR[b] = emG[b] = emB[b] = opq[b] = 0; }
        }
        for (let x = x0; x < x1; x++) {
          const i = y * W + x, m = grid[i];
          let depth = depthA[x], liq = liqA[x];
          solid[i] = m === WIRE || m === BULB ? 2 : m === PAGE && layer[i] === 1 && wallBox[boxOf[i]] ? 3 : (m !== E && !gas[m] && m !== BOLT) ? 1 : 0;   // 3: a wall's rim, which snowflakes fall past
          do {
            lbuf[i] = 0;
            if (m !== E) {
              const lb = (y >> 2) * HW + (x >> 2); opq[lb] += OPQ[m];
              const ek = m * 3;
              if (EMS[ek] > 0) {
                const light = rigid && m===EMBER && edge[i] ? coal(x,y,life[i],fuel[i]) : rigid && m===FIRE ? .6 : 1;
                emR[lb] += EMS[ek]*light; emG[lb] += EMS[ek+1]*light; emB[lb] += EMS[ek+2]*light;
              }
              else if (m === BULB && shade[i]) { const bl = bulbs[life[i]]; if (bl) { const c = bl.col, br = bl.br * 0.0003; emR[lb] += c[0] * br; emG[lb] += c[1] * br; emB[lb] += c[2] * br; } }
              else if ((m === GLASS || m === SAND) && life[i] > 60) { const h = life[i] * 0.00025; emR[lb] += h; emG[lb] += h * 0.45; emB[lb] += h * 0.1; }
            }
            // what the real page underneath should look like here if its own content has gone
            const Ly = layer[i];
            let cr = -1, cg = 0, cb = 0;
            if (Ly) {
              if (m === PAGE && sharp && (opts.materialAware ? life[i] < toast && textureSource[i] === i : pristine[i] && life[i] === 0)) { buf[i] = 0; lbuf[i] = 0xff000000; depth++; liq = 0; continue; }   // untouched: the real page shows
              if (m === E && hideGone && !hole[i] && glyphEl[origOwner[i]] && !els[origOwner[i]] && !(rigid && burntAt[i])) { buf[i] = 0; depth = 0; liq = 0; continue; }
              if (Ly === 1 && wallBox[boxOf[i]] && !hole[i] && !boxGone[boxOf[i]]) {
                // an empty bit of a back wall: the real panel shows through; anything in front is drawn over its colour
                if (m === E && !(rigid && burntAt[i])) { buf[i] = 0; depth = 0; liq = 0; continue; }
                const c = boxCol[boxOf[i]]; cr = c[0]; cg = c[1]; cb = c[2];
              } else if (Ly === 2 && !boxGone[boxOf[i]] && !hole[i] && boxCol[boxOf[i]]) { const c = boxCol[boxOf[i]]; cr = c[0]; cg = c[1]; cb = c[2]; } else if (back) { cr = back[i * 3]; cg = back[i * 3 + 1]; cb = back[i * 3 + 2]; } else { cr = bgR; cg = bgG; cb = bgB; }
            }
            let r, g, b;
            switch (m) {
              case E: case SURF: {
                if (rigid && burntAt[i]) {
                  // Burnt-out page (2026-12-22, user: big fires stay, but leave glowing char and ash, not black holes):
                  // mottled char with flecks of pale ash, and a few specks that glow on and fade over ~15 seconds.
                  const sh = shade[i], n = sh & 15, age = (simulationSteps - burntAt[i]) & 0xffff;
                  // 2026-12-23 (user: a burnt photo turned into a big jet-black void): char is a deep brown now, the rim next
                  // to unburnt page stays as a charred edge, and the middle slowly turns to ash and falls away over about half a
                  // minute, so what's behind shows through
                  const rim = grid[i - 1] === PAGE || grid[i + 1] === PAGE || grid[i - W] === PAGE || grid[i + W] === PAGE || grid[i - 2] === PAGE || grid[i + 2] === PAGE || grid[i - 2 * W] === PAGE || grid[i + 2 * W] === PAGE;
                  if (!rim && age > 1200 && ((i * 2654435761) >>> 24) / 255 < (age - 1200) / 1800) { buf[i] = cr >= 0 ? rgb(cr, cg, cb) : 0; depth = 0; liq = 0; continue; }
                  let r = 48 + n, g = 33 + n * 0.75, b = 22 + n * 0.5;
                  if (rim) { r = 34 + n; g = 22 + n * 0.6; b = 16 + n * 0.4; }
                  if ((sh >> 4) < 1) { r = 92 + n; g = 84 + n; b = 76 + n; }   // ash
                  else if (age < 900 && (sh & 0x70) === 0 && ((sh >> 3) & 1)) {   // an ember still glowing in the char
                    const gl = (1 - age / 900) * (0.55 + 0.45 * Math.sin(fc * 0.21 + sh));
                    r += (255 - r) * gl; g += (118 - g) * gl; b += (36 - b) * gl * 0.5;
                    lbuf[i] = LB(rgb(150 * gl, 60 * gl, 12 * gl));
                  }
                  buf[i] = rgb(r, g, b); depth = 0; liq = 0; continue;
                }
                buf[i] = cr >= 0 ? rgb(cr, cg, cb) : 0; depth = 0; liq = 0; continue;
              }
              case FIRE: {
                const t = life[i] / 30 + (R() - 0.5) * 0.25;
                const c = FIREC[t <= 0 ? 0 : t >= 1 ? 63 : (t * 63) | 0];
                buf[i] = c; lbuf[i] = LB(c); depth = 0; liq = 0; continue;
              }
              case BOLT: { buf[i] = rgb(235, 240, 255); lbuf[i] = LB(rgb(190, 205, 255)); depth = 0; liq = 0; continue; }
              case EMBER: if (rigid && edge[i]) {   // a steady glow that wanders, brightest where it feeds
                const f = coal(x,y,life[i],fuel[i]);
                const c = FIREC[Math.floor(63*f)], dim = .08+.62*f;
                buf[i] = c; lbuf[i] = LB(rgb((c & 255) * dim, ((c >> 8) & 255) * dim * 0.8, ((c >> 16) & 255) * dim * 0.4)); depth++; liq = 0; continue;
              }
              { const k = R(), c = EMB[k < 0.35 ? 0 : k < 0.8 ? 1 : 2]; buf[i] = c; lbuf[i] = LB(c); depth++; liq = 0; continue; }
              case STEAM: {
                if (rigid) {
                  // as thick as the steam around it: a stray cell is a faint wisp, a clump is a soft puff (one at a time looked like static)
                  let n = 0;
                  if (x > 1 && x < W - 2 && y > 1 && y < H - 2) for (const o of NEAR2) if (grid[i + o] === STEAM) n++;
                  const lf = 0.35 + Math.min(life[i] / 140, 1) * 0.65;
                  buf[i] = over(232, 236, 242, Math.min(0.55, (0.03 + n * 0.065) * lf), cr, cg, cb);
                } else buf[i] = over(225, 230, 238, 0.12 + Math.min(life[i] / 140, 1) * 0.5, cr, cg, cb);
                depth = 0; liq = 0; continue;
              }
              case SMOKE: {
                let alpha=.75;
                if(rigid){
                  let nearby=0;
                  if(x>1 && x<W-2)for(const off of NEAR2)if(grid[i+off]===SMOKE)nearby++;
                  alpha=.14+.038*nearby;
                }
                buf[i]=over(66,62,60,Math.min(life[i]/90,1)*alpha,cr,cg,cb);
                depth=0;liq=0;continue;
              }
              case FUME: { const fa = Math.min(life[i] / 90, 1); buf[i] = over(150, 235, 90, fa * (life[i] > 120 ? 0.7 : 0.55), cr, cg, cb); if (life[i] > 120) lbuf[i] = LB(rgb(26 * fa, 70 * fa, 14 * fa)); depth = 0; liq = 0; continue; }   // thick smoke glows
              case LAVA: {
                const s = shade[i], w = 0.72 + 0.28 * Math.sin(s * 0.09 + fc * 0.05 + x * 0.12 + y * 0.07);
                r = 255 * w; g = (55 + (s & 63)) * w * w; b = 12;
                if (liq === 0) { r *= 0.75; g *= 0.5; }
                buf[i] = rgb(r, g, b); lbuf[i] = LB(rgb(r * 0.75, g * 0.6, b)); liq++; depth++; continue;
              }
              case GLASS: {
                const s = shade[i] & 15, above = y > 0 ? grid[i - W] : E;
                r = 140 + s; g = 205 + s; b = 195 + s;
                if (above !== GLASS) { r += 50; g += 40; b += 40; }
                if ((x + y + (shade[i] >> 5)) % 9 === 0) { r += 45; g += 45; b += 45; }
                const h = life[i] / 255;
                if (h > 0) { r += (255 - r) * h; g += (140 - g) * h; b += (40 - b) * h; lbuf[i] = LB(rgb(230 * h, 100 * h, 25 * h)); }
                buf[i] = over(r, g, b, (140 + 115 * h) / 255, cr, cg, cb);
                depth++; liq = 0; continue;
              }
              case WATER: {
                if (opts.smooth && sharp) { buf[i] = 0; liq++; depth++; continue; }   // drawn as smooth pools by the page
                const d = Math.min(liq, 50) / 50, f = 1 - d * 0.62;
                const sh = Math.sin(x * 0.22 + y * 0.13 + fc * 0.07) * 4 + ((shade[i] & 15) - 8) * 0.45;
                r = (24 + sh * 0.4) * f; g = (125 + sh) * f; b = (188 + sh) * f + 10 * d;
                if (rigid) {
                  // A shallow layer transmits the backing colour. Depth absorbs red first.
                  const transmission=1-d*.56;
                  r=(80+sh*.35)*transmission; g=(147+sh)*transmission; b=(169+sh)*transmission+15*d;
                  const below = y + 1 < H ? grid[i + W] : STONE, side = (x > 0 && grid[i - 1] === WATER) || (x + 1 < W && grid[i + 1] === WATER);
                  const thin = !(x > 0 && grid[i - 1] === WATER && x + 1 < W && grid[i + 1] === WATER);   // a stream, not the middle of a mass
                  // A vertical jet is optically shallow even after falling 50 rows.
                  const falling = fv[i]>1;
                  if(falling){
                    r=78+sh; g=160+sh; b=214+sh;
                  }
                  if (liq === 0 && below !== WATER && !side && grid[i - W] !== WATER) { const hi=((x+y+(fc>>2))&7)===0; buf[i] = over(hi?225:110, hi?240:182, hi?252:232, below === E || gas[below] ? 0.62 : 0.66, cr, cg, cb); depth = 0; liq = 0; continue; }   // a drop on its own: a soft, see-through bead (bright ones looked like static in spray)
                  else if (falling) {
                    // falling water: paler the faster, in streaks that run down with it
                    const k=(thin ? .16 : .05)+.06*Math.sin(x*.71+y*.22-fc*.22);
                    r += (205 - r) * k; g += (235 - g) * k; b += (250 - b) * k;
                  } else if (liq === 0) {
                    r += 85; g += 62; b += 52; if (grid[i - W] === E) surf.push(i);
                    if (below !== WATER || (y + 2 < H && grid[i + 2 * W] !== WATER)) {   // a thin film on a ledge: glossy, with a glint sliding along
                      r += 20; g += 18; b += 10;
                      if (((x * 5 + (fc >> 1)) % 37) === 0) { r = g = b = 255; }
                    }
                  } else if (liq === 1) { r += 22; g += 26; b += 14; }
                  const dark=cr>=0 && cr+cg+cb<150, pale=!falling && (cr<0 || cr+cg+cb>540);
                  if(dark){r*=.55;g*=.9;b=Math.min(255,b*1.18+24);}   // over black, a pale see-through blue reads as grey: lean it bluer
                  let alpha=(falling ? (thin ? .26 : .22) : !side ? .21 : liq===0 ? (below===WATER ? .39 : .24) : .19+.32*d)*(dark ? 1.9 : 1);   // over the page a jet stays see-through; over black it needs body
                  if(pale){
                    // standing water on a light page: a faint pale blue looked like smoke drifting over the text. Give it a real
                    // blue, more body, and a darker line where it meets what holds it, so a puddle reads as a puddle
                    r=r*.72; g=g*.93; b=Math.min(255,b*1.06+12);
                    alpha=Math.max(alpha*1.8, liq===0 ? .58 : .46+.3*d);
                    if(below!==WATER && below!==E && !gas[below]){ r*=.62; g*=.74; b*=.86; alpha=Math.min(.9,alpha+.2); }
                    else if(!side && liq>0){ alpha*=.8; }
                  }
                  const light=inR[(y>>2)*HW+(x>>2)];
                  buf[i]=over(r+70*light,g+30*light,b+12*light,alpha,cr,cg,cb);
                  liq++; depth++; continue;
                } else if (liq === 0) { r += 70; g += 80; b += 40; } else if (liq === 1) { r += 25; g += 30; b += 15; }
                liq++; depth++; break;
              }
              case OIL: {
                const f = 1 - Math.min(liq, 30) / 30 * 0.4; r = 58 * f; g = 42 * f; b = 26 * f;
                if (liq === 0) { const h = Math.sin(x * 0.25 + fc * 0.04); r += 40 + 25 * h; g += 30 + 10 * h; b += 45 - 25 * h; }
                liq++; depth++; break;
              }
              case ACID: {
                // murky toxic green that darkens with depth, a bright scummy surface, and bubbles that pop up through it
                // (a flat neon slab before)
                const d = Math.min(liq, 30) / 30, f = 1 - d * 0.55, sh = Math.sin(x * 0.4 + y * 0.3 + fc * 0.15) * 8, n = (shade[i] & 15) - 8;
                r = (70 + sh + n) * f; g = (178 + sh + n * 2) * f; b = (44 + n) * f;
                if (liq === 0) { r += 70; g += 60; b += 40; } else if (liq === 1) { r += 30; g += 30; b += 16; }
                if (((x * 13 + y * 7 + (fc >> 2)) % 97) === 0) { r = 200; g = 255; b = 150; }   // a bubble
                lbuf[i] = LB(rgb(20, 60, 10)); liq++; depth++; break;
              }
              case MUD: {
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }   // drawn as smooth heaps by the page
                // wet earth: dark brown, glossy on top while it's wet, lighter and duller as it dries
                const sh = (shade[i] & 15) - 8, wet = life[i] / 255, above = y > 0 ? grid[i - W] : E;
                r = 92 - wet * 34 + sh; g = 66 - wet * 26 + sh * 0.8; b = 44 - wet * 16 + sh * 0.6;
                if (above !== MUD && above !== WATER) { r += 18 + wet * 30; g += 14 + wet * 24; b += 10 + wet * 22; if (wet > 0.6 && ((x * 3 + (fc >> 2)) % 23) === 0) { r += 60; g += 55; b += 50; } }
                depth++; liq = 0; break;
              }
              case DIRT: {
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }
                // dry earth: speckled browns, a little lighter on the top crust
                const sh = shade[i], n = (sh & 15) - 8, above = y > 0 ? grid[i - W] : E;
                r = 132 + n * 1.4; g = 98 + n * 1.1; b = 64 + n * 0.8;
                if ((sh >> 4) === 0) { r -= 34; g -= 28; b -= 20; } else if ((sh >> 4) === 15) { r += 22; g += 18; b += 12; }
                if (above !== DIRT && above !== MUD) { r += 14; g += 12; b += 8; }
                depth++; liq = 0; break;
              }
              case GRAVEL: {
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }
                // loose stones: each grain its own grey or brown, lit on top and shadowed below
                const sh = shade[i], k = sh >> 6, n = (sh & 15) - 8;
                const base = k === 0 ? [128, 124, 118] : k === 1 ? [104, 100, 96] : k === 2 ? [146, 136, 120] : [84, 82, 80];
                r = base[0] + n; g = base[1] + n; b = base[2] + n;
                const above = y > 0 ? grid[i - W] : E, below = y + 1 < H ? grid[i + W] : STONE;
                if (above !== GRAVEL) { r += 26; g += 26; b += 24; } else if (below !== GRAVEL) { r -= 22; g -= 22; b -= 20; }
                if (((x + y * 3) & 3) === 0) { r -= 16; g -= 16; b -= 14; }
                depth++; liq = 0; break;
              }
              case SNOW: {
                // Havoc draws settled snow as smooth drifts on top (see smoothRuns): the cells only hold the shape
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }
                // bright crust on top, cool blue-grey further in and along the open sides, so a drift reads as a shape
                // on a white page as well as a dark one
                const s = shade[i], n = (s & 15) - 8;
                const above = y > 0 ? grid[i - W] : E;
                const l = x > 0 ? grid[i - 1] : E, rr2 = x + 1 < W ? grid[i + 1] : E;
                if (above !== SNOW) { r = 250 + (n >> 1); g = 252 + (n >> 1); b = 255; if (s > 246) r = g = b = 255; }
                else { const d = Math.min(depth, 14) / 14; r = 236 - d * 40 + n; g = 242 - d * 30 + n; b = 252 - d * 10; }
                if (above === SNOW && (l === E || rr2 === E)) { r -= 22; g -= 16; b -= 6; }
                const below = y + 1 < H ? grid[i + W] : STONE;
                if (below !== SNOW && above === SNOW) { r -= 18; g -= 12; b -= 4; }
                depth++; liq = 0; break;
              }
              case ICE: {
                const s = shade[i] & 15;
                r = PR[ICE*16+s]; g = PG[ICE*16+s]; b = PB[ICE*16+s];
                const above = y > 0 ? grid[i - W] : E, left = x > 0 ? grid[i - 1] : E;
                if (above !== ICE) { r += 45; g += 35; b += 12; } else if (left !== ICE) { r += 20; g += 16; b += 6; }
                if ((shade[i] & 127) > 124) { r += 40; g += 40; b += 20; }
                const a = 1 - Math.min(depth, 30) / 30 * 0.28; r *= a; g *= a; b *= a;
                depth++; liq = 0; break;
              }
              case HOLO: {
                const sh = shade[i] & 31, sp = holoShift;
                if (holoSheet) { const S = holoSize, u = ((x + sp + (sh >> 3)) % S + S) % S, v = ((y + (sp >> 1)) % S + S) % S, q = (v * S + u) * 3; r = 70 + holoSheet[q] * 0.75; g = 70 + holoSheet[q + 1] * 0.75; b = 70 + holoSheet[q + 2] * 0.75; }
                else { const h = ((x * 2 + y + sp * 3 + (sh >> 2)) % 360 + 360) % 360 / 60, c = 200, k = c * (1 - Math.abs(h % 2 - 1)); [r, g, b] = h < 1 ? [c, k, 60] : h < 2 ? [k, c, 60] : h < 3 ? [60, c, k] : h < 4 ? [60, k, c] : h < 5 ? [k, 60, c] : [c, 60, k]; }
                if (((shade[i] + (holoShift >> 2)) & 63) === 0) { r = g = b = 255; }   // a glint
                depth++; liq = 0; break;
              }
              case PIXEL: { r = colR[i]; g = colG[i]; b = colB[i]; const sh = rigid ? ((shade[i] & 7) - 3) * 0.6 : ((shade[i] & 15) - 7) * 1.5; r += sh; g += sh; b += sh; scorch(r, g, b, life[i]); r = SR; g = SG; b = SB; depth++; liq = 0; break; }
              case DRIP: { const gl = (shade[i] & 31) > 27 ? 40 : 10; r = Math.min(255, colR[i] * 1.08 + gl); g = Math.min(255, colG[i] * 1.08 + gl); b = Math.min(255, colB[i] * 1.08 + gl); depth++; break; }
              case WOOD: case PAGE: {
                if (m === WOOD) {
                  const grain = Math.sin(x * 1.15 + Math.sin(y * 0.12 + x * 0.3) * 2.2) * 14 + ((shade[i] & 15) - 8);
                  r = 118 + grain; g = 74 + grain * 0.6; b = 40 + grain * 0.3;
                } else { r = colR[i]; g = colG[i]; b = colB[i]; }
                scorch(r, g, b, life[i]); r = SR; g = SG; b = SB;
                if (life[i] > 140 && R() < (rigid ? 0.004 : 0.025)) { r = 255; g = 120; b = 30; lbuf[i] = LB(rgb(180, 70, 20)); }
                depth++; liq = 0; break;
              }
              case WIRE: { const s = shade[i] & 15; r = 26 + s; g = 56 + s; b = 32 + s * 0.5; depth++; liq = 0; break; }
              case BULB: {
                const bl = bulbs[life[i]], p = shade[i];
                if (p === 0 || !bl) { r = 74; g = 84; b = 72; }
                else {
                  const c = bl.col, br = bl.br, dim = 0.26 + 0.74 * br;
                  r = c[0] * dim; g = c[1] * dim; b = c[2] * dim;
                  if (p === 2) { r += (255 - r) * 0.7 * br; g += (255 - g) * 0.7 * br; b += (255 - b) * 0.7 * br; }
                  buf[i] = rgb(r, g, b); lbuf[i] = LB(rgb(c[0] * br, c[1] * br, c[2] * br)); depth++; liq = 0; continue;
                }
                depth++; liq = 0; break;
              }
              case KELP: {   // Cadence: olive-green, a slow shimmer moving up the stalk like it's swaying
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }   // the page draws it, over the water
                const s = shade[i] & 15, sw = Math.sin((fc * 0.05) + y * 0.35 + x * 0.6) * 12;
                if (shade[i] & 128) { r = 150 + s * 2 + sw; g = 88 + s + sw * 0.5; b = 52 + s; }   // the coppery weed of an old pool
                else { r = 46 + s + sw * 0.4; g = 112 + s * 2 + sw; b = 62 + s; }
                depth++; liq = 0; break;
              }
              case PAD: {   // lily pad: green, a darker vein, the odd pink flower
                if (opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }
                if (shade[i] === 255) { r = 238; g = 160; b = 196; }
                else { const s = shade[i] & 15; r = 70 + s; g = 150 + s * 2; b = 78 + s; if ((shade[i] & 48) === 0) { r -= 14; g -= 22; b -= 12; } }
                depth++; liq = 0; break;
              }
              case PLANT: {
                const s = shade[i];
                if (s >= 250) { r = 205; g = 22; b = 32; if (y > 0 && grid[i - W] !== PLANT) { r = 255; g = 95; b = 95; } }
                else {
                  const v = (s & 15) - 8; r = 20 + v; g = 96 + v * 2; b = 42 + v;
                  if ((s & 7) === 0) { r += 40; g += 60; b += 30; }
                  if (y > 0 && grid[i - W] === E) g += 18;
                }
                depth++; liq = 0; break;
              }
              default: {
                if (m === SAND && !life[i] && opts.smooth && sharp) { buf[i] = 0; depth++; liq = 0; continue; }   // cool sand: a smooth heap drawn by the page
                const s = shade[i] & 15;
                r = PR[m*16+s]; g = PG[m*16+s]; b = PB[m*16+s];
                if (m === SAND && life[i] > 60) {
                  const h = (life[i] - 60) / 195;
                  r += (255 - r) * h; g += (110 - g) * h; b += (25 - b) * h;
                  lbuf[i] = LB(rgb(210 * h, 80 * h, 18 * h));
                }
                if (m === POWDER && (shade[i] & 31) === 0) { r += 60; g += 55; b += 40; }
                const a = (depth === 0 ? 1.12 : 1) * (1 - Math.min(depth, 26) / 26 * 0.38);
                r *= a; g *= a; b *= a; depth++; liq = 0; break;
              }
            }
            const lb = (y >> 2) * HW + (x >> 2), Lr = inR[lb], Lg = inG[lb], Lbb = inB[lb];
            buf[i] = rgb(r * AMBL + (r * 0.55 + 70) * Lr, g * AMBL + (g * 0.55 + 70) * Lg, b * AMBL + (b * 0.55 + 70) * Lbb);
          } while (false);
          depthA[x] = depth; liqA[x] = liq;
          if (last) { depthB[cy * W + x] = depth; liqB[cy * W + x] = liq; }
        }
      }
    }
    const markDrawn = (x, y) => { awake[(y >> CS) * CW + (x >> CS)] = 1; };   // so next frame redraws and erases it
    if (rigid && surf.length) waterSurface(markDrawn);
    bodyGlow.length = 0;
    // falling pieces
    for (const s of sprites) {
      const c = Math.cos(s.a), sn = Math.sin(s.a), rot = s.a !== 0;
      const still = rigid && s.at && s.moved === false && !s.changed?.size;   // lying still: only where the ground under it was repainted
      for (let k = 0; k < s.n; k++) {
        if(s.dead && s.dead[k])continue;
        if(still && s.at[k]>=0 && !rendered[((s.at[k]/W|0)>>CS)*CW+((s.at[k]%W)>>CS)])continue;
        if(rigid && s.at && (s.glyph || s.hasTexture && s.uv && s.uv[k]>=0 && s.cm[k]===PAGE)){
          const i=s.at[k];if(i>=0){solid[i]=1;if(s.moved)awake[((i/W|0)>>CS)*CW+((i%W)>>CS)]=1;}
          continue;
        }
        if(s.glyph || (rigid && s.uv && s.uv[k]>=0 && s.cm[k]===PAGE && s.hasTexture)){
          const x=Math.round(s.x+c*s.dx[k]-sn*s.dy[k]),y=Math.round(s.y+sn*s.dx[k]+c*s.dy[k]);
          if(x>=0&&x<W&&y>=0&&y<H){solid[y*W+x]=1;markDrawn(x,y);}
          continue;
        }
        scorch(s.cr[k], s.cg[k], s.cb[k], s.cl[k]);
        const col = rgb(SR * AMBL, SG * AMBL, SB * AMBL);
        for (let q = 0; q < (rot ? 2 : 1); q++) {
          const ddx = s.dx[k] + q * 0.5, ddy = s.dy[k] + q * 0.5;
          const x = Math.round(s.x + c * ddx - sn * ddy), y = Math.round(s.y + sn * ddx + c * ddy);
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const i = y * W + x; buf[i] = col; lbuf[i] = 0; if(!still)markDrawn(x, y);
        }
      }
    }
    for (const s of sprites) if (s.embers?.size) {
      const c = Math.cos(s.a), sn = Math.sin(s.a);
      for (const [k, left] of s.embers) {
        const x = Math.round(s.x + c * s.dx[k] - sn * s.dy[k]), y = Math.round(s.y + sn * s.dx[k] + c * s.dy[k]);
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const i=y*W+x, f=coal(x,y,left,.5+(k%13)/13);
        const g=FIREC[Math.floor(63*f)], dim=.08+.62*f;
        buf[i] = g; lbuf[i] = LB(rgb((g & 255) * dim, ((g >> 8) & 255) * dim * 0.8, ((g >> 16) & 255) * dim * 0.4)); bodyGlow.push(i, g); markDrawn(x, y);
      }
    }
    // Cadence: fish, three cells: a light head, the body, a darker tail (Havoc draws its own, bigger, over the water)
    if (!(opts.smooth && sharp)) for (const f of fish) {
      const x = f.x | 0, y = f.y | 0; if (y < 0 || y >= H) continue;
      for (let k = 0; k < 3; k++) {
        const xx = x - f.dir * k; if (xx < 0 || xx >= W) continue;
        const m = k === 0 ? 1.12 : k === 1 ? 1 : 0.68, i = y * W + xx;
        buf[i] = rgb(Math.min(255, f.col[0] * m), Math.min(255, f.col[1] * m), Math.min(255, f.col[2] * m)); lbuf[i] = 0; markDrawn(xx, y);
      }
    }
    // Cadence: frogs, 3x2 cells: a green body, darker legs, a light belly-front and an eye
    if (!(opts.smooth && sharp)) for (const f of frogs) {
      const x = f.x | 0, y = f.y | 0, d = f.dir;
      const px = [[0, 0, 1], [d, 0, 1], [-d, 0, 1], [0, -1, 2], [d, -1, 3], [-d, 1, 4], [d, 1, 4]];
      for (const [dx, dy, c] of px) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
        const col = c === 1 ? rgb(92, 168, 72) : c === 2 ? rgb(110, 186, 86) : c === 3 ? rgb(30, 36, 30) : rgb(62, 120, 52);
        if (c === 4 && f.hop == null) continue;   // legs only show mid-hop
        const i = yy * W + xx; buf[i] = col; lbuf[i] = 0; markDrawn(xx, yy);
      }
    }
    // sparks and rockets
    flying.length = 0;
    for (const p of parts) {
      const x = p.x | 0, y = p.y | 0; if (x < 0 || x >= W || y < 0 || y >= H) continue;
      if (p.kind === 9) { const i = y * W + x; buf[i] = rgb(p.col[0], p.col[1], p.col[2]); flying.push(i, buf[i]); markDrawn(x, y); continue; }
      if (p.kind === 7) { const i = y * W + x; buf[i] = rgba(p.col[0], p.col[1], p.col[2], 235 * Math.min(1, p.life / 25)); flying.push(i, buf[i]); markDrawn(x, y); continue; }
      if (p.kind === 8) {
        const i = y * W + x, f = p.life / p.max, c = (p.tox ? TOXC : FIREC)[Math.max(0, Math.min(63, (f * 58 + (R() - 0.5) * 10) | 0))];
        for (const j of f > 0.45 && x + 1 < W ? [i, i + 1] : [i]) { buf[j] = (c & 0xffffff) | (Math.min(255, 110 + f * 220) << 24); lbuf[j] = LB(rgb((c & 255) * 0.5, ((c >> 8) & 255) * 0.36, ((c >> 16) & 255) * 0.15)); flying.push(j, buf[j]); }
        markDrawn(x, y); continue;
      }
      if (p.kind === 3) { const i = y * W + x; buf[i] = rgb(170, 255, 90); lbuf[i] = LB(rgb(40, 110, 20)); flying.push(i, buf[i]); markDrawn(x, y); continue; }   // burning acid in flight
      if (p.kind === 6 && rigid) { const i = y * W + x; buf[i] = rgba(148, 201, 222, 82); lbuf[i] = 0; flying.push(i, buf[i]); markDrawn(x, y); continue; }   // spray: see-through, or a splash looks like static
      if (p.kind === 5 || p.kind === 6) { const i = y * W + x; buf[i] = rgb(p.col[0], p.col[1], p.col[2]); lbuf[i] = 0; markDrawn(x, y); continue; }   // a pixel in flight: its own colour, no glow
      const i = y * W + x, f = Math.max(0.15, p.life / p.max), tw = p.kind === 2 && R() < 0.15 ? 0.3 : 1;
      const c = rgb(p.col[0] * f * tw + 40 * f, p.col[1] * f * tw + 40 * f, p.col[2] * f * tw + 40 * f);
      buf[i] = c; lbuf[i] = LB(c); markDrawn(x, y);
      const lb = (y >> 2) * HW + (x >> 2), e = 0.0012 * f; spR[lb] += p.col[0] * e; spG[lb] += p.col[1] * e; spB[lb] += p.col[2] * e;
      if (p.kind) { const tx = (p.x - p.vx) | 0, ty = (p.y - p.vy) | 0; if (tx >= 0 && tx < W && ty >= 0 && ty < H && grid[ty * W + tx] === E && (!layer[ty * W + tx] || onWall(ty * W + tx))) buf[ty * W + tx] = rgba(p.col[0], p.col[1], p.col[2], 140 * f); }
    }
    // pixel halos around lit bulbs
    for (const bl of bulbs) {
      const br = bl.br; if (br < 0.05) continue;
      const cr = bl.col[0], cg = bl.col[1], cb = bl.col[2];
      for (const [dx, dy, f0, dith] of HALO) {
        const x = bl.cx + dx, y = bl.cy + dy; if (x < 0 || x >= W || y < 0 || y >= H) continue;
        if (dith && ((x + y) & 1)) continue;
        if (!rendered[(y >> CS) * CW + (x >> CS)]) continue;
        const j = y * W + x, m = grid[j];
        if (m === BULB || m === WIRE) continue;
        if (m === PAGE && pristine[j] && opts.sharp) continue;
        const f = f0 * br, v = buf[j], a0 = v >>> 24;
        if (a0 === 0 || (m === E && !layer[j])) { const a = f * 190; if (a0 < a) buf[j] = rgba(cr, cg, cb, a); }
        else if (m === SNOW || m === ICE) {
          // White snow needs coloured reflected light, not additive white clipping.
          const k = f * 0.42;
          buf[j] = rgba((v & 255) * (1-k) + cr*k, ((v >> 8) & 255) * (1-k) + cg*k, ((v >> 16) & 255) * (1-k) + cb*k, a0);
        } else buf[j] = rgba((v & 255) + cr * f * 0.65, ((v >> 8) & 255) + cg * f * 0.65, ((v >> 16) & 255) + cb * f * 0.65, a0);
      }
    }
    // light and shadow laid over the real page (one colour + alpha per 4×4 square)
    if (relight) for (let b = 0; b < HW * HH; b++) {
      const L = Math.max(inR[b], inG[b], inB[b]);
      const sa = (1 - AMBL) * (1 - Math.min(1, L * 1.2)), ta = L > 0.025 ? 0.36 * (1 - Math.exp(-Math.max(0, L - 0.025) * 1.4)) : 0;
      const A = 1 - (1 - sa) * (1 - ta);
      if (A < 0.004) { ovb[b] = 0; continue; }
      const k = ta / A;
      ovb[b] = ta > 0 ? rgba(inR[b] / L * 255 * k, inG[b] / L * 255 * k, inB[b] / L * 255 * k, A * 255) : rgba(0, 0, 0, A * 255);
    }
    if (opts.heatView) for (let b = 0; b < HW * HH; b++) {
      const t = T[b];
      if (t < -1) heatb[b] = rgba(40, 110, 255, Math.min(1, -t / 12) * 110);
      else if (t > 8) { const f = Math.min(1, (t - 8) / 700); heatb[b] = rgba(255, 60 + 195 * Math.min(1, f * 1.6), 40 + 215 * Math.max(0, f * 2 - 1), 70 + 150 * f); }
      else heatb[b] = 0;
    }
  }

  // ---------- setup, resize remap, save and restore ----------
  function init(msg) {
    profiles={};
    for(const name of ['wood','stone','metal']) {
      profiles[name]={...MATERIALS[name],...msg.profiles?.[name]};
      PAGE_PROPERTIES[name]=[profiles[name].burn,profiles[name].char];
    }
    bodySequence=0;simulationSteps=0;hissAfter=0;
    const old = msg.remap && grid ? { W, H, grid, life, shade, colR, colG, colB, pristine, owner } : null;
    // smooth: the page draws snow, water and earth as shapes (not in the lab, which reads the cells)
    opts.materialAware = !!msg.materialAware; opts.smooth = !!msg.smooth; gen = msg.gen; W = msg.W; H = msg.H; N = W * H;
    captured=new Set(msg.captured||[]);
    rigid = msg.rigid && opts.materialAware ? createRigidWorld() : null;
    grid = msg.grid; colR = msg.colR; colG = msg.colG; colB = msg.colB; owner = msg.owner; layer = msg.layer; boxOf = msg.boxOf;
    boxCol = msg.boxCol; bodyBg = msg.bodyBg; back = msg.back || null; hideGone = !!msg.hideGone;
    life = new Uint8Array(N); shade = new Uint8Array(N); stamp = new Uint8Array(N); pristine = new Uint8Array(N); fv = new Uint8Array(N); moisture = new Uint8Array(N); textureSource = opts.materialAware ? new Int32Array(N).fill(-1) : null;
    for (let i = 0; i < N; i++) { shade[i] = (R() * 256) | 0; if (grid[i] === PAGE) { pristine[i] = 1; if(textureSource) textureSource[i]=i; } else if (grid[i] === MUD) life[i] = 255; }
    buriedLayers=new Map(msg.buriedLayers||[]);exposedLayers=new Map();
    if (rigid) growFuel();
    initGrid = grid.slice();
    els = [null];
    for (const e of msg.els) els.push({ cells: [], total: 0, lost: 0, divider:e.divider, glyph:e.glyph, children: e.children, thresh: e.thresh, isBox: e.isBox, structure:e.structure, anchor:e.anchor, wall:!!e.wall, inWall:e.inWall||0, material: e.material || 'legacy' });
    for (let i = 0; i < N; i++) { const o = owner[i]; if (o && els[o]) els[o].cells.push(i); }
    for (let id = 1; id < els.length; id++) {const e=els[id];e.total=e.cells.length;e.supportY=e.cells.reduce((y,c)=>Math.max(y,(c/W)|0),-1);}
    boxGone = new Uint8Array(els.length + 1);
    origOwner = owner.slice(); glyphEl = new Uint8Array(els.length + 1); for (let id = 1; id < els.length; id++) if (els[id]?.glyph) glyphEl[id] = 1;
    wallBox = new Uint8Array(els.length + 1); inWall = new Uint16Array(els.length + 1); for (let id = 1; id < els.length; id++) { if (els[id]?.wall) wallBox[id] = 1; inWall[id] = els[id]?.inWall || 0; }
    rimCell = new Uint8Array(N); for (let i = 0; i < N; i++) if (grid[i] === PAGE && layer[i] === 1 && wallBox[boxOf[i]]) rimCell[i] = 1;
    initFields();
    const HN = HW * HH;
    spR = new Float32Array(HN); spG = new Float32Array(HN); spB = new Float32Array(HN);
    emR = new Float32Array(HN); emG = new Float32Array(HN); emB = new Float32Array(HN); opq = new Float32Array(HN); trn = new Float32Array(HN);
    inR = new Float32Array(HN); inG = new Float32Array(HN); inB = new Float32Array(HN);
    outR = new Float32Array(HN); outG = new Float32Array(HN); outB = new Float32Array(HN);
    depthA = new Int16Array(W); liqA = new Int16Array(W); depthB = new Int16Array(CH * W); liqB = new Int16Array(CH * W); rendered = new Uint8Array(CW * CH);
    mark = new Uint8Array(N); hole = new Uint8Array(N); burntAt = new Uint16Array(N);
    parts = []; sprites = []; loose = []; crumbs = []; shield = null; damp.clear(); wetCells = []; wetFresh = true; flash = 0; shake = 0;
    if (old) remap(old, msg.map);
    else if (msg.saved) applySave(msg.saved);
    for (let id = 1; id < els.length; id++) {   // count what each piece has already lost
      const e = els[id]; if (!e) continue;
      e.cells = e.cells.filter(c => owner[c] === id); e.lost = e.total - e.cells.length;
    }
    wireY = new Int16Array(W);
    buildLights();
    awake.fill(1); awakeNext.fill(1);
  }
  function remap(o, map) {
    const LOOSE = new Uint8Array(40);
    for (const m of [SNOW, WATER, ICE, SAND, MUD, GRAVEL, DIRT, GLASS, PLANT, ASH, OIL, STONE, WOOD, POWDER, ACID, LAVA, STEAM, SMOKE]) LOOSE[m] = 1;
    if (map.same) {
      // same layout, only shifted sideways: carry everything over exactly, page damage included
      const mapX = x => x < map.oL ? Math.round(x * map.nL / Math.max(1, map.oL))
                      : x < map.oR ? x - map.oL + map.nL
                      : map.nR + Math.round((x - map.oR) * (W - map.nR) / Math.max(1, o.W - map.oR));
      for (let y = 0; y < Math.min(H, o.H); y++) for (let x = 0; x < o.W; x++) {
        const oi = y * o.W + x, om = o.grid[oi];
        const nx = mapX(x); if (nx < 0 || nx >= W) continue;
        const i = y * W + nx;
        if (om === WIRE || om === BULB) { if (grid[i] !== PAGE) grid[i] = E; continue; }
        grid[i] = om; life[i] = o.life[oi]; shade[i] = o.shade[oi]; colR[i] = o.colR[oi]; colG[i] = o.colG[oi]; colB[i] = o.colB[oi];
        pristine[i] = o.pristine[oi];
        owner[i] = om === PAGE && o.pristine[oi] ? o.owner[oi] : 0;
      }
    } else {
      // the page reflowed: keep the loose material (snow, water, glass…) in the same relative place
      for (let y = 0; y < o.H; y++) for (let x = 0; x < o.W; x++) {
        const oi = y * o.W + x, om = o.grid[oi]; if (!LOOSE[om]) continue;
        const nx = Math.round(x * (W - 1) / Math.max(1, o.W - 1)), ny = Math.round(y * (H - 1) / Math.max(1, o.H - 1));
        const i = ny * W + nx; if (grid[i] !== E) continue;
        grid[i] = om; life[i] = o.life[oi]; shade[i] = o.shade[oi];
      }
    }
  }
  function encodeSave() {
    const idx = [];
    for (let i = 0; i < N; i++) {
      const m = grid[i];
      if (m === WIRE || m === BULB || gas[m] || m === BOLT) { if (initGrid[i] === PAGE) idx.push(i); continue; }
      if (m !== initGrid[i] || life[i] !== 0 || (m === PAGE && !pristine[i])) idx.push(i);
    }
    const ab = new ArrayBuffer(8 + idx.length * 9), dv = new DataView(ab);
    dv.setUint32(0, 0x45465331); dv.setUint32(4, idx.length);
    let p = 8;
    for (const i of idx) {
      let m = grid[i]; if (m === WIRE || m === BULB || gas[m] || m === BOLT) m = E;
      dv.setUint32(p, i); dv.setUint8(p + 4, m); dv.setUint8(p + 5, m === E ? 0 : life[i]); dv.setUint8(p + 6, colR[i]); dv.setUint8(p + 7, colG[i]); dv.setUint8(p + 8, colB[i]); p += 9;
    }
    return ab;
  }
  function applySave(ab) {
    try {
      const dv = new DataView(ab);
      if (dv.getUint32(0) !== 0x45465331) return;
      const n = dv.getUint32(4); let p = 8;
      for (let k = 0; k < n && p + 9 <= ab.byteLength; k++, p += 9) {
        const i = dv.getUint32(p); if (i >= N) continue;
        const m = dv.getUint8(p + 4); if (m > DIRT || m === WIRE || m === BULB) continue;
        grid[i] = m; life[i] = dv.getUint8(p + 5); colR[i] = dv.getUint8(p + 6); colG[i] = dv.getUint8(p + 7); colB[i] = dv.getUint8(p + 8);
        pristine[i] = 0; owner[i] = 0;
      }
    } catch (err) { /* a damaged save is ignored */ }
  }
  function stats() {
    const counts = {};
    for (let i = 0; i < N; i++) counts[grid[i]] = (counts[grid[i]] || 0) + 1;
    let aw = 0; for (const v of awake) aw += v;
    return { W, H, damp: wetCells.length, displaced:rigid?.displaced, intensity:intensityScale()*.6, simulationSteps, bodies:opts.materialAware?sprites.map(s=>({id:s.bodyIdentity,glyph:s.glyph,strain:s.strain,damage:s.damage,wet:s.wet,parent:s.parentIdentity,material:s.material,mass:(s.alive??s.n)*materialOf(s.material).density,x:s.x,y:s.y,vx:s.vx,vy:s.vy,angle:s.a,angularVelocity:s.va})):[], counts, structures: els.map((e,id)=>e?.structure?{id,group:e.structure,anchor:!!e.anchor,total:e.total,lost:e.lost,remaining:e.cells.reduce((n,i)=>n+(grid[i]===PAGE&&owner[i]===id?1:0),0)}:null).filter(Boolean), awake: aw, chunks: CW * CH, sprites: sprites.length, parts: parts.length, stepMs, renderMs, wind, bulbs: bulbs.map(b => [b.ox, b.cy]), sag: Array.from(sagExtra), released: els.filter(e => e === null).length };
  }

  // ---------- frame ----------
  let notes = null;   // per chunk: what the texture renderer is told about the standing page
  function frame(msg) {
    holoShift = (gen * 0.6 + (opts.tilt || 0) * 48) | 0;   // Cadence: holo drifts with time and tilt
    const b = msg.bufs;
    if (msg.gen !== gen || b.buf.byteLength !== N * 4) { env.post({ t: 'frame', gen: msg.gen, stale: true, bufs: b }, [b.buf, b.lbuf, b.ov, b.heat, b.solid, ...(b.material ? [b.material] : [])]); return; }
    buf = new Uint32Array(b.buf); lbuf = new Uint32Array(b.lbuf); ovb = new Uint32Array(b.ov); heatb = new Uint32Array(b.heat); solid = new Uint8Array(b.solid);
    view = msg.view; events = [];
    if (msg.input) for (const ev of msg.input) handleInput(ev);
    let t0 = performance.now();
    for (let stepsDue = opts.paused ? (opts.singleStep ? 1 : 0) : Math.max(1, Math.min(2, msg.steps | 0 || 1)); stepsDue > 0; stepsDue--) advanceTick();
    const t1 = performance.now();
    fc++;
    updateBulbs(); render();
    if (b.material) new Uint8Array(b.material).set(grid);
    const t2 = performance.now();
    stepMs = stepMs * 0.9 + (t1 - t0) * 0.1; renderMs = renderMs * 0.9 + (t2 - t1) * 0.1;
    let aw = 0; for (let c = 0; c < awake.length; c++) aw += awake[c];
    // Texture metadata is optional and only emitted for the material-aware renderer.
    // Only omit geometry acknowledged by the current renderer generation.
    const cached=new Map(msg.cached||[]);
    const textureFragments=textureSource ? sprites.filter(s=>s.uv).map(s=>{
      const pose={x:s.x,y:s.y,a:s.a,damage:s.damage,material:s.material};
      if(s.glyph)return {...pose,glyph:s.glyph,n:s.n,originX:s.originX,originY:s.originY};
      const id=s.bodyIdentity,whole=!s.bent && (!s.parentIdentity || s.whole===true);
      const base=s.revision||0;
      if(s.changed?.size)s.revision=base+1;
      const revision=s.revision||0,origin={ox:s.dx[0],oy:s.dy[0]};
      if(rigid && s.changed?.size && !s.damage && cached.get(id)===base){
        const changes=[];for(const k of s.changed)changes.push(s.dead[k]?-1:s.uv[k],s.cl[k],s.lx[k],s.ly[k]);
        s.changed.clear();
        return {...pose,...origin,id,revision,whole,changes};
      }
      s.changed?.clear();
      if(rigid && !s.damage && cached.get(id)===revision)return {...pose,...origin,id,revision,whole};
      return {...pose,...origin,id,revision,whole,dx:s.dx,dy:s.dy,uv:s.uv,life:s.cl};
    }) : [];
    let textureDamage=null;
    const textureEmpty=[],textureScorch=[],textureSettled=[];
    if(textureSource && rigid){
      // Only what was redrawn can have changed; every chunk is redrawn at least each fourth frame.
      if(!notes || notes.damage.length!==N || notes.gen!==gen)notes={gen,damage:new Uint8Array(N),scorch:[],settled:[],fresh:true};
      for(let cy=0;cy<CH;cy++)for(let cx=0;cx<CW;cx++){
        const c=cy*CW+cx;
        if(rendered[c] || notes.fresh){
          const scorched=[],moved=[],x1=Math.min(W,(cx+1)<<CS),y1=Math.min(H,(cy+1)<<CS);
          for(let y=cy<<CS;y<y1;y++)for(let i=y*W+(cx<<CS),end=y*W+x1;i<end;i++){
            let d=1;
            if(grid[i]===PAGE){
              if(textureSource[i]===i){d=0;if(life[i]>=16){d=2;scorched.push(i,life[i]);}}
              else if(textureSource[i]>=0)moved.push(i,textureSource[i],life[i]);
            }
            notes.damage[i]=d;
          }
          notes.scorch[c]=scorched;notes.settled[c]=moved;
        }
        for(const v of notes.scorch[c])textureScorch.push(v);
        for(const v of notes.settled[c])textureSettled.push(v);
      }
      notes.fresh=false;
      textureDamage=notes.damage.slice();
    }else if(textureSource){
      textureDamage=new Uint8Array(N);
      for(let i=0;i<N;i++){
        if(grid[i]===PAGE && textureSource[i]===i){
          if(life[i]>=64){textureDamage[i]=2;textureScorch.push(i,life[i]);}
        }else{
          textureDamage[i]=1;
          if(grid[i]===E && layer[i])textureEmpty.push(i);   // the rigid renderer reveals these itself
          if(grid[i]===PAGE && textureSource[i]>=0)textureSettled.push(i,textureSource[i],life[i]);
        }
      }
    }
    // snow, water and loose earth, as vertical runs per column ([material, x, top, bottom] …), for the page to draw as
    // smooth shapes (drifts, pools, heaps). Hot sand (glowing) stays as cells.
    let smoothRuns, lifeOut;
    if (opts.smooth && opts.sharp) {
      const runs = [], pads = [];
      // a run with nothing under it is still falling: sent with +64, the page draws it as loose bits, not as part of a heap
      // weed and lily pads are part of the water they grow in: the pool is drawn whole and they are drawn on top of it
      const asM = v => v === KELP || v === PAD ? WATER : v;
      for (let x = 0; x < W && runs.length < 120000; x++) { let y = 0; while (y < H) { const i = y * W + x, m = asM(grid[i]); if (grid[i] === PAD) pads.push(x, y, shade[i] === 255 ? 1 : 0); if (!SMOOTH[m] || (m === SAND && life[i])) { y++; continue; } let y0 = y; const same = yy => { if (yy >= H) return false; const v = grid[yy * W + x]; if (v === PAD) { pads.push(x, yy, shade[yy * W + x] === 255 ? 1 : 0); } return asM(v) === m && !(m === SAND && life[yy * W + x]); };
          // ...but only a hole closed in at both sides: in a falling cloud of snow the gaps between flakes are open air, and
          // merging them joined a whole column of flakes onto the heap below as one solid white bar
          const shut = yy => { const a = x > 0 ? grid[yy * W + x - 1] : STONE, b = x + 1 < W ? grid[yy * W + x + 1] : STONE; return a !== E && !gas[a] && b !== E && !gas[b]; };
          // a hole of a cell or two inside a heap doesn't split it: the column above it was drawn as falling dots, a pale streak
          for (;;) { while (same(y)) y++; if (y + 2 < H && !SMOOTH[grid[y * W + x]] && (same(y + 1) || (!SMOOTH[grid[(y + 1) * W + x]] && same(y + 2))) && (grid[y * W + x] === E || gas[grid[y * W + x]]) && shut(y)) { y += same(y + 1) ? 1 : 2; continue; } break; }
          // a small pocket of air right under something solid (under a letter, below a ledge) is drawn as part of the heap
          // under it: snow can't fall in there, and the empty wedges looked like dark teeth under every line of text
          const sits = y >= H || !(grid[y * W + x] === E || gas[grid[y * W + x]]);
          if (sits && y0 > 0 && grid[(y0 - 1) * W + x] === E) { let k = y0 - 1; while (k > 0 && y0 - k < 16 && grid[k * W + x] === E) k--; const t = grid[k * W + x];
            // only a pocket closed in at the sides too (snow or something solid at that height either side): an open
            // slope under a ledge stays open
            const hy = (k + y0) >> 1, side = d => { for (let q = 1; q <= 12; q++) { const xx = x + d * q; if (xx < 0 || xx >= W) return true; const v = grid[hy * W + xx]; if (v !== E) return !gas[v] && !fluid[v]; } return false; };
            if (k < y0 - 1 && t !== E && !SMOOTH[t] && !gas[t] && !fluid[t] && side(-1) && side(1)) y0 = k + 1; }
          const below = y < H ? grid[y * W + x] : STONE;
          // water draining out of the bottom of a pool (through a burnt hole) still has air under it, but it is part of the
          // pool: drawn as a falling stream, every draining column was a pale streak down the water. Only a column with no
          // water beside it is really falling
          const mid = ((y0 + y - 1) >> 1) * W, beside = y - 1 - y0 >= 3 && ((x > 0 && asM(grid[mid + x - 1]) === m) || (x + 1 < W && asM(grid[mid + x + 1]) === m));
          runs.push((below === E || gas[below]) && !beside ? m | 64 : m, x, y0, y - 1); } }
      smoothRuns = Int16Array.from(runs);
      // the pond's life, for the page to draw over the water (drawn into cells under it, fish were faint dashes)
      if (fish.length || frogs.length || kelp.length || pads.length) {
        const pd = [...new Set(Array.from({ length: pads.length / 3 }, (_, k) => pads[k * 3] + ',' + pads[k * 3 + 1] + ',' + pads[k * 3 + 2]))].flatMap(v => v.split(',').map(Number));
        lifeOut = {
          fish: fish.flatMap(f => [f.x, f.y, f.dir, FISH_COLS.indexOf(f.col), f.jump ? 1 : grid[(f.y | 0) * W + (f.x | 0)] !== WATER ? 2 : 0, f.sp]),
          frogs: frogs.flatMap(f => [f.x, f.y, f.dir, f.hop ? 1 : 0]),
          kelp: kelp.flatMap(k => [k.x, k.y, k.h, k.x2 ?? k.x, k.kind]),
          pads: pd,
        };
      }
    }
    const out = { holes: sinks.length ? sinks.map(h => ({ x: h.x, y: h.y, r: h.r, ate: h.ate, diet: h.diet ? h.diet.slice() : [] })) : undefined, smoothRuns, pond: lifeOut, t: 'frame', sink:rigid?.sink, detached:rigid?els.flatMap((e,i)=>!e&&i?[i]:[]):undefined, exposedLayers:Array.from(exposedLayers).filter(([i,id])=>grid[i]===PAGE&&owner[i]===id), textureEmpty, textureScorch, textureSettled, textureFragments, textureDamage, fray: rigid ? fray.splice(0) : undefined, underWater: rigid ? underWater.splice(0) : undefined, wet: rigid && wetFresh ? (wetFresh = false, wetCells) : undefined, flying: rigid ? bodyGlow.concat(flying) : undefined, gen, quiet: aw === 0 && !parts.length && !sprites.length && !bulbs.length, bufs: b, flash: opts.reduced ? Math.min(flash, 0.25) : flash, shake: opts.reduced ? 0 : shake, wind, events, fire: fireCount, lightsBottom, W, H, snowLights: opts.snowing ? bulbs.map(b => [b.cx, b.cy, b.col, b.br]) : [] };
    env.post(out, [...(textureDamage?[textureDamage.buffer]:[]),b.buf, b.lbuf, b.ov, b.heat, b.solid, ...(b.material ? [b.material] : [])]);
    flash *= 0.7; shake *= 0.85;
  }

  env.on(msg => {
    try {
      switch (msg.t) {
        case 'init': init(msg); break;
        case 'opt':
          opts[msg.key] = msg.value;
          if (msg.key === 'snowing' || msg.key === 'sharp' || msg.key === 'tilt') { awake && awake.fill(1); }   // tilting wakes settled sand and still water
          if (grid && (msg.key === 'lights' || msg.key === 'palette' || msg.key === 'compact')) { removeLights(); buildLights(); awake.fill(1); }
          break;
        case 'life': { let pads = 0; for (let i = 0; i < N; i++) if (grid[i] === PAD) pads++; env.post({ t: 'count', id: msg.id, n: { fish: fish.length, frogs: frogs.length, pads, jumping: fish.filter(f => f.jump || f.dash).length, drops: parts.reduce((n, p) => n + (p.kind === 6 ? 1 : 0), 0), levelled: lvMoves, steps: lvSteps } }); break; }
        case 'fish': env.post({ t: 'count', id: msg.id, n: fish.length }); break;
        case 'count': { let n = 0; const [x0, y0, x1, y1] = msg.rect; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) if (grid[y * W + x] === msg.m) n++; env.post({ t: 'count', id: msg.id, n }); break; }
        // Cadence (2026-11-19): what's at each of these cells ([x, y, x, y, …]): Havoc's words float, burn and dissolve by it
        case 'probe': { const pts = msg.pts, out = new Uint8Array(pts.length >> 1); for (let k = 0, n = 0; k + 1 < pts.length; k += 2, n++) { const x = pts[k], y = pts[k + 1]; out[n] = x >= 0 && x < W && y >= 0 && y < H ? grid[y * W + x] : 0; } env.post({ t: 'probe', id: msg.id, m: out }, [out.buffer]); break; }
        case 'holo': holoSheet = msg.rgb ? new Uint8Array(msg.rgb) : null; holoSize = msg.size | 0; awake && awake.fill(1); break;   // Cadence: the foil sheet for HOLO
        case 'frame': frame(msg); break;
        case 'save': { const ab = encodeSave(); env.post({ t: 'saved', gen, data: ab }, [ab]); break; }
        case 'stats': env.post({ t: 'stats', id: msg.id, data: awake ? stats() : null }); break;   // asked before the first world: answer, or the caller waits forever
      }
    } catch (err) {
      env.post({ t: 'error', message: String(err && err.stack || err) });
      if (msg.t === 'frame' && msg.bufs) { try { env.post({ t: 'frame', gen: msg.gen, stale: true, bufs: msg.bufs }, [msg.bufs.buf, msg.bufs.lbuf, msg.bufs.ov, msg.bufs.heat, msg.bufs.solid]); } catch (e2) {} }
    }
  });
}

// One source supports the original classic script/worker and native
// modules. Module workers must never install the page message handler.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ENGINE;
} else if (typeof this === 'undefined') {
  globalThis[Symbol.for('havoc.elements.factory.v1')] = ENGINE;
} else if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  ENGINE({ post: (m, t) => self.postMessage(m, t || []), on: fn => { self.onmessage = e => fn(e.data); } });
} else if (typeof window !== 'undefined') {
  window.ElementsENGINE = ENGINE;
}
