(function () {
  'use strict';
  const script = document.currentScript;

  function define() {
    window.WeatherFX.register('rain', function (ctx) {
      const { cfg, u } = ctx;

      const drops = [];
      const ripples = [];
      const spray = [];
      const bubbles = [];
      const crumbs = [];
      const pellets = [];
      const dust = [];
      const sloshes = [];
      const pebbles = [];
      const kelp = [];
      const plankton = [];
      const eddies = [];
      const tapRipples = [];
      const vortexParticles = [];

      let fish = [];
      let water = 0;
      let mode = 'rain';
      let fullTime = 0;
      let hasDrained = false;
      let drainBudget = 0;
      let drainGlow = 0;
      let cycles = 0;
      let wind = 44;
      let windTarget = 44;
      let windTimer = 0;
      let lightningAlpha = 0;
      let lightningX = 0;
      let lightningTimer = u.rand(6, 13);
      let bedW = 0;
      let bedH = 0;
      let lastTouchY = null;
      let lastDirectScrollMs = 0;
      let feedAttract = 0;

      const ptr = {
        x: -999,
        y: -999,
        lastX: -999,
        lastY: -999,
        lastMs: 0,
        speed: 0,
        active: false,
        wakeAt: 0,
        eddyAt: 0
      };

      const canEat = !!(window.CSS && CSS.highlights && window.Highlight);
      let eaten = null;
      let style = null;
      if (canEat) {
        eaten = new Highlight();
        CSS.highlights.set('wx-eaten', eaten);
        style = document.createElement('style');
        style.textContent = '::highlight(wx-eaten){color:transparent;-webkit-text-fill-color:transparent;text-shadow:none}';
        document.head.appendChild(style);
      }

      const PALETTES = [
        { top: '#F48A4B', bot: '#D9532F', belly: '#FCE2C4', fin: 'rgba(255,168,110,0.72)' },
        { top: '#EE6C72', bot: '#C7404E', belly: '#FFD9DB', fin: 'rgba(255,148,156,0.72)' },
        { top: '#4DB4E6', bot: '#2375B2', belly: '#D6F2FF', fin: 'rgba(130,215,255,0.72)' },
        { top: '#F5C44F', bot: '#D58724', belly: '#FFF2C8', fin: 'rgba(255,214,116,0.72)' },
        { top: '#A088DC', bot: '#6A51AD', belly: '#EBE3FF', fin: 'rgba(188,168,245,0.72)' }
      ];

      const SKIP_EAT_SELECTOR = 'script,style,noscript,button,input,textarea,select,a,label,[role="button"],[data-wx-overlay]';
      const BLOCK_PTR_SELECTOR = '[contenteditable],canvas,[data-wx-ignore],.skills-container,.circle,.mem-card';

      function isBlockedTarget(target) {
        return !!(ctx.isControl(target) || (target && target.closest && target.closest(BLOCK_PTR_SELECTOR)));
      }

      const surfaceY = () => ctx.H * (1 - water);

      function sloshOffset(x) {
        if (!sloshes.length) return 0;
        let sum = 0;
        for (const s of sloshes) {
          const dx = x - s.x;
          const env = Math.exp(-(dx * dx) / (2 * s.width * s.width));
          sum += Math.sin(dx * 0.055 - s.phase) * s.amp * env * s.life;
        }
        return sum;
      }

      const waveY = (x, offset) => {
        const ph = offset || 0;
        return surfaceY()
          + Math.sin(x * 0.016 + ctx.now * 2.1 + ph) * 4.5
          + Math.sin(x * 0.039 - ctx.now * 3.1 + ph * 1.4) * 2.2
          + Math.cos(x * 0.008 + ctx.now * 1.1) * 1.6
          + (ph ? 0 : sloshOffset(x));
      };

      function addSlosh(x, amp, width) {
        if (water <= 0.02) return;
        if (sloshes.length >= 10) sloshes.shift();
        sloshes.push({
          x,
          amp: u.clamp(amp || 9, -24, 24),
          width: width || 120,
          phase: 0,
          life: 1
        });
      }

      function emitSpray(x, y, count, boost) {
        for (let i = 0; i < count; i++) {
          if (spray.length > 160) spray.shift();
          spray.push({
            x: x + u.rand(-3, 3),
            y,
            vx: u.rand(-55, 55) * (boost || 1),
            vy: u.rand(-110, -40) * (boost || 1),
            r: u.rand(1, 2.2),
            life: 1
          });
        }
      }

      function emitBubble(x, y, r) {
        if (bubbles.length > 180) bubbles.shift();
        bubbles.push({
          x,
          y,
          r: r || u.rand(1.4, 3),
          phase: Math.random() * 6.28
        });
      }

      function initBed() {
        bedW = ctx.W;
        bedH = ctx.H;
        pebbles.length = 0;
        kelp.length = 0;
        plankton.length = 0;

        const pebbleCount = Math.max(14, Math.round(ctx.W / 55));
        for (let i = 0; i < pebbleCount; i++) {
          pebbles.push({
            x: ((i + 0.5) / pebbleCount) * ctx.W + u.rand(-18, 18),
            rx: u.rand(7, 17),
            ry: u.rand(3.2, 7),
            shade: Math.random(),
            rot: u.rand(-0.2, 0.2)
          });
        }

        const kelpCount = Math.max(8, Math.round(ctx.W / 110));
        for (let i = 0; i < kelpCount; i++) {
          kelp.push({
            x: u.clamp(((i + u.rand(0.25, 0.75)) / kelpCount) * ctx.W, 24, Math.max(40, ctx.W - 24)),
            height: u.rand(64, 138),
            width: u.rand(7, 12),
            phase: Math.random() * 6.28,
            bend: 0,
            bendVel: 0,
            wilt: 0,
            hue: i % 3
          });
        }

        const planktonCount = Math.max(14, Math.round(ctx.W / 60));
        for (let i = 0; i < planktonCount; i++) {
          plankton.push({
            x: Math.random() * ctx.W,
            y: ctx.H - u.rand(16, Math.max(40, ctx.H * 0.48)),
            vx: u.rand(-8, 8),
            vy: u.rand(-4, 4),
            r: u.rand(1.1, 2.3),
            phase: Math.random() * 6.28,
            glow: u.rand(0.4, 1)
          });
        }
      }

      function makeDrop(randomY) {
        const depth = Math.random();
        return {
          x: Math.random() * (ctx.W + 180) - 90,
          y: randomY ? Math.random() * ctx.H : -u.rand(10, 60),
          v: 460 + depth * 360,
          len: 10 + depth * 15,
          depth,
          alpha: 0.22 + depth * 0.48
        };
      }

      function fireLightning(originX) {
        const lx = typeof originX === 'number' ? originX : u.rand(ctx.W * 0.15, ctx.W * 0.85);
        lightningX = lx;
        if (!ctx.reduced) lightningAlpha = 0.85;
        if (water > 0.02) {
          const sy = waveY(lx, 0);
          for (let i = 0; i < 3; i++) {
            if (ripples.length > 90) ripples.shift();
            ripples.push({ x: lx + u.rand(-18, 18), y: sy, life: 1, maxR: 28 + i * 18 });
          }
          addSlosh(lx, 12, 180);
          emitSpray(lx, sy, 6, 1.05);
        }
      }

      function findChar() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode(n) {
            if (!n.nodeValue.trim() || !n.parentElement || n.parentElement.closest(SKIP_EAT_SELECTOR)) {
              return NodeFilter.FILTER_REJECT;
            }
            const r = n.parentElement.getBoundingClientRect();
            return r.bottom > surfaceY() + 14 && r.top < ctx.H && r.width > 0
              ? NodeFilter.FILTER_ACCEPT
              : NodeFilter.FILTER_REJECT;
          }
        });
        const nodes = [];
        while (walker.nextNode() && nodes.length < 220) nodes.push(walker.currentNode);
        for (let tries = 0; tries < 30 && nodes.length; tries++) {
          const node = nodes[Math.floor(Math.random() * nodes.length)];
          const i = Math.floor(Math.random() * node.nodeValue.length);
          if (!node.nodeValue[i].trim()) continue;
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const r = range.getBoundingClientRect();
          if (!r.width || r.top < surfaceY() + 14 || r.bottom > ctx.H - 6 || r.left < 6 || r.right > ctx.W - 6) continue;
          if ([...eaten].some(x => x.startContainer === node && x.startOffset === i)) continue;
          return { range, ch: node.nodeValue[i] };
        }
        return null;
      }

      function newFish(i) {
        const pal = PALETTES[i % PALETTES.length];
        const dir = Math.random() < 0.5 ? -1 : 1;
        return {
          x: u.rand(40, Math.max(80, ctx.W - 40)),
          y: ctx.H - u.rand(28, 70),
          vx: dir * u.rand(48, 72),
          vy: 0,
          facing: dir,
          tilt: 0,
          size: u.rand(16, 23),
          pal,
          target: null,
          hunt: u.rand(0.9, 2.2),
          bite: 0,
          stage: 'swim',
          age: 0,
          alpha: 1,
          phase: Math.random() * Math.PI * 2,
          orbitAng: (i / 5) * Math.PI * 2,
          following: false,
          ignorePtr: 0,
          spook: 0,
          pokeBounce: 0
        };
      }

      function dropPellets(x, y, count) {
        const sy = surfaceY();
        const py = Math.max(y, sy + 10);
        feedAttract = 10;
        for (let i = 0; i < count; i++) {
          if (pellets.length > 32) pellets.shift();
          pellets.push({
            x: u.clamp(x + u.rand(-18, 18), 14, Math.max(20, ctx.W - 14)),
            y: u.clamp(py + u.rand(-6, 6), sy + 6, Math.max(sy + 8, ctx.H - 12)),
            r: u.rand(2.8, 4.1),
            phase: Math.random() * 6.28,
            life: 1
          });
        }
        if (ripples.length < 90) ripples.push({ x, y: py, life: 1, maxR: 26 });
        if (tapRipples.length < 24) tapRipples.push({ x, y: py, life: 1 });
        addSlosh(x, 7, 100);
      }

      function updateSwim(f, dt) {
        f.bite = Math.max(0, f.bite - dt * 3.5);
        f.ignorePtr = Math.max(0, f.ignorePtr - dt);
        f.spook = Math.max(0, f.spook - dt);

        const inWater = ptr.active && water > 0.1 && ptr.y > surfaceY() + 4 && ptr.y < ctx.H;
        const distToPtr = inWater ? Math.hypot(ptr.x - f.x, ptr.y - f.y) : Infinity;

        if (inWater && ptr.speed > 580) {
          if (f.following || distToPtr < 140) {
            f.following = false;
            f.ignorePtr = 1.4;
            feedAttract = 0;
            if (ptr.speed > 840 && distToPtr < 130) {
              const awayX = f.x - ptr.x;
              const awayY = f.y - ptr.y;
              const ad = Math.hypot(awayX, awayY) || 1;
              f.vx = (awayX / ad) * 190;
              f.vy = (awayY / ad) * 110;
              f.spook = 0.55;
              for (let b = 0; b < 3; b++) emitBubble(f.x + u.rand(-5, 5), f.y, u.rand(1.4, 2.8));
            }
          }
        } else if (!inWater || feedAttract <= 0 || distToPtr > 350) {
          f.following = false;
        } else if (f.ignorePtr <= 0 && feedAttract > 0 && distToPtr < 320 && ptr.speed < 500) {
          f.following = true;
          f.target = null;
        }

        let food = null;
        if (pellets.length && f.spook <= 0) {
          let bestD = 360;
          for (const pl of pellets) {
            const pd = Math.hypot(pl.x - f.x, pl.y - f.y);
            if (pd < bestD) { bestD = pd; food = pl; }
          }
        }

        if (f.spook > 0) {
          f.vx *= Math.max(0, 1 - dt * 2.2);
          f.vy *= Math.max(0, 1 - dt * 2.2);
        } else if (food) {
          const mouthX = f.x + f.facing * f.size * 0.9;
          const dx = food.x - mouthX;
          const dy = food.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 13) {
            const idx = pellets.indexOf(food);
            if (idx >= 0) pellets.splice(idx, 1);
            f.bite = 1;
            f.size = Math.min(31, f.size + 0.45);
            feedAttract = Math.max(feedAttract, 9);
            for (let b = 0; b < 3; b++) emitBubble(food.x + u.rand(-4, 4), food.y, u.rand(1.5, 3));
          } else {
            f.vx += ((dx / d) * 165 - f.vx) * Math.min(1, dt * 4.5);
            f.vy += ((dy / d) * 165 - f.vy) * Math.min(1, dt * 4.5);
          }
        } else if (f.following && inWater) {
          f.orbitAng += dt * (0.9 + (f.size % 5) * 0.12);
          const orbitR = 26 + (f.size % 4) * 9;
          const tx = u.clamp(ptr.x + Math.cos(f.orbitAng) * orbitR, f.size + 14, ctx.W - f.size - 14);
          const ty = u.clamp(ptr.y + Math.sin(f.orbitAng) * (orbitR * 0.65), surfaceY() + f.size + 6, ctx.H - f.size - 6);
          const dx = tx - f.x;
          const dy = ty - f.y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = u.clamp(d * 2.2, 42, 165);
          f.vx += ((dx / d) * sp - f.vx) * Math.min(1, dt * 4.2);
          f.vy += ((dy / d) * sp - f.vy) * Math.min(1, dt * 4.2);
        } else if (f.target) {
          const r = f.target.range.getBoundingClientRect();
          const tx = r.left + r.width * 0.5;
          const ty = r.top + r.height * 0.5;
          const mouthX = f.x + f.facing * f.size * 0.95;
          const dx = tx - mouthX;
          const dy = ty - f.y;
          const d = Math.hypot(dx, dy) || 1;
          if (!r.width || ty < surfaceY() + 8) {
            f.target = null;
          } else if (d < 10) {
            eaten.add(f.target.range);
            if (crumbs.length > 50) crumbs.shift();
            crumbs.push({ x: tx, y: ty, vx: u.rand(-12, 12), ch: f.target.ch, life: 1 });
            for (let b = 0; b < 3; b++) emitBubble(tx + u.rand(-4, 4), ty, u.rand(1.6, 3.2));
            f.target = null;
            f.bite = 1;
            f.size = Math.min(31, f.size + 0.35);
            f.hunt = u.rand(0.7, 1.8);
          } else {
            const sp = d < 45 ? 135 : 108;
            f.vx += ((dx / d) * sp - f.vx) * Math.min(1, dt * 3.4);
            f.vy += ((dy / d) * sp - f.vy) * Math.min(1, dt * 3.4);
          }
        } else {
          let cueX = 0;
          let cueY = 0;
          if (ripples.length) {
            const latest = ripples[ripples.length - 1];
            const rd = Math.hypot(latest.x - f.x, latest.y - f.y);
            if (rd < 160 && latest.life > 0.65) {
              cueX = ((latest.x - f.x) / (rd || 1)) * 18;
              cueY = ((latest.y - f.y) / (rd || 1)) * 10;
            }
          }
          f.vy += (Math.sin(ctx.now * 1.4 + f.phase) * 22 + cueY - f.vy) * Math.min(1, dt * 1.8);
          const cruise = (f.vx < 0 ? -1 : 1) * 58 + cueX;
          f.vx += (cruise - f.vx) * Math.min(1, dt * 1.2);
          f.hunt -= dt * Math.min(4, cfg.speed);
          if (f.hunt <= 0 && canEat) {
            f.target = findChar();
            f.hunt = 1.1;
          }
        }

        for (const other of fish) {
          if (other === f || other.stage !== 'swim') continue;
          const sx = f.x - other.x;
          const sy = f.y - other.y;
          const sd = Math.hypot(sx, sy);
          const minSep = (f.size + other.size) * 1.05;
          if (sd > 0.5 && sd < minSep) {
            const push = ((minSep - sd) / minSep) * 95 * dt;
            f.vx += (sx / sd) * push;
            f.vy += (sy / sd) * push;
          }
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (Math.abs(f.vx) > 6) f.facing = f.vx < 0 ? -1 : 1;
        const targetTilt = u.clamp((f.vy / Math.max(35, Math.abs(f.vx))) * 0.42, -0.45, 0.45);
        f.tilt += (targetTilt - f.tilt) * Math.min(1, dt * 6);

        if (f.x < f.size + 12) f.vx = Math.abs(f.vx) + 12;
        if (f.x > ctx.W - f.size - 12) f.vx = -Math.abs(f.vx) - 12;
        const minY = surfaceY() + f.size * 0.95;
        const maxY = ctx.H - f.size * 0.85;
        f.y = u.clamp(f.y, minY, Math.max(minY, maxY));

        if (Math.random() < dt * (f.following ? 1.1 : 0.55)) {
          emitBubble(f.x + f.facing * f.size * 0.8, f.y - f.size * 0.1, u.rand(1.5, 3.2));
        }
      }

      function updateStranded(f, dt) {
        const floor = ctx.H - f.size * 0.65;
        const step = dt * Math.max(1, Math.min(3, cfg.speed));
        f.pokeBounce = Math.max(0, f.pokeBounce - dt * 3.4);
        if (f.stage === 'swim') {
          f.stage = 'fall';
          f.vy = 0;
          f.following = false;
        }
        if (f.stage === 'fall') {
          f.vy += 880 * dt;
          f.y += f.vy * dt;
          f.tilt *= Math.max(0, 1 - dt * 4);
          if (f.y >= floor) {
            f.y = floor;
            f.stage = 'flop';
            f.age = 0;
            emitSpray(f.x, ctx.H - 4, 5, 0.85);
          }
          return;
        }
        f.age += step;
        if (f.stage === 'flop') {
          const prevSin = Math.sin((f.age - step) * 9.5);
          const curSin = Math.sin(f.age * 9.5);
          const power = Math.max(0, 1 - f.age / 3.1);
          f.y = floor - Math.abs(curSin) * 24 * power - f.pokeBounce * 18;
          if (prevSin * curSin < 0 && power > 0.25) emitSpray(f.x, ctx.H - 4, 3, 0.6);
          if (f.age > 3.1) {
            f.stage = 'twitch';
            f.age = 0;
            f.y = floor;
          }
        } else if (f.stage === 'twitch') {
          f.y = floor - f.pokeBounce * 8;
          if (f.age > 2.8) {
            f.stage = 'bone';
            f.age = 0;
            f.y = floor;
          }
        } else if (f.stage === 'bone') {
          f.y = floor;
          if (f.age > 1.8) {
            const fade = u.clamp((f.age - 1.8) / 2.2, 0, 1);
            f.alpha = 1 - fade;
            if (Math.random() < dt * 10 && f.alpha > 0.1 && dust.length < 140) {
              dust.push({
                x: f.x + u.rand(-f.size, f.size),
                y: f.y + u.rand(-f.size * 0.3, f.size * 0.3),
                vx: u.rand(-16, 16),
                vy: u.rand(-26, -8),
                r: u.rand(1.1, 2.2),
                life: 1
              });
            }
          }
        }
      }

      function reset() {
        mode = 'rain';
        fullTime = 0;
        hasDrained = false;
        drainBudget = 0;
        drainGlow = 0;
        cycles += 1;
        pellets.length = 0;
        vortexParticles.length = 0;
        ctx.t = 0;
        if (eaten) eaten.clear();
        for (const k of kelp) {
          k.wilt = 0;
          k.bend = 0;
          k.bendVel = 0;
        }
      }

      function addDrain(amount) {
        if (mode !== 'rain' || water <= 0.02) return false;
        if (water < 0.1 && !hasDrained) return false;
        hasDrained = true;
        drainBudget = Math.min(water, Math.min(0.08, drainBudget + amount));
        return true;
      }

      function drawBoneFish(g, s, dark) {
        const stroke = dark ? '#D6D2C7' : '#7B776D';
        const skullFill = dark ? '#ECE8DE' : '#F4F1E8';
        g.strokeStyle = stroke;
        g.lineCap = 'round';
        g.lineJoin = 'round';

        g.lineWidth = 2.1;
        g.beginPath();
        g.moveTo(-s * 1.05, 0);
        g.quadraticCurveTo(-s * 0.2, -s * 0.08, s * 0.45, 0);
        g.stroke();

        g.lineWidth = 1.6;
        for (let i = 0; i < 5; i++) {
          const rx = u.lerp(-s * 0.72, s * 0.24, i / 4);
          const rh = s * (0.28 + Math.sin(((i + 0.6) / 5) * Math.PI) * 0.28);
          g.beginPath();
          g.moveTo(rx - 2, -rh);
          g.quadraticCurveTo(rx + 2, 0, rx - 2, rh);
          g.stroke();
        }

        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(-s * 1.02, 0);
        g.lineTo(-s * 1.46, -s * 0.44);
        g.moveTo(-s * 1.02, 0);
        g.lineTo(-s * 1.38, 0);
        g.moveTo(-s * 1.02, 0);
        g.lineTo(-s * 1.46, s * 0.44);
        g.stroke();

        g.fillStyle = skullFill;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(s * 0.42, -s * 0.44);
        g.quadraticCurveTo(s * 1.02, -s * 0.36, s * 1.12, -s * 0.04);
        g.lineTo(s * 0.85, s * 0.08);
        g.lineTo(s * 1.06, s * 0.2);
        g.quadraticCurveTo(s * 0.84, s * 0.45, s * 0.42, s * 0.42);
        g.closePath();
        g.fill();
        g.stroke();

        g.fillStyle = dark ? '#3D3B38' : '#4C4A46';
        g.beginPath();
        g.arc(s * 0.72, -s * 0.12, s * 0.12, 0, Math.PI * 2);
        g.fill();
      }

      function drawFish(g, f, dark) {
        const s = f.size;
        const flat = f.stage === 'twitch' || f.stage === 'bone';
        const jitter = f.stage === 'twitch' && Math.sin(f.age * 13) > 0.55 ? u.rand(-3.5, 3.5) : 0;

        g.save();
        g.globalAlpha = f.alpha;
        g.translate(f.x + jitter, f.y);
        g.scale(f.facing, flat ? -1 : 1);
        if (f.stage === 'swim') g.rotate(f.tilt * f.facing);
        if (f.stage === 'flop') g.rotate(Math.sin(f.age * 17) * 0.48);

        if (f.stage === 'bone') {
          drawBoneFish(g, s, dark);
          g.restore();
          return;
        }

        const wagFreq = f.stage === 'swim' ? (f.following || f.spook > 0 ? 15 : 9) : 22;
        const wag = Math.sin(ctx.now * wagFreq + f.phase) * s * 0.24;
        const pal = f.pal;

        g.fillStyle = pal.fin;
        g.beginPath();
        g.moveTo(-s * 0.72, 0);
        g.quadraticCurveTo(-s * 1.2, -s * 0.42 + wag * 0.6, -s * 1.56, -s * 0.62 + wag);
        g.quadraticCurveTo(-s * 1.28, wag * 0.45, -s * 1.56, s * 0.62 + wag);
        g.quadraticCurveTo(-s * 1.2, s * 0.42 + wag * 0.6, -s * 0.72, 0);
        g.closePath();
        g.fill();

        g.beginPath();
        g.moveTo(-s * 0.36, -s * 0.48);
        g.quadraticCurveTo(0, -s * 0.96 + wag * 0.18, s * 0.34, -s * 0.44);
        g.closePath();
        g.fill();

        const bodyGrad = g.createLinearGradient(0, -s * 0.6, 0, s * 0.6);
        bodyGrad.addColorStop(0, pal.top);
        bodyGrad.addColorStop(0.68, pal.bot);
        bodyGrad.addColorStop(1, pal.belly);
        g.fillStyle = bodyGrad;

        const mouthOpen = f.bite * s * 0.16;
        g.beginPath();
        g.moveTo(s * 0.98, -mouthOpen * 0.7);
        g.bezierCurveTo(s * 0.74, -s * 0.64, -s * 0.38, -s * 0.66, -s * 0.94, 0);
        g.bezierCurveTo(-s * 0.38, s * 0.66, s * 0.74, s * 0.62, s * 0.98, mouthOpen);
        if (mouthOpen > 0.4) g.lineTo(s * 0.72, 0);
        g.closePath();
        g.fill();

        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.beginPath();
        g.ellipse(s * 0.08, -s * 0.25, s * 0.46, s * 0.14, -0.08, 0, Math.PI * 2);
        g.fill();

        g.strokeStyle = 'rgba(255,255,255,0.32)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(s * 0.3, 0, s * 0.26, -0.8, 0.8);
        g.stroke();

        g.save();
        g.translate(s * 0.05, s * 0.22);
        g.rotate(0.35 + Math.sin(ctx.now * 11 + f.phase) * 0.28);
        g.fillStyle = pal.fin;
        g.beginPath();
        g.ellipse(-s * 0.12, 0, s * 0.28, s * 0.13, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();

        if (f.stage === 'swim' || f.stage === 'fall') {
          g.fillStyle = '#FFFFFF';
          g.beginPath();
          g.arc(s * 0.56, -s * 0.12, s * 0.15, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#1E242C';
          g.beginPath();
          g.arc(s * 0.6, -s * 0.12, s * 0.085, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#FFFFFF';
          g.beginPath();
          g.arc(s * 0.63, -s * 0.16, s * 0.032, 0, Math.PI * 2);
          g.fill();
        } else {
          g.strokeStyle = '#1E242C';
          g.lineWidth = 1.7;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(s * 0.48, -s * 0.21);
          g.lineTo(s * 0.68, -s * 0.01);
          g.moveTo(s * 0.68, -s * 0.21);
          g.lineTo(s * 0.48, -s * 0.01);
          g.stroke();
        }

        g.restore();
      }

      const S01 = {
        id: 'S01',
        update(dt) {
          windTimer -= dt;
          if (windTimer <= 0) {
            windTimer = u.rand(3.5, 7.5);
            const heavy = mode === 'stranded' || hasDrained ? 0 : u.clamp((ctx.t - cfg.start) / 22, 0, 1);
            windTarget = 38 + heavy * 48 + u.rand(-22, 28);
          }
          wind += (windTarget - wind) * Math.min(1, dt * 1.4);

          const heavy = mode === 'stranded' || hasDrained ? 0 : u.clamp((ctx.t - cfg.start) / 22, 0, 1);
          const want = mode === 'stranded'
            ? 0
            : Math.round((hasDrained ? 28 : 58 + 220 * heavy) * Math.min(1.5, ctx.W / 1200) * (ctx.reduced ? 0.35 : 1));
          while (drops.length < want) drops.push(makeDrop(drops.length < 30 && ctx.now < 0.2));

          const list = ctx.surfaces();
          for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i];
            const prevY = d.y;
            d.y += d.v * dt;
            d.x += (wind + d.depth * 24) * dt;

            let hit = water > 0.01 && d.y >= waveY(d.x, 0) ? waveY(d.x, 0) : null;
            if (hit === null) {
              const s = list.find(it => d.x > it.r.left && d.x < it.r.right && prevY <= it.r.top && d.y >= it.r.top);
              if (s && Math.random() < 0.65) hit = s.r.top;
            }
            if (hit === null && d.y > ctx.H) hit = ctx.H;
            if (hit !== null) {
              if (Math.random() < 0.38 && ripples.length < 90) {
                ripples.push({ x: d.x, y: hit, life: 1, maxR: 8 + d.depth * 10 });
                if (Math.random() < 0.45) emitSpray(d.x, hit, 2, 0.55);
              }
              if (drops.length > want) drops.splice(i, 1);
              else Object.assign(d, makeDrop(false));
            }
          }

          for (let i = ripples.length - 1; i >= 0; i--) {
            ripples[i].life -= dt * 2.6;
            if (ripples[i].life <= 0) ripples.splice(i, 1);
          }
          for (let i = spray.length - 1; i >= 0; i--) {
            const p = spray[i];
            p.vy += 420 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt * 2.8;
            if (p.life <= 0) spray.splice(i, 1);
          }
        },
        draw(g, dark) {
          g.save();
          g.lineCap = 'round';
          const slope = wind / 580;
          for (const d of drops) {
            const tx = d.x - d.len * slope;
            const ty = d.y - d.len;
            const grad = g.createLinearGradient(tx, ty, d.x, d.y);
            const col = dark ? '176,218,248' : '74,136,196';
            grad.addColorStop(0, `rgba(${col},0)`);
            grad.addColorStop(1, `rgba(${col},${d.alpha.toFixed(2)})`);
            g.strokeStyle = grad;
            g.lineWidth = 0.8 + d.depth * 0.9;
            g.beginPath();
            g.moveTo(tx, ty);
            g.lineTo(d.x, d.y);
            g.stroke();
          }

          for (const r of ripples) {
            const prog = 1 - r.life;
            const rx = prog * r.maxR + 2;
            const ry = rx * 0.28;
            g.strokeStyle = dark
              ? `rgba(182,228,255,${(r.life * 0.55).toFixed(2)})`
              : `rgba(82,150,210,${(r.life * 0.55).toFixed(2)})`;
            g.lineWidth = 1.1;
            g.beginPath();
            g.ellipse(r.x, r.y, rx, ry, 0, 0, Math.PI * 2);
            g.stroke();
          }

          for (const p of spray) {
            g.fillStyle = dark
              ? `rgba(195,232,255,${(p.life * 0.7).toFixed(2)})`
              : `rgba(92,162,218,${(p.life * 0.7).toFixed(2)})`;
            g.beginPath();
            g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            g.fill();
          }
          g.restore();
        }
      };

      const S02 = {
        id: 'S02',
        update(dt, gameDt) {
          lightningAlpha = Math.max(0, lightningAlpha - dt * 2.4);
          if (mode !== 'rain' || hasDrained || ctx.t <= cfg.start) return;
          lightningTimer -= gameDt;
          if (lightningTimer <= 0) {
            lightningTimer = u.rand(7.5, 15);
            fireLightning();
          }
        },
        draw(g, dark) {
          if (mode === 'rain' && !hasDrained && ctx.t > cfg.start) {
            const storm = u.clamp((ctx.t - cfg.start) / 24, 0, 1);
            if (storm > 0.02) {
              const skyGrad = g.createLinearGradient(0, 0, 0, Math.min(ctx.H * 0.36, 260));
              skyGrad.addColorStop(0, dark
                ? `rgba(8,16,28,${(0.28 * storm).toFixed(3)})`
                : `rgba(42,68,96,${(0.14 * storm).toFixed(3)})`);
              skyGrad.addColorStop(1, 'rgba(0,0,0,0)');
              g.fillStyle = skyGrad;
              g.fillRect(0, 0, ctx.W, Math.min(ctx.H * 0.36, 260));
            }
          }
          if (!ctx.reduced && lightningAlpha > 0.01) {
            const glow = g.createRadialGradient(lightningX, 0, 20, lightningX, ctx.H * 0.2, ctx.W * 0.7);
            glow.addColorStop(0, `rgba(218,238,255,${(lightningAlpha * 0.32).toFixed(3)})`);
            glow.addColorStop(0.5, `rgba(170,214,255,${(lightningAlpha * 0.14).toFixed(3)})`);
            glow.addColorStop(1, 'rgba(170,214,255,0)');
            g.fillStyle = glow;
            g.fillRect(0, 0, ctx.W, ctx.H);
          }
        }
      };

      const S03 = {
        id: 'S03',
        update(dt, gameDt) {
          for (let i = sloshes.length - 1; i >= 0; i--) {
            const s = sloshes[i];
            s.phase += dt * 11;
            s.life -= dt * 1.15;
            if (s.life <= 0) sloshes.splice(i, 1);
          }
          if (mode === 'rain') {
            const drainingNow = drainBudget > 0.0002;
            if (!drainingNow && ctx.t > cfg.start && !hasDrained) {
              water = Math.min(cfg.level, water + (cfg.level / 44) * gameDt);
            }
            if (water >= cfg.level * 0.96) fullTime += gameDt;
          }
        },
        draw(g, dark) {
          if (water <= 0.005) return;
          const sy = surfaceY();

          g.save();
          g.beginPath();
          g.moveTo(0, ctx.H);
          for (let x = 0; x <= ctx.W + 12; x += 12) g.lineTo(x, waveY(x, 2.2) - 4);
          g.lineTo(ctx.W, ctx.H);
          g.closePath();
          g.fillStyle = dark ? 'rgba(40,126,178,0.16)' : 'rgba(65,165,218,0.16)';
          g.fill();

          g.beginPath();
          g.moveTo(0, ctx.H);
          for (let x = 0; x <= ctx.W + 10; x += 10) g.lineTo(x, waveY(x, 0));
          g.lineTo(ctx.W, ctx.H);
          g.closePath();

          const grad = g.createLinearGradient(0, sy, 0, ctx.H);
          if (dark) {
            grad.addColorStop(0, 'rgba(72,174,224,0.22)');
            grad.addColorStop(0.45, 'rgba(28,108,162,0.32)');
            grad.addColorStop(1, 'rgba(10,54,98,0.46)');
          } else {
            grad.addColorStop(0, 'rgba(88,194,238,0.22)');
            grad.addColorStop(0.5, 'rgba(38,142,202,0.28)');
            grad.addColorStop(1, 'rgba(18,88,154,0.38)');
          }
          g.fillStyle = grad;
          g.fill();

          g.save();
          g.clip();
          const shaftCount = 6;
          for (let i = 0; i < shaftCount; i++) {
            const sx = ((i + 0.4) / shaftCount) * ctx.W + Math.sin(ctx.now * 0.45 + i * 1.7) * 48;
            const sw = 44 + (i % 3) * 26;
            const sGrad = g.createLinearGradient(sx, sy, sx + 55, ctx.H);
            sGrad.addColorStop(0, dark ? 'rgba(160,232,255,0.12)' : 'rgba(255,255,255,0.22)');
            sGrad.addColorStop(1, 'rgba(160,232,255,0)');
            g.fillStyle = sGrad;
            g.beginPath();
            g.moveTo(sx, sy - 8);
            g.lineTo(sx + sw, sy - 8);
            g.lineTo(sx + sw + 80, ctx.H);
            g.lineTo(sx + 40, ctx.H);
            g.closePath();
            g.fill();
          }
          if (drainGlow > 0.02) {
            const dg = g.createRadialGradient(ctx.W * 0.5, ctx.H, 4, ctx.W * 0.5, ctx.H, 130);
            dg.addColorStop(0, `rgba(180,238,255,${(0.36 * drainGlow).toFixed(3)})`);
            dg.addColorStop(1, 'rgba(180,238,255,0)');
            g.fillStyle = dg;
            g.beginPath();
            g.arc(ctx.W * 0.5, ctx.H, 130, Math.PI, 0);
            g.fill();
          }
          g.restore();

          g.beginPath();
          for (let x = 0; x <= ctx.W + 10; x += 10) g[x ? 'lineTo' : 'moveTo'](x, waveY(x, 0));
          g.strokeStyle = dark ? 'rgba(175,232,255,0.75)' : 'rgba(215,244,255,0.92)';
          g.lineWidth = 2.2;
          g.stroke();

          g.beginPath();
          for (let x = 0; x <= ctx.W + 10; x += 10) g[x ? 'lineTo' : 'moveTo'](x, waveY(x, 0) + 3);
          g.strokeStyle = 'rgba(255,255,255,0.28)';
          g.lineWidth = 1;
          g.stroke();
          g.restore();
        }
      };

      const S04 = {
        id: 'S04',
        update(dt) {
          if (Math.abs(ctx.W - bedW) > 40 || Math.abs(ctx.H - bedH) > 40) initBed();
          const sy = surfaceY();
          const hasWater = water > 0.04;

          for (const k of kelp) {
            const targetWilt = mode === 'stranded' || water < 0.06 ? 1 : 0;
            k.wilt += (targetWilt - k.wilt) * Math.min(1, dt * 2.5);

            let force = Math.sin(ctx.now * 1.4 + k.phase) * 9 * (1 - k.wilt * 0.7);
            if (hasWater) {
              if (ptr.active && ptr.y > sy && Math.abs(ptr.x - k.x) < 90) {
                const dir = k.x >= ptr.x ? 1 : -1;
                force += dir * Math.min(45, ptr.speed * 0.06) * (1 - Math.abs(ptr.x - k.x) / 90);
              }
              for (const f of fish) {
                if (f.stage !== 'swim') continue;
                if (Math.abs(f.x - k.x) < 55 && f.y > ctx.H - k.height - 25) {
                  force += u.clamp(f.vx * 0.35, -34, 34);
                }
              }
            }
            k.bendVel += (force - k.bend * 12) * dt;
            k.bendVel *= Math.exp(-dt * 4.2);
            k.bend += k.bendVel * dt;
          }

          for (const p of plankton) {
            if (!hasWater) continue;
            p.x += (p.vx + Math.sin(ctx.now * 1.2 + p.phase) * 6) * dt;
            p.y += (p.vy + Math.cos(ctx.now * 1.5 + p.phase) * 4) * dt;
            if (ptr.active && ptr.y > sy) {
              const dx = p.x - ptr.x;
              const dy = p.y - ptr.y;
              const d = Math.hypot(dx, dy);
              if (d < 85 && d > 1) {
                const push = ((85 - d) / 85) * Math.min(70, 12 + ptr.speed * 0.08) * dt;
                p.x += (dx / d) * push;
                p.y += (dy / d) * push;
              }
            }
            if (p.x < 8) p.x = ctx.W - 10;
            if (p.x > ctx.W - 8) p.x = 10;
            const minPy = sy + 10;
            const maxPy = ctx.H - 12;
            if (p.y < minPy) p.y = u.lerp(minPy, maxPy, Math.random());
            if (p.y > maxPy) p.y = maxPy - u.rand(4, 24);
          }
        },
        draw(g, dark) {
          const floorY = ctx.H;
          if (water > 0.015 || mode === 'stranded') {
            const bedAlpha = mode === 'stranded' ? 0.55 : u.clamp(water / 0.12, 0.15, 0.85);
            g.save();
            g.globalAlpha = bedAlpha;
            for (const pb of pebbles) {
              g.save();
              g.translate(pb.x, floorY - pb.ry * 0.45);
              g.rotate(pb.rot);
              g.fillStyle = dark
                ? `rgba(${Math.round(52 + pb.shade * 34)},${Math.round(64 + pb.shade * 34)},${Math.round(78 + pb.shade * 34)},0.72)`
                : `rgba(${Math.round(92 + pb.shade * 48)},${Math.round(112 + pb.shade * 44)},${Math.round(128 + pb.shade * 40)},0.58)`;
              g.beginPath();
              g.ellipse(0, 0, pb.rx, pb.ry, 0, 0, Math.PI * 2);
              g.fill();
              g.restore();
            }
            g.restore();
          }

          if (water > 0.03 || mode === 'stranded') {
            const kWilt = kelp.length ? kelp[0].wilt : 0;
            const growth = mode === 'stranded'
              ? Math.max(0.18, 1 - kWilt * 0.72)
              : u.clamp(water / 0.22, 0.16, 1);
            const colors = dark
              ? ['rgba(44,162,132,0.58)', 'rgba(56,184,142,0.52)', 'rgba(38,140,122,0.6)']
              : ['rgba(32,148,118,0.48)', 'rgba(46,168,128,0.42)', 'rgba(26,128,108,0.5)'];

            g.save();
            for (const k of kelp) {
              const h = Math.min(k.height * growth, Math.max(14, (ctx.H - surfaceY()) * 0.92 + (mode === 'stranded' ? 32 : 0)));
              if (h < 10) continue;
              const sway = k.bend + k.wilt * 18;
              g.fillStyle = colors[k.hue];
              g.beginPath();
              g.moveTo(k.x - k.width * 0.45, floorY);
              g.quadraticCurveTo(k.x + sway * 0.45 - k.width * 0.5, floorY - h * 0.52, k.x + sway, floorY - h);
              g.quadraticCurveTo(k.x + sway * 0.45 + k.width * 0.5, floorY - h * 0.52, k.x + k.width * 0.45, floorY);
              g.closePath();
              g.fill();
            }
            g.restore();
          }

          if (water > 0.06) {
            const pAlpha = u.clamp((water - 0.06) / 0.18, 0, 1);
            g.save();
            for (const p of plankton) {
              if (p.y < surfaceY() + 6) continue;
              const pulse = 0.45 + 0.55 * Math.sin(ctx.now * 2.4 + p.phase);
              g.fillStyle = dark
                ? `rgba(130,248,228,${(0.55 * p.glow * pulse * pAlpha).toFixed(3)})`
                : `rgba(88,214,218,${(0.45 * p.glow * pulse * pAlpha).toFixed(3)})`;
              g.beginPath();
              g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              g.fill();
            }
            g.restore();
          }
        }
      };

      const S05 = {
        id: 'S05',
        update(dt) {
          for (let i = crumbs.length - 1; i >= 0; i--) {
            const c = crumbs[i];
            c.x += c.vx * dt;
            c.y += 14 * dt;
            c.life -= dt * 0.9;
            if (c.life <= 0) crumbs.splice(i, 1);
          }
        },
        draw(g, dark) {
          if (!crumbs.length) return;
          g.save();
          g.font = '600 14px system-ui,"Noto Sans TC",sans-serif';
          for (const c of crumbs) {
            g.fillStyle = dark
              ? `rgba(225,244,255,${c.life.toFixed(2)})`
              : `rgba(28,68,108,${c.life.toFixed(2)})`;
            g.fillText(c.ch, c.x, c.y);
          }
          g.restore();
        }
      };

      const S06 = {
        id: 'S06',
        update(dt) {
          if (mode !== 'rain') return;
          if (water > 0.14 && !fish.length) {
            const count = ctx.W < 700 ? 3 : 5;
            fish = Array.from({ length: count }, (_, i) => newFish(i));
          }
          fish.forEach(f => updateSwim(f, dt));
        },
        draw(g, dark) {
          if (mode !== 'rain') return;
          fish.forEach(f => drawFish(g, f, dark));
        }
      };

      const S07 = {
        id: 'S07',
        update(dt) {
          for (let i = pellets.length - 1; i >= 0; i--) {
            const pl = pellets[i];
            pl.y = Math.min(ctx.H - 8, pl.y + 26 * dt);
            pl.x += Math.sin(ctx.now * 3 + pl.phase) * 9 * dt;
            pl.life -= dt * 0.08;
            if (pl.life <= 0 || pl.y < surfaceY()) pellets.splice(i, 1);
          }
          for (let i = tapRipples.length - 1; i >= 0; i--) {
            tapRipples[i].life -= dt * 2.4;
            if (tapRipples[i].life <= 0) tapRipples.splice(i, 1);
          }
        },
        draw(g, dark) {
          for (const pl of pellets) {
            g.fillStyle = 'rgba(247,201,126,0.28)';
            g.beginPath();
            g.arc(pl.x, pl.y, pl.r * 1.9, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#F7C97E';
            g.beginPath();
            g.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
            g.fill();
          }
          for (const tr of tapRipples) {
            const r = (1 - tr.life) * 28 + 4;
            g.strokeStyle = dark
              ? `rgba(204,238,255,${(tr.life * 0.55).toFixed(2)})`
              : `rgba(74,148,208,${(tr.life * 0.55).toFixed(2)})`;
            g.lineWidth = 1.4;
            g.beginPath();
            g.arc(tr.x, tr.y, r, 0, Math.PI * 2);
            g.stroke();
          }
        }
      };

      const S08 = {
        id: 'S08',
        update(dt) {
          for (let i = bubbles.length - 1; i >= 0; i--) {
            const b = bubbles[i];
            b.y -= (32 + b.r * 6) * dt;
            b.x += Math.sin(ctx.now * 3.5 + b.phase) * 14 * dt;
            if (b.y < surfaceY() + 3) bubbles.splice(i, 1);
          }
          for (let i = eddies.length - 1; i >= 0; i--) {
            eddies[i].life -= dt * 1.9;
            eddies[i].ang += dt * 4.5;
            if (eddies[i].life <= 0) eddies.splice(i, 1);
          }
        },
        draw(g, dark) {
          for (const ed of eddies) {
            const rad = 8 + (1 - ed.life) * 18;
            g.strokeStyle = dark
              ? `rgba(165,232,255,${(ed.life * 0.34).toFixed(2)})`
              : `rgba(76,162,216,${(ed.life * 0.34).toFixed(2)})`;
            g.lineWidth = 1.2;
            g.beginPath();
            g.arc(ed.x, ed.y, rad, ed.ang, ed.ang + Math.PI * 1.35);
            g.stroke();
          }

          for (const b of bubbles) {
            g.strokeStyle = dark ? 'rgba(210,242,255,0.68)' : 'rgba(255,255,255,0.85)';
            g.fillStyle = dark ? 'rgba(180,230,255,0.12)' : 'rgba(255,255,255,0.22)';
            g.lineWidth = 1;
            g.beginPath();
            g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.fillStyle = 'rgba(255,255,255,0.85)';
            g.beginPath();
            g.arc(b.x - b.r * 0.34, b.y - b.r * 0.34, Math.max(0.6, b.r * 0.28), 0, Math.PI * 2);
            g.fill();
          }
        }
      };

      const S09 = {
        id: 'S09',
        update(dt) {
          const drainingNow = mode === 'rain' && drainBudget > 0.0002;
          if (drainingNow) {
            const step = Math.min(drainBudget, dt * 0.34);
            water = Math.max(0, water - step);
            drainBudget -= step;
            drainGlow = Math.min(1, drainGlow + dt * 6);

            if (Math.random() < dt * 24 && vortexParticles.length < 48) {
              const side = Math.random() < 0.5 ? -1 : 1;
              vortexParticles.push({
                ang: side > 0 ? u.rand(0, 0.8) : u.rand(Math.PI - 0.8, Math.PI),
                rad: u.rand(36, 95),
                r: u.rand(1.2, 2.6),
                life: 1
              });
            }
            if (Math.random() < dt * 16) {
              emitBubble(ctx.W * 0.5 + u.rand(-65, 65), ctx.H - 4, u.rand(1.3, 2.8));
            }
            if (water <= 0.025) {
              water = 0;
              drainBudget = 0;
              mode = 'stranded';
              pellets.length = 0;
              fish.forEach(f => { f.target = null; f.following = false; });
            }
          } else {
            drainGlow = Math.max(0, drainGlow - dt * 4.5);
          }

          for (let i = vortexParticles.length - 1; i >= 0; i--) {
            const vp = vortexParticles[i];
            vp.rad -= dt * 64;
            vp.ang += dt * 5.2;
            vp.life -= dt * 1.4;
            if (vp.rad <= 4 || vp.life <= 0) vortexParticles.splice(i, 1);
          }
        },
        draw(g, dark) {
          if (drainGlow <= 0.02 && !vortexParticles.length) return;
          const cx = ctx.W * 0.5;
          const cy = ctx.H - 4;
          g.save();
          if (drainGlow > 0.02) {
            for (let k = 0; k < 2; k++) {
              const r = 18 + k * 20 + Math.sin(ctx.now * 9 + k) * 3;
              g.strokeStyle = dark
                ? `rgba(176,236,255,${(drainGlow * (0.45 - k * 0.15)).toFixed(2)})`
                : `rgba(42,136,204,${(drainGlow * (0.45 - k * 0.15)).toFixed(2)})`;
              g.lineWidth = 1.6;
              g.beginPath();
              g.ellipse(cx, cy, r * 1.6, r * 0.42, 0, Math.PI, Math.PI * 2);
              g.stroke();
            }
          }
          for (const vp of vortexParticles) {
            const vx = cx + Math.cos(vp.ang) * vp.rad;
            const vy = cy - Math.abs(Math.sin(vp.ang)) * vp.rad * 0.36;
            g.fillStyle = dark
              ? `rgba(205,244,255,${(vp.life * 0.72).toFixed(2)})`
              : `rgba(82,174,232,${(vp.life * 0.72).toFixed(2)})`;
            g.beginPath();
            g.arc(vx, vy, vp.r, 0, Math.PI * 2);
            g.fill();
          }
          g.restore();
        }
      };

      const S10 = {
        id: 'S10',
        update(dt) {
          for (let i = dust.length - 1; i >= 0; i--) {
            const p = dust[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt * 1.4;
            if (p.life <= 0) dust.splice(i, 1);
          }
          if (mode !== 'stranded') return;
          fish.forEach(f => updateStranded(f, dt));
          fish = fish.filter(f => f.alpha > 0);
          if (!fish.length && water === 0) reset();
        },
        draw(g, dark) {
          if (mode === 'stranded') {
            fish.forEach(f => drawFish(g, f, dark));
          }
          for (const p of dust) {
            g.fillStyle = dark
              ? `rgba(225,222,212,${(p.life * 0.7).toFixed(2)})`
              : `rgba(120,116,106,${(p.life * 0.65).toFixed(2)})`;
            g.beginPath();
            g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            g.fill();
          }
        }
      };

      const subsystems = [S01, S02, S03, S04, S05, S06, S07, S08, S09, S10];

      initBed();

      function drawHint(g, dark) {
        if (mode !== 'rain' || hasDrained || fullTime <= 4) return;
        const text = '滑動放水';
        const y = Math.min(ctx.H - 34, surfaceY() + 62);
        g.save();
        g.font = '600 13px system-ui,"Noto Sans TC",sans-serif';
        const tw = g.measureText(text).width;
        const pw = tw + 26;
        const ph = 28;
        const px = (ctx.W - pw) * 0.5;
        const py = y - ph * 0.5;
        g.fillStyle = dark ? 'rgba(16,28,42,0.72)' : 'rgba(255,255,255,0.82)';
        g.strokeStyle = dark ? 'rgba(148,214,248,0.38)' : 'rgba(56,132,188,0.32)';
        g.lineWidth = 1;
        g.beginPath();
        g.roundRect(px, py, pw, ph, 14);
        g.fill();
        g.stroke();
        g.fillStyle = dark ? '#D8F1FF' : '#1E5B88';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, ctx.W * 0.5, y + 0.5);
        g.restore();
      }

      function update(dt, gameDt) {
        ptr.speed *= Math.exp(-dt * 8.5);
        feedAttract = Math.max(0, feedAttract - dt);
        for (const sub of subsystems) sub.update(dt, gameDt);
      }

      function draw(g) {
        const dark = ctx.isDark();
        const order = [S02, S01, S03, S04, S09, S07, S08, S06, S10, S05];
        for (const sub of order) sub.draw(g, dark);
        if (feedAttract > 0.2 && ptr.active && water > 0.1 && ptr.y > surfaceY() + 4) {
          const a = Math.min(1, feedAttract / 2) * 0.45;
          g.save();
          for (let i = 0; i < 3; i++) {
            const ang = ctx.now * 2.4 + i * 2.09;
            g.fillStyle = `rgba(247,208,132,${a.toFixed(2)})`;
            g.beginPath();
            g.arc(ptr.x + Math.cos(ang) * 11, ptr.y + Math.sin(ang) * 7, 1.8, 0, Math.PI * 2);
            g.fill();
          }
          g.restore();
        }
        drawHint(g, dark);
      }

      ctx.on(window, 'pointermove', e => {
        const nowMs = performance.now();
        const dt = Math.max(0.008, (nowMs - (ptr.lastMs || nowMs - 16)) / 1000);
        const dist = ptr.active ? Math.hypot(e.clientX - ptr.lastX, e.clientY - ptr.lastY) : 0;
        const inst = dist / dt;
        const wasInWater = ptr.active && water > 0.05 && ptr.y > surfaceY();

        ptr.speed = ptr.speed * 0.55 + inst * 0.45;
        ptr.lastX = ptr.x = e.clientX;
        ptr.lastY = ptr.y = e.clientY;
        ptr.lastMs = nowMs;
        ptr.active = true;

        const nowInWater = water > 0.05 && e.clientY > surfaceY();
        if (water > 0.05 && (Math.abs(e.clientY - surfaceY()) < 22 || wasInWater !== nowInWater) && nowMs - ptr.wakeAt > 70) {
          ptr.wakeAt = nowMs;
          const wy = waveY(e.clientX, 0);
          if (ripples.length < 90) ripples.push({ x: e.clientX, y: wy, life: 1, maxR: 16 });
          addSlosh(e.clientX, u.clamp(inst * 0.025, 3, 14), 100);
          if (inst > 220) emitSpray(e.clientX, wy, 3, 0.75);
        }

        if (nowInWater && inst > 45 && nowMs - ptr.eddyAt > 75) {
          ptr.eddyAt = nowMs;
          if (eddies.length < 24) {
            eddies.push({ x: e.clientX, y: e.clientY, life: 1, ang: Math.random() * 6.28 });
          }
          if (Math.random() < 0.7) emitBubble(e.clientX + u.rand(-6, 6), e.clientY + u.rand(-4, 4), u.rand(1.2, 2.5));
        }
      }, { passive: true });

      ctx.on(window, 'blur', () => {
        ptr.active = false;
        ptr.speed = 0;
      });

      ctx.on(document, 'pointerleave', () => {
        ptr.active = false;
        ptr.speed = 0;
      });

      ctx.on(document, 'click', e => {
        if (e.button !== 0 || e.defaultPrevented || isBlockedTarget(e.target)) return;
        if (mode === 'stranded') {
          for (const f of fish) {
            if ((f.stage === 'flop' || f.stage === 'twitch') && Math.hypot(e.clientX - f.x, e.clientY - f.y) < f.size * 2.2) {
              f.pokeBounce = 1;
              emitSpray(f.x, ctx.H - 4, 3, 0.65);
            }
          }
          return;
        }
        if (water <= 0.1) return;
        dropPellets(e.clientX, Math.max(e.clientY, surfaceY() + 10), 5);
      });

      ctx.on(window, 'wheel', e => {
        lastDirectScrollMs = performance.now();
        const mag = Math.min(320, Math.abs(e.deltaY || e.deltaX || 90));
        addDrain(u.clamp(mag * 0.00024, 0.014, 0.058));
      }, { passive: true });

      ctx.on(window, 'touchstart', e => {
        if (e.touches && e.touches[0]) lastTouchY = e.touches[0].clientY;
      }, { passive: true });

      ctx.on(window, 'touchmove', e => {
        if (!e.touches || !e.touches[0]) return;
        lastDirectScrollMs = performance.now();
        const ty = e.touches[0].clientY;
        const dy = lastTouchY === null ? 24 : Math.abs(ty - lastTouchY);
        lastTouchY = ty;
        addDrain(u.clamp(dy * 0.00065, 0.01, 0.048));
      }, { passive: true });

      ctx.on(window, 'touchend', () => { lastTouchY = null; }, { passive: true });
      ctx.on(window, 'scroll', () => {
        if (performance.now() - lastDirectScrollMs < 420) return;
        addDrain(0.022);
      }, { passive: true, capture: true });

      function trigger(action) {
        if (action === 'drain') {
          if (mode !== 'rain' || water <= 0.02) return false;
          hasDrained = true;
          drainBudget = Math.min(water, drainBudget + 0.14);
          return true;
        }
        if (action === 'feed') {
          if (mode !== 'rain' || water <= 0.1) return false;
          const sy = surfaceY();
          dropPellets(ctx.W * 0.5, u.lerp(sy + 14, ctx.H - 20, 0.35), 5);
          return true;
        }
        if (action === 'lightning') {
          if (mode !== 'rain') return false;
          fireLightning();
          return true;
        }
        if (action === 'splash') {
          if (mode !== 'rain' || water <= 0.02) return false;
          const cx = ctx.W * 0.5;
          const sy = waveY(cx, 0);
          addSlosh(cx, 16, 200);
          emitSpray(cx, sy, 10, 1.2);
          if (ripples.length < 90) ripples.push({ x: cx, y: sy, life: 1, maxR: 38 });
          return true;
        }
        return false;
      }

      return {
        update,
        draw,
        trigger,
        destroy() { if (canEat) { CSS.highlights.delete('wx-eaten'); style.remove(); } },
        state: {
          get water() { return water; },
          get mode() { return mode; },
          get fish() { return fish; },
          get eaten() { return eaten ? eaten.size : 0; },
          get following() { return fish.filter(f => f.following).length; },
          get subsystems() { return subsystems.length; },
          get pellets() { return pellets.length; },
          get draining() { return drainBudget > 0.0002; },
          get kelp() { return kelp.length; },
          get cycles() { return cycles; }
        }
      };
    });
  }

  function run() {
    define();
    if (!script || !script.dataset.wxModule) window.WeatherFX.boot('rain', script);
  }
  if (window.WeatherFX) run();
  else {
    const core = document.createElement('script');
    core.src = script.src.replace(/[^/]*(\?.*)?$/, '') + 'core.js';
    core.onload = run;
    document.head.appendChild(core);
  }
})();
