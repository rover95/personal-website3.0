import { places } from './village.js';
import { pad, hhmm, seasons, skies, islandTime, ambience } from './weather.js';

const strokes = {
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18zm0 4v5l3.5 2',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16',
  photo: 'M3 7h4l2-3h6l2 3h4v13H3zm9 2a4 4 0 1 1 0 8 4 4 0 1 1 0-8',
  focus: 'M12 21C4 17 5 9 12 3c7 6 8 14 0 18ZM5 10l-3-1q0 10 10 12 10-2 10-12l-3 1',
  home: 'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10ZM3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  help: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18zM9.5 9a2.5 2.5 0 1 1 4 2c-1.5 1-1.5 1.5-1.5 2.5m0 3v.3',
  close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6',
};
const icon = (id) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${strokes[id]}"/></svg>`;
const tool = (id, label, show = true) =>
  `<button data-tool="${id}" aria-label="${label}" title="${label}">${icon(id)}${show ? `<span>${label}</span>` : ''}</button>`;
const options = (names) => names.map((s, i) => `<option value="${i}">${s}</option>`).join('');
const heading = (txt) => `<header><h2>${txt}</h2>${tool('close', '关闭', false)}</header>`;
const storageKey = 'windlands.focus.v1';
function saved() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (Number.isFinite(data?.ms) && data.ms >= 0) return data.ms;
  } catch {}
  return 0;
}
const duration = 25 * 60 * 1000;
const elapsedText = (ms) => pad(ms / 60000) + ':' + pad((ms / 1000) % 60);

export function createPanel({ container, listen, fly, camera, shoot, adjust, plant }) {
  const ui = document.createElement('div');
  ui.className = 'island-ui';
  ui.innerHTML = `
    <div class="wl-grid" hidden></div>
    <div class="wl-dock wl-glass" role="group" aria-label="岛屿工具">
      <button data-tool="clock" aria-label="时间与天气" title="时间与天气">${icon('clock')}<time></time><small></small></button>
      <i></i>
      ${tool('map', '漫游')}${tool('photo', '拍照')}${tool('focus', '专注')}
      <i></i>${tool('home', '全岛视角', false)}${tool('help', '操作说明', false)}
    </div>
    <button class="wl-reveal wl-glass" aria-label="显示工具" hidden>${icon('eye')}</button>
    <section class="wl-glass wl-pop" data-pane="clock" hidden>
      ${heading('岛上的一天')}
      <div class="wl-row"><strong data-time></strong><button data-live>跟随本机</button></div>
      <input aria-label="岛上时间" type="range" min="0" max="1439" data-hour />
      <div class="wl-row wl-presets"><button data-rise></button><button data-noon>正午</button><button data-set></button><button data-night>星夜</button></div>
      <label>天气<select data-sky>${options(skies)}</select></label>
      <label>季节<select data-season><option value="-1">随月份</option>${options(seasons)}</select></label>
      <p>日出与日落会随日期变化，采用岛屿的模拟日照。</p>
    </section>
    <section class="wl-glass wl-pop" data-pane="map" hidden>
      ${heading('岛上漫游')}
      <div class="wl-list">${Object.entries(places)
        .map(([id, s]) => `<button data-place="${id}">${s.name}<span>↗</span></button>`)
        .join('')}</div>
      <p>选择一处停留，也可以直接点岛上的建筑。</p>
    </section>
    <section class="wl-glass wl-pop" data-pane="site" hidden>
      ${heading('')}
      <div class="wl-row"><button data-tool="map">其他地点</button><a class="wl-primary" data-link></a><button class="wl-primary" data-action></button></div>
    </section>
    <section class="wl-glass wl-pop" data-pane="stars" hidden>
      ${heading('山顶观星台')}
      <figure><img src="/photography/in-the-distance/25.webp" alt="银河拱桥" loading="lazy"><figcaption>银河拱桥</figcaption></figure>
      <div class="wl-row"><button data-next>下一张</button><a href="/photography">走进摄影展 ↗</a></div>
    </section>
    <section class="wl-glass wl-pop" data-pane="focus" hidden>
      ${heading('岛上专注')}
      <label>计时方式<select data-mode><option value="0">25 分钟</option><option value="1">正计时</option></select></label>
      <div class="wl-counter" role="timer"></div>
      <div class="wl-row"><button data-start class="wl-primary">开始</button><button data-end>结束</button></div>
      <label>自然声<select data-sound>${options(['静音', '松林风声', '海浪', '鸟鸣', '雨声'])}</select></label>
      <label>环岛慢镜头<input data-orbit type="checkbox" ${matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : 'checked'}></label>
      <p data-total></p>
    </section>
    <section class="wl-glass wl-pop" data-pane="photo" hidden>
      ${heading('岛屿相机')}
      <label>变焦<input data-zoom aria-label="变焦" type="range" min=".55" max="11" step=".01"/></label>
      <label>曝光<input data-exposure aria-label="曝光" type="range" min="-.95" max="1.2" step=".05" value="0"/></label>
      <label>景深虚化<input data-blur aria-label="景深虚化" type="range" min="0" max="1" step=".05" value="0"/></label>
      <label>三分线<input data-grid type="checkbox" checked /></label>
      <label>隐藏旅行者<input data-hide type="checkbox" checked /></label>
      <div class="wl-row"><button data-quiet>隐藏界面</button><button class="wl-primary" data-save>保存高清 PNG</button></div>
      <p>画面中心对焦 · 空格拍照 · C 退出</p>
    </section>
    <section class="wl-glass wl-pop" data-pane="help" hidden>
      ${heading('风起之岛')}
      <p>点路面散步，点建筑探访。按住 Shift 奔跑，空格或双击跳跃。方向键和 WASD 也能走。</p>
      <p>左键平移，右键旋转，滚轮缩放。触屏单指转动，双指平移或缩放。</p>
      <p>C 打开相机，H 隐藏或显示界面，Esc 返回。点时钟可以调时间、天气和季节。</p>
      <button data-quiet>隐藏界面</button>
    </section>
    <output class="wl-toast wl-glass" hidden></output>
  `;
  container.appendChild(ui);
  const get = (s) => ui.querySelector(s),
    field = (name) => get('[data-' + name + ']');
  const bind = (name, fn, event = 'click') => listen(field(name), event, fn);
  const live = field('live'),
    hour = field('hour'),
    season = field('season'),
    clock = get('time');
  const zoom = field('zoom'),
    grid = field('grid'),
    hide = field('hide'),
    blur = field('blur'),
    exposure = field('exposure');
  const counter = get('.wl-counter'),
    start = field('start'),
    mode = field('mode'),
    sound = field('sound'),
    total = field('total');
  const noise = ambience();
  const shutter = get('.wl-toast');
  let pane = '',
    hidden = false,
    manual = null,
    local,
    toastTimer,
    star = 0;
  let started = null,
    held = 0,
    committed = saved(),
    credited = 0,
    finished = false;
  season.value = '1';
  function toast(message) {
    clearTimeout(toastTimer);
    shutter.textContent = message;
    shutter.hidden = false;
    toastTimer = setTimeout(() => {
      shutter.hidden = true;
    }, 3200);
  }
  function settle(ms) {
    const addition = Math.floor(ms) - credited;
    if (addition <= 0) return;
    committed += addition;
    credited += addition;
    plant(Math.floor(committed / duration));
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ms: committed }));
    } catch {
      toast('此浏览器无法保存专注记录');
    }
  }
  const spent = () => held + (started === null ? 0 : Math.max(0, Date.now() - started));
  function finish(completed = false) {
    settle(completed ? duration : spent());
    started = null;
    held = credited = 0;
    finished = completed;
    mode.disabled = false;
    noise.stop();
    sound.value = '0';
    if (completed) toast('专注完成，木屋旁又开了一朵花');
    tick();
  }
  function tick() {
    const now = new Date();
    local = islandTime(now, manual, Number(season.value));
    const countdown = mode.value === '0',
      ms = spent();
    if (started !== null && countdown && ms >= duration) {
      finish(true);
      return;
    }
    if (started !== null && Math.floor((committed + ms - credited) / duration) > Math.floor(committed / duration))
      settle(ms);
    if (started !== null && ms - credited >= 15000) settle(ms);
    const text = countdown
      ? elapsedText(finished ? 0 : Math.ceil((duration - ms) / 1000) * 1000)
      : elapsedText(ms);
    const stamp = hhmm(local.minutes);
    if (clock.textContent !== stamp) clock.textContent = stamp;
    const label = (manual === null ? '' : '预览 · ') + local.label;
    if (get('small').textContent !== label) get('small').textContent = label;
    if (pane === 'clock') {
      field('time').textContent = stamp;
      hour.value = String(Math.floor(local.minutes));
      live.ariaPressed = String(manual === null);
      field('rise').textContent = '日出 ' + hhmm(local.rise);
      field('set').textContent = '日落 ' + hhmm(local.set);
    }
    const active = started !== null;
    const chip = get('[data-tool="focus"] span'),
      title = active || held ? text : '专注';
    if (chip.textContent !== title) {
      chip.textContent = title;
      chip.parentElement.dataset.active = String(title !== '专注');
    }
    if (pane === 'focus') {
      counter.textContent = text;
      start.textContent = active ? '暂停' : held ? '继续' : finished ? '再来一轮' : '开始';
      field('end').disabled = !active && !held;
      total.textContent =
        '本机累计 ' + Math.floor((committed + ms - credited) / 60000) + ' 分钟。每满 25 分钟，木屋旁开一朵花。';
    }
  }

  function photoControls() {
    const active = pane === 'photo';
    get('.wl-grid').hidden = !active || !grid.checked || hidden;
    adjust(active, active && hide.checked, active ? +exposure.value : 0, active ? +blur.value : 0);
  }
  function reveal(quiet) {
    hidden = quiet;
    ui.classList.toggle('wl-quiet', quiet);
    get('.wl-reveal').hidden = !quiet;
    document.body.classList.toggle('wl-immersive', quiet || pane === 'photo');
    photoControls();
  }
  function open(name) {
    pane = name;
    if (pane === 'photo') zoom.value = String(camera.zoom);
    if (name === 'photo' || !name) container.querySelector('canvas').focus({ preventScroll: true });
    ui.querySelectorAll('[data-pane]').forEach((el) => {
      el.hidden = el.dataset.pane !== name;
    });
    ui.querySelectorAll('.wl-dock [data-tool]').forEach(
      (el) => (el.ariaPressed = String(el.dataset.tool === name)),
    );
    ui.classList.toggle('wl-camera', name === 'photo');
    reveal(false);
    tick();
  }
  function visit(id) {
    const site = places[id],
      box = get('[data-pane=site]');
    fly(id);
    box.querySelector('h2').textContent = site.name;
    const link = field('link'),
      action = field('action');
    link.hidden = !site.url;
    action.hidden = !!site.url;
    if (site.url) {
      link.href = site.url;
      link.target = id === 'mail' ? '_blank' : '_self';
      link.rel = 'noopener';
      link.textContent = site.action;
    } else {
      action.textContent = site.action;
      action.dataset.destination = id;
    }
    open('site');
  }
  function setTime(value) {
    manual = value;
    tick();
  }
  bind('action', (e) => {
    if (e.currentTarget.dataset.destination === 'peak') open('focus');
    else {
      setTime(22 * 60);
      open('stars');
    }
  });
  bind('next', () => {
    const stars = [
      ['25', '银河拱桥'],
      ['09', '树下的银河'],
      ['01', '星下的路'],
    ];
    star = (star + 1) % stars.length;
    get('figure img').src = '/photography/in-the-distance/' + stars[star][0] + '.webp';
    get('figure img').alt = get('figcaption').textContent = stars[star][1];
  });
  listen(ui, 'click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { tool, place } = button.dataset;
    if (tool === 'home') {
      open('');
      fly();
      return;
    }
    if (tool) open(pane === tool || tool === 'close' ? '' : tool);
    if (place) visit(place);
  });
  listen(get('.wl-reveal'), 'click', () => reveal(false));
  ui.querySelectorAll('[data-quiet]').forEach((button) =>
    listen(button, 'click', () => {
      if (pane === 'help') open('');
      reveal(true);
      container.querySelector('canvas').focus();
    }),
  );
  bind('live', () => setTime(null));
  bind('hour', () => setTime(+hour.value), 'input');
  bind('rise', () => setTime(local.rise));
  bind('set', () => setTime(local.set));
  bind('night', () => setTime(1330));
  bind('noon', () => setTime(720));
  bind('season', tick, 'change');
  bind(
    'sound',
    () => {
      try {
        noise.play(sound.value);
      } catch {
        sound.value = '0';
        toast('浏览器未能开启自然声');
      }
    },
    'change',
  );
  bind(
    'mode',
    () => {
      finished = false;
      tick();
    },
    'change',
  );
  bind('start', () => {
    finished = false;
    if (started === null) {
      started = Date.now();
      mode.disabled = true;
    } else {
      held = spent();
      started = null;
      settle(held);
    }
    tick();
  });
  bind('end', () => finish());
  bind(
    'zoom',
    () => {
      camera.zoom = +zoom.value;
      camera.updateProjectionMatrix();
    },
    'input',
  );
  for (const name of ['exposure', 'blur', 'grid', 'hide']) bind(name, photoControls, 'input');
  const save = async () => {
    const button = field('save');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await shoot();
      toast('照片已生成');
    } catch {
      toast('照片保存失败，请降低浏览器缩放后重试');
    } finally {
      button.disabled = false;
    }
  };
  bind('save', save);
  listen(window, 'keydown', (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Escape') {
      if (hidden) reveal(false);
      else open('');
    } else if (e.code === 'KeyC') open(pane === 'photo' ? '' : 'photo');
    else if (e.code === 'KeyH') reveal(!hidden);
    else if (
      e.code === 'Space' &&
      pane === 'photo' &&
      !e.target.closest?.('button,input[type=checkbox],select,a')
    ) {
      e.preventDefault();
      save();
    }
  });
  const flush = () => {
    if (started !== null) settle(mode.value === '0' ? Math.min(duration, spent()) : spent());
  };
  listen(window, 'pagehide', flush);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) flush();
    else tick();
  });
  plant(Math.floor(committed / duration));
  tick();
  const timer = setInterval(tick, 500);
  return {
    visit,
    get phase() {
      return local.phase;
    },
    get season() {
      return local.season;
    },
    get sky() {
      return Number(field('sky').value);
    },
    get orbit() {
      return pane !== 'photo' && started !== null && field('orbit').checked;
    },
    get photo() {
      return pane === 'photo';
    },
    syncZoom() {
      if (pane === 'photo' && Math.abs(+zoom.value - camera.zoom) > 0.006) zoom.value = String(camera.zoom);
    },
    dispose() {
      flush();
      noise.stop();
      clearInterval(timer);
      clearTimeout(toastTimer);
      ui.remove();
      document.body.classList.remove('wl-immersive');
    },
  };
}
