(function () {
  'use strict';
  const script = document.currentScript;

  function define() {
    window.WeatherFX.register('snow', function (ctx) {
      const { cfg, u } = ctx;
      const STEP = 7;
      const LAYER = 10;
      const SNOW_PACK = 0.32;
      const flakes = [];
      const puffs = [];
      const props = [];
      const piles = new Map();
      const profiles = new Map();
      const snowmen = [];
      const bodyCanvas = document.createElement('canvas');
      const bodyCtx = bodyCanvas.getContext('2d');
      let drag = null;
      let splatCount = 0;
      let collapseCount = 0;
      let tumbleCount = 0;
      let burstCount = 0;
      let prevCursor = '';
      let cursorOwned = false;
      const ptr = {
        x: -999,
        y: -999,
        lastX: -999,
        lastY: -999,
        lastMs: 0,
        vx: 0,
        vy: 0,
        active: false,
        plowDist: 0,
        plowSnow: 0,
        plowStep: 0,
        plowFromX: -999,
        plowKey: null,
        plowDir: 1,
        gapMs: 16
      };

      function layerProgress() {
        if (ctx.t < cfg.start) return 0.55 * Math.min(1, (ctx.t + 4) / Math.max(1, cfg.start));
        return Math.min(cfg.layers, 0.8 + (ctx.t - cfg.start) / 22);
      }

      const storm = () => u.clamp((ctx.t - cfg.start) / 24, 0, 1);

      function setCursor(mode) {
        if (mode) {
          if (!cursorOwned) {
            prevCursor = document.body.style.cursor;
            cursorOwned = true;
          }
          document.body.style.cursor = mode;
        } else if (cursorOwned) {
          document.body.style.cursor = prevCursor;
          cursorOwned = false;
        }
      }

      function getProfile(key) {
        let prof = profiles.get(key);
        if (!prof) {
          const bands = [];
          for (let k = 0; k < 4; k++) {
            bands.push({
              center: u.rand(0.12, 0.88),
              width: u.rand(0.1, 0.28),
              weight: u.rand(0.55, 1.35),
              unlock: k * 0.55
            });
          }
          prof = {
            bands,
            p1: u.rand(0, 6.28),
            p2: u.rand(0, 6.28),
            p3: u.rand(0, 6.28),
            f1: u.rand(0.08, 0.16),
            f2: u.rand(0.24, 0.42),
            f3: u.rand(0.55, 0.85),
            skew: u.rand(-0.26, 0.26)
          };
          profiles.set(key, prof);
        }
        return prof;
      }

      function pile(key, width) {
        const n = Math.max(3, Math.ceil(width / STEP) + 1);
        let p = piles.get(key);
        if (!p || p.length !== n) {
          const next = new Float32Array(n);
          if (p) next.set(p.subarray(0, Math.min(n, p.length)));
          piles.set(key, (p = next));
        }
        return p;
      }

      function targets() {
        const inset = ctx.topInset();
        const list = ctx.surfaces()
          .filter(s => s.r.top > inset + 6)
          .map(s => ({ key: s.el, x: s.r.left, y: s.r.top, w: s.r.width, radius: s.radius || 0, isGround: false }));
        list.push({ key: 'ground', x: 0, y: ctx.H, w: ctx.W, radius: 0, isGround: true });
        return list;
      }

      function addSnow(p, idx, amount, max) {
        for (let k = -2; k <= 2; k++) {
          const j = idx + k;
          if (j < 0 || j >= p.length) continue;
          const falloff = Math.exp(-(k * k) / 1.9);
          if (p[j] < max) p[j] = Math.min(max, p[j] + amount * falloff);
        }
      }

      function depositHeapArea(s, worldX, area) {
        if (area <= 0) return;
        const p = pile(s.key, s.w);
        const col = u.clamp(Math.round((worldX - s.x) / STEP), 0, p.length - 1);
        const totalH = area / STEP;
        const span = u.clamp(Math.round(Math.sqrt(totalH) * 0.55), 4, 18);
        const maxH = Math.max(layerProgress() * LAYER * (s.isGround ? 2.6 : 2.1), 86);
        const weights = [];
        let wSum = 0;
        for (let k = -span; k <= span; k++) {
          const j = col + k;
          if (j < 0 || j >= p.length) {
            weights.push(0);
            continue;
          }
          const t = k / Math.max(1, span);
          const w = Math.exp(-(t * t) * 2.0) * (0.78 + 0.44 * Math.random());
          weights.push(w);
          wSum += w;
        }
        if (wSum <= 0) return;
        for (let k = -span; k <= span; k++) {
          const j = col + k;
          const w = weights[k + span];
          if (w <= 0) continue;
          p[j] = Math.min(maxH, p[j] + totalH * (w / wSum));
        }
      }

      function harvestSnow(s, fromX, toX, reach, moved, ballRx) {
        if (moved <= 0.05) return 0;
        const p = pile(s.key, s.w);
        const segMin = Math.min(fromX, toX);
        const segMax = Math.max(fromX, toX);
        const c0 = u.clamp(Math.floor((segMin - reach - s.x) / STEP), 0, p.length - 1);
        const c1 = u.clamp(Math.ceil((segMax + reach - s.x) / STEP), 0, p.length - 1);
        const invReach = 1 / Math.max(STEP, reach);
        const stepFrac = u.clamp(moved / STEP, 0, 1.5);
        const peelCoeff = 0.45 + (ballRx || 8) * 0.012;
        let totalHeight = 0;
        for (let j = c0; j <= c1; j++) {
          const avail = p[j];
          if (avail <= 0.05) continue;
          const colX = s.x + j * STEP;
          const dist = colX < segMin ? segMin - colX : colX > segMax ? colX - segMax : 0;
          const w = dist === 0 ? 1 : Math.exp(-Math.pow(dist * invReach, 2) * 2.2);
          const take = Math.min(avail, (avail * peelCoeff + 1.8) * stepFrac * w);
          p[j] = Math.max(0, avail - take);
          totalHeight += take;
        }
        return totalHeight * STEP;
      }

      function emitClumps(worldX, worldY, floorY, count, spread) {
        for (let i = 0; i < count; i++) {
          if (props.length > 90) props.shift();
          props.push({
            kind: 'clump',
            r: u.rand(2.6, 6.2),
            seed: Math.random() * 100,
            x: worldX + u.rand(-spread * 0.25, spread * 0.25),
            y: worldY - u.rand(4, 22),
            vx: u.rand(-spread, spread),
            vy: u.rand(-165, -45),
            rot: u.rand(-3, 3),
            vrot: u.rand(-7, 7),
            floorY,
            life: 1
          });
        }
      }

      function emitPuff(x, y, count, spreadVx, spreadVy, rMin, rMax) {
        for (let i = 0; i < count; i++) {
          if (puffs.length > 260) puffs.shift();
          const a = u.rand(-Math.PI, 0);
          const sp = u.rand(0.35, 1);
          puffs.push({
            x: x + u.rand(-6, 6),
            y: y + u.rand(-3, 2),
            vx: Math.cos(a) * spreadVx * sp + u.rand(-16, 16),
            vy: Math.sin(a) * spreadVy * sp - u.rand(12, 42),
            r: u.rand(rMin || 1.6, rMax || 4.2),
            life: 1,
            decay: u.rand(1.1, 2.0)
          });
        }
      }

      function makeFlake(randomY) {
        const depth = Math.random();
        const r = depth < 0.55 ? u.rand(1.1, 2.1) : depth < 0.88 ? u.rand(2.1, 3.3) : u.rand(3.3, 4.7);
        return {
          x: Math.random() * ctx.W,
          y: randomY ? Math.random() * ctx.H : -u.rand(6, 28),
          r,
          depth,
          crystal: r > 3.1 && Math.random() < 0.45,
          phase: Math.random() * Math.PI * 2,
          spin: u.rand(-1.4, 1.4),
          rot: Math.random() * Math.PI * 2,
          alpha: 0.45 + depth * 0.5
        };
      }

      function stackCenters(specs) {
        const ys = [];
        let cy = -specs[0].ry * 0.74;
        ys.push(cy);
        for (let i = 1; i < specs.length; i++) {
          const prev = specs[i - 1];
          const cur = specs[i];
          cy -= prev.ry * 0.68 + cur.ry * 0.64;
          ys.push(cy);
        }
        return ys;
      }

      function recomputeStack(m) {
        m.specs = m.balls.map(b => ({ rx: b.rx, ry: b.ry }));
        m.ys = stackCenters(m.specs);
        for (let i = 0; i < m.balls.length; i++) {
          m.balls[i].idx = i;
          m.balls[i].targetY = m.ys[i];
        }
        m.hasScarf = m.balls.length >= 3;
        m.scale = u.clamp(m.balls[0].rx / 15.5, 0.78, 2.5);
      }

      function depthAt(s, x) {
        const p = pile(s.key, s.w);
        const col = u.clamp(Math.round((x - s.x) / STEP), 0, p.length - 1);
        return p[col] || 0;
      }

      function surfaceYAt(s, x) {
        const depth = depthAt(s, x);
        const sink = Math.min(3.5, depth * 0.16);
        return s.y - Math.max(2, depth - sink);
      }

      function createLooseBall(s, fx, radius, rot, seed, slideVx) {
        const rx = Math.max(6.5, radius);
        const ry = rx * 0.89;
        const x = s.x + u.clamp(fx, 0.04, 0.96) * s.w;
        const anchorDepth = depthAt(s, x);
        const facingChoices = [-1, 0, 1];
        const facing = facingChoices[Math.floor(Math.random() * facingChoices.length)];
        const b = {
          idx: 0,
          rx,
          ry,
          targetY: -ry * 0.74,
          phase: 'landed',
          t: 1,
          rot: rot || 0,
          squish: 0.45,
          landAge: 0,
          seed: seed || Math.random() * 100
        };
        return {
          key: s.key,
          fx: u.clamp(fx, 0.04, 0.96),
          anchorDepth,
          cover: 0,
          specs: [{ rx, ry }],
          ys: [b.targetY],
          scale: u.clamp(rx / 15.5, 0.78, 2.5),
          hasScarf: false,
          facing,
          scarfSide: facing === 0 ? (Math.random() < 0.5 ? -1 : 1) : -facing,
          balls: [b],
          decoAge: 0,
          done: false,
          celebrated: false,
          joy: 0,
          hop: 0,
          wave: 0,
          blink: 0,
          nextBlink: u.rand(2.2, 5.4),
          nextWave: u.rand(4.5, 9.5),
          seed: Math.random() * 100,
          scarfHue: Math.random() < 0.8 ? '#D97252' : '#CF6647',
          burstR: u.rand(46, 56),
          air: null,
          slideVx: slideVx || 0,
          dustAcc: 0
        };
      }

      function surfacePos(m, list) {
        if (m.air) return { x: m.air.x, y: m.air.y, s: null, buried: 0 };
        const s = list.find(it => it.key === m.key);
        if (!s) return null;
        const x = s.x + m.fx * s.w;
        const curDepth = depthAt(s, x);
        if (curDepth < m.anchorDepth) m.anchorDepth = curDepth;
        const sink = Math.min(3.5, m.anchorDepth * 0.16);
        const baseY = s.y - Math.max(2, m.anchorDepth - sink);
        const buried = Math.max(0, curDepth - m.anchorDepth);
        return { x, y: baseY, s, buried, curDepth };
      }

      function splatEntity(m, s, worldX, worldY, impactSpeed) {
        splatCount++;
        const totalArea = m.balls.reduce((acc, b) => acc + Math.PI * b.rx * b.ry, 0);
        const totalMass = m.balls.reduce((acc, b) => acc + b.rx, 0);
        depositHeapArea(s, worldX, totalArea * 1.35);
        const puffsN = Math.min(40, Math.round(14 + totalMass * 0.45));
        const spread = u.clamp(impactSpeed * 0.34, 75, 220);
        const floorY = s.y - depthAt(s, worldX) * 0.85;
        emitPuff(worldX, worldY - 2, puffsN, spread, u.clamp(impactSpeed * 0.25, 45, 130), 2, 5.2);
        emitClumps(worldX, worldY, floorY, Math.min(8, Math.max(3, Math.round(totalMass * 0.14))), spread * 0.65);

        if (m.balls.length >= 2) {
          props.push({
            kind: 'carrot',
            x: worldX + u.rand(-8, 8),
            y: worldY - 8,
            vx: u.rand(-85, 85),
            vy: u.rand(-150, -60),
            rot: u.rand(-2, 2),
            vrot: u.rand(-6, 6),
            floorY,
            life: 1
          });
          for (let i = 0; i < 2; i++) {
            props.push({
              kind: 'twig',
              x: worldX + u.rand(-10, 10),
              y: worldY - 10,
              vx: u.rand(-110, 110),
              vy: u.rand(-140, -50),
              rot: u.rand(-2, 2),
              vrot: u.rand(-8, 8),
              floorY,
              life: 1
            });
          }
          if (m.hasScarf) {
            props.push({
              kind: 'scarf',
              hue: m.scarfHue,
              x: worldX,
              y: worldY - 12,
              vx: u.rand(-60, 60),
              vy: u.rand(-110, -40),
              rot: u.rand(-1, 1),
              vrot: u.rand(-4, 4),
              floorY,
              life: 1
            });
          }
        }
      }

      function crumbleSnowball(m, s, worldX, worldY) {
        burstCount++;
        const b = m.balls[0];
        const area = Math.PI * b.rx * b.ry * 1.45;
        depositHeapArea(s, worldX, area);
        const floorY = s.y - depthAt(s, worldX) * 0.8;
        emitPuff(worldX, worldY - b.ry * 0.45, 36, 175, 125, 2.2, 6.4);
        emitClumps(worldX, worldY - b.ry * 0.3, floorY, 10, 135);
        const idx = snowmen.indexOf(m);
        if (idx >= 0) snowmen.splice(idx, 1);
      }

      function collapseStack(target, extraBalls, list) {
        collapseCount++;
        const at = surfacePos(target, list);
        if (!at || !at.s) return;
        const combined = Object.assign({}, target, { balls: target.balls.concat(extraBalls) });
        splatEntity(combined, at.s, at.x, at.y, 400);
        const idx = snowmen.indexOf(target);
        if (idx >= 0) snowmen.splice(idx, 1);
      }

      function tumbleBalls(target, extraBalls, dropX, dropY, list) {
        tumbleCount++;
        const gSurf = list.find(it => it.isGround) || list[0];
        const at = surfacePos(target, list);
        const dir = at ? (dropX >= at.x ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
        if (at) emitPuff(at.x, at.y + target.ys[target.ys.length - 1], 7, 50, 34, 1.4, 3);
        extraBalls.forEach((b, i) => {
          const rollOut = createLooseBall(gSurf, 0.5, b.rx, b.rot, b.seed, 0);
          rollOut.balls[0] = Object.assign({}, b, { idx: 0, phase: 'landed', squish: 0, landAge: 0 });
          rollOut.specs = [{ rx: b.rx, ry: b.ry }];
          rollOut.ys = [-b.ry * 0.74];
          rollOut.air = {
            x: dropX + dir * (12 + i * 8),
            y: dropY - i * 16,
            vx: dir * u.rand(95, 165),
            vy: -u.rand(70, 130),
            throwSpeed: 120,
            noStack: target
          };
          if (snowmen.length >= 30) snowmen.shift();
          snowmen.push(rollOut);
        });
      }

      function stackOnto(target, carriedBalls, dropX, dropY, list) {
        const at = surfacePos(target, list);
        if (!at) return false;
        const maxStack = u.clamp(cfg.layers, 1, 8);
        if (target.balls.length + carriedBalls.length > maxStack) {
          if (Math.random() < 0.5) collapseStack(target, carriedBalls, list);
          else tumbleBalls(target, carriedBalls, dropX, dropY, list);
          return true;
        }

        const prevLen = target.balls.length;
        for (let i = 0; i < carriedBalls.length; i++) {
          const src = carriedBalls[i];
          const prevTop = target.balls[target.balls.length - 1];
          const rx = Math.min(src.rx, prevTop.rx * 1.12);
          const ry = rx * 0.9;
          target.balls.push({
            idx: target.balls.length,
            rx,
            ry,
            targetY: 0,
            phase: 'snap',
            t: 0,
            startX: dropX - at.x,
            startY: dropY - at.y - i * rx * 1.3,
            rot: src.rot || 0,
            squish: 0,
            landAge: 0,
            seed: src.seed || Math.random() * 100
          });
        }
        recomputeStack(target);
        target.cover = Math.min(target.cover, 0.18);
        target.decoAge = prevLen === 1 ? 0 : 0.24;
        target.celebrated = false;
        target.done = false;
        return true;
      }

      function findStackTarget(x, y, ballR, exclude, list) {
        let best = null;
        let bestD = Infinity;
        for (const m of snowmen) {
          if (m === exclude || m.air) continue;
          const top = m.balls[m.balls.length - 1];
          if (top.phase !== 'landed') continue;
          const at = surfacePos(m, list);
          if (!at) continue;
          const baseRx = m.balls[0].rx;
          const topY = at.y + m.ys[m.ys.length - 1];
          const maxDx = Math.max(36, Math.max(baseRx, top.rx) + ballR * 1.45);
          const minY = topY - top.ry - ballR * 2.8;
          const maxY = at.y + 18;
          const dx = Math.abs(x - at.x);
          if (dx <= maxDx && y >= minY && y <= maxY) {
            const snapY = topY - top.ry * 0.65 - ballR * 0.6;
            const d = Math.hypot(dx, y - snapY);
            if (d < bestD) {
              bestD = d;
              best = { m, x: at.x, y: snapY, r: top.rx };
            }
          }
        }
        return best;
      }

      function findGrabbable(x, y, list) {
        for (let i = snowmen.length - 1; i >= 0; i--) {
          const m = snowmen[i];
          if (m.air) continue;
          const at = surfacePos(m, list);
          if (!at) continue;
          for (let j = m.balls.length - 1; j >= 0; j--) {
            const b = m.balls[j];
            if (b.phase !== 'landed') continue;
            const cx = at.x;
            const cy = at.y + m.ys[j];
            const single = m.balls.length === 1;
            const lead = single ? Math.min(26, Math.abs(m.slideVx) * 0.12) : 0;
            if (Math.hypot(x - cx, y - cy) <= Math.max(32, b.rx + (single ? 28 : 14) + lead)) {
              return { m, at };
            }
          }
        }
        return null;
      }

      function findSnowSurfaceNear(x, y, list) {
        let best = null;
        let bestDist = Infinity;
        for (const s of list) {
          if (x < s.x + 12 || x > s.x + s.w - 12) continue;
          const topY = surfaceYAt(s, x);
          if (y >= topY - 28 && y <= s.y + 14) {
            const d = Math.abs(y - topY);
            if (d < bestDist) {
              bestDist = d;
              best = s;
            }
          }
        }
        return best;
      }

      function updateSnowman(m, dt, gameDt, list, sLevel) {
        if (m.air) {
          const base = m.balls[0];
          const prevY = m.air.y;
          m.air.vy += 900 * dt;
          m.air.x += m.air.vx * dt;
          m.air.y += m.air.vy * dt;
          if (m.balls.length === 1) base.rot += m.air.vx * dt * 0.04;

          if (m.air.x < base.rx) {
            m.air.x = base.rx;
            m.air.vx = Math.abs(m.air.vx) * 0.45;
          }
          if (m.air.x > ctx.W - base.rx) {
            m.air.x = ctx.W - base.rx;
            m.air.vx = -Math.abs(m.air.vx) * 0.45;
          }

          const impactSpeed = Math.hypot(m.air.vx, m.air.vy);
          if (impactSpeed < 440 && (m.air.throwSpeed || 0) < 440) {
            const hitStack = findStackTarget(m.air.x, m.air.y, base.rx, m, list);
            if (hitStack && hitStack.m !== m.air.noStack && m.air.vy >= 0 && Math.hypot(m.air.x - hitStack.x, m.air.y - hitStack.y) < hitStack.r + base.rx * 1.15) {
              if (stackOnto(hitStack.m, m.balls, m.air.x, m.air.y, list)) {
                const idx = snowmen.indexOf(m);
                if (idx >= 0) snowmen.splice(idx, 1);
                return;
              }
            }
          }

          for (const s of list) {
            if (m.air.x < s.x + 6 || m.air.x > s.x + s.w - 6) continue;
            const sy = surfaceYAt(s, m.air.x);
            if (m.air.vy >= 0 && prevY <= Math.max(sy + 16, s.y + 4) && m.air.y >= sy) {
              const fastHit = impactSpeed > 450 || (m.air.throwSpeed || 0) > 460;
              if (fastHit) {
                splatEntity(m, s, m.air.x, sy, Math.max(impactSpeed, m.air.throwSpeed || 0));
                const idx = snowmen.indexOf(m);
                if (idx >= 0) snowmen.splice(idx, 1);
                return;
              }
              m.key = s.key;
              m.fx = u.clamp((m.air.x - s.x) / s.w, 0.04, 0.96);
              m.anchorDepth = depthAt(s, m.air.x);
              m.cover = 0;
              m.slideVx = m.balls.length === 1 ? m.air.vx * 0.35 : 0;
              m.air = null;
              for (const b of m.balls) { b.squish = 0.85; b.landAge = 0; }
              emitPuff(s.x + m.fx * s.w, sy - 2, 8, 50, 32, 1.4, 3.1);
              return;
            }
          }

          if (m.air && m.air.y > ctx.H + 30) {
            const gSurf = list.find(it => it.isGround);
            if (gSurf) {
              const fastHit = impactSpeed > 450 || (m.air.throwSpeed || 0) > 460;
              if (fastHit) {
                splatEntity(m, gSurf, u.clamp(m.air.x, 20, ctx.W - 20), ctx.H - 4, Math.max(impactSpeed, m.air.throwSpeed || 0));
                const idx = snowmen.indexOf(m);
                if (idx >= 0) snowmen.splice(idx, 1);
                return;
              }
              m.key = 'ground';
              m.fx = u.clamp(m.air.x / Math.max(1, ctx.W), 0.04, 0.96);
              m.anchorDepth = depthAt(gSurf, m.air.x);
              m.air = null;
            }
          }
          return;
        }

        const at = surfacePos(m, list);
        if (!at || !at.s) return;

        if (m.balls.length === 1 && Math.abs(m.slideVx) > 2) {
          const b = m.balls[0];
          const stepX = m.slideVx * dt;
          const nextX = at.x + stepX;

          if (!at.s.isGround && (nextX < at.s.x + 2 || nextX > at.s.x + at.s.w - 2)) {
            m.air = { x: nextX, y: at.y, vx: m.slideVx * 0.8, vy: -30, throwSpeed: Math.abs(m.slideVx) };
            m.slideVx = 0;
            return;
          }

          if (at.s.isGround && (nextX < b.rx || nextX > ctx.W - b.rx)) {
            if (Math.abs(m.slideVx) > 420) {
              splatEntity(m, at.s, u.clamp(nextX, b.rx, ctx.W - b.rx), at.y, Math.abs(m.slideVx));
              const idx = snowmen.indexOf(m);
              if (idx >= 0) snowmen.splice(idx, 1);
              return;
            }
            m.slideVx = -m.slideVx * 0.3;
          } else {
            m.fx = u.clamp((nextX - at.s.x) / at.s.w, 0.02, 0.98);
            const moved = Math.abs(stepX);
            b.rot += stepX / Math.max(6, b.rx);
            const harvested = harvestSnow(at.s, at.x, nextX, Math.max(STEP * 0.9, b.rx * 0.62), moved, b.rx);
            if (harvested > 0) {
              const area = Math.PI * b.rx * b.ry + harvested * SNOW_PACK;
              b.rx = Math.sqrt(area / (Math.PI * 0.89));
              b.ry = b.rx * 0.89;
              recomputeStack(m);
            }
            m.anchorDepth = depthAt(at.s, nextX);
            m.cover = Math.max(0, m.cover - moved * 0.015);
            if (b.rx >= m.burstR) {
              crumbleSnowball(m, at.s, nextX, at.y);
              return;
            }
            m.dustAcc += moved;
            const stress = b.rx > m.burstR * 0.78;
            if (m.dustAcc > (stress ? 9 : 16)) {
              m.dustAcc = 0;
              emitPuff(nextX - Math.sign(stepX || 1) * b.rx * 0.5, at.y - 2, stress ? 4 : 2, stress ? 52 : 32, stress ? 36 : 22, 1.3, stress ? 3.4 : 2.4);
            }
          }
          m.slideVx *= Math.exp(-dt * 4.2);
          if (Math.abs(m.slideVx) < 3) m.slideVx = 0;
        }

        const coverRate = (0.005 + sLevel * 0.02) * gameDt;
        m.cover = Math.min(1, m.cover + coverRate);

        for (const b of m.balls) {
          if (b.phase === 'snap') {
            b.t = Math.min(1, b.t + dt / 0.2);
            if (b.t >= 1) {
              b.phase = 'landed';
              b.squish = 1.05;
              b.landAge = 0;
              for (let j = 0; j < b.idx; j++) {
                m.balls[j].squish = Math.max(m.balls[j].squish, 0.58 / (b.idx - j));
                m.balls[j].landAge = 0;
              }
              emitPuff(at.x, at.y + b.targetY + b.ry * 0.6, 10, 54, 34, 1.5, 3.3);
            }
          } else {
            b.landAge += dt;
            if (b.squish > 0.002) b.squish = Math.max(0, b.squish - dt * 1.45);
          }
        }

        const top = m.balls[m.balls.length - 1];
        if (top.phase === 'landed' && m.balls.length >= 2) {
          m.decoAge += dt;
          if (!m.celebrated && m.decoAge > 0.85) {
            m.celebrated = true;
            m.done = true;
            m.joy = 1;
            m.hop = 1;
            m.wave = 1.2;
            emitPuff(at.x, at.y + m.ys[m.ys.length - 1] - 8, 10, 56, 44, 1.5, 3.2);
          }
        }

        m.joy = Math.max(0, m.joy - dt * 1.1);
        m.hop = Math.max(0, m.hop - dt * 2.2);
        m.wave = Math.max(0, m.wave - dt * 0.9);

        if (m.done) {
          m.nextBlink -= dt;
          if (m.nextBlink <= 0) {
            m.blink = 0.14;
            m.nextBlink = u.rand(2.8, 6.2);
          }
          if (m.blink > 0) m.blink = Math.max(0, m.blink - dt);

          m.nextWave -= dt;
          if (m.nextWave <= 0) {
            m.wave = 1;
            m.nextWave = u.rand(5.5, 11.5);
          }
          if (ptr.active && Math.hypot(ptr.x - at.x, ptr.y - (at.y + m.ys[m.ys.length - 1])) < 54 && m.wave <= 0.1) {
            m.wave = 0.85;
          }
        }
      }

      function applyHoverPush(dt, list) {
        if (!ptr.active || drag) return;

        let overBall = false;
        let pushedExisting = false;
        const fresh = performance.now() - ptr.lastMs < Math.min(120, Math.max(40, ptr.gapMs * 2.5));
        const pvx = fresh ? ptr.vx : 0;
        const absVx = Math.abs(pvx);
        const absVy = fresh ? Math.abs(ptr.vy) : 0;

        for (const m of snowmen) {
          if (m.air || m.balls.length !== 1) continue;
          const b = m.balls[0];
          if (b.phase !== 'landed') continue;
          const at = surfacePos(m, list);
          if (!at) continue;
          const dx = at.x - ptr.x;
          const dy = at.y + b.targetY - ptr.y;
          const gap = Math.abs(dx);
          const contact = b.rx + 6;

          if (Math.abs(dy) > b.ry + 18 || gap > contact + 60) continue;
          overBall = true;

          if (absVx >= 55 && dx * pvx > 0 && absVx > absVy * 0.9 && gap <= contact + 22) {
            const dir = pvx > 0 ? 1 : -1;
            const catchUp = (contact - gap) * 14;
            const targetVx = u.clamp(pvx + dir * catchUp, -420, 420);
            m.slideVx = u.lerp(m.slideVx, targetVx, Math.min(1, dt * 22));
            pushedExisting = true;
          } else {
            m.slideVx *= Math.exp(-dt * 45);
          }
        }

        if (overBall || pushedExisting) {
          ptr.plowDist = 0;
          ptr.plowSnow = 0;
          ptr.plowStep = 0;
          return;
        }

        const surf = findSnowSurfaceNear(ptr.x, ptr.y, list);
        if (!surf) {
          ptr.plowDist *= Math.max(0, 1 - dt * 5);
          ptr.plowSnow *= Math.max(0, 1 - dt * 5);
          ptr.plowStep = 0;
          return;
        }
        const nearbyBall = snowmen.some(m => {
          if (m.air || m.key !== surf.key) return false;
          const bx = surf.x + m.fx * surf.w;
          return Math.abs(bx - ptr.x) < Math.max(46, m.balls[0].rx + 34);
        });
        if (nearbyBall) {
          ptr.plowDist = 0;
          ptr.plowSnow = 0;
          ptr.plowStep = 0;
          return;
        }

        if (ptr.plowStep > 0.5 && ptr.plowKey === surf.key) {
          const fromX = ptr.plowFromX > -900 ? ptr.plowFromX : ptr.x - ptr.plowDir * ptr.plowStep;
          const scooped = harvestSnow(surf, fromX, ptr.x, STEP * 1.15, ptr.plowStep, 8);
          ptr.plowStep = 0;
          ptr.plowFromX = ptr.x;
          if (scooped > 0) ptr.plowSnow += scooped;
          else ptr.plowDist = Math.min(ptr.plowDist, 28);
        }

        if (ptr.plowDist > 42 && ptr.plowSnow >= 38) {
          const dir = ptr.plowDir;
          const initR = u.clamp(Math.sqrt((ptr.plowSnow * 0.42) / (Math.PI * 0.89)), 7.2, 10.5);
          ptr.plowDist = 0;
          ptr.plowSnow = 0;
          const spawnX = u.clamp(ptr.x + dir * 20, surf.x + 14, surf.x + surf.w - 14);
          if (snowmen.length >= 28) snowmen.shift();
          const nb = createLooseBall(surf, (spawnX - surf.x) / surf.w, initR, 0, Math.random() * 100, u.clamp(dir * Math.max(70, absVx * 0.45), -180, 180));
          snowmen.push(nb);
          emitPuff(spawnX, surfaceYAt(surf, spawnX) - 2, 5, 38, 24, 1.3, 2.5);
        }
      }

      function update(dt, gameDt) {
        ptr.vx *= Math.exp(-dt * 11);
        ptr.vy *= Math.exp(-dt * 11);

        const sLevel = storm();
        const prog = layerProgress();
        const want = Math.round((74 + 175 * sLevel) * Math.min(1.5, ctx.W / 1200) * (ctx.reduced ? 0.35 : 1));
        while (flakes.length < want) flakes.push(makeFlake(flakes.length < 44 && ctx.now < 0.2));

        const list = targets();
        const wind = Math.sin(ctx.now * 0.32) * (10 + 28 * sLevel);

        for (let i = flakes.length - 1; i >= 0; i--) {
          const f = flakes[i];
          const prevY = f.y;
          const speedScale = 0.65 + f.depth * 0.75;
          f.y += (26 + f.r * 13) * speedScale * (1 + sLevel * 0.55) * dt;
          f.x += (Math.sin(ctx.now * 1.1 + f.phase) * (10 + f.depth * 12) + wind * speedScale) * dt;
          f.rot += f.spin * dt;
          if (f.x < -10) f.x += ctx.W + 20;
          if (f.x > ctx.W + 10) f.x -= ctx.W + 20;

          let landed = f.y > ctx.H;
          if (!landed) {
            for (const m of snowmen) {
              if (m.air) continue;
              const at = surfacePos(m, list);
              if (!at) continue;
              const topB = m.balls[m.balls.length - 1];
              const headY = at.y + m.ys[m.ys.length - 1] - topB.ry * 0.7;
              if (Math.abs(f.x - at.x) < topB.rx * 0.95 && prevY <= headY && f.y >= headY && Math.random() < 0.45) {
                m.cover = Math.min(1, m.cover + 0.035);
                landed = true;
                break;
              }
            }
          }
          if (!landed) {
            for (const s of list) {
              const pad = s.isGround ? 0 : s.radius * 0.25;
              if (f.x < s.x + pad || f.x > s.x + s.w - pad) continue;
              const p = pile(s.key, s.w);
              const col = u.clamp(Math.round((f.x - s.x) / STEP), 0, p.length - 1);
              const top = s.y - (p[col] || 0);
              const capHere = prog * LAYER * (s.isGround ? 1.55 : 1.15);
              if (prevY <= top && f.y >= top && Math.random() < 0.62) {
                addSnow(p, col, 1.05 + f.r * 0.28, capHere * 1.45);
                landed = true;
                break;
              }
            }
          }
          if (landed) {
            if (flakes.length > want) flakes.splice(i, 1);
            else Object.assign(f, makeFlake(false));
          }
        }

        for (const s of list) {
          const p = pile(s.key, s.w);
          const prof = getProfile(s.key);
          const rate = (0.14 + sLevel * 0.68) * gameDt;
          const capBase = prog * LAYER * (s.isGround ? 1.45 : 1.05);
          for (let i = 0; i < p.length; i++) {
            const frac = i / Math.max(1, p.length - 1);
            const distEdge = Math.min(i, p.length - 1 - i);
            const edge = s.isGround ? 1 : u.clamp(distEdge / 3.8 + 0.12, 0.12, 1);
            let pocket = 0;
            for (const bd of prof.bands) {
              const active = u.clamp((prog - bd.unlock) / 0.8, 0, 1);
              if (active <= 0) continue;
              const df = (frac - bd.center) / bd.width;
              pocket += Math.exp(-df * df) * bd.weight * active;
            }
            const ridge = 0.34
              + 0.24 * Math.sin(i * prof.f1 + prof.p1)
              + 0.16 * Math.cos(i * prof.f2 + prof.p2)
              + 0.08 * Math.sin(i * prof.f3 + prof.p3)
              + prof.skew * (frac - 0.5)
              + pocket * 0.42;
            const limit = Math.max(1.5, capBase * edge * u.clamp(ridge, 0.16, 1.65));
            if (p[i] < limit) {
              p[i] = Math.min(limit, p[i] + rate * (0.28 + Math.random() * 0.95));
            }
          }
          for (let i = 1; i < p.length - 1; i++) {
            const avg = (p[i - 1] + p[i + 1]) * 0.5;
            const diff = avg - p[i];
            if (Math.abs(diff) > 3.2) {
              p[i] += diff * Math.min(0.4, dt * 1.4);
            }
          }
        }

        for (const key of piles.keys()) {
          if (key !== 'ground' && !key.isConnected) {
            piles.delete(key);
            profiles.delete(key);
          }
        }

        applyHoverPush(dt, list);

        for (let i = snowmen.length - 1; i >= 0; i--) {
          const m = snowmen[i];
          if (!m) continue;
          if (!m.air && m.key !== 'ground' && !m.key.isConnected) {
            snowmen.splice(i, 1);
            continue;
          }
          updateSnowman(m, dt, gameDt, list, sLevel);
        }

        if (drag && drag.active) {
          drag.x += (drag.tx - drag.x) * Math.min(1, dt * 24);
          drag.y += (drag.ty - drag.y) * Math.min(1, dt * 24);
          drag.vx *= Math.exp(-dt * 14);
          drag.vy *= Math.exp(-dt * 14);
          setCursor('grabbing');
        } else if (ptr.active) {
          const hit = findGrabbable(ptr.x, ptr.y, list);
          setCursor(hit ? 'grab' : '');
        } else {
          setCursor('');
        }

        for (let i = puffs.length - 1; i >= 0; i--) {
          const q = puffs[i];
          q.vy += 98 * dt;
          q.vx *= Math.max(0, 1 - dt * 1.8);
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.life -= dt * q.decay;
          if (q.life <= 0) puffs.splice(i, 1);
        }

        for (let i = props.length - 1; i >= 0; i--) {
          const pr = props[i];
          if (pr.y < pr.floorY) {
            pr.vy += 580 * dt;
            pr.x += pr.vx * dt;
            pr.y = Math.min(pr.floorY, pr.y + pr.vy * dt);
            pr.rot += pr.vrot * dt;
          } else {
            pr.vx *= Math.max(0, 1 - dt * 6);
            pr.life -= dt * 0.24;
          }
          if (pr.life <= 0) props.splice(i, 1);
        }
      }

      function traceOrganicBall(g, rx, ry, seed) {
        const pts = 20;
        g.beginPath();
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2;
          const bump = 1 + 0.028 * Math.sin(a * 3 + seed) + 0.018 * Math.cos(a * 5 - seed * 1.3);
          const px = Math.cos(a) * rx * bump;
          const py = Math.sin(a) * ry * bump;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
      }

      function fillOrganicBall(g, rx, ry, seed, dark, grain, strokeLight, stressRatio) {
        g.save();
        if (!dark && strokeLight) {
          g.shadowColor = 'rgba(72,92,114,0.22)';
          g.shadowBlur = 5;
          g.shadowOffsetY = 1.5;
        }
        traceOrganicBall(g, rx, ry, seed);
        const grad = g.createRadialGradient(-rx * 0.28, -ry * 0.32, rx * 0.12, 0, 0, Math.max(rx, ry) * 1.15);
        if (dark) {
          grad.addColorStop(0, '#FBFBF8');
          grad.addColorStop(0.68, '#F0EFEA');
          grad.addColorStop(1, '#DFDDD5');
        } else {
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.66, '#F5F7FA');
          grad.addColorStop(1, '#DDE5EE');
        }
        g.fillStyle = grad;
        g.fill();
        g.restore();

        if (grain) {
          g.save();
          traceOrganicBall(g, rx, ry, seed);
          g.clip();
          g.fillStyle = grain;
          g.fillRect(-rx * 1.2, -ry * 1.2, rx * 2.4, ry * 2.4);
          g.restore();
        }

        if (stressRatio > 0) {
          g.save();
          traceOrganicBall(g, rx, ry, seed);
          g.clip();
          g.strokeStyle = dark
            ? `rgba(110,106,98,${(0.24 + stressRatio * 0.34).toFixed(3)})`
            : `rgba(126,144,166,${(0.26 + stressRatio * 0.36).toFixed(3)})`;
          g.lineWidth = Math.max(1, rx * 0.028);
          g.lineCap = 'round';
          for (let k = 0; k < 3; k++) {
            const a = seed * 1.7 + k * 2.15;
            const r0 = rx * 0.18;
            const r1 = rx * (0.48 + stressRatio * 0.34);
            const midA = a + 0.22 * (k % 2 ? 1 : -1);
            g.beginPath();
            g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.9);
            g.lineTo(Math.cos(midA) * (r0 + r1) * 0.5, Math.sin(midA) * (r0 + r1) * 0.45);
            g.lineTo(Math.cos(a - 0.15) * r1, Math.sin(a - 0.15) * r1 * 0.9);
            g.stroke();
          }
          g.restore();
        }

        if (!dark && strokeLight) {
          traceOrganicBall(g, rx, ry, seed);
          g.strokeStyle = 'rgba(118,140,164,0.28)';
          g.lineWidth = 0.85;
          g.stroke();
        }
      }

      function traceWaistFillet(g, pLow, bLow, pHigh, bHigh) {
        const wLow = bLow.rx * 0.86;
        const wHigh = bHigh.rx * 0.84;
        const yLow = pLow.by - bLow.ry * 0.22;
        const yHigh = pHigh.by + bHigh.ry * 0.22;
        const yMid = (yLow + yHigh) * 0.5;
        const cxMid = (pLow.bx + pHigh.bx) * 0.5;
        const pinch = Math.min(wLow, wHigh) * 0.78;
        g.beginPath();
        g.moveTo(pLow.bx - wLow, yLow);
        g.quadraticCurveTo(cxMid - pinch, yMid, pHigh.bx - wHigh, yHigh);
        g.lineTo(pHigh.bx + wHigh, yHigh);
        g.quadraticCurveTo(cxMid + pinch, yMid, pLow.bx + wLow, yLow);
        g.closePath();
      }

      function drawFusedBody(g, m, positions, landed, dark, grain) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const i of landed) {
          const b = m.balls[i];
          const pos = positions[i];
          const padX = b.rx * Math.max(1, pos.sx) * 1.15 + 10;
          const padY = b.ry * Math.max(1, pos.sy) * 1.15 + 10;
          if (pos.bx - padX < minX) minX = pos.bx - padX;
          if (pos.bx + padX > maxX) maxX = pos.bx + padX;
          if (pos.by - padY < minY) minY = pos.by - padY;
          if (pos.by + padY > maxY) maxY = pos.by + padY;
        }
        const bw = Math.ceil(maxX - minX);
        const bh = Math.ceil(maxY - minY);
        const dpr = Math.min(devicePixelRatio || 1, 2);
        const needW = Math.ceil(bw * dpr);
        const needH = Math.ceil(bh * dpr);
        if (bodyCanvas.width < needW) bodyCanvas.width = Math.max(needW, 256);
        if (bodyCanvas.height < needH) bodyCanvas.height = Math.max(needH, 320);

        bodyCtx.setTransform(1, 0, 0, 1, 0, 0);
        bodyCtx.clearRect(0, 0, needW + 2, needH + 2);
        bodyCtx.setTransform(dpr, 0, 0, dpr, -minX * dpr, -minY * dpr);

        bodyCtx.globalCompositeOperation = 'source-over';
        bodyCtx.fillStyle = dark ? '#EEEDE7' : '#F8FAFC';
        for (let k = 0; k < landed.length; k++) {
          const i = landed[k];
          const b = m.balls[i];
          const pos = positions[i];
          if (k > 0) {
            const pi = landed[k - 1];
            traceWaistFillet(bodyCtx, positions[pi], m.balls[pi], pos, b);
            bodyCtx.fill();
          }
          bodyCtx.save();
          bodyCtx.translate(pos.bx, pos.by);
          bodyCtx.rotate(pos.rot);
          bodyCtx.scale(pos.sx, pos.sy);
          traceOrganicBall(bodyCtx, b.rx, b.ry, b.seed);
          bodyCtx.fill();
          bodyCtx.restore();
        }

        bodyCtx.globalCompositeOperation = 'source-atop';
        const bodyGrad = bodyCtx.createLinearGradient(minX, minY, maxX, maxY);
        if (dark) {
          bodyGrad.addColorStop(0, 'rgba(255,255,252,0.55)');
          bodyGrad.addColorStop(0.58, 'rgba(240,239,233,0.12)');
          bodyGrad.addColorStop(1, 'rgba(182,179,169,0.44)');
        } else {
          bodyGrad.addColorStop(0, 'rgba(255,255,255,0.75)');
          bodyGrad.addColorStop(0.58, 'rgba(240,245,250,0.18)');
          bodyGrad.addColorStop(1, 'rgba(192,206,222,0.52)');
        }
        bodyCtx.fillStyle = bodyGrad;
        bodyCtx.fillRect(minX, minY, bw, bh);

        for (const i of landed) {
          const b = m.balls[i];
          const pos = positions[i];
          const r = Math.max(b.rx, b.ry);
          const hi = bodyCtx.createRadialGradient(
            pos.bx - b.rx * 0.3, pos.by - b.ry * 0.32, r * 0.08,
            pos.bx - b.rx * 0.1, pos.by - b.ry * 0.1, r * 1.05
          );
          hi.addColorStop(0, dark ? 'rgba(255,255,252,0.42)' : 'rgba(255,255,255,0.68)');
          hi.addColorStop(0.55, 'rgba(255,255,255,0)');
          hi.addColorStop(1, dark ? 'rgba(168,164,154,0.22)' : 'rgba(176,194,214,0.26)');
          bodyCtx.fillStyle = hi;
          bodyCtx.beginPath();
          bodyCtx.arc(pos.bx, pos.by, r * 1.12, 0, Math.PI * 2);
          bodyCtx.fill();
        }

        if (grain) {
          bodyCtx.fillStyle = grain;
          bodyCtx.fillRect(minX, minY, bw, bh);
        }
        bodyCtx.globalCompositeOperation = 'source-over';

        g.save();
        if (!dark) {
          g.shadowColor = 'rgba(72,92,114,0.26)';
          g.shadowBlur = 5.5;
          g.shadowOffsetX = 0;
          g.shadowOffsetY = 1.5;
        }
        g.drawImage(bodyCanvas, 0, 0, needW, needH, minX, minY, bw, bh);
        g.restore();
      }

      function drawHeadSnowCap(g, rx, ry, cover, dark) {
        if (cover < 0.08) return;
        const t = u.clamp((cover - 0.08) / 0.92, 0, 1);
        const capW = rx * (0.54 + 0.24 * t);
        const topY = -ry * (0.98 + 0.16 * t);
        const sideY = -ry * (0.62 - 0.12 * t);
        const midY = sideY - ry * 0.05;
        g.save();
        g.beginPath();
        g.moveTo(-capW, sideY);
        g.bezierCurveTo(-capW * 0.88, topY * 0.96, -capW * 0.36, topY, 0, topY);
        g.bezierCurveTo(capW * 0.36, topY, capW * 0.88, topY * 0.96, capW, sideY);
        g.quadraticCurveTo(capW * 0.56, sideY + ry * 0.09, capW * 0.22, midY + ry * 0.06);
        g.quadraticCurveTo(0, midY + ry * 0.12, -capW * 0.24, midY + ry * 0.05);
        g.quadraticCurveTo(-capW * 0.58, sideY + ry * 0.09, -capW, sideY);
        g.closePath();

        const grad = g.createLinearGradient(0, topY, 0, sideY + ry * 0.12);
        if (dark) {
          grad.addColorStop(0, '#FCFBF7');
          grad.addColorStop(0.72, '#F3F2ED');
          grad.addColorStop(1, '#E7E5DE');
        } else {
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.72, '#F7F9FC');
          grad.addColorStop(1, '#E9EFF6');
        }
        g.shadowColor = dark ? 'rgba(60,56,50,0.1)' : 'rgba(92,114,138,0.12)';
        g.shadowBlur = 2.2;
        g.shadowOffsetY = 0.8;
        g.fillStyle = grad;
        g.fill();
        g.restore();
      }

      function drawTwigArm(g, dir, len, waveAng, dark, thickness) {
        g.save();
        g.rotate(waveAng * dir);
        g.strokeStyle = dark ? '#514C45' : '#5B4E44';
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.lineWidth = thickness || 2.3;
        const ex = dir * len;
        const ey = -len * 0.56;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(dir * len * 0.52, -len * 0.14, ex, ey);
        g.stroke();

        g.lineWidth = (thickness || 2.3) * 0.72;
        g.beginPath();
        g.moveTo(ex * 0.72, ey * 0.68);
        g.lineTo(ex * 0.72 + dir * 2.2, ey * 0.68 - 5.2);
        g.moveTo(ex * 0.82, ey * 0.82);
        g.lineTo(ex * 0.82 + dir * 4.8, ey * 0.82 + 1.6);
        g.stroke();
        g.restore();
      }

      function drawScarf(g, neckX, neckY, neckRx, prog, side, windOffset, hue, dark) {
        if (prog <= 0.01) return;
        const wrapP = u.clamp(prog / 0.65, 0, 1);
        const tailP = u.clamp((prog - 0.42) / 0.58, 0, 1);
        const halfW = neckRx * 0.98;
        const bandH = Math.max(4.4, neckRx * 0.42);
        const startX = neckX - halfW;
        const endX = u.lerp(neckX - halfW, neckX + halfW, u.easeOutCubic(wrapP));
        const midX = (startX + endX) * 0.5;
        const dip = bandH * 0.45 * wrapP;

        g.save();
        if (tailP > 0.01) {
          const tx = neckX + side * halfW * 0.44;
          const tailLen = Math.max(11, neckRx * 1.2) * u.easeOutCubic(tailP);
          const twTop = bandH * 0.62;
          const twBot = bandH * 0.86;
          const sway = windOffset * tailP;

          g.save();
          g.shadowColor = dark ? 'rgba(20,16,14,0.22)' : 'rgba(72,88,108,0.18)';
          g.shadowBlur = 3;
          g.shadowOffsetY = 1.5;
          g.fillStyle = '#BF5A3B';
          g.beginPath();
          g.moveTo(tx - twTop * 0.5, neckY + bandH * 0.15);
          g.quadraticCurveTo(tx - twTop * 0.42 + sway * 0.42, neckY + bandH * 0.25 + tailLen * 0.55, tx - twBot * 0.5 + sway, neckY + bandH * 0.2 + tailLen);
          g.lineTo(tx + twBot * 0.5 + sway, neckY + bandH * 0.1 + tailLen);
          g.quadraticCurveTo(tx + twTop * 0.55 + sway * 0.45, neckY + bandH * 0.25 + tailLen * 0.55, tx + twTop * 0.5, neckY + bandH * 0.15);
          g.closePath();
          g.fill();
          g.restore();

          g.fillStyle = 'rgba(70,26,14,0.18)';
          g.beginPath();
          g.ellipse(tx, neckY + bandH * 0.42, twTop * 0.55, bandH * 0.18, 0, 0, Math.PI * 2);
          g.fill();
        }

        const topL = neckY - bandH * 0.48;
        const botL = neckY + bandH * 0.34;
        const capR = bandH * 0.42;

        g.save();
        g.shadowColor = dark ? 'rgba(20,16,14,0.26)' : 'rgba(66,84,104,0.2)';
        g.shadowBlur = 3.5;
        g.shadowOffsetY = 1.5;
        const grad = g.createLinearGradient(0, topL, 0, botL + dip);
        grad.addColorStop(0, '#E3805E');
        grad.addColorStop(0.55, hue);
        grad.addColorStop(1, '#BE593A');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(startX + capR * 0.4, topL);
        g.quadraticCurveTo(midX, topL + dip, endX - capR * 0.4, topL);
        g.quadraticCurveTo(endX + capR * 0.65, neckY - bandH * 0.05, endX - capR * 0.3, botL);
        g.quadraticCurveTo(midX, botL + dip * 1.15, startX + capR * 0.3, botL);
        g.quadraticCurveTo(startX - capR * 0.65, neckY - bandH * 0.05, startX + capR * 0.4, topL);
        g.closePath();
        g.fill();
        g.restore();

        g.strokeStyle = 'rgba(255,232,216,0.34)';
        g.lineWidth = Math.max(1, bandH * 0.18);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(startX + capR, topL + bandH * 0.22);
        g.quadraticCurveTo(midX, topL + dip + bandH * 0.22, endX - capR, topL + bandH * 0.22);
        g.stroke();

        if (tailP > 0.25) {
          const kx = neckX + side * halfW * 0.44;
          const ky = neckY + dip * 0.55;
          g.fillStyle = hue;
          g.beginPath();
          g.ellipse(kx, ky, bandH * 0.56, bandH * 0.46, side * 0.15, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(255,232,216,0.28)';
          g.lineWidth = 0.9;
          g.beginPath();
          g.arc(kx, ky, bandH * 0.34, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
        }
        g.restore();
      }

      function drawSnowmanBody(g, m, x, y, dark, grain, wind, carriedTilt) {
        const swayBase = m.air || carriedTilt ? 0 : Math.sin(ctx.now * 1.55 + m.seed) * 0.022;
        const hopY = m.hop > 0 ? -Math.sin(m.hop * Math.PI) * 11 * m.scale : 0;

        g.save();
        g.translate(x, y + hopY);
        if (carriedTilt) g.rotate(carriedTilt);

        const baseBall = m.balls[0];
        if (!m.air && !carriedTilt && baseBall && baseBall.phase === 'landed') {
          g.fillStyle = dark ? 'rgba(12,12,16,0.28)' : 'rgba(65,92,124,0.16)';
          g.beginPath();
          g.ellipse(0, 1.5, baseBall.rx * 0.96, 3.6, 0, 0, Math.PI * 2);
          g.fill();
        }

        const count = m.balls.length;
        const armIdx = count >= 3 ? count - 2 : 0;
        const headIdx = count - 1;
        const decorated = count >= 2 && m.balls[headIdx].phase === 'landed';
        const armP = decorated ? u.clamp((m.decoAge - 0.08) / 0.34, 0, 1) : 0;
        const eyeP = decorated ? u.clamp((m.decoAge - 0.25) / 0.22, 0, 1) : 0;
        const noseP = decorated ? u.clamp((m.decoAge - 0.38) / 0.25, 0, 1) : 0;
        const scarfP = decorated && m.hasScarf ? u.clamp((m.decoAge - 0.54) / 0.42, 0, 1) : 0;

        const positions = [];
        for (let i = 0; i < count; i++) {
          const b = m.balls[i];
          let bx = 0;
          let by = b.targetY;
          let sx = 1;
          let sy = 1;
          let rot = b.rot;

          if (b.phase === 'snap') {
            const p = u.easeOutCubic(b.t);
            bx = u.lerp(b.startX, 0, p);
            by = u.lerp(b.startY, b.targetY, p) - Math.sin(p * Math.PI) * 8;
            rot = b.rot * (1 - p);
          } else if (!m.air && !carriedTilt) {
            const spring = Math.sin(b.landAge * 17) * Math.exp(-b.landAge * 5.2) * b.squish;
            sx = 1 + spring * 0.22;
            sy = 1 - spring * 0.19;
            bx = swayBase * (i * i) * 14;
            by = b.targetY + (1 - sy) * b.ry * 0.5;
            rot = count === 1 ? b.rot : swayBase * i * 0.6;
          } else {
            rot = count === 1 ? b.rot : 0;
          }
          positions.push({ bx, by, sx, sy, rot });
        }

        if (armP > 0.01 && positions[armIdx]) {
          const ap = positions[armIdx];
          const armBall = m.balls[armIdx];
          const sArm = u.easeOutBack(armP);
          const waveBase = carriedTilt ? Math.sin(ctx.now * 18) * 0.32 : Math.sin(ctx.now * 3.1 + m.seed) * 0.06;
          const waveExtra = m.wave > 0 ? Math.sin(ctx.now * 16) * 0.36 * Math.min(1, m.wave) : 0;
          const len = Math.max(11, armBall.rx * (count === 2 ? 0.92 : 1.08)) * sArm;
          const armThick = u.clamp(armBall.rx * 0.16, 2.0, 4.2);
          [-1, 1].forEach(d => {
            g.save();
            g.translate(ap.bx + d * armBall.rx * 0.84, ap.by - armBall.ry * 0.1);
            drawTwigArm(g, d, len, waveBase + waveExtra, dark, armThick);
            g.restore();
          });
        }

        const landed = [];
        const snapping = [];
        for (let i = 0; i < count; i++) {
          if (m.balls[i].phase === 'landed') landed.push(i);
          else snapping.push(i);
        }

        if (landed.length >= 2) {
          drawFusedBody(g, m, positions, landed, dark, grain);
        } else if (landed.length === 1) {
          const idx0 = landed[0];
          const b = m.balls[idx0];
          const pos = positions[idx0];
          const stressRatio = count === 1 && m.burstR ? u.clamp((b.rx - m.burstR * 0.78) / (m.burstR * 0.22), 0, 1) : 0;
          g.save();
          g.translate(pos.bx, pos.by);
          g.rotate(pos.rot);
          g.scale(pos.sx, pos.sy);
          fillOrganicBall(g, b.rx, b.ry, b.seed, dark, grain, true, stressRatio);
          g.restore();
        }

        for (const i of snapping) {
          const b = m.balls[i];
          const pos = positions[i];
          g.save();
          g.translate(pos.bx, pos.by);
          g.rotate(pos.rot);
          g.scale(pos.sx, pos.sy);
          fillOrganicBall(g, b.rx, b.ry, b.seed, dark, grain, true, 0);
          g.restore();
        }

        if (count >= 3 && scarfP > 0.01 && positions[armIdx] && positions[headIdx]) {
          const ap = positions[armIdx];
          const ab = m.balls[armIdx];
          const hp = positions[headIdx];
          const hb = m.balls[headIdx];
          const neckX = ap.bx * 0.42 + hp.bx * 0.58;
          const neckY = (ap.by - ab.ry * 0.62 + hp.by + hb.ry * 0.62) * 0.5;
          const neckRx = Math.min(ab.rx, hb.rx);
          const flutter = Math.sin(ctx.now * 2.8 + m.seed) * 2.2 + wind * 0.07;
          drawScarf(g, neckX, neckY, neckRx, scarfP, m.scarfSide, flutter, m.scarfHue, dark);
        }

        if (decorated && positions[headIdx]) {
          const hp = positions[headIdx];
          const hb = m.balls[headIdx];
          let lookShift = m.facing * hb.rx * 0.16;
          if (ptr.active && Math.hypot(ptr.x - x, ptr.y - (y + hp.by)) < 180) {
            lookShift = u.clamp((ptr.x - x) / 140, -1, 1) * hb.rx * 0.2;
          }

          g.save();
          g.translate(hp.bx, hp.by);
          g.rotate(swayBase * (headIdx + 0.8));

          if (eyeP > 0.01) {
            const es = u.easeOutBack(eyeP);
            const blinkY = m.blink > 0 ? 0.18 : 1;
            const eyeR = Math.max(1.35, hb.rx * 0.155) * es;
            g.fillStyle = '#252422';
            [-1, 1].forEach(d => {
              const ex = lookShift + d * hb.rx * 0.32;
              const ey = -hb.ry * 0.14;
              g.save();
              g.translate(ex, ey);
              g.scale(1, blinkY);
              g.beginPath();
              g.arc(0, 0, eyeR, 0, Math.PI * 2);
              g.fill();
              g.restore();
            });
          }

          if (noseP > 0.01) {
            const ns = u.easeOutBack(noseP);
            const ny = hb.ry * 0.12;
            g.save();
            g.translate(lookShift, ny);
            g.scale(ns, ns);
            if (m.facing === 0) {
              g.fillStyle = '#DD7145';
              g.beginPath();
              g.ellipse(0, 0.4, hb.rx * 0.21, hb.rx * 0.16, 0, 0, Math.PI * 2);
              g.fill();
              g.fillStyle = '#F0976E';
              g.beginPath();
              g.arc(-0.5, -0.3, hb.rx * 0.08, 0, Math.PI * 2);
              g.fill();
            } else {
              const dir = m.facing;
              const nLen = hb.rx * 0.92;
              const nH = Math.max(2.0, hb.rx * 0.17);
              g.fillStyle = '#DD7145';
              g.beginPath();
              g.moveTo(-dir * 0.5, -nH);
              g.quadraticCurveTo(dir * nLen * 0.55, -nH * 0.55, dir * nLen, 0.5);
              g.quadraticCurveTo(dir * nLen * 0.5, nH * 1.05, -dir * 0.5, nH);
              g.closePath();
              g.fill();
              g.strokeStyle = '#F19B73';
              g.lineWidth = Math.max(0.8, nH * 0.36);
              g.beginPath();
              g.moveTo(0, -nH * 0.5);
              g.lineTo(dir * nLen * 0.72, 0.1);
              g.stroke();
            }
            g.restore();
          }

          drawHeadSnowCap(g, hb.rx, hb.ry, m.cover, dark);
          g.restore();
        } else if (count === 1 && positions[0] && m.cover > 0.08) {
          g.save();
          g.translate(positions[0].bx, positions[0].by);
          drawHeadSnowCap(g, m.balls[0].rx, m.balls[0].ry, m.cover, dark);
          g.restore();
        }

        g.restore();
      }

      function drawSnowmanClipped(g, m, at, dark, grain, wind) {
        if (!at.s || at.buried <= 1.5) {
          drawSnowmanBody(g, m, at.x, at.y, dark, grain, wind, 0);
          return;
        }
        const s = at.s;
        const p = pile(s.key, s.w);
        g.save();
        g.beginPath();
        g.rect(0, 0, ctx.W, ctx.H);
        const inset = s.isGround ? 0 : Math.min(s.radius * 0.35, 6);
        const usableW = Math.max(8, s.w - inset * 2);
        const xAt = i => s.x + inset + (i / (p.length - 1)) * usableW;
        const yAt = i => s.y - p[i] + 2;
        g.moveTo(s.x + inset * 0.4, s.y + 12);
        g.quadraticCurveTo(s.x + inset * 0.5, yAt(0), xAt(0), yAt(0));
        for (let i = 0; i < p.length - 1; i++) {
          const x0 = xAt(i);
          const y0 = yAt(i);
          const x1 = xAt(i + 1);
          const y1 = yAt(i + 1);
          g.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
        }
        const lastX = xAt(p.length - 1);
        const lastY = yAt(p.length - 1);
        g.lineTo(lastX, lastY);
        g.quadraticCurveTo(s.x + s.w - inset * 0.5, lastY, s.x + s.w - inset * 0.4, s.y + 12);
        g.closePath();
        g.clip('evenodd');
        drawSnowmanBody(g, m, at.x, at.y, dark, grain, wind, 0);
        g.restore();
      }

      function traceSmoothDrift(g, s, p, scale, baseOffset) {
        const inset = s.isGround ? 0 : Math.min(s.radius * 0.35, 6);
        const usableW = Math.max(8, s.w - inset * 2);
        const xAt = i => s.x + inset + (i / (p.length - 1)) * usableW;
        const yAt = i => s.y - p[i] * scale;
        const bAt = i => s.y + Math.min(baseOffset, p[i] * 0.45);

        g.beginPath();
        g.moveTo(s.x + inset * 0.4, bAt(0));
        g.quadraticCurveTo(s.x + inset * 0.5, yAt(0), xAt(0), yAt(0));
        for (let i = 0; i < p.length - 1; i++) {
          const x0 = xAt(i);
          const y0 = yAt(i);
          const x1 = xAt(i + 1);
          const y1 = yAt(i + 1);
          g.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
        }
        const lastIdx = p.length - 1;
        const lastX = xAt(lastIdx);
        const lastY = yAt(lastIdx);
        g.lineTo(lastX, lastY);
        g.quadraticCurveTo(s.x + s.w - inset * 0.5, lastY, s.x + s.w - inset * 0.4, bAt(lastIdx));
        for (let i = lastIdx; i >= 0; i--) {
          g.lineTo(xAt(i), bAt(i));
        }
        g.closePath();
      }

      function strokeDriftCrest(g, s, p) {
        const inset = s.isGround ? 0 : Math.min(s.radius * 0.35, 6);
        const usableW = Math.max(8, s.w - inset * 2);
        const xAt = i => s.x + inset + (i / (p.length - 1)) * usableW;
        const yAt = i => s.y - p[i];
        let pen = false;
        g.beginPath();
        for (let i = 0; i < p.length - 1; i++) {
          if (p[i] < 0.35 && p[i + 1] < 0.35) {
            pen = false;
            continue;
          }
          const x0 = xAt(i);
          const y0 = yAt(i);
          const x1 = xAt(i + 1);
          const y1 = yAt(i + 1);
          if (!pen) {
            g.moveTo(x0, y0);
            pen = true;
          }
          g.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
        }
        g.stroke();
      }

      function drawPile(g, s, p, dark, grain) {
        let deepest = 0;
        for (let i = 0; i < p.length; i++) if (p[i] > deepest) deepest = p[i];
        if (deepest < 0.45) return;

        const baseDrop = s.isGround ? 4 : Math.min(5, 2 + deepest * 0.1);
        g.save();
        g.shadowColor = dark ? 'rgba(0,0,0,0.34)' : 'rgba(72,92,114,0.2)';
        g.shadowBlur = dark ? 7 : 8;
        g.shadowOffsetY = s.isGround ? -1 : 3;

        traceSmoothDrift(g, s, p, 1, baseDrop);
        const grad = g.createLinearGradient(0, s.y - deepest - 2, 0, s.y + baseDrop);
        if (dark) {
          grad.addColorStop(0, '#F7F6F1');
          grad.addColorStop(0.65, '#ECEAE3');
          grad.addColorStop(1, '#DBD9D1');
        } else {
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.62, '#F4F7FA');
          grad.addColorStop(1, '#DCE5EF');
        }
        g.fillStyle = grad;
        g.fill();
        g.restore();

        if (grain) {
          g.save();
          traceSmoothDrift(g, s, p, 1, baseDrop);
          g.clip();
          g.fillStyle = grain;
          g.fillRect(s.x, s.y - deepest - 4, s.w, deepest + baseDrop + 8);
          if (deepest > LAYER * 0.95) {
            const layersDone = Math.min(4, Math.floor(deepest / LAYER));
            for (let l = 1; l <= layersDone; l++) {
              const frac = 1 - (l * LAYER * 0.85) / (deepest + 4);
              if (frac <= 0.1) continue;
              traceSmoothDrift(g, s, p, frac, baseDrop);
              g.fillStyle = dark ? 'rgba(170,166,156,0.14)' : 'rgba(154,174,196,0.14)';
              g.fill();
            }
          }
          g.restore();
        }

        if (!dark) {
          g.save();
          g.strokeStyle = 'rgba(130,152,176,0.28)';
          g.lineWidth = 0.85;
          g.lineCap = 'round';
          strokeDriftCrest(g, s, p);
          g.restore();
        }
      }

      function drawProps(g, dark) {
        for (const pr of props) {
          g.save();
          g.globalAlpha = u.clamp(pr.life, 0, 1);
          g.translate(pr.x, pr.y);
          g.rotate(pr.rot);
          if (pr.kind === 'clump') {
            traceOrganicBall(g, pr.r, pr.r * 0.82, pr.seed || 0);
            g.fillStyle = dark ? '#F2F1EC' : '#F8FAFC';
            g.fill();
            if (!dark) {
              g.strokeStyle = 'rgba(126,146,168,0.26)';
              g.lineWidth = 0.7;
              g.stroke();
            }
          } else if (pr.kind === 'carrot') {
            g.fillStyle = '#DD7145';
            g.beginPath();
            g.moveTo(-4, -2);
            g.lineTo(6, 0);
            g.lineTo(-4, 2);
            g.closePath();
            g.fill();
          } else if (pr.kind === 'twig') {
            g.strokeStyle = dark ? '#514C45' : '#5B4E44';
            g.lineWidth = 2;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(-6, 0);
            g.lineTo(6, 0);
            g.moveTo(2, 0);
            g.lineTo(5, -3);
            g.stroke();
          } else if (pr.kind === 'scarf') {
            g.strokeStyle = pr.hue || '#D97252';
            g.lineWidth = 4.5;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(-8, 0);
            g.quadraticCurveTo(0, 3, 8, -1);
            g.stroke();
          }
          g.restore();
        }
      }

      function drawFlake(g, f, dark) {
        g.save();
        g.globalAlpha = f.alpha;
        g.translate(f.x, f.y);
        if (f.crystal) {
          g.rotate(f.rot);
          g.strokeStyle = dark ? '#F5F4EE' : 'rgba(150,174,198,0.68)';
          g.lineWidth = dark ? 0.95 : 0.85;
          g.lineCap = 'round';
          const r = f.r;
          for (let a = 0; a < 3; a++) {
            const ang = (a * Math.PI) / 3;
            const cx = Math.cos(ang) * r;
            const cy = Math.sin(ang) * r;
            g.beginPath();
            g.moveTo(-cx, -cy);
            g.lineTo(cx, cy);
            g.stroke();
          }
          g.fillStyle = '#FFFFFF';
          g.beginPath();
          g.arc(0, 0, r * 0.32, 0, Math.PI * 2);
          g.fill();
        } else if (dark) {
          const grad = g.createRadialGradient(0, 0, 0, 0, 0, f.r);
          grad.addColorStop(0, 'rgba(250,249,244,0.96)');
          grad.addColorStop(0.65, 'rgba(242,241,236,0.75)');
          grad.addColorStop(1, 'rgba(242,241,236,0)');
          g.fillStyle = grad;
          g.beginPath();
          g.arc(0, 0, f.r, 0, Math.PI * 2);
          g.fill();
        } else {
          const grad = g.createRadialGradient(0, 0, 0, 0, 0, f.r * 1.15);
          grad.addColorStop(0, 'rgba(255,255,255,0.96)');
          grad.addColorStop(0.6, 'rgba(232,240,248,0.62)');
          grad.addColorStop(1, 'rgba(232,240,248,0)');
          g.fillStyle = grad;
          g.beginPath();
          g.arc(0, 0, f.r * 1.15, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }

      function draw(g) {
        const dark = ctx.isDark();
        const grain = ctx.grain(dark);
        const list = targets();
        const wind = Math.sin(ctx.now * 0.32) * (10 + 28 * storm());

        for (const s of list) drawPile(g, s, pile(s.key, s.w), dark, grain);

        for (const m of snowmen) {
          const at = surfacePos(m, list);
          if (!at) continue;
          drawSnowmanClipped(g, m, at, dark, grain, wind);
        }

        if (drag && drag.active) {
          const tilt = u.clamp(drag.vx * 0.00055, -0.35, 0.35);
          g.save();
          g.shadowColor = dark ? 'rgba(0,0,0,0.42)' : 'rgba(40,64,96,0.26)';
          g.shadowBlur = 14;
          g.shadowOffsetY = 8;
          drawSnowmanBody(g, drag.entity, drag.x, drag.y + drag.offsetY, dark, grain, wind, tilt);
          g.restore();
        }

        drawProps(g, dark);

        for (const q of puffs) {
          g.save();
          g.globalAlpha = Math.max(0, q.life) * 0.9;
          g.fillStyle = dark ? '#F5F4EE' : '#DCE9F6';
          g.beginPath();
          g.arc(q.x, q.y, q.r * (0.4 + 0.6 * q.life), 0, Math.PI * 2);
          g.fill();
          g.restore();
        }

        for (const f of flakes) drawFlake(g, f, dark);
      }

      ctx.on(document, 'pointerdown', e => {
        if (e.button !== 0 || ctx.isControl(e.target)) return;
        const list = targets();
        const hit = findGrabbable(e.clientX, e.clientY, list);
        if (!hit) return;
        e.preventDefault();
        const m = hit.m;
        const idx = snowmen.indexOf(m);
        if (idx >= 0) snowmen.splice(idx, 1);
        m.slideVx = 0;
        m.cover = 0;
        const anchorY = hit.at.y;
        drag = {
          id: e.pointerId,
          entity: m,
          active: true,
          moved: 0,
          x: hit.at.x,
          y: e.clientY,
          tx: e.clientX,
          ty: e.clientY,
          offsetY: anchorY - e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          lastT: performance.now(),
          vx: 0,
          vy: 0,
          origKey: m.key,
          origFx: m.fx,
          origAnchor: m.anchorDepth
        };
        emitPuff(hit.at.x, anchorY - 4, 6, 42, 28, 1.3, 2.8);
      });

      ctx.on(window, 'pointermove', e => {
        const nowMs = performance.now();
        const dSec = Math.max(0.008, (nowMs - (ptr.lastMs || nowMs - 16)) / 1000);
        if (ptr.active && dSec < 0.15) ptr.gapMs = ptr.gapMs * 0.7 + dSec * 300;
        const dx = ptr.active ? e.clientX - ptr.lastX : 0;
        const dy = ptr.active ? e.clientY - ptr.lastY : 0;
        ptr.vx = ptr.vx * 0.45 + (dx / dSec) * 0.55;
        ptr.vy = ptr.vy * 0.45 + (dy / dSec) * 0.55;
        ptr.lastX = ptr.x = e.clientX;
        ptr.lastY = ptr.y = e.clientY;
        ptr.lastMs = nowMs;
        ptr.active = true;

        if (!drag && Math.abs(dx) > 1.5 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          const list = targets();
          const surf = findSnowSurfaceNear(ptr.x, ptr.y, list);
          if (surf) {
            const dir = dx >= 0 ? 1 : -1;
            if (ptr.plowKey !== surf.key || ptr.plowDir !== dir) {
              ptr.plowKey = surf.key;
              ptr.plowDir = dir;
              ptr.plowDist = 0;
              ptr.plowSnow = 0;
              ptr.plowStep = 0;
              ptr.plowFromX = ptr.x - dx;
            }
            if (ptr.plowStep <= 0) ptr.plowFromX = ptr.x - dx;
            ptr.plowDist += Math.abs(dx);
            ptr.plowStep += Math.abs(dx);
          }
        }

        if (!drag || drag.id !== e.pointerId) return;
        const dT = Math.max(0.008, (nowMs - drag.lastT) / 1000);
        const mdx = e.clientX - drag.lastX;
        const mdy = e.clientY - drag.lastY;
        drag.moved += Math.hypot(mdx, mdy);
        drag.vx = drag.vx * 0.35 + u.clamp(mdx / dT, -950, 950) * 0.65;
        drag.vy = drag.vy * 0.35 + u.clamp(mdy / dT, -950, 950) * 0.65;
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        drag.lastT = nowMs;
        drag.tx = e.clientX;
        drag.ty = e.clientY;
      }, { passive: true });

      function endDrag(e) {
        if (!drag || (e && drag.id !== e.pointerId)) return;
        const list = targets();
        const cur = drag;
        drag = null;
        const m = cur.entity;
        const dropX = cur.x;
        const dropY = cur.y + cur.offsetY;
        const throwSpeed = Math.hypot(cur.vx, cur.vy);

        if (cur.moved < 6) {
          m.key = cur.origKey;
          m.fx = cur.origFx;
          m.anchorDepth = cur.origAnchor;
          m.air = null;
          if (m.balls.length >= 2) {
            m.hop = 1;
            m.wave = 1.4;
            m.joy = 1;
            m.blink = 0.12;
          }
          snowmen.push(m);
          return;
        }

        if (throwSpeed < 440) {
          const baseR = m.balls[0].rx;
          const hitStack = findStackTarget(dropX, dropY - baseR * 0.65, baseR, null, list);
          if (hitStack && stackOnto(hitStack.m, m.balls, dropX, dropY - baseR * 0.65, list)) return;
        }

        m.air = {
          x: dropX,
          y: dropY,
          vx: cur.vx * 0.72,
          vy: cur.vy * 0.72,
          throwSpeed
        };
        if (snowmen.length >= 30) snowmen.shift();
        snowmen.push(m);
      }

      ctx.on(window, 'pointerup', endDrag);
      ctx.on(window, 'pointercancel', endDrag);
      ctx.on(document, 'pointerleave', () => {
        ptr.active = false;
        ptr.vx = 0;
        ptr.vy = 0;
      });

      return {
        update,
        draw,
        destroy() { setCursor(''); },
        state: {
          piles,
          snowmen,
          get splats() { return splatCount; },
          get collapses() { return collapseCount; },
          get tumbles() { return tumbleCount; },
          get bursts() { return burstCount; }
        }
      };
    });
  }

  function run() {
    define();
    if (!script.dataset.wxModule) window.WeatherFX.boot('snow', script);
  }
  if (window.WeatherFX) run();
  else {
    const core = document.createElement('script');
    core.src = script.src.replace(/[^/]*(\?.*)?$/, '') + 'core.js';
    core.onload = run;
    document.head.appendChild(core);
  }
})();
