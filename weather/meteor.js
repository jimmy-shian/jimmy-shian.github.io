(function () {
  'use strict';
  const script = document.currentScript;
  const GUARD_SEL = '[contenteditable],canvas,[data-wx-ignore],.skills-container,.circle,.mem-card';

  function define() {
    window.WeatherFX.register('meteor', function (ctx) {
      const { cfg, u } = ctx;
      const streaks = [];
      const rocks = [];
      const debris = [];
      const sparks = [];
      const smoke = [];
      const rings = [];
      const lava = [];
      const bolts = [];
      const fissures = [];
      const ash = [];
      const embers = [];
      const plume = [];
      const targetPings = [];
      const echoRings = [];
      const tremors = [];

      const stars = Array.from({ length: 56 }, () => ({
        nx: Math.random(),
        ny: Math.random() * 0.68,
        r: u.rand(0.6, 1.8),
        phase: Math.random() * Math.PI * 2,
        sp: u.rand(1.2, 3.2),
        depth: u.rand(6, 22),
        cool: Math.random() < 0.45
      }));

      const vortexDust = Array.from({ length: 64 }, () => ({
        a: Math.random() * Math.PI * 2,
        r: u.rand(0.28, 1.38),
        sp: u.rand(0.55, 1.45),
        len: u.rand(0.16, 0.45),
        w: u.rand(0.7, 2.1),
        warm: Math.random() < 0.48
      }));

      let damage = [];
      let dinos = [];
      let nextStreak = 0.6;
      let nextHit = 3;
      let nextBolt = 3.2;
      let nextEcho = 0;
      let doom = 0;
      let shake = 0;
      let flash = 0;
      let sheetFlash = 0;
      let sinceHit = 0;
      let rewind = null;
      let charge = 0;
      let deflected = 0;

      const ptr = {
        x: 0.5,
        y: 0.5,
        cx: 0,
        cy: 0,
        vx: 0,
        vy: 0,
        speed: 0,
        lastT: 0,
        active: false,
        down: false,
        downX: 0,
        downY: 0,
        downT: 0,
        dragDist: 0,
        suppressUntil: 0
      };

      const dinoAt = () => cfg.start + 30;
      const doomAt = () => cfg.start + 50;

      function isGuarded(target) {
        const el = target && target.nodeType === 1 ? target : target && target.parentElement;
        return !el || ctx.isControl(el) || !!(el.closest && el.closest(GUARD_SEL));
      }

      function rockShape(r) {
        const pts = [];
        const n = 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const rad = r * u.rand(0.74, 1.16);
          pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
        }
        return pts;
      }

      function makeBolt(targetX) {
        const sx = typeof targetX === 'number'
          ? u.clamp(targetX + u.rand(-28, 28), ctx.W * 0.06, ctx.W * 0.94)
          : u.rand(ctx.W * 0.12, ctx.W * 0.88);
        const sy = u.rand(18, 70);
        const segs = [[sx, sy]];
        const branches = [];
        let x = sx;
        let y = sy;
        const steps = 8;
        const targetH = ctx.H * u.rand(0.45, 0.78);
        for (let i = 1; i <= steps; i++) {
          x += u.rand(-34, 34);
          y = u.lerp(sy, targetH, i / steps);
          segs.push([x, y]);
          if (i > 2 && i < steps - 1 && Math.random() < 0.45) {
            const bx = x + u.rand(-45, 45);
            const by = y + u.rand(24, 58);
            branches.push([[x, y], [bx, by], [bx + u.rand(-24, 24), by + u.rand(18, 42)]]);
          }
        }
        bolts.push({ segs, branches, life: 1 });
        flash = ctx.reduced ? 0 : 0.75;
        sheetFlash = ctx.reduced ? 0 : 0.85;
      }

      function explode(x, y, n, big) {
        rings.push({ x, y, r: 4, maxR: big ? 92 : 46, life: 1, color: '255,195,95' });
        for (let i = 0; i < n; i++) {
          sparks.push({
            x,
            y,
            vx: u.rand(-240, 240) * (big ? 1.3 : 1),
            vy: u.rand(-340, 20) * (big ? 1.2 : 1),
            r: u.rand(1.6, big ? 4.4 : 3.2),
            life: 1
          });
        }
        for (let i = 0; i < (big ? 14 : 7); i++) {
          smoke.push({
            x: x + u.rand(-12, 12),
            y: y + u.rand(-8, 6),
            vx: u.rand(-38, 38),
            vy: u.rand(-52, -16),
            r: u.rand(7, big ? 20 : 13),
            life: 1
          });
        }
        shake = ctx.reduced ? 0 : (big ? 1.35 : 0.85);
      }

      function launch(tx, ty, big, onHit, opt) {
        const o = opt || {};
        const dir = Math.random() < 0.5 ? -1 : 1;
        const sx = typeof o.sx === 'number' ? o.sx : tx + u.rand(200, 420) * dir;
        const sy = typeof o.sy === 'number' ? o.sy : -70;
        const r = o.r || (big ? 19 : 10);
        rocks.push({
          x: sx,
          y: sy,
          sx,
          sy,
          cx: (sx + tx) * 0.5,
          cy: (sy + ty) * 0.5,
          tx,
          ty,
          p: 0,
          dur: o.dur || (big ? 1.15 : 0.88),
          r,
          rot: 0,
          vrot: u.rand(-5, 5),
          big: !!big,
          deflected: false,
          shape: rockShape(r),
          onHit
        });
      }

      function applyElementTransform(el, baseT, baseR, dx, dy, ang) {
        if (!el || !el.isConnected) return;
        el.style.translate = (dx || dy) ? `${dx.toFixed(2)}px ${dy.toFixed(2)}px` : baseT;
        el.style.rotate = ang ? `${ang.toFixed(2)}deg` : baseR;
      }

      function syncElementVisual(el) {
        const d = damage.find(it => it.el === el);
        const tr = tremors.find(it => it.el === el);
        const k = rewind ? Math.max(0, 1 - Math.max(0, rewind.p - 0.14) / 0.76) : 1;
        const baseT = d ? d.translate : (tr ? tr.translate : '');
        const baseR = d ? d.rotate : (tr ? tr.rotate : '');
        const dx = (d ? d.dx * k : 0) + (tr ? tr.dx * tr.life : 0);
        const dy = (d ? d.dy * k : 0) + (tr ? tr.dy * tr.life : 0);
        const ang = (d ? d.ang * k : 0) + (tr ? tr.ang * tr.life : 0);
        applyElementTransform(el, baseT, baseR, dx, dy, ang);
      }

      function tremorNeighbors(sourceEl, x, y, strength) {
        if (ctx.reduced) return;
        for (const s of ctx.surfaces()) {
          if (s.el === sourceEl) continue;
          const cx = (s.r.left + s.r.right) * 0.5;
          const cy = (s.r.top + s.r.bottom) * 0.5;
          const dist = Math.hypot(cx - x, cy - y);
          if (dist > 340) continue;
          const f = (1 - dist / 340) * strength;
          let tr = tremors.find(it => it.el === s.el);
          if (!tr) {
            const d = damage.find(it => it.el === s.el);
            tr = {
              el: s.el,
              translate: d ? d.translate : s.el.style.translate,
              rotate: d ? d.rotate : s.el.style.rotate,
              dx: 0,
              dy: 0,
              ang: 0,
              life: 0
            };
            tremors.push(tr);
          }
          tr.dx = u.rand(-4.5, 4.5) * f;
          tr.dy = u.rand(2, 6.5) * f;
          tr.ang = u.rand(-1.8, 1.8) * f;
          tr.life = 1;
          syncElementVisual(s.el);
        }
      }

      function breakElement(el, x, y, power) {
        if (!el.isConnected) return;
        const p = power || 1;
        const trIdx = tremors.findIndex(it => it.el === el);
        const tr = trIdx >= 0 ? tremors[trIdx] : null;
        if (trIdx >= 0) tremors.splice(trIdx, 1);
        let d = damage.find(it => it.el === el);
        if (!d) {
          d = {
            el,
            translate: tr ? tr.translate : el.style.translate,
            rotate: tr ? tr.rotate : el.style.rotate,
            dx: 0,
            dy: 0,
            ang: 0,
            cracks: [],
            craters: [],
            heat: 1
          };
          damage.push(d);
        }
        d.heat = 1;
        const r = el.getBoundingClientRect();
        d.dx += u.rand(-5, 5) * p;
        d.dy = Math.min(26, d.dy + u.rand(5, 11) * p);
        d.ang = u.clamp(d.ang + u.rand(-2.8, 2.8) * p, -5.5, 5.5);
        d.craters.push([
          u.clamp(x - r.left, 10, r.width - 10),
          u.clamp(y - r.top, 4, r.height - 8),
          u.rand(12, 22) * Math.min(1.6, p)
        ]);
        if (d.craters.length > 6) d.craters.shift();
        const addCount = d.cracks.length < 10 ? 4 : 1;
        for (let c = 0; c < addCount; c++) {
          if (d.cracks.length >= 14) break;
          let px = u.clamp(x - r.left, 8, r.width - 8);
          let py = u.clamp(y - r.top, 2, r.height * 0.35);
          let a = u.rand(0.25, Math.PI - 0.25);
          const pts = [[px, py]];
          for (let i = 0; i < 4; i++) {
            a += u.rand(-0.55, 0.55);
            px += Math.cos(a) * u.rand(12, 26);
            py += Math.abs(Math.sin(a)) * u.rand(8, 20);
            pts.push([u.clamp(px, 2, r.width - 2), u.clamp(py, 2, r.height - 2)]);
          }
          d.cracks.push(pts);
        }
        const debCount = p > 1.1 ? 12 : 8;
        for (let i = 0; i < debCount; i++) {
          debris.push({
            x,
            y,
            ox: x,
            oy: y,
            vx: u.rand(-155, 155) * p,
            vy: u.rand(-250, -45) * p,
            size: u.rand(4, 10),
            a: 0,
            va: u.rand(-8, 8)
          });
        }
        sinceHit = 0;
        syncElementVisual(el);
        if (p > 1.1) tremorNeighbors(el, x, y, 1.15);
      }

      function restoreAll() {
        const seen = new Set();
        for (const d of damage) {
          seen.add(d.el);
          applyElementTransform(d.el, d.translate, d.rotate, 0, 0, 0);
        }
        for (const tr of tremors) {
          if (!seen.has(tr.el)) {
            applyElementTransform(tr.el, tr.translate, tr.rotate, 0, 0, 0);
          }
        }
        damage = [];
        tremors.length = 0;
        debris.length = 0;
      }

      function volcano() {
        const h = Math.min(285, ctx.H * 0.39);
        const w = h * 2.55;
        const x = ctx.W - w * 0.42;
        return { x, w, h, top: ctx.H - h * doom };
      }

      function spawnRandomMeteor(big, power) {
        const inset = ctx.topInset();
        const list = ctx.surfaces().filter(s => s.r.top > inset && s.r.top < ctx.H - 40);
        if (!list.length) return false;
        const s = list[Math.floor(Math.random() * list.length)];
        const x = u.rand(s.r.left + 24, s.r.right - 24);
        const y = s.r.top + 8;
        launch(x, y, !!big, () => {
          const r = s.el.getBoundingClientRect();
          explode(x, r.top + 8, big ? 36 : 24, !!big);
          breakElement(s.el, x, r.top + 8, power || 1);
        });
        return true;
      }

      function strikeAtPoint(tx, ty, big, power) {
        if (targetPings.length > 12) targetPings.shift();
        targetPings.push({ x: tx, y: ty, big: !!big, life: 1 });
        const hitDino = dinos.find(d => !d.dead && Math.abs(tx - d.x) < 66 * d.size && ty > ctx.H - 125 * d.size);
        if (hitDino) {
          hitDino.aim = true;
          launch(hitDino.x + 12, ctx.H - 36 * hitDino.size, true, () => {
            explode(hitDino.x, ctx.H - 30, 44, true);
            hitDino.dead = 0.01;
            sinceHit = 0;
          });
          return true;
        }
        const card = ctx.surfaces().find(s => tx >= s.r.left && tx <= s.r.right && ty >= s.r.top && ty <= s.r.bottom);
        if (card) {
          const y = card.r.top + 8;
          launch(tx, y, !!big, () => {
            const r = card.el.getBoundingClientRect();
            explode(tx, r.top + 8, big ? 36 : 24, !!big);
            breakElement(card.el, tx, r.top + 8, power || 1);
          });
        } else {
          launch(tx, ty, !!big, () => {
            explode(tx, ty, big ? 34 : 22, !!big);
            for (const d of dinos) {
              if (!d.dead && Math.hypot(d.x - tx, ctx.H - 34 - ty) < 220) {
                d.roar = 1;
                rings.push({ x: d.x, y: ctx.H - 50 * d.size, r: 8, maxR: 96 * d.size, life: 1, color: '255,168,88' });
              }
            }
          });
        }
        return true;
      }

      function fireBolide(tx, ty, chargePower) {
        const count = chargePower > 0.65 ? 4 : 3;
        strikeAtPoint(tx, ty, true, 1.35 + chargePower * 0.45);
        for (let i = 0; i < count; i++) {
          const ox = tx + u.rand(-85, 85);
          const oy = ty + u.rand(-35, 35);
          launch(ox, oy, false, () => {
            const card = ctx.surfaces().find(s => ox >= s.r.left && ox <= s.r.right && oy >= s.r.top && oy <= s.r.bottom);
            if (card) {
              const r = card.el.getBoundingClientRect();
              explode(ox, r.top + 8, 18, false);
              breakElement(card.el, ox, r.top + 8, 0.85);
            } else {
              explode(ox, oy, 16, false);
            }
          }, { dur: u.rand(0.72, 0.96) });
        }
      }

      function spawnVolley() {
        const inset = ctx.topInset();
        const list = ctx.surfaces().filter(s => s.r.top > inset && s.r.top < ctx.H - 40);
        for (let i = 0; i < 5; i++) {
          if (list.length) {
            const s = list[i % list.length];
            const x = u.rand(s.r.left + 20, s.r.right - 20);
            const y = s.r.top + 8;
            launch(x, y, i === 0, () => {
              const r = s.el.getBoundingClientRect();
              explode(x, r.top + 8, i === 0 ? 34 : 20, i === 0);
              breakElement(s.el, x, r.top + 8, i === 0 ? 1.25 : 0.9);
            }, { dur: u.rand(0.72, 1.12) });
          } else {
            const x = u.rand(ctx.W * 0.16, ctx.W * 0.84);
            const y = u.rand(ctx.H * 0.35, ctx.H * 0.85);
            launch(x, y, i === 0, () => explode(x, y, 24, i === 0), { dur: u.rand(0.72, 1.12) });
          }
        }
        return true;
      }

      function startRewind(force) {
        if (rewind || !(damage.length || dinos.length || doom > 0)) return;
        if (!force && sinceHit < 0.35 && doom < 0.15) return;
        rewind = {
          p: 0,
          doom,
          full: ctx.t >= dinoAt(),
          from: debris.map(p => [p.x, p.y]),
          steerX: 0,
          steerY: 0,
          tilt: -0.22
        };
        rocks.length = 0;
        bolts.length = 0;
        charge = 0;
        nextEcho = 0.05;
      }

      const s11Starfield = {
        update(dt) {
          if ((nextStreak -= dt) <= 0) {
            nextStreak = u.rand(0.55, 2.3);
            streaks.push({
              x: u.rand(ctx.W * 0.15, ctx.W * 1.15),
              y: u.rand(-20, ctx.H * 0.36),
              v: u.rand(480, 820),
              len: u.rand(75, 135),
              cool: Math.random() < 0.35,
              life: 1
            });
          }
          for (let i = streaks.length - 1; i >= 0; i--) {
            const s = streaks[i];
            s.x -= s.v * dt;
            s.y += s.v * 0.52 * dt;
            s.life -= dt * 1.05;
            if (s.life <= 0) streaks.splice(i, 1);
          }
        },
        draw(g) {
          const dark = ctx.isDark();
          const px = (ptr.x - 0.5);
          const py = (ptr.y - 0.5);
          const starAlpha = dark ? 0.55 : u.clamp(0.12 + doom * 0.4, 0.12, 0.52);
          for (const st of stars) {
            const tw = 0.45 + 0.55 * Math.sin(ctx.now * st.sp + st.phase);
            const sx = st.nx * ctx.W - px * st.depth;
            const sy = st.ny * ctx.H - py * st.depth * 0.6;
            g.fillStyle = st.cool
              ? `rgba(182,216,255,${(starAlpha * tw).toFixed(3)})`
              : `rgba(255,228,176,${(starAlpha * tw).toFixed(3)})`;
            g.beginPath();
            g.arc(sx, sy, st.r * (0.7 + tw * 0.3), 0, Math.PI * 2);
            g.fill();
          }
          g.lineCap = 'round';
          for (const s of streaks) {
            const ox = -px * 10;
            const oy = -py * 6;
            const sx = s.x + ox;
            const sy = s.y + oy;
            const tx = sx + s.len;
            const ty = sy - s.len * 0.52;
            const grad = g.createLinearGradient(sx, sy, tx, ty);
            if (s.cool) {
              grad.addColorStop(0, `rgba(210,238,255,${s.life.toFixed(2)})`);
              grad.addColorStop(0.35, `rgba(128,195,255,${(s.life * 0.65).toFixed(2)})`);
              grad.addColorStop(1, 'rgba(128,195,255,0)');
            } else {
              grad.addColorStop(0, `rgba(255,235,175,${s.life.toFixed(2)})`);
              grad.addColorStop(0.35, `rgba(255,190,110,${(s.life * 0.65).toFixed(2)})`);
              grad.addColorStop(1, 'rgba(255,190,110,0)');
            }
            g.strokeStyle = grad;
            g.lineWidth = 2.1;
            g.beginPath();
            g.moveTo(sx, sy);
            g.lineTo(tx, ty);
            g.stroke();
            g.fillStyle = `rgba(255,250,232,${s.life.toFixed(2)})`;
            g.beginPath();
            g.arc(sx, sy, 1.8, 0, Math.PI * 2);
            g.fill();
          }
        }
      };

      const s12Targeting = {
        update(dt) {
          if (ptr.down && !rewind && ptr.dragDist <= 14) {
            const held = ctx.now - ptr.downT;
            if (held > 0.22) {
              charge = u.clamp((held - 0.22) / 0.8, 0.02, 1);
            }
          } else if (!ptr.down) {
            charge = Math.max(0, charge - dt * 5);
          }
          for (let i = targetPings.length - 1; i >= 0; i--) {
            targetPings[i].life -= dt * 2.4;
            if (targetPings[i].life <= 0) targetPings.splice(i, 1);
          }
        },
        draw(g) {
          for (const tp of targetPings) {
            const p = 1 - tp.life;
            const r = (tp.big ? 36 : 22) * (1 - p * 0.45);
            g.save();
            g.strokeStyle = `rgba(255,176,84,${(tp.life * 0.85).toFixed(2)})`;
            g.lineWidth = tp.big ? 2.2 : 1.6;
            g.beginPath();
            g.arc(tp.x, tp.y, r, 0, Math.PI * 2);
            g.moveTo(tp.x - r - 6, tp.y);
            g.lineTo(tp.x - r * 0.55, tp.y);
            g.moveTo(tp.x + r * 0.55, tp.y);
            g.lineTo(tp.x + r + 6, tp.y);
            g.moveTo(tp.x, tp.y - r - 6);
            g.lineTo(tp.x, tp.y - r * 0.55);
            g.moveTo(tp.x, tp.y + r * 0.55);
            g.lineTo(tp.x, tp.y + r + 6);
            g.stroke();
            g.restore();
          }
          if (charge <= 0.02 || rewind) return;
          const x = ptr.downX;
          const y = ptr.downY;
          const r = 18 + charge * 26;
          g.save();
          const cg = g.createRadialGradient(x, y, 2, x, y, r * 1.4);
          cg.addColorStop(0, `rgba(255,220,120,${(charge * 0.35).toFixed(2)})`);
          cg.addColorStop(1, 'rgba(255,110,30,0)');
          g.fillStyle = cg;
          g.beginPath();
          g.arc(x, y, r * 1.4, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = `rgba(255,178,86,${(0.45 + charge * 0.5).toFixed(2)})`;
          g.lineWidth = 2.4;
          g.beginPath();
          g.arc(x, y, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * charge);
          g.stroke();
          g.strokeStyle = `rgba(255,232,168,${(0.35 + charge * 0.55).toFixed(2)})`;
          g.lineWidth = 1.3;
          g.beginPath();
          g.arc(x, y, r * 0.55, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
      };

      const s13Deflection = {
        update(dt) {
          ptr.speed = Math.max(0, ptr.speed - dt * 1600);
        },
        draw() {}
      };

      const s14Damage = {
        update(dt, gameDt) {
          for (const d of damage) d.heat = Math.max(0, d.heat - dt * 0.35);
          for (let i = tremors.length - 1; i >= 0; i--) {
            const tr = tremors[i];
            tr.life -= dt * 4.5;
            if (tr.life <= 0) {
              tr.life = 0;
              syncElementVisual(tr.el);
              tremors.splice(i, 1);
            } else {
              syncElementVisual(tr.el);
            }
          }
          if (!rewind && ctx.t > cfg.start && (nextHit -= gameDt) <= 0) {
            nextHit = ctx.t > doomAt() ? u.rand(2.6, 4.5) : u.rand(7.5, 13.5);
            spawnRandomMeteor(false, 1);
          }
          if (!rewind) {
            for (const p of debris) {
              if (p.y >= ctx.H - p.size) continue;
              p.vy += 680 * dt;
              p.x += p.vx * dt;
              p.y = Math.min(ctx.H - p.size, p.y + p.vy * dt);
              p.a += p.va * dt;
            }
            if (debris.length > 200) debris.splice(0, debris.length - 200);
          }
        },
        draw(g) {
          const k = rewind ? Math.max(0, 1 - Math.max(0, rewind.p - 0.14) / 0.76) : 1;
          const dark = ctx.isDark();
          for (const d of damage) {
            if (!d.el.isConnected) continue;
            const r = d.el.getBoundingClientRect();
            for (const cr of d.craters) {
              const gx = r.left + cr[0];
              const gy = r.top + cr[1];
              const gr = cr[2] * k;
              if (gr < 1) continue;
              const cg = g.createRadialGradient(gx, gy, 1, gx, gy, gr);
              cg.addColorStop(0, `rgba(255,112,38,${(0.32 * k * (0.35 + d.heat * 0.65)).toFixed(3)})`);
              cg.addColorStop(0.5, `rgba(38,22,18,${(0.34 * k).toFixed(3)})`);
              cg.addColorStop(1, 'rgba(20,14,14,0)');
              g.fillStyle = cg;
              g.beginPath();
              g.arc(gx, gy, gr, 0, Math.PI * 2);
              g.fill();
            }
            if (d.heat > 0.02) {
              g.save();
              g.strokeStyle = `rgba(255,148,54,${(d.heat * 0.65 * k).toFixed(2)})`;
              g.lineWidth = 2.6;
              g.beginPath();
              for (const c of d.cracks) {
                const n = Math.ceil(c.length * k);
                for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](r.left + c[i][0], r.top + c[i][1]);
              }
              g.stroke();
              g.restore();
            }
            if (dark) {
              g.strokeStyle = 'rgba(185,204,242,0.34)';
              g.lineWidth = 1.9;
              g.beginPath();
              for (const c of d.cracks) {
                const n = Math.ceil(c.length * k);
                for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](r.left + c[i][0] + 0.7, r.top + c[i][1] + 0.7);
              }
              g.stroke();
            }
            g.strokeStyle = dark ? 'rgba(10,12,22,0.92)' : 'rgba(28,24,26,0.82)';
            g.lineWidth = 1.35;
            g.beginPath();
            for (const c of d.cracks) {
              const n = Math.ceil(c.length * k);
              for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](r.left + c[i][0], r.top + c[i][1]);
            }
            g.stroke();
          }
          g.fillStyle = '#756862';
          for (const p of debris) {
            g.save();
            g.translate(p.x, p.y);
            g.rotate(p.a);
            g.fillRect(-p.size * 0.5, -p.size * 0.4, p.size, p.size * 0.72);
            g.restore();
          }
        }
      };

      function drawBipedLeg(g, hipX, hipY, phase, fill) {
        const sw = Math.sin(phase) * 0.28;
        const kneeX = hipX + Math.sin(sw + 0.35) * 14;
        const kneeY = hipY + Math.cos(sw + 0.35) * 14;
        const ankleX = kneeX - Math.sin(sw + 0.55) * 12;
        const ankleY = kneeY + 13;
        const footX = ankleX + 6;
        const footY = 0;
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(hipX - 7, hipY - 2);
        g.quadraticCurveTo(hipX + 7, hipY + 2, kneeX + 4, kneeY);
        g.lineTo(ankleX + 3, ankleY);
        g.lineTo(footX + 7, footY);
        g.lineTo(footX - 6, footY);
        g.lineTo(ankleX - 3, ankleY);
        g.lineTo(kneeX - 5, kneeY + 2);
        g.closePath();
        g.fill();
      }

      function drawQuadLeg(g, hipX, hipY, len, phase, w, fill) {
        const sw = Math.sin(phase) * 5.5;
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(hipX - w * 0.65, hipY);
        g.lineTo(hipX + w * 0.65, hipY);
        g.lineTo(hipX + sw + w * 0.48, hipY + len * 0.55);
        g.lineTo(hipX + sw + w * 0.58, 0);
        g.lineTo(hipX + sw - w * 0.52, 0);
        g.lineTo(hipX + sw - w * 0.42, hipY + len * 0.55);
        g.closePath();
        g.fill();
      }

      function drawBoneSegment(g, x1, y1, x2, y2, w, col) {
        g.strokeStyle = col;
        g.fillStyle = col;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
        g.beginPath();
        g.arc(x1, y1, w * 0.68, 0, Math.PI * 2);
        g.arc(x2, y2, w * 0.68, 0, Math.PI * 2);
        g.fill();
      }

      function drawSpineAndRibs(g, pts, ribStart, ribEnd, ribDepth, col) {
        g.strokeStyle = col;
        g.fillStyle = col;
        g.lineCap = 'round';
        g.lineWidth = 2.6;
        g.beginPath();
        pts.forEach((pt, i) => g[i ? 'lineTo' : 'moveTo'](pt[0], pt[1]));
        g.stroke();

        for (let i = 1; i < pts.length - 1; i++) {
          const [px, py] = pts[i];
          const r = u.lerp(1.4, 3.1, Math.sin((i / pts.length) * Math.PI));
          g.beginPath();
          g.arc(px, py, r, 0, Math.PI * 2);
          g.fill();
          if (i >= ribStart && i <= ribEnd) {
            const frac = (i - ribStart) / Math.max(1, ribEnd - ribStart);
            const len = ribDepth * (0.62 + 0.38 * Math.sin(frac * Math.PI));
            g.lineWidth = 1.85;
            g.beginPath();
            g.moveTo(px, py + 1);
            g.quadraticCurveTo(px - 4, py + len * 0.58, px + 2, py + len);
            g.stroke();
          }
        }
      }

      function drawDinoSkeleton(g, d, alpha) {
        if (alpha <= 0.02) return;
        const bone = '#E6DEC9';
        const boneDim = '#ACA18D';
        const cavity = '#1A1519';

        g.save();
        g.globalAlpha = alpha;
        g.translate(0, 14);
        g.rotate(d.kind === 'trex' ? 0.14 : d.kind === 'brachio' ? 0.12 : 0.08);

        g.fillStyle = 'rgba(0,0,0,0.38)';
        g.beginPath();
        g.ellipse(0, -11, 56, 6, 0, 0, Math.PI * 2);
        g.fill();

        if (d.kind === 'trex') {
          drawBoneSegment(g, -6, -34, 4, -22, 2.8, boneDim);
          drawBoneSegment(g, 4, -22, -4, -12, 2.3, boneDim);
          drawBoneSegment(g, -4, -12, 7, -12, 1.9, boneDim);

          const spine = [
            [-84, -24], [-68, -28], [-52, -32], [-36, -36], [-20, -39],
            [-6, -40], [8, -40], [20, -41], [32, -45], [44, -49]
          ];
          drawSpineAndRibs(g, spine, 4, 8, 19, bone);

          g.fillStyle = bone;
          g.beginPath();
          g.ellipse(-4, -36, 9, 4.5, -0.25, 0, Math.PI * 2);
          g.fill();

          drawBoneSegment(g, 2, -34, 12, -22, 3.2, bone);
          drawBoneSegment(g, 12, -22, 3, -12, 2.6, bone);
          drawBoneSegment(g, 3, -12, 16, -12, 2.1, bone);
          drawBoneSegment(g, 28, -32, 35, -26, 1.7, bone);

          g.fillStyle = bone;
          g.beginPath();
          g.moveTo(40, -56);
          g.quadraticCurveTo(56, -61, 70, -54);
          g.lineTo(72, -46);
          g.lineTo(52, -44);
          g.lineTo(40, -45);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(43, -43);
          g.lineTo(66, -38);
          g.lineTo(64, -34);
          g.lineTo(41, -39);
          g.closePath();
          g.fill();

          g.fillStyle = cavity;
          g.beginPath();
          g.ellipse(49, -51, 3.8, 3.2, 0, 0, Math.PI * 2);
          g.ellipse(58, -50, 3.2, 2.4, -0.2, 0, Math.PI * 2);
          g.fill();

          g.strokeStyle = bone;
          g.lineWidth = 1.1;
          for (let t = 0; t < 5; t++) {
            const tx = 53 + t * 3.5;
            g.beginPath();
            g.moveTo(tx, -45);
            g.lineTo(tx + 0.6, -42);
            g.stroke();
          }
        } else if (d.kind === 'brachio') {
          drawBoneSegment(g, -20, -32, -24, -12, 2.8, boneDim);
          drawBoneSegment(g, 14, -36, 12, -12, 3.1, boneDim);

          const spine = [
            [-82, -18], [-64, -24], [-46, -30], [-28, -35], [-10, -38],
            [6, -40], [20, -40], [32, -49], [42, -62], [52, -74], [62, -81]
          ];
          drawSpineAndRibs(g, spine, 3, 6, 22, bone);

          drawBoneSegment(g, -12, -32, -14, -12, 3.2, bone);
          drawBoneSegment(g, 20, -36, 22, -12, 3.5, bone);

          g.fillStyle = bone;
          g.beginPath();
          g.moveTo(58, -86);
          g.quadraticCurveTo(66, -92, 74, -84);
          g.lineTo(72, -77);
          g.lineTo(59, -78);
          g.closePath();
          g.fill();
          g.fillStyle = cavity;
          g.beginPath();
          g.arc(65, -83, 2.4, 0, Math.PI * 2);
          g.fill();
        } else {
          drawBoneSegment(g, -20, -28, -22, -12, 2.8, boneDim);
          drawBoneSegment(g, 14, -29, 12, -12, 3.0, boneDim);

          const spine = [
            [-64, -18], [-48, -24], [-32, -31], [-14, -35], [4, -36], [20, -35], [34, -34]
          ];
          drawSpineAndRibs(g, spine, 2, 5, 19, bone);

          drawBoneSegment(g, -12, -28, -12, -12, 3.2, bone);
          drawBoneSegment(g, 20, -29, 22, -12, 3.4, bone);

          g.fillStyle = bone;
          g.beginPath();
          g.moveTo(32, -36);
          g.quadraticCurveTo(36, -54, 48, -48);
          g.lineTo(52, -38);
          g.lineTo(68, -28);
          g.lineTo(54, -21);
          g.lineTo(35, -24);
          g.closePath();
          g.fill();

          g.fillStyle = cavity;
          g.beginPath();
          g.ellipse(41, -43, 3.4, 4.2, 0.25, 0, Math.PI * 2);
          g.arc(51, -33, 2.6, 0, Math.PI * 2);
          g.fill();

          g.fillStyle = '#F4EFE0';
          g.beginPath();
          g.moveTo(47, -43);
          g.lineTo(72, -52);
          g.lineTo(50, -38);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(60, -32);
          g.lineTo(70, -38);
          g.lineTo(64, -27);
          g.closePath();
          g.fill();
        }

        g.restore();
      }

      function drawDino(g, d) {
        g.save();
        g.translate(d.x, ctx.H - 4);
        g.scale(d.size, d.size);

        const deadT = d.dead ? u.easeOutCubic(d.dead) : 0;
        const boneAlpha = d.dead ? u.clamp((d.dead - 0.18) / 0.45, 0, 1) : 0;
        const fleshAlpha = 1 - boneAlpha;

        if (boneAlpha > 0.02) {
          drawDinoSkeleton(g, d, boneAlpha);
        }

        if (fleshAlpha <= 0.02) {
          g.restore();
          return;
        }

        g.globalAlpha = fleshAlpha;
        if (deadT > 0) {
          const tiltAng = d.kind === 'trex' ? 0.22 : d.kind === 'brachio' ? 0.18 : 0.14;
          g.translate(0, 6 * deadT);
          g.scale(1 + 0.04 * deadT, 1 - 0.18 * deadT);
          g.rotate(deadT * tiltAng);
        }

        const bob = deadT > 0 ? 0 : Math.abs(Math.sin(d.walk)) * -1.8;
        g.translate(0, bob);

        const fireRim = u.clamp(doom * 0.9 + (d.aim ? 0.5 : 0.18), 0.18, 1);
        const rimColor = d.dead
          ? `rgba(225,122,68,${(0.55 * fireRim).toFixed(2)})`
          : `rgba(255,158,84,${(0.72 * fireRim).toFixed(2)})`;

        const farFill = d.dead ? '#17191E' : d.kind === 'trex' ? '#1C221E' : d.kind === 'brachio' ? '#1A2426' : '#23221C';
        const bodyGrad = g.createLinearGradient(0, -95, 0, 0);
        if (d.dead) {
          bodyGrad.addColorStop(0, '#32353D');
          bodyGrad.addColorStop(0.55, '#22252B');
          bodyGrad.addColorStop(1, '#14161B');
        } else if (d.kind === 'trex') {
          bodyGrad.addColorStop(0, '#465442');
          bodyGrad.addColorStop(0.55, '#2E3A2D');
          bodyGrad.addColorStop(1, '#1C231D');
        } else if (d.kind === 'brachio') {
          bodyGrad.addColorStop(0, '#415955');
          bodyGrad.addColorStop(0.55, '#2B3F3E');
          bodyGrad.addColorStop(1, '#1A2628');
        } else {
          bodyGrad.addColorStop(0, '#5A583F');
          bodyGrad.addColorStop(0.55, '#3D3D2D');
          bodyGrad.addColorStop(1, '#22221B');
        }

        g.fillStyle = 'rgba(0,0,0,0.34)';
        g.beginPath();
        g.ellipse(4, 1, 46, 5.5, 0, 0, Math.PI * 2);
        g.fill();

        let eyeX = 52;
        let eyeY = -66;
        const roarLift = d.roar > 0 && !d.dead ? -5 * d.roar : 0;

        if (d.kind === 'trex') {
          const headLift = (d.aim && !d.dead ? -7 : 0) + roarLift;
          drawBipedLeg(g, -4, -34, d.walk + Math.PI, farFill);

          g.fillStyle = bodyGrad;
          g.beginPath();
          g.moveTo(-88, -44);
          g.bezierCurveTo(-58, -48, -32, -55, -8, -56);
          g.bezierCurveTo(10, -57, 22, -54, 34, -64 + headLift);
          g.bezierCurveTo(40, -72 + headLift, 52, -74 + headLift, 66, -69 + headLift);
          g.lineTo(72, -62 + headLift);
          g.lineTo(54, -58 + headLift);
          g.lineTo(66, -54 + headLift);
          g.lineTo(44, -51 + headLift);
          g.bezierCurveTo(36, -42, 26, -34, 12, -30);
          g.bezierCurveTo(-6, -26, -26, -30, -48, -36);
          g.quadraticCurveTo(-68, -40, -88, -44);
          g.closePath();
          g.fill();

          g.strokeStyle = rimColor;
          g.lineWidth = 1.35;
          g.beginPath();
          g.moveTo(-86, -44);
          g.bezierCurveTo(-56, -48, -30, -55, -8, -56);
          g.bezierCurveTo(10, -57, 22, -54, 34, -64 + headLift);
          g.bezierCurveTo(42, -72 + headLift, 54, -73 + headLift, 68, -68 + headLift);
          g.stroke();

          g.strokeStyle = farFill;
          g.lineWidth = 2.6;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(26, -42);
          g.lineTo(35, -36);
          g.lineTo(38, -32);
          g.stroke();

          drawBipedLeg(g, 2, -34, d.walk, bodyGrad);
          eyeX = 50;
          eyeY = -66 + headLift;
        } else if (d.kind === 'brachio') {
          const neckLift = (d.aim && !d.dead ? -6 : 0) + roarLift;
          drawQuadLeg(g, -18, -32, 32, d.walk + Math.PI, 9, farFill);
          drawQuadLeg(g, 16, -42, 42, d.walk, 10, farFill);

          g.fillStyle = bodyGrad;
          g.beginPath();
          g.moveTo(-84, -22);
          g.bezierCurveTo(-56, -32, -32, -40, -10, -44);
          g.bezierCurveTo(4, -48, 16, -52, 25, -52);
          g.bezierCurveTo(33, -72, 42, -96 + neckLift, 52, -110 + neckLift);
          g.bezierCurveTo(56, -117 + neckLift, 64, -115 + neckLift, 70, -109 + neckLift);
          g.lineTo(66, -103 + neckLift);
          g.lineTo(56, -102 + neckLift);
          g.bezierCurveTo(48, -86 + neckLift, 40, -60, 32, -38);
          g.bezierCurveTo(22, -26, 2, -24, -18, -26);
          g.bezierCurveTo(-40, -28, -60, -25, -84, -22);
          g.closePath();
          g.fill();

          g.strokeStyle = rimColor;
          g.lineWidth = 1.3;
          g.beginPath();
          g.moveTo(-82, -23);
          g.bezierCurveTo(-54, -33, -30, -40, -8, -44);
          g.bezierCurveTo(8, -48, 18, -52, 26, -52);
          g.bezierCurveTo(34, -72, 43, -96 + neckLift, 53, -110 + neckLift);
          g.bezierCurveTo(57, -116 + neckLift, 64, -114 + neckLift, 69, -109 + neckLift);
          g.stroke();

          drawQuadLeg(g, -10, -32, 32, d.walk, 9.5, bodyGrad);
          drawQuadLeg(g, 22, -42, 42, d.walk + Math.PI, 10.5, bodyGrad);
          eyeX = 59;
          eyeY = -109 + neckLift;
        } else {
          drawQuadLeg(g, -20, -26, 26, d.walk + Math.PI, 9.5, farFill);
          drawQuadLeg(g, 14, -28, 28, d.walk, 10, farFill);

          g.fillStyle = bodyGrad;
          g.beginPath();
          g.moveTo(-66, -20);
          g.bezierCurveTo(-42, -36, -18, -46, 6, -46);
          g.bezierCurveTo(20, -46, 28, -46, 36, -58);
          g.bezierCurveTo(44, -64, 51, -55, 50, -42);
          g.bezierCurveTo(58, -39, 66, -34, 68, -26);
          g.lineTo(56, -21);
          g.bezierCurveTo(44, -20, 26, -18, 6, -18);
          g.bezierCurveTo(-18, -18, -42, -18, -66, -20);
          g.closePath();
          g.fill();

          g.fillStyle = d.dead ? '#6E6B64' : '#C9C0AA';
          g.beginPath();
          g.moveTo(47, -46);
          g.quadraticCurveTo(60, -52, 72, -55);
          g.quadraticCurveTo(59, -46, 51, -41);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(61, -34);
          g.lineTo(71, -40);
          g.lineTo(65, -29);
          g.closePath();
          g.fill();

          g.strokeStyle = rimColor;
          g.lineWidth = 1.3;
          g.beginPath();
          g.moveTo(-64, -21);
          g.bezierCurveTo(-40, -36, -16, -46, 6, -46);
          g.bezierCurveTo(20, -46, 28, -46, 36, -58);
          g.bezierCurveTo(43, -63, 49, -56, 50, -45);
          g.stroke();

          drawQuadLeg(g, -12, -26, 26, d.walk, 10, bodyGrad);
          drawQuadLeg(g, 20, -28, 28, d.walk + Math.PI, 10.5, bodyGrad);
          eyeX = 51;
          eyeY = -36;
        }

        if (!d.dead) {
          g.fillStyle = d.aim || d.roar > 0.2 ? '#FFCE70' : '#D9A75A';
          g.beginPath();
          g.ellipse(eyeX, eyeY, 1.8, 1.25, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }

      const s15Dinos = {
        update(dt, gameDt) {
          if (ctx.t > dinoAt() && !dinos.length) {
            const species = ['trex', 'brachio', 'tricera'];
            dinos = species.map((kind, i) => ({
              kind,
              x: -60 - i * 125,
              dir: 1,
              speed: u.rand(46, 62),
              size: i === 1 ? 1.1 : i === 0 ? 1.12 : 0.98,
              dead: 0,
              aim: false,
              roar: 0,
              roarCd: 0,
              wait: 14 + i * 5.5,
              age: 0,
              walk: Math.random() * 6.28
            }));
          }
          const dinoDt = dt * Math.min(4, Math.max(1, cfg.speed * 0.45));
          for (let idx = 0; idx < dinos.length; idx++) {
            const d = dinos[idx];
            d.age += gameDt;
            d.roar = Math.max(0, d.roar - dt * 1.6);
            d.roarCd = Math.max(0, d.roarCd - dt);
            if (d.dead) {
              d.dead = Math.min(1, d.dead + dt * 2.2);
              continue;
            }
            const stopX = ctx.W * (0.16 + 0.175 * idx);
            const walkSp = d.aim ? d.speed * 0.3 : d.speed;
            const prevStep = Math.sin(d.walk);
            if (d.x < stopX) {
              d.x = Math.min(stopX, d.x + walkSp * dinoDt);
              d.walk += dt * (d.aim ? 9.5 : 6.2);
              const nextStep = Math.sin(d.walk);
              if (prevStep <= 0 && nextStep > 0 && smoke.length < 90 && d.x > -20) {
                smoke.push({
                  x: d.x + u.rand(-10, 14),
                  y: ctx.H - 4,
                  vx: u.rand(-22, 18),
                  vy: u.rand(-28, -10),
                  r: u.rand(5, 11),
                  life: 0.55
                });
              }
            } else {
              d.walk += dt * 1.4;
            }
            if (ptr.active && d.roarCd <= 0 && Math.hypot(ptr.cx - d.x, ptr.cy - (ctx.H - 50 * d.size)) < 96) {
              d.roar = 1;
              d.roarCd = 2.4;
              rings.push({ x: d.x + 28 * d.size, y: ctx.H - 64 * d.size, r: 6, maxR: 88 * d.size, life: 1, color: '255,174,92' });
            }
            if (!d.aim && d.age > d.wait && d.x >= stopX * 0.85) {
              d.aim = true;
              launch(d.x + 12, ctx.H - 36 * d.size, true, () => {
                explode(d.x, ctx.H - 30, 44, true);
                d.dead = 0.01;
                sinceHit = 0;
              });
            }
          }
        },
        draw(g) {
          for (const d of dinos) drawDino(g, d);
        }
      };

      const s16Storm = {
        update(dt) {
          sheetFlash = Math.max(0, sheetFlash - dt * 2.8);
          for (let i = bolts.length - 1; i >= 0; i--) {
            bolts[i].life -= dt * 4.5;
            if (bolts[i].life <= 0) bolts.splice(i, 1);
          }
          if (!rewind && ctx.t > doomAt()) {
            if ((nextBolt -= dt) <= 0) {
              makeBolt();
              nextBolt = u.rand(2.8, 6.2);
            }
          }
        },
        drawSky(g) {
          if (doom <= 0) return;
          const wash = g.createLinearGradient(0, 0, 0, ctx.H);
          wash.addColorStop(0, `rgba(18,12,26,${(0.46 * doom).toFixed(3)})`);
          wash.addColorStop(0.65, `rgba(42,14,18,${(0.34 * doom).toFixed(3)})`);
          wash.addColorStop(1, `rgba(190,52,18,${(0.32 * doom).toFixed(3)})`);
          g.fillStyle = wash;
          g.fillRect(0, 0, ctx.W, ctx.H);

          for (let i = 0; i < 10; i++) {
            const x = ((i * 210 + ctx.now * (8 + (i % 3) * 4)) % (ctx.W + 380)) - 190;
            const y = -28 + (i % 3) * 20 - (1 - doom) * 140;
            const rad = 74 + (i % 3) * 18;
            const pocketGlow = sheetFlash > 0.05 && (i % 3 === 1) ? sheetFlash * 0.45 : 0;
            const cg = g.createRadialGradient(x, y - 10, 12, x, y + 26, rad * 1.45);
            cg.addColorStop(0, pocketGlow > 0
              ? `rgba(${Math.round(26 + 150 * pocketGlow)},${Math.round(24 + 165 * pocketGlow)},${Math.round(36 + 195 * pocketGlow)},${(0.88 * doom).toFixed(3)})`
              : `rgba(26,24,36,${(0.88 * doom).toFixed(3)})`);
            cg.addColorStop(0.68, `rgba(42,32,42,${(0.66 * doom).toFixed(3)})`);
            cg.addColorStop(1, `rgba(145,62,32,${(0.14 * doom).toFixed(3)})`);
            g.fillStyle = cg;
            g.beginPath();
            g.ellipse(x, y + 8, rad * 1.35, rad * 0.72, 0, 0, Math.PI * 2);
            g.ellipse(x + rad * 0.75, y + 18, rad * 0.95, rad * 0.56, 0, 0, Math.PI * 2);
            g.fill();
          }
        },
        drawBolts(g) {
          for (const b of bolts) {
            g.save();
            g.lineCap = 'round';
            g.lineJoin = 'round';
            g.shadowColor = 'rgba(180,220,255,0.95)';
            g.shadowBlur = 14;
            g.strokeStyle = `rgba(235,246,255,${b.life.toFixed(2)})`;
            g.lineWidth = 2.6;
            g.beginPath();
            b.segs.forEach((pt, i) => g[i ? 'lineTo' : 'moveTo'](pt[0], pt[1]));
            g.stroke();
            g.lineWidth = 1.3;
            for (const br of b.branches) {
              g.beginPath();
              br.forEach((pt, i) => g[i ? 'lineTo' : 'moveTo'](pt[0], pt[1]));
              g.stroke();
            }
            g.restore();
          }
        }
      };

      const s17Volcano = {
        update(dt, gameDt) {
          if (!rewind && ctx.t > doomAt()) {
            doom = Math.min(1, doom + gameDt / 12);
            const targetFissures = doom > 0.2 ? Math.min(7, Math.floor((doom - 0.1) * 8)) : 0;
            while (fissures.length < targetFissures) {
              const fx = u.rand(ctx.W * 0.06, ctx.W * 0.86);
              const pts = [[fx, ctx.H]];
              let px = fx;
              let py = ctx.H;
              const segs = 3 + Math.floor(Math.random() * 2);
              for (let s = 0; s < segs; s++) {
                px += u.rand(-24, 24);
                py -= u.rand(6, 12);
                pts.push([px, py]);
              }
              fissures.push({ pts, w: u.rand(1.8, 3.6), phase: Math.random() * 6.28 });
            }
            if (doom > 0.45) {
              const v = volcano();
              if (lava.length < 180 && Math.random() < dt * 36) {
                for (let i = 0; i < 2; i++) {
                  const spread = u.rand(-1, 1);
                  lava.push({
                    x: v.x + u.rand(-22, 22),
                    y: v.top + 4,
                    vx: spread * u.rand(55, 220),
                    vy: u.rand(-540, -240),
                    r: u.rand(2.4, 5.2),
                    bounced: false
                  });
                }
              }
              if (Math.random() < dt * 22 && plume.length < 88) {
                plume.push({
                  x: v.x + u.rand(-28, 28),
                  y: v.top + 4,
                  vx: u.rand(-42, 34),
                  vy: u.rand(-135, -62),
                  r: u.rand(22, 38),
                  maxR: u.rand(78, 138),
                  heat: u.rand(0.85, 1),
                  life: 1
                });
              }
            }
          }
          for (let i = plume.length - 1; i >= 0; i--) {
            const pl = plume[i];
            if (!rewind) {
              pl.x += pl.vx * dt;
              pl.y += pl.vy * dt;
              pl.vx += u.rand(-14, 14) * dt;
              pl.vy *= Math.max(0.2, 1 - dt * 0.45);
              pl.r = u.lerp(pl.r, pl.maxR, Math.min(1, dt * 1.1));
              pl.heat = Math.max(0, pl.heat - dt * 0.55);
              pl.life -= dt * 0.34;
            }
            if (pl.life <= 0) plume.splice(i, 1);
          }
          if (!rewind) {
            for (let i = lava.length - 1; i >= 0; i--) {
              const p = lava[i];
              p.vy += 520 * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              if (p.y >= ctx.H - 4 && p.vy > 0 && !p.bounced) {
                p.y = ctx.H - 4;
                p.vy *= -0.32;
                p.vx *= 0.55;
                p.bounced = true;
                if (sparks.length < 160) {
                  sparks.push({ x: p.x, y: ctx.H - 3, vx: u.rand(-65, 65), vy: u.rand(-95, -30), r: u.rand(1.2, 2.4), life: 0.55 });
                }
              } else if (p.y > ctx.H + 14) {
                lava.splice(i, 1);
              }
            }
          }
        },
        drawVolcano(g) {
          if (doom <= 0) return;
          const v = volcano();
          const pulse = 0.85 + 0.15 * Math.sin(ctx.now * 6.5);

          const skyGlow = g.createRadialGradient(v.x, v.top - 18, 10, v.x, v.top - 10, v.h * 1.25);
          skyGlow.addColorStop(0, `rgba(255,168,58,${(0.58 * doom * pulse).toFixed(3)})`);
          skyGlow.addColorStop(0.4, `rgba(220,66,22,${(0.32 * doom).toFixed(3)})`);
          skyGlow.addColorStop(1, 'rgba(120,24,18,0)');
          g.fillStyle = skyGlow;
          g.beginPath();
          g.arc(v.x, v.top - 10, v.h * 1.25, 0, Math.PI * 2);
          g.fill();

          for (const pl of plume) {
            const cg = g.createRadialGradient(pl.x, pl.y + pl.r * 0.42, pl.r * 0.08, pl.x, pl.y, pl.r);
            const a = pl.life * 0.86 * doom;
            if (pl.heat > 0.14) {
              cg.addColorStop(0, `rgba(255,148,54,${(a * pl.heat).toFixed(3)})`);
              cg.addColorStop(0.36, `rgba(112,38,26,${(a * 0.94).toFixed(3)})`);
              cg.addColorStop(0.72, `rgba(34,26,32,${(a * 0.82).toFixed(3)})`);
              cg.addColorStop(1, 'rgba(20,16,22,0)');
            } else {
              cg.addColorStop(0, `rgba(34,28,36,${(a * 0.88).toFixed(3)})`);
              cg.addColorStop(0.65, `rgba(24,20,28,${(a * 0.58).toFixed(3)})`);
              cg.addColorStop(1, 'rgba(18,16,22,0)');
            }
            g.fillStyle = cg;
            g.beginPath();
            g.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
            g.fill();
          }

          g.save();
          g.globalCompositeOperation = 'lighter';
          const throat = g.createRadialGradient(v.x, v.top + 6, 4, v.x, v.top - 26, 76);
          throat.addColorStop(0, `rgba(255,244,182,${(0.95 * doom * pulse).toFixed(2)})`);
          throat.addColorStop(0.35, `rgba(255,122,34,${(0.68 * doom).toFixed(2)})`);
          throat.addColorStop(0.72, `rgba(210,48,16,${(0.28 * doom).toFixed(2)})`);
          throat.addColorStop(1, 'rgba(180,30,10,0)');
          g.fillStyle = throat;
          g.beginPath();
          g.arc(v.x, v.top - 12, 76, 0, Math.PI * 2);
          g.fill();
          g.restore();

          g.fillStyle = '#1E161C';
          g.beginPath();
          g.moveTo(v.x - v.w * 0.56, ctx.H);
          g.lineTo(v.x - v.w * 0.36, v.top + v.h * 0.56 * doom);
          g.lineTo(v.x - v.w * 0.25, v.top + v.h * 0.44 * doom);
          g.lineTo(v.x - v.w * 0.16, v.top + v.h * 0.52 * doom);
          g.lineTo(v.x - v.w * 0.08, ctx.H);
          g.closePath();
          g.fill();

          const bodyGrad = g.createLinearGradient(v.x - v.w * 0.45, v.top, v.x + v.w * 0.45, ctx.H);
          bodyGrad.addColorStop(0, '#1B141A');
          bodyGrad.addColorStop(0.45, '#2E1F23');
          bodyGrad.addColorStop(0.72, '#3F2727');
          bodyGrad.addColorStop(1, '#1A1217');
          g.fillStyle = bodyGrad;
          g.beginPath();
          g.moveTo(v.x - v.w * 0.5, ctx.H);
          g.lineTo(v.x - v.w * 0.34, v.top + v.h * 0.62 * doom);
          g.lineTo(v.x - v.w * 0.24, v.top + v.h * 0.4 * doom);
          g.lineTo(v.x - v.w * 0.14, v.top + v.h * 0.2 * doom);
          g.lineTo(v.x - 46, v.top + 4);
          g.lineTo(v.x - 28, v.top - 9);
          g.lineTo(v.x - 14, v.top + 5);
          g.lineTo(v.x - 2, v.top + 11);
          g.lineTo(v.x + 14, v.top + 6);
          g.lineTo(v.x + 30, v.top - 7);
          g.lineTo(v.x + 48, v.top + 5);
          g.lineTo(v.x + v.w * 0.17, v.top + v.h * 0.26 * doom);
          g.lineTo(v.x + v.w * 0.28, v.top + v.h * 0.45 * doom);
          g.lineTo(v.x + v.w * 0.4, v.top + v.h * 0.7 * doom);
          g.lineTo(v.x + v.w * 0.52, ctx.H);
          g.closePath();
          g.fill();

          g.fillStyle = 'rgba(14,10,16,0.52)';
          g.beginPath();
          g.moveTo(v.x - v.w * 0.5, ctx.H);
          g.lineTo(v.x - v.w * 0.24, v.top + v.h * 0.4 * doom);
          g.lineTo(v.x - 28, v.top - 9);
          g.lineTo(v.x - 14, v.top + v.h * 0.28 * doom);
          g.lineTo(v.x - v.w * 0.08, v.top + v.h * 0.62 * doom);
          g.lineTo(v.x - v.w * 0.02, ctx.H);
          g.closePath();
          g.fill();

          const litRidge = g.createLinearGradient(v.x, v.top, v.x + v.w * 0.32, ctx.H);
          litRidge.addColorStop(0, `rgba(255,112,38,${(0.36 * doom).toFixed(3)})`);
          litRidge.addColorStop(0.55, `rgba(110,42,28,${(0.24 * doom).toFixed(3)})`);
          litRidge.addColorStop(1, 'rgba(30,16,20,0)');
          g.fillStyle = litRidge;
          g.beginPath();
          g.moveTo(v.x + 6, v.top + 8);
          g.lineTo(v.x + 30, v.top - 7);
          g.lineTo(v.x + v.w * 0.28, v.top + v.h * 0.45 * doom);
          g.lineTo(v.x + v.w * 0.36, ctx.H);
          g.lineTo(v.x + v.w * 0.06, ctx.H);
          g.closePath();
          g.fill();

          const lavaFlows = [
            { x0: v.x - 8, y0: v.top + 8, cx1: v.x - 26, cy1: v.top + v.h * 0.22 * doom, x1: v.x - 18, y1: v.top + v.h * 0.44 * doom, cx2: v.x - 36, cy2: v.top + v.h * 0.58 * doom, x2: v.x - 28, y2: v.top + v.h * 0.72 * doom, w: 6.5 },
            { x0: v.x + 6, y0: v.top + 9, cx1: v.x + 28, cy1: v.top + v.h * 0.24 * doom, x1: v.x + 20, y1: v.top + v.h * 0.46 * doom, cx2: v.x + 44, cy2: v.top + v.h * 0.62 * doom, x2: v.x + 38, y2: v.top + v.h * 0.78 * doom, w: 7.2 },
            { x0: v.x - 1, y0: v.top + 10, cx1: v.x + 8, cy1: v.top + v.h * 0.18 * doom, x1: v.x - 3, y1: v.top + v.h * 0.34 * doom, cx2: v.x + 4, cy2: v.top + v.h * 0.44 * doom, x2: v.x - 6, y2: v.top + v.h * 0.52 * doom, w: 4.8 }
          ];
          for (const fl of lavaFlows) {
            const drawFlowPath = () => {
              g.beginPath();
              g.moveTo(fl.x0, fl.y0);
              g.quadraticCurveTo(fl.cx1, fl.cy1, fl.x1, fl.y1);
              g.quadraticCurveTo(fl.cx2, fl.cy2, fl.x2, fl.y2);
            };
            const fGrad = g.createLinearGradient(fl.x0, fl.y0, fl.x2, fl.y2);
            fGrad.addColorStop(0, `rgba(255,222,110,${(0.92 * doom * pulse).toFixed(2)})`);
            fGrad.addColorStop(0.45, `rgba(255,98,26,${(0.82 * doom).toFixed(2)})`);
            fGrad.addColorStop(1, `rgba(145,28,14,${(0.25 * doom).toFixed(2)})`);
            g.save();
            g.lineCap = 'round';
            g.strokeStyle = `rgba(255,72,18,${(0.32 * doom).toFixed(2)})`;
            g.lineWidth = fl.w * 1.9;
            drawFlowPath();
            g.stroke();
            g.strokeStyle = fGrad;
            g.lineWidth = fl.w * 0.78;
            drawFlowPath();
            g.stroke();
            g.restore();
          }

          g.fillStyle = '#24181C';
          g.beginPath();
          g.moveTo(v.x - 34, v.top - 2);
          g.lineTo(v.x - 22, v.top - 10);
          g.lineTo(v.x - 10, v.top + 4);
          g.lineTo(v.x - 3, v.top + 11);
          g.lineTo(v.x + 9, v.top + 4);
          g.lineTo(v.x + 22, v.top - 8);
          g.lineTo(v.x + 35, v.top);
          g.lineTo(v.x + 24, v.top + 13);
          g.lineTo(v.x - 24, v.top + 13);
          g.closePath();
          g.fill();

          const rimGlow = g.createLinearGradient(v.x - 26, v.top, v.x + 26, v.top + 10);
          rimGlow.addColorStop(0, 'rgba(255,96,24,0)');
          rimGlow.addColorStop(0.5, `rgba(255,214,96,${(0.92 * doom * pulse).toFixed(2)})`);
          rimGlow.addColorStop(1, 'rgba(255,96,24,0)');
          g.strokeStyle = rimGlow;
          g.lineWidth = 2.4;
          g.beginPath();
          g.moveTo(v.x - 20, v.top - 4);
          g.lineTo(v.x - 10, v.top + 4);
          g.lineTo(v.x - 3, v.top + 10);
          g.lineTo(v.x + 9, v.top + 4);
          g.lineTo(v.x + 20, v.top - 4);
          g.stroke();

          const floorGlow = g.createLinearGradient(0, ctx.H - 22, 0, ctx.H);
          floorGlow.addColorStop(0, 'rgba(255,90,24,0)');
          floorGlow.addColorStop(1, `rgba(255,96,24,${(0.45 * doom).toFixed(3)})`);
          g.fillStyle = floorGlow;
          g.fillRect(0, ctx.H - 22, ctx.W, 22);

          for (const f of fissures) {
            const fp = 0.6 + 0.4 * Math.sin(ctx.now * 3.8 + f.phase);
            g.save();
            g.lineCap = 'round';
            g.lineJoin = 'round';
            g.strokeStyle = `rgba(255,108,28,${(0.55 * doom * fp).toFixed(3)})`;
            g.lineWidth = f.w * 2.2;
            g.beginPath();
            f.pts.forEach((pt, idx) => g[idx ? 'lineTo' : 'moveTo'](pt[0], pt[1]));
            g.stroke();
            g.strokeStyle = `rgba(255,214,96,${(0.9 * doom * fp).toFixed(3)})`;
            g.lineWidth = f.w * 0.75;
            g.stroke();
            g.restore();
          }
        },
        drawLava(g) {
          for (const p of lava) {
            const sp = Math.hypot(p.vx, p.vy) || 1;
            const len = Math.min(26, sp * 0.045 + p.r * 1.8);
            const tx = p.x - (p.vx / sp) * len;
            const ty = p.y - (p.vy / sp) * len;
            const grad = g.createLinearGradient(p.x, p.y, tx, ty);
            grad.addColorStop(0, p.vy < 0 ? '#FFF2A8' : '#FFB847');
            grad.addColorStop(0.4, '#FF681E');
            grad.addColorStop(1, 'rgba(180,32,14,0)');
            g.strokeStyle = grad;
            g.lineWidth = p.r * 1.15;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(p.x, p.y);
            g.lineTo(tx, ty);
            g.stroke();
          }
        }
      };

      const s18Ashfall = {
        update(dt) {
          if (!rewind && doom > 0.12) {
            const maxAsh = Math.round(48 * doom);
            if (ash.length < maxAsh && Math.random() < dt * 24) {
              ash.push({
                x: u.rand(-20, ctx.W + 20),
                y: -8,
                vx: u.rand(-26, 12),
                vy: u.rand(24, 58),
                r: u.rand(1.2, 3.1),
                phase: Math.random() * 6.28,
                life: 1
              });
            }
            const maxEmbers = Math.round(28 * doom);
            if (embers.length < maxEmbers && Math.random() < dt * 16) {
              embers.push({
                x: u.rand(0, ctx.W),
                y: ctx.H + 4,
                vx: u.rand(-24, 24),
                vy: u.rand(-95, -42),
                r: u.rand(1.1, 2.5),
                life: 1
              });
            }
          }
          for (let i = ash.length - 1; i >= 0; i--) {
            const a = ash[i];
            if (!rewind) {
              a.x += (a.vx + Math.sin(ctx.now * 2.1 + a.phase) * 14) * dt;
              a.y += a.vy * dt;
            }
            if (a.y > ctx.H + 10 || a.x < -40 || a.x > ctx.W + 40) ash.splice(i, 1);
          }
          for (let i = embers.length - 1; i >= 0; i--) {
            const em = embers[i];
            if (!rewind) {
              em.x += em.vx * dt;
              em.y += em.vy * dt;
              em.life -= dt * 0.28;
            }
            if (em.y < -10 || em.life <= 0) embers.splice(i, 1);
          }
        },
        draw(g) {
          for (const a of ash) {
            g.fillStyle = `rgba(34,28,32,${(0.52 * Math.min(1, doom + 0.25)).toFixed(2)})`;
            g.beginPath();
            g.arc(a.x, a.y, a.r, 0, Math.PI * 2);
            g.fill();
          }
          for (const em of embers) {
            g.fillStyle = `rgba(255,${Math.round(115 + 110 * em.life)},38,${(em.life * 0.82).toFixed(2)})`;
            g.beginPath();
            g.arc(em.x, em.y, em.r, 0, Math.PI * 2);
            g.fill();
          }
        }
      };

      function spiralCapture(list, cx, cy, dt, pullSpeed) {
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          const dx = cx - p.x;
          const dy = cy - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          const pull = pullSpeed / Math.max(40, dist * 0.22);
          p.x += (dx / dist) * pull * dt - (dy / dist) * pull * 0.65 * dt;
          p.y += (dy / dist) * pull * dt + (dx / dist) * pull * 0.65 * dt;
          if (dist < 22) list.splice(i, 1);
        }
      }

      const s19Wormhole = {
        update(dt) {
          rewind.p += dt / 3.4;
          const k = Math.max(0, 1 - Math.max(0, rewind.p - 0.14) / 0.76);
          for (const d of damage) syncElementVisual(d.el);
          for (const tr of tremors) syncElementVisual(tr.el);
          debris.forEach((p, i) => {
            const f = rewind.from[i];
            if (!f) return;
            p.x = p.ox + (f[0] - p.ox) * k;
            p.y = p.oy + (f[1] - p.oy) * k;
            p.a -= p.va * dt;
          });
          const cx = ctx.W * 0.5 + rewind.steerX;
          const cy = ctx.H * 0.5 + rewind.steerY;
          const pullBoost = 420 + Math.min(360, ptr.speed * 0.35);
          spiralCapture(sparks, cx, cy, dt, pullBoost);
          spiralCapture(smoke, cx, cy, dt, pullBoost * 0.85);
          spiralCapture(lava, cx, cy, dt, pullBoost * 0.95);
          spiralCapture(plume, cx, cy, dt, pullBoost * 0.75);
          spiralCapture(ash, cx, cy, dt, pullBoost * 0.9);
          spiralCapture(embers, cx, cy, dt, pullBoost);

          doom = rewind.doom * k;
          dinos.forEach(d => {
            d.dead = Math.max(0, d.dead - dt * 0.9);
            d.x -= d.dir * 125 * dt;
          });
          if (rewind.p >= 1) {
            ctx.t = 0;
            rewind = null;
            restoreAll();
            dinos = [];
            fissures.length = 0;
            lava.length = 0;
            plume.length = 0;
            smoke.length = 0;
            sparks.length = 0;
            ash.length = 0;
            embers.length = 0;
            echoRings.length = 0;
            rings.length = 0;
            bolts.length = 0;
            doom = 0;
            nextHit = 8;
          }
        },
        draw(g) {
          const p = rewind.p;
          const env = Math.sin(Math.min(1, p) * Math.PI);
          const R = Math.min(ctx.W, ctx.H) * 0.34 * env;
          if (R < 3) return;
          const cx = ctx.W * 0.5 + rewind.steerX;
          const cy = ctx.H * 0.5 + rewind.steerY;
          const coreR = R * 0.34;
          const tilt = rewind.tilt;

          g.save();
          const outerWarp = g.createRadialGradient(cx, cy, coreR * 0.85, cx, cy, R * 1.45);
          outerWarp.addColorStop(0, 'rgba(2,2,8,0.92)');
          outerWarp.addColorStop(0.32, 'rgba(18,24,58,0.68)');
          outerWarp.addColorStop(0.62, 'rgba(54,84,158,0.22)');
          outerWarp.addColorStop(1, 'rgba(12,18,40,0)');
          g.fillStyle = outerWarp;
          g.beginPath();
          g.arc(cx, cy, R * 1.45, 0, Math.PI * 2);
          g.fill();

          s20Steering.drawEchoes(g, cx, cy);

          g.save();
          g.translate(cx, cy);
          g.rotate(tilt);
          g.globalCompositeOperation = 'lighter';

          for (const sign of [-1, 1]) {
            const archGrad = g.createRadialGradient(0, sign * coreR * 0.14, coreR * 0.78, 0, sign * coreR * 0.2, coreR * 1.62);
            archGrad.addColorStop(0, 'rgba(255,244,218,0)');
            archGrad.addColorStop(0.38, 'rgba(255,222,168,0.52)');
            archGrad.addColorStop(0.65, 'rgba(130,192,255,0.28)');
            archGrad.addColorStop(1, 'rgba(72,96,210,0)');
            g.fillStyle = archGrad;
            g.beginPath();
            g.ellipse(0, sign * coreR * 0.16, coreR * 1.38, coreR * 1.12, 0, sign < 0 ? Math.PI : 0, sign < 0 ? 0 : Math.PI);
            g.fill();
          }

          g.save();
          g.scale(1, 0.29);
          const diskGrad = g.createRadialGradient(-R * 0.14, 0, coreR * 0.95, 0, 0, R * 1.25);
          diskGrad.addColorStop(0, 'rgba(255,250,235,0.9)');
          diskGrad.addColorStop(0.24, 'rgba(255,204,132,0.68)');
          diskGrad.addColorStop(0.52, 'rgba(128,188,255,0.42)');
          diskGrad.addColorStop(0.82, 'rgba(72,96,192,0.16)');
          diskGrad.addColorStop(1, 'rgba(20,24,64,0)');
          g.fillStyle = diskGrad;
          g.beginPath();
          g.arc(0, 0, R * 1.25, 0, Math.PI * 2);
          g.fill();

          for (let i = 0; i < vortexDust.length; i++) {
            const d = vortexDust[i];
            const rr = coreR * 1.04 + d.r * (R * 0.84);
            const ang = d.a - ctx.now * (1.8 + 1.9 / Math.max(0.35, d.r)) * d.sp;
            const doppler = 0.45 + 0.55 * Math.cos(ang + 1.1);
            g.strokeStyle = d.warm
              ? `rgba(255,${Math.round(188 + 58 * doppler)},${Math.round(118 + 90 * doppler)},${(0.18 + 0.46 * doppler).toFixed(2)})`
              : `rgba(${Math.round(145 + 95 * doppler)},${Math.round(200 + 48 * doppler)},255,${(0.16 + 0.42 * doppler).toFixed(2)})`;
            g.lineWidth = d.w;
            g.beginPath();
            g.arc(0, 0, rr, ang, ang + d.len);
            g.stroke();
          }
          g.restore();
          g.restore();

          const shadowGrad = g.createRadialGradient(cx - coreR * 0.12, cy - coreR * 0.12, coreR * 0.1, cx, cy, coreR * 1.03);
          shadowGrad.addColorStop(0, '#010104');
          shadowGrad.addColorStop(0.84, '#04050D');
          shadowGrad.addColorStop(0.97, '#121830');
          shadowGrad.addColorStop(1, 'rgba(255,235,198,0.85)');
          g.fillStyle = shadowGrad;
          g.beginPath();
          g.arc(cx, cy, coreR, 0, Math.PI * 2);
          g.fill();

          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = 'rgba(255,244,218,0.88)';
          g.lineWidth = 2.1;
          g.shadowColor = 'rgba(180,220,255,0.95)';
          g.shadowBlur = 14;
          g.beginPath();
          g.arc(cx, cy, coreR + 1, 0, Math.PI * 2);
          g.stroke();

          g.translate(cx, cy);
          g.rotate(tilt);
          g.scale(1, 0.29);
          const frontGrad = g.createLinearGradient(-coreR * 1.65, 0, coreR * 1.65, 0);
          frontGrad.addColorStop(0, 'rgba(255,244,218,0)');
          frontGrad.addColorStop(0.16, 'rgba(255,244,214,0.88)');
          frontGrad.addColorStop(0.45, 'rgba(255,204,132,0.82)');
          frontGrad.addColorStop(0.76, 'rgba(130,196,255,0.52)');
          frontGrad.addColorStop(1, 'rgba(80,104,210,0)');
          g.strokeStyle = frontGrad;
          g.lineWidth = R * 0.11;
          g.beginPath();
          g.arc(0, 0, coreR * 1.48, 0.04, Math.PI - 0.04);
          g.stroke();
          const innerFront = g.createLinearGradient(-coreR * 1.32, 0, coreR * 1.32, 0);
          innerFront.addColorStop(0, 'rgba(255,252,240,0)');
          innerFront.addColorStop(0.22, 'rgba(255,252,240,0.92)');
          innerFront.addColorStop(0.78, 'rgba(220,238,255,0.75)');
          innerFront.addColorStop(1, 'rgba(220,238,255,0)');
          g.lineWidth = R * 0.042;
          g.strokeStyle = innerFront;
          g.beginPath();
          g.arc(0, 0, coreR * 1.24, 0.06, Math.PI - 0.06);
          g.stroke();
          g.restore();

          const label = '時間倒流';
          g.font = '600 13px system-ui,"Noto Sans TC",sans-serif';
          const lw = g.measureText(label).width + 26;
          const ly = cy + coreR * 1.75 + 16;
          g.fillStyle = 'rgba(8,10,22,0.78)';
          g.strokeStyle = 'rgba(210,228,255,0.38)';
          g.lineWidth = 1;
          g.beginPath();
          g.roundRect(cx - lw * 0.5, ly - 14, lw, 28, 14);
          g.fill();
          g.stroke();
          g.fillStyle = '#EEF5FF';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, cx, ly + 0.5);
          g.restore();
        }
      };

      const s20Steering = {
        update(dt) {
          const targetX = (ptr.x - 0.5) * 64;
          const targetY = (ptr.y - 0.5) * 42;
          const targetTilt = -0.22 + (ptr.x - 0.5) * 0.24;
          const blend = Math.min(1, dt * 7);
          rewind.steerX = u.lerp(rewind.steerX, targetX, blend);
          rewind.steerY = u.lerp(rewind.steerY, targetY, blend);
          rewind.tilt = u.lerp(rewind.tilt, targetTilt, blend);
          if ((nextEcho -= dt) <= 0) {
            nextEcho = ptr.speed > 280 ? 0.14 : 0.28;
            const env = Math.sin(Math.min(1, rewind.p) * Math.PI);
            const maxR = Math.min(ctx.W, ctx.H) * 0.34 * env * 1.55;
            if (maxR > 16) {
              echoRings.push({ r: maxR, minR: maxR * 0.24, life: 1 });
            }
          }
          for (let i = echoRings.length - 1; i >= 0; i--) {
            const er = echoRings[i];
            er.r = u.lerp(er.r, er.minR, Math.min(1, dt * 4.2));
            er.life -= dt * 1.35;
            if (er.life <= 0) echoRings.splice(i, 1);
          }
        },
        drawEchoes(g, cx, cy) {
          for (const er of echoRings) {
            g.strokeStyle = `rgba(155,208,255,${(er.life * 0.38).toFixed(3)})`;
            g.lineWidth = 1.4;
            g.beginPath();
            g.arc(cx, cy, er.r, 0, Math.PI * 2);
            g.stroke();
          }
        }
      };

      function update(dt, gameDt) {
        shake = Math.max(0, shake - dt * 2.8);
        flash = Math.max(0, flash - dt * 3.6);

        s11Starfield.update(dt);
        s16Storm.update(dt);

        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          if (!rewind) {
            p.vy += 480 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }
          p.life -= dt * 1.35;
          if (p.life <= 0) sparks.splice(i, 1);
        }
        for (let i = smoke.length - 1; i >= 0; i--) {
          const p = smoke[i];
          if (!rewind) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.r += 14 * dt;
          }
          p.life -= dt * 0.85;
          if (p.life <= 0) smoke.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          const rg = rings[i];
          rg.r = u.lerp(rg.r, rg.maxR, Math.min(1, dt * 8));
          rg.life -= dt * 2.4;
          if (rg.life <= 0) rings.splice(i, 1);
        }

        s14Damage.update(dt, gameDt);
        s18Ashfall.update(dt);

        if (rewind) {
          s20Steering.update(dt);
          s19Wormhole.update(dt);
          return;
        }

        sinceHit += dt;
        s12Targeting.update(dt);
        s13Deflection.update(dt);

        for (let i = rocks.length - 1; i >= 0; i--) {
          const m = rocks[i];
          m.p += dt / m.dur;
          const q = 1 - m.p;
          m.x = q * q * m.sx + 2 * q * m.p * m.cx + m.p * m.p * m.tx;
          m.y = q * q * m.sy + 2 * q * m.p * m.cy + m.p * m.p * m.ty;
          m.rot += m.vrot * dt;
          if (Math.random() < 0.65 && smoke.length < 90) {
            smoke.push({
              x: m.x + u.rand(-4, 4),
              y: m.y + u.rand(-4, 4),
              vx: u.rand(-18, 18),
              vy: u.rand(-24, -4),
              r: m.r * 0.55,
              life: 0.75
            });
          }
          if (m.p >= 1) {
            rocks.splice(i, 1);
            m.onHit();
          }
        }

        s15Dinos.update(dt, gameDt);
        s17Volcano.update(dt, gameDt);
      }

      function drawRocks(g) {
        for (const m of rocks) {
          const txDir = 2 * (1 - m.p) * (m.cx - m.sx) + 2 * m.p * (m.tx - m.cx);
          const tyDir = 2 * (1 - m.p) * (m.cy - m.sy) + 2 * m.p * (m.ty - m.cy);
          const len = Math.hypot(txDir, tyDir) || 1;
          const dx = txDir / len;
          const dy = tyDir / len;
          const px = -dy;
          const py = dx;
          const tailLen = m.r * 10.5;
          const bx = m.x - dx * tailLen;
          const by = m.y - dy * tailLen;

          const outer = g.createLinearGradient(m.x, m.y, bx, by);
          outer.addColorStop(0, m.deflected ? 'rgba(130,215,255,0.88)' : 'rgba(255,152,48,0.88)');
          outer.addColorStop(0.45, m.deflected ? 'rgba(72,155,255,0.46)' : 'rgba(255,78,24,0.46)');
          outer.addColorStop(1, 'rgba(180,35,20,0)');
          g.fillStyle = outer;
          g.beginPath();
          g.moveTo(m.x + px * m.r * 1.15, m.y + py * m.r * 1.15);
          g.quadraticCurveTo(m.x - dx * tailLen * 0.45 + px * m.r * 0.55, m.y - dy * tailLen * 0.45 + py * m.r * 0.55, bx, by);
          g.quadraticCurveTo(m.x - dx * tailLen * 0.45 - px * m.r * 0.55, m.y - dy * tailLen * 0.45 - py * m.r * 0.55, m.x - px * m.r * 1.15, m.y - py * m.r * 1.15);
          g.closePath();
          g.fill();

          const ix = m.x - dx * m.r * 5.8;
          const iy = m.y - dy * m.r * 5.8;
          const inner = g.createLinearGradient(m.x, m.y, ix, iy);
          inner.addColorStop(0, 'rgba(255,248,205,0.96)');
          inner.addColorStop(0.55, m.deflected ? 'rgba(165,228,255,0.55)' : 'rgba(255,186,66,0.55)');
          inner.addColorStop(1, 'rgba(255,150,40,0)');
          g.fillStyle = inner;
          g.beginPath();
          g.moveTo(m.x + px * m.r * 0.62, m.y + py * m.r * 0.62);
          g.lineTo(ix, iy);
          g.lineTo(m.x - px * m.r * 0.62, m.y - py * m.r * 0.62);
          g.closePath();
          g.fill();

          const corona = g.createRadialGradient(m.x, m.y, m.r * 0.2, m.x, m.y, m.r * 1.9);
          corona.addColorStop(0, 'rgba(255,220,130,0.55)');
          corona.addColorStop(1, 'rgba(255,100,25,0)');
          g.fillStyle = corona;
          g.beginPath();
          g.arc(m.x, m.y, m.r * 1.9, 0, Math.PI * 2);
          g.fill();

          g.save();
          g.translate(m.x, m.y);
          g.rotate(m.rot);
          g.fillStyle = '#4B3A35';
          g.strokeStyle = m.deflected ? '#9CD8FF' : '#FFB45A';
          g.lineWidth = 1.4;
          g.beginPath();
          m.shape.forEach((pt, i) => g[i ? 'lineTo' : 'moveTo'](pt[0], pt[1]));
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
      }

      function draw(g) {
        g.save();
        s16Storm.drawSky(g);
        if (shake) g.translate(u.rand(-6, 6) * shake, u.rand(-6, 6) * shake);

        s11Starfield.draw(g);
        s16Storm.drawBolts(g);
        s17Volcano.drawVolcano(g);
        s14Damage.draw(g);

        for (const p of smoke) {
          g.fillStyle = `rgba(72,64,72,${(p.life * 0.36).toFixed(3)})`;
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          g.fill();
        }

        s18Ashfall.draw(g);
        s15Dinos.draw(g);
        s17Volcano.drawLava(g);
        drawRocks(g);
        s12Targeting.draw(g);
        s13Deflection.draw(g);

        for (const rg of rings) {
          g.strokeStyle = `rgba(${rg.color},${(rg.life * 0.8).toFixed(2)})`;
          g.lineWidth = 2.4 * rg.life;
          g.beginPath();
          g.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          g.stroke();
        }

        for (const p of sparks) {
          g.fillStyle = `rgba(255,${Math.round(105 + 145 * p.life)},45,${p.life.toFixed(2)})`;
          g.beginPath();
          g.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
          g.fill();
        }

        g.restore();
        if (flash > 0.01) {
          g.fillStyle = `rgba(220,236,255,${(flash * 0.24).toFixed(3)})`;
          g.fillRect(0, 0, ctx.W, ctx.H);
        }
        if (rewind) s19Wormhole.draw(g);
      }

      ctx.on(window, 'pointerdown', e => {
        if (e.button !== 0 || e.defaultPrevented || isGuarded(e.target) || rewind) return;
        ptr.down = true;
        ptr.downX = e.clientX;
        ptr.downY = e.clientY;
        ptr.downT = ctx.now;
        ptr.dragDist = 0;
        ptr.suppressUntil = 0;
        ptr.cx = e.clientX;
        ptr.cy = e.clientY;
        ptr.x = u.clamp(e.clientX / Math.max(1, ctx.W), 0, 1);
        ptr.y = u.clamp(e.clientY / Math.max(1, ctx.H), 0, 1);
        ptr.active = true;
      });

      ctx.on(window, 'pointermove', e => {
        const dtM = Math.max(0.008, ctx.now - ptr.lastT);
        if (ptr.active) {
          const dx = e.clientX - ptr.cx;
          const dy = e.clientY - ptr.cy;
          ptr.vx = dx / dtM;
          ptr.vy = dy / dtM;
          ptr.speed = u.clamp(Math.hypot(ptr.vx, ptr.vy), 0, 2600);
        }
        ptr.lastT = ctx.now;
        ptr.cx = e.clientX;
        ptr.cy = e.clientY;
        ptr.x = u.clamp(e.clientX / Math.max(1, ctx.W), 0, 1);
        ptr.y = u.clamp(e.clientY / Math.max(1, ctx.H), 0, 1);
        ptr.active = true;

        if (ptr.down) {
          ptr.dragDist = Math.max(ptr.dragDist, Math.hypot(e.clientX - ptr.downX, e.clientY - ptr.downY));
          if (ptr.dragDist > 14) charge = 0;
        }
      }, { passive: true });

      function endPointer(e) {
        if (!ptr.down) return;
        if (e.type === 'pointerup' && !rewind) {
          if (ptr.dragDist > 14) {
            ptr.suppressUntil = performance.now() + 80;
          } else if (charge > 0.02) {
            fireBolide(ptr.downX, ptr.downY, charge);
            ptr.suppressUntil = performance.now() + 80;
          }
        }
        ptr.down = false;
        charge = 0;
      }

      ctx.on(window, 'pointerup', endPointer);
      ctx.on(window, 'pointercancel', endPointer);
      ctx.on(window, 'pointerleave', () => {
        ptr.active = false;
        ptr.speed = 0;
      }, { passive: true });

      ctx.on(window, 'wheel', () => startRewind(false), { passive: true });
      ctx.on(window, 'touchmove', () => startRewind(false), { passive: true });
      ctx.on(window, 'scroll', () => startRewind(false), { passive: true, capture: true });

      ctx.on(document, 'click', e => {
        if (e.button !== 0 || e.defaultPrevented || isGuarded(e.target) || rewind) return;
        if (performance.now() < ptr.suppressUntil) {
          ptr.suppressUntil = 0;
          return;
        }
        strikeAtPoint(e.clientX, e.clientY, false, 1);
      });

      function trigger(action) {
        if (action === 'meteor') return spawnRandomMeteor(false, 1);
        if (action === 'rewind') {
          startRewind(true);
          return !!rewind;
        }
        if (action === 'lightning') {
          makeBolt();
          return true;
        }
        if (action === 'dino') {
          if (ctx.t < dinoAt()) {
            ctx.t = dinoAt() + 0.1;
            return true;
          }
          let roared = false;
          for (const d of dinos) {
            if (d.dead) continue;
            d.roar = 1;
            d.roarCd = 1.6;
            roared = true;
            rings.push({ x: d.x + 26 * d.size, y: ctx.H - 62 * d.size, r: 8, maxR: 112 * d.size, life: 1, color: '255,178,86' });
            for (let i = 0; i < 4; i++) {
              smoke.push({
                x: d.x + u.rand(-24, 24),
                y: ctx.H - 4,
                vx: u.rand(-45, 45),
                vy: u.rand(-38, -14),
                r: u.rand(7, 14),
                life: 0.7
              });
            }
          }
          if (roared) shake = ctx.reduced ? 0 : 0.72;
          return true;
        }
        if (action === 'volley') return spawnVolley();
        return false;
      }

      return {
        update,
        draw,
        trigger,
        destroy: restoreAll,
        state: {
          get damaged() { return damage.length; },
          get doom() { return doom; },
          get dinos() { return dinos; },
          get rewinding() { return !!rewind; },
          get subsystems() { return 10; },
          get rocks() { return rocks.length; },
          get fissures() { return fissures.length; },
          get charge() { return charge; },
          get deflected() { return deflected; },
          get rewindProgress() { return rewind ? u.clamp(rewind.p, 0, 1) : 0; }
        }
      };
    });
  }

  function run() {
    define();
    if (!script.dataset.wxModule) window.WeatherFX.boot('meteor', script);
  }
  if (window.WeatherFX) run();
  else {
    const core = document.createElement('script');
    core.src = script.src.replace(/[^/]*(\?.*)?$/, '') + 'core.js';
    core.onload = run;
    document.head.appendChild(core);
  }
})();
