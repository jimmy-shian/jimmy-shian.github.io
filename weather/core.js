(function () {
  'use strict';
  if (window.WeatherFX) return;

  const loader = document.currentScript;
  const base = (loader ? loader.src : location.href).replace(/[^/]*(\?.*)?$/, '');
  const DEFAULT_SURFACES = '[data-wx-surface],.card,.pub-card,.proj-card,.metric-card,.breakthrough-panel,.panel,article,footer';

  function readConfig(script) {
    const cfg = { layers: 3, start: 30, speed: 1, level: 0.55, surfaces: DEFAULT_SURFACES, z: 9000 };
    const sources = [];
    if (script && script.src.includes('?')) sources.push(new URLSearchParams(script.src.split('?')[1]));
    if (script) sources.push(new URLSearchParams(Object.entries(script.dataset)));
    sources.push(new URLSearchParams(location.search));
    sources.forEach(q => Object.keys(cfg).forEach(k => {
      const v = q.get(k);
      if (v === null || v === '') return;
      if (k === 'surfaces') cfg[k] = v;
      else if (Number.isFinite(+v)) cfg[k] = +v;
    }));
    cfg.layers = Math.max(1, Math.min(12, Math.round(cfg.layers)));
    cfg.level = Math.max(0.1, Math.min(0.9, cfg.level));
    cfg.speed = Math.max(0.1, Math.min(60, cfg.speed));
    return cfg;
  }

  function parseColor(str) {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  }

  function lum(c) {
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  }

  function detectDark() {
    const dt = document.documentElement.dataset.theme || document.body.dataset.theme;
    if (dt === 'dark') return true;
    if (dt === 'light') return false;
    const bodyStyle = getComputedStyle(document.body);
    const bg = parseColor(bodyStyle.backgroundColor);
    if (bg && bg.a > 0.15) return lum(bg) < 0.45;
    const htmlBg = parseColor(getComputedStyle(document.documentElement).backgroundColor);
    if (htmlBg && htmlBg.a > 0.15) return lum(htmlBg) < 0.45;
    const fg = parseColor(bodyStyle.color);
    if (fg && fg.a > 0.2) return lum(fg) > 0.6;
    return false;
  }

  function makeGrain(g, dark) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    let seed = dark ? 1337 : 7331;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 420; i++) {
      const px = next() * 64;
      const py = next() * 64;
      const a = (0.03 + next() * 0.07) * (dark ? 1 : 0.85);
      x.fillStyle = dark
        ? `rgba(42,38,34,${a.toFixed(3)})`
        : `rgba(82,110,142,${a.toFixed(3)})`;
      x.fillRect(px, py, next() < 0.7 ? 1 : 1.5, 1);
    }
    return g.createPattern(c, 'repeat');
  }

  const u = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => a + Math.random() * (b - a),
    easeOutCubic: t => 1 - Math.pow(1 - t, 3),
    easeInOutQuad: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    easeOutBack: t => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
  };

  const factories = {};
  let active = null;

  function start(name, cfg) {
    stop();
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-wx-overlay', name);
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:' + cfg.z;
    document.body.appendChild(canvas);
    const g = canvas.getContext('2d');
    const listeners = [];
    const surfaceCache = { at: -1, list: [] };
    const themeCache = { at: -1, dark: false };
    const grainCache = { dark: null, light: null };

    const ctx = {
      cfg, u, W: 0, H: 0, t: 0, now: 0,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      on(target, type, fn, opt) {
        target.addEventListener(type, fn, opt);
        listeners.push(() => target.removeEventListener(type, fn, opt));
      },
      isDark() {
        if (ctx.now - themeCache.at > 0.4 || themeCache.at < 0) {
          themeCache.at = ctx.now;
          themeCache.dark = detectDark();
        }
        return themeCache.dark;
      },
      grain(dark) {
        const key = dark ? 'dark' : 'light';
        if (!grainCache[key]) grainCache[key] = makeGrain(g, dark);
        return grainCache[key];
      },
      surfaces() {
        if (ctx.now - surfaceCache.at > 0.8 || surfaceCache.at < 0) {
          surfaceCache.at = ctx.now;
          let list = [];
          try { list = [...document.querySelectorAll(cfg.surfaces)]; } catch (e) { console.warn('[WeatherFX] bad surfaces selector', e); }
          if (!list.length) {
            list = [...document.querySelectorAll('body div,body section,body header,body img,body table')].filter(el => {
              const r = el.getBoundingClientRect();
              if (r.width < 180 || r.height < 60 || r.width > innerWidth * 0.95) return false;
              const s = getComputedStyle(el);
              return el.tagName === 'IMG' || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0 || s.backgroundColor !== 'rgba(0, 0, 0, 0)';
            }).slice(0, 60);
          }
          surfaceCache.list = list.map(el => ({
            el,
            radius: Math.min(22, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
          }));
        }
        const out = [];
        for (const item of surfaceCache.list) {
          if (!item.el.isConnected) continue;
          const r = item.el.getBoundingClientRect();
          if (r.width > 100 && r.height > 20 && r.bottom > 0 && r.top < ctx.H) {
            out.push({ el: item.el, r, radius: item.radius });
          }
        }
        return out;
      },
      topInset() {
        const nav = document.querySelector('nav,header');
        if (!nav) return 0;
        const pos = getComputedStyle(nav).position;
        const r = nav.getBoundingClientRect();
        return (pos === 'fixed' || pos === 'sticky') && r.top <= 1 && r.height < 160 ? r.bottom : 0;
      },
      isControl(target) {
        return !!(target && target.closest && target.closest('a,button,input,textarea,select,label,[onclick],[role="button"]'));
      }
    };

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      ctx.W = document.documentElement.clientWidth;
      ctx.H = innerHeight;
      canvas.width = ctx.W * dpr;
      canvas.height = ctx.H * dpr;
      canvas.style.width = ctx.W + 'px';
      canvas.style.height = ctx.H + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.on(window, 'resize', resize);
    resize();

    const fx = factories[name](ctx);
    let last = performance.now();
    let raf = 0;
    function frame(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      ctx.now += dt;
      ctx.t += dt * cfg.speed;
      g.clearRect(0, 0, ctx.W, ctx.H);
      fx.update(dt, dt * cfg.speed);
      fx.draw(g);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    active = {
      name, ctx, fx,
      stop() {
        cancelAnimationFrame(raf);
        listeners.forEach(off => off());
        if (fx.destroy) fx.destroy();
        canvas.remove();
      }
    };
    return active;
  }

  function stop() {
    if (active) active.stop();
    active = null;
  }

  function load(name) {
    return new Promise((resolve, reject) => {
      if (factories[name]) return resolve();
      const s = document.createElement('script');
      s.src = base + name + '.js';
      s.dataset.wxModule = '1';
      s.onload = resolve;
      s.onerror = () => reject(new Error('[WeatherFX] cannot load ' + s.src));
      document.head.appendChild(s);
    });
  }

  window.WeatherFX = {
    base,
    register(name, factory) { factories[name] = factory; },
    use(name, options) {
      return load(name).then(() => start(name, Object.assign(readConfig(null), options || {})));
    },
    boot(name, script) {
      const cfg = readConfig(script);
      const wanted = new URLSearchParams(location.search).get('weather') || name;
      if (wanted === 'off') return;
      if (!['snow', 'rain', 'meteor'].includes(wanted)) return;
      const go = () => load(wanted).then(() => start(wanted, cfg)).catch(e => console.warn(e));
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
      else go();
    },
    stop,
    skip(seconds) { if (active) active.ctx.t += seconds; },
    trigger(action, payload) {
      if (active && active.fx && active.fx.trigger) return active.fx.trigger(action, payload);
      return false;
    },
    get current() { return active; }
  };
})();
