/* Standalone compatibility host. Legacy global names are internal migration bridges. */
(() => {
  if (window.Havoc) return;
  const base = new URL('.', document.currentScript.src);
  const load = name => new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL('vendor/'+name,base);s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Missing '+name));};document.head.append(s);});
  let pending=Promise.resolve(), mode=document.documentElement.hasAttribute('data-havoc-material-lab')?'elements':'physics', disposed=false;
  const notify = message => console.warn(message);
  window.CadenceIsland ||= {toast:notify};
  const TILT_KEY = 'havoc.tilt';
  const Tilt = window.CadenceTilt = {
    subs: new Set(), v: 0, live: false, last: 0,
    supported: () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches,
    wanted() { try { return localStorage.getItem(TILT_KEY) === '1'; } catch { return false; } },
    async set(on) {
      if (on && !window.isSecureContext) {   // iPhones only give motion to pages on a secure (https) address
        try { window.CadenceIsland && window.CadenceIsland.toast('Tilt needs a secure HTTPS address'); } catch {}
        on = false;
      } else if (on && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') on = false; } catch { on = false; }
        if (!on) try { window.CadenceIsland && window.CadenceIsland.toast('Tilt needs motion access. If you said no, close and reopen the page to be asked again'); } catch {}
      }
      try { on ? localStorage.setItem(TILT_KEY, '1') : localStorage.removeItem(TILT_KEY); } catch {}
      if (on && Tilt.subs.size) Tilt.attach(); else Tilt.detach();
      return on;
    },
    onOrient(e) {
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      Tilt.got = true;
      const g = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : ang === 180 ? -e.gamma : e.gamma;
      if (g == null) return;
      let v = Math.max(-1, Math.min(1, g / 40)); if (Math.abs(v) < 0.08) v = 0;
      v = Tilt.v + (v - Tilt.v) * 0.35;
      const now = performance.now();
      if (Math.abs(v - Tilt.v) > 0.03 || now - Tilt.last > 250) { Tilt.v = v; Tilt.last = now; Tilt.subs.forEach(f => f(v)); }
    },
    attach() {
      if (!Tilt.live && Tilt.supported()) {
        Tilt.live = true; Tilt.got = false; addEventListener('deviceorientation', Tilt.onOrient);
        clearTimeout(Tilt.chk); Tilt.chk = setTimeout(() => { if (Tilt.live && !Tilt.got) try { window.CadenceIsland && window.CadenceIsland.toast('Tilt is on but the phone isn\'t sending motion. Check Settings → Safari → Motion & Orientation Access'); } catch {} }, 2500);
      }
    },
    detach() { clearTimeout(Tilt.chk); if (Tilt.live) { Tilt.live = false; removeEventListener('deviceorientation', Tilt.onOrient); } Tilt.v = 0; Tilt.subs.forEach(f => f(0)); },
    listen(fn) { Tilt.subs.add(fn); if (Tilt.wanted()) Tilt.attach(); return () => { Tilt.subs.delete(fn); fn(0); if (!Tilt.subs.size) Tilt.detach(); }; },
  };


  window.CadenceFX = (() => {
    let p = null;
    const wants = {};
    // the layer rebuilds itself when the window is resized: put back what everyone asked for
    addEventListener('elements:ready', e => {
      if (p && e.detail && e.detail.world === window.__fx) window.CadenceFX.want('_', null);
    });
    const load = () =>
      new Promise((res, rej) => {
        if (window.ElementsWorld) return res();
        const s = document.createElement('script');
        s.src = new URL('vendor/elements-engine.js', base);
        s.onload = res;
        s.onerror = () => rej(new Error('effects engine missing'));
        document.head.appendChild(s);
      });
    return {
      world() {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(null);
        return (p =
          p ||
          load()
            .then(() => {
              const w = window.ElementsWorld.create({
                kind: 'ambient',
                cell: 3,
                floor: false,
                z: 60,
                hidden: () => !!document.querySelector('#meeting.open, #scrim.open, #elements-host')
              });
              w.start();
              window.__fx = w;
              return w;
            })
            .catch(() => {
              p = null;
              return null;
            }));
      },
      // several plugins can want snow, rain or lights at once: each says what it wants under its own key, the layer gets
      // the combination (snow if anyone wants it, the heaviest rain, the lights from whoever hangs them, the weather's wind)
      wanted: () => JSON.parse(JSON.stringify(wants)), // what each plugin asked for (tests, debugging)
      want(key, o) {
        if (o) wants[key] = o;
        else delete wants[key];
        return this.world().then(w => {
          if (!w) return null;
          const m = { snow: false, everywhere: false, rain: 0, storm: false, lights: null, palette: 'classic', wind: 0.3 };
          for (const v of Object.values(wants)) {
            if (v.snow) m.snow = true;
            if (v.everywhere) m.everywhere = true;
            if ((v.rain || 0) > m.rain) m.rain = v.rain;
            if (v.storm) m.storm = true;
            if (v.lights) {
              m.lights = v.lights;
              m.palette = v.palette || m.palette;
            }
            if ('wind' in v) m.wind = v.wind;
          }
          w.set(m);
          return w;
        });
      }
    };
  })();

      window.__havocFx = e => {
        const d = e.detail || {}; if (!window.CadenceFX) return;
        if (d.type === 'rain' || d.type === 'stop') {
          window.CadenceFX.want('havoc', d.type === 'rain' && d.on ? { rain: 7 } : null);
          // the pictures' pixels go with the mess when Havoc stops
          if (d.type === 'stop') window.CadenceFX.world().then(w => { if (w && w.M.PIXEL != null) { w.clear(w.M.PIXEL); w.clear(w.M.DRIP); } if (w && w.unstamp) w.unstamp(); }, () => {});
          return;
        }
        window.CadenceFX.world().then(w => {
          if (!w) return;
          if (d.type === 'blast') { w.explode(d.x, d.y, 7); w.spawn(d.x, d.y, w.M.FIRE, 5, 0.5, 15, 40); w.spawn(d.x, d.y + 10, w.M.SAND, 6, 0.4); }
          else if (d.type === 'melt') { w.spawn(d.x, d.y, w.M.LAVA, 4, 0.75); w.heatAt(d.x, d.y, 800, 2); }
          // Fire and Acid tools: the flames sit on a splash of oil so they keep burning; acid eats what it lands on
          else if (d.type === 'fire') { w.spawn(d.x, d.y + 4, w.M.OIL, 4, 0.5); w.spawn(d.x, d.y, w.M.FIRE, 6, 0.65, 30, 80); }
          else if (d.type === 'acid') w.spawn(d.x, d.y, w.M.ACID, 4, 0.7);
          // a picture bursts into its pixels (2026-11-19): one colour per cell, read from Havoc's copy of the picture.
          // A picture from another site can't be read (the browser won't allow it): it bursts in its average-looking grey
          else if (d.type === 'pixels') {
            const c = w.cellSize || 3, cw = Math.max(1, Math.round(d.w / c)), ch = Math.max(1, Math.round(d.h / c));
            let px;
            try { const t = document.createElement('canvas'); t.width = cw; t.height = ch; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(d.canvas, 0, 0, cw, ch); px = g.getImageData(0, 0, cw, ch).data; }
            catch (e) { px = new Uint8ClampedArray(cw * ch * 4); for (let i = 0; i < px.length; i += 4) { const v = 120 + ((i * 7919) % 50); px[i] = v; px[i + 1] = v; px[i + 2] = v + 8; px[i + 3] = 255; } }
            w.pixels(d.left, d.top, cw, ch, px, d.x, d.y, d.power || 2.4);
          }
          else if (d.type === 'hole') { if (w.sink) w.sink(d.x, d.y, 280, 7); else { let n = 0; const iv = setInterval(() => { w.clearAt(d.x, d.y, 30 + n * 6); if (++n > 60) clearInterval(iv); }, 110); } }
        });
      };
      addEventListener('havoc:fx', window.__havocFx);

  async function start(m=mode) {
    if(disposed) throw Error('Havoc disposed');
    stop(); mode=m;
    const rigid = document.documentElement.hasAttribute('data-havoc-rigid');
    if ((rigid || m!=='elements') && !window.HavocGlyph) await load('glyph-physics.js');
    if (rigid && !window.Matter) await load('matter.min.js');
    if(m==='elements'){
      if(!window.ElementsWorld) await load('elements-engine.js');
      if(window.__elements && window.__elements.rigidEnabled!==rigid)window.__elements=null;
      window.__elements ||= window.ElementsWorld.create({kind:'havoc',rigid,materialAware:document.documentElement.hasAttribute('data-havoc-material-lab')});
      await window.__elements.start();
    } else {
      if(!window.Matter) await load('matter.min.js');
      if(!window.__havoc){window.__havocOpts=m==='wizard'?{bare:true}:{};await load('havoc-engine.js');}
      else window.__havoc.start(m==='wizard'?{bare:true}:{});
      if(m==='wizard'){if(!window.HavocFight) await load('havoc-fight.js');await window.HavocFight.start();}
    }
  }
  function stop(){window.HavocFight?.stop();window.__elements?.stop();window.__havoc?.stop();}
  const open=m=>{pending=pending.catch(()=>{}).then(()=>start(m));return pending;};
  const switchMode=e=>open(e.detail==='elements'?'elements':'physics').catch(notify);
  const key=e=>{if(!e.repeat&&e.shiftKey&&e.key.toLowerCase()==='h'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.isContentEditable&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){if(window.__elements?.active)return;e.preventDefault();if(window.__havoc?.active||window.HavocFight?.active)stop();else open(mode).catch(notify);}};
  addEventListener('havoc:mode',switchMode);addEventListener('keydown',key);
  window.Havoc={start:open,stop,world:()=>window.CadenceFX.world(),dispose(){disposed=true;stop();window.__fx?.stop();removeEventListener('havoc:mode',switchMode);removeEventListener('keydown',key);removeEventListener('havoc:fx',window.__havocFx);window.CadenceTilt.detach();}};
})();
