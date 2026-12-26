(function () {
  const type = document.body.dataset.weather || 'snow';
  const scenes = {
    snow: {
      title: '下雪吧',
      hint: '滑鼠掠過雪面滾球，抓起疊合或拋擲',
      mark: '<svg class="hero-mark" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 4v28M6 11l24 14M30 11 6 25"/><path d="M14.5 7.5 18 11l3.5-3.5M14.5 28.5 18 25l3.5 3.5"/></svg>',
      cards: [
        ['LAYER 01', '靠近推球', '滑鼠滑過積雪直接推動滾出雪球，不必按住。'],
        ['LAYER 02', '自由搬移', '雪球與雪人皆可抓起移動，疊合後長出五官與圍巾。'],
        ['LAYER 03', '覆雪崩塌', '高速拋落會攤成雪堆，疊超層數將隨機崩塌或滾落。']
      ],
      themeToggle: true
    },
    rain: {
      title: '下雨了',
      hint: '點擊水中放飼料吸引魚群跟隨，捲動頁面放水',
      mark: '<svg class="hero-mark" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5C12 13 9 18 9 22a9 9 0 0 0 18 0c0-4-3-9-9-17Z"/></svg>',
      cards: [
        ['PHASE 01', '點擊投餌', '30 秒後積水成魚缸，點擊水中放飼料吸引魚群游來並跟隨滑鼠。'],
        ['PHASE 02', '過快放棄', '緩慢移動可引導魚群共游，移太快或離開水面魚會停止跟隨。'],
        ['PHASE 03', '捲動放水', '僅捲動頁面才會慢慢放水，停手即停，放乾後魚變魚骨消散復原。']
      ],
      extra: '<p class="underwater-copy">水面下的文字：雨滴落進視窗，魚群在字句間緩緩游動。The quick brown fox jumps over the quiet tide.</p>',
      actions: [['drain', '放水'], ['feed', '投餌'], ['lightning', '閃電']],
      themeToggle: true
    },
    meteor: {
      title: '流星夜',
      hint: '點擊召喚隕石，長按蓄力流星雨，捲動開啟蟲洞倒流',
      mark: '<svg class="hero-mark" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M29 7 15 21M22 7 12 17M29 14 19 24"/><circle cx="11" cy="25" r="4" fill="currentColor"/></svg>',
      cards: [
        ['STAGE 01', '點擊墜落', '30 秒後隕石開始撞擊，點擊任意處召喚隕石，長按蓄力召喚流星雨。'],
        ['STAGE 02', '恐龍化石', '遠古恐龍登場，被隕石擊中會化為骨頭，接著火山噴發與火山灰蔽天。'],
        ['STAGE 03', '蟲洞倒流', '捲動頁面開啟黑洞引力蟲洞，讓裂痕、火山與恐龍骨頭倒流復原。']
      ],
      actions: [['meteor', '隕石'], ['lightning', '閃電'], ['rewind', '倒流']],
      themeToggle: false
    }
  };

  const info = scenes[type] || scenes.snow;
  if (type === 'meteor' || !document.body.dataset.theme) {
    document.body.dataset.theme = 'dark';
  }

  function pineSvg(x, y, h, cls) {
    const w = h * 0.48;
    const tx = x;
    const by = y;
    return `<g class="${cls}">
      <rect x="${tx - w * 0.06}" y="${by - h * 0.16}" width="${w * 0.12}" height="${h * 0.18}" fill="var(--trunk)"/>
      <path d="M${tx} ${by - h}
        C${tx + w * 0.12} ${by - h * 0.78},${tx + w * 0.28} ${by - h * 0.68},${tx + w * 0.28} ${by - h * 0.66}
        L${tx + w * 0.16} ${by - h * 0.66}
        C${tx + w * 0.28} ${by - h * 0.5},${tx + w * 0.4} ${by - h * 0.42},${tx + w * 0.4} ${by - h * 0.4}
        L${tx + w * 0.24} ${by - h * 0.4}
        C${tx + w * 0.38} ${by - h * 0.24},${tx + w * 0.5} ${by - h * 0.16},${tx + w * 0.5} ${by - h * 0.14}
        L${tx - w * 0.5} ${by - h * 0.14}
        C${tx - w * 0.5} ${by - h * 0.16},${tx - w * 0.38} ${by - h * 0.24},${tx - w * 0.24} ${by - h * 0.4}
        L${tx - w * 0.4} ${by - h * 0.4}
        C${tx - w * 0.4} ${by - h * 0.42},${tx - w * 0.28} ${by - h * 0.5},${tx - w * 0.16} ${by - h * 0.66}
        L${tx - w * 0.28} ${by - h * 0.66}
        C${tx - w * 0.28} ${by - h * 0.68},${tx - w * 0.12} ${by - h * 0.78},${tx} ${by - h}Z"
        fill="var(--${cls})"/>
    </g>`;
  }

  const scenery = `
    <div class="scenery" aria-hidden="true">
      <svg viewBox="0 0 1440 250" preserveAspectRatio="none">
        <path d="M0 198 Q260 156 540 184 T1080 176 T1440 192 L1440 250 L0 250 Z" fill="var(--hill-back)"/>
        ${pineSvg(118, 204, 128, 'tree-back')}
        ${pineSvg(235, 198, 96, 'tree-back')}
        ${pineSvg(1165, 198, 108, 'tree-back')}
        ${pineSvg(1310, 204, 140, 'tree-back')}
        <path d="M0 218 Q360 202 720 216 T1440 212 L1440 250 L0 250 Z" fill="var(--hill-front)"/>
        ${pineSvg(76, 232, 168, 'tree-front')}
        ${pineSvg(180, 230, 118, 'tree-front')}
        ${pineSvg(1245, 228, 132, 'tree-front')}
        ${pineSvg(1358, 234, 178, 'tree-front')}
      </svg>
    </div>`;

  const navLink = (href, key, label) => `<a href="${href}" class="${type === key ? 'active' : ''}">${label}</a>`;
  const cardsHtml = info.cards.map(([k, h, p]) =>
    `<article class="card" data-wx-surface><span class="card-kicker">${k}</span><h2>${h}</h2><p>${p}</p></article>`
  ).join('');

  const actions = info.actions || (info.action ? [info.action] : []);
  const actionsHtml = actions.map(([act, label], idx) =>
    `<button data-action="${act}"${idx === 0 ? ' class="ctrl-accent"' : ''}>${label}</button>`
  ).join('');

  document.body.insertAdjacentHTML('beforeend', `
    <nav class="bar">
      <div class="nav-group">
        ${navLink('snow.html', 'snow', '下雪')}
        ${navLink('rain.html', 'rain', '下雨')}
        ${navLink('meteor.html', 'meteor', '流星')}
      </div>
      <div class="ctrl-group">
        ${actionsHtml}
        ${info.themeToggle ? '<button data-theme-toggle>淺色</button>' : ''}
        <button data-skip="30">+30s</button>
        <button data-reset>重來</button>
      </div>
    </nav>
    <header class="hero">
      <h1 class="hero-title">${info.mark}<span>${info.title}</span></h1>
      <p class="hint">${info.hint}</p>
    </header>
    <main class="platforms">${cardsHtml}</main>
    ${info.extra || ''}
    ${scenery}
  `);

  document.querySelectorAll('[data-skip]').forEach(b => {
    b.onclick = () => window.WeatherFX && window.WeatherFX.skip(+b.dataset.skip);
  });
  document.querySelectorAll('[data-action]').forEach(b => {
    b.onclick = () => window.WeatherFX && window.WeatherFX.trigger(b.dataset.action);
  });
  const toggleBtn = document.querySelector('[data-theme-toggle]');
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      const next = document.body.dataset.theme === 'light' ? 'dark' : 'light';
      document.body.dataset.theme = next;
      toggleBtn.textContent = next === 'light' ? '深色' : '淺色';
    };
  }
  document.querySelector('[data-reset]').onclick = () => location.reload();
})();
