import { places } from './village.js';

const symbols = {
  house: 'M3 11 12 3l9 8m-16-2v12h14V9m-9 12v-7h4v7',
  studio: 'm4 7 8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4',
  gallery: 'M3 7h4l2-3h6l2 3h4v13H3zm9 2a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
  observatory: 'M10 3c0 5-2 8-7 9 5 0 7 3 7 9 1-6 3-8 8-9-5-1-7-4-8-9zm9-1v6m-3-3h6',
  peak: 'M12 21C4 17 5 9 12 3c7 6 8 14 0 18ZM5 10l-3-1q0 10 10 12 10-2 10-12l-3 1',
  pier: 'M4 14 11 3v11zm10-8 6 8h-6zM3 17h18l-4 4H7z',
  mail: 'M3 5h18v14H3zm0 1 9 7 9-7',
};
const svg = (d) =>
  `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

export function createPortal({ ui, listen, lock, focusPanel, onFocus }) {
  const pin = document.createElement('div');
  pin.className = 'wl-pin';
  pin.hidden = true;
  pin.innerHTML = `<button type="button" class="wl-orb" aria-haspopup="dialog" aria-expanded="false"></button><i></i>`;
  const button = pin.querySelector('button');
  const dialog = document.createElement('dialog');
  dialog.className = 'wl-portal';
  dialog.innerHTML = `
    <div class="wl-aperture">
      <div class="wl-surface"></div>
      <div class="wl-rim"></div>
    </div>
    <button type="button" class="wl-fold" aria-label="收起并返回岛屿" title="收起并返回岛屿 (Esc)" autofocus>
      ${svg('M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4')}<span>收起</span>
    </button>`;
  ui.append(pin, dialog);
  const aperture = dialog.querySelector('.wl-aperture'),
    surface = dialog.querySelector('.wl-surface');
  const fold = dialog.querySelector('.wl-fold'),
    rim = dialog.querySelector('.wl-rim');
  const minimal = matchMedia('(prefers-reduced-motion: reduce)');
  let id = null,
    closing = false,
    animations = [],
    prefetch,
    loadTimeout;
  let lastX, lastY, size;

  function unpin() {
    if (dialog.open) return;
    pin.hidden = true;
    prefetch?.remove();
    prefetch = null;
    id = null;
  }
  function select(place) {
    unpin();
    id = place;
    const site = places[id];
    button.innerHTML = svg(symbols[id]) + '<span>' + site.label + '</span>';
    button.setAttribute('aria-label', site.name + '，' + site.action);
    button.title = site.name + ' · ' + site.action;
    // Warm the document cache during the approach without starting another WebGL scene.
    if (site.url?.startsWith('/') && !navigator.connection?.saveData) {
      prefetch = document.createElement('link');
      prefetch.rel = 'prefetch';
      prefetch.as = 'document';
      prefetch.href = site.url;
      document.head.appendChild(prefetch);
    }
    lastX = lastY = size = undefined;
  }
  function position(x, y) {
    if (!id) return;
    const offscreen = x < 0 || x > innerWidth || y < 0 || y > innerHeight;
    if (offscreen) {
      pin.hidden = true;
      return;
    }
    if (pin.hidden || !size) {
      pin.hidden = false;
      size = pin.offsetWidth;
    }
    const radius = size / 2;
    const cx = Math.round(Math.max(radius + 9, Math.min(innerWidth - radius - 9, x)));
    const cy = Math.round(
      Math.max((innerHeight < 520 ? 8 : 94) + radius, Math.min(innerHeight - radius - 94, y - radius - 16)),
    );
    if (cx === lastX && cy === lastY) return;
    lastX = cx;
    lastY = cy;
    pin.style.transform = 'translate3d(' + Math.round(cx - radius) + 'px,' + Math.round(cy - radius) + 'px,0)';
  }

  // A fixed-size document keeps its layout throughout the reveal. Only the circular
  // mask, glass rim and composited surfaces animate, all on the same timeline.
  function transition(out) {
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2,
      r = Math.max(1, rect.width / 2);
    const full = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
    const options = {
      duration: minimal.matches ? 130 : out ? 570 : 810,
      easing: out ? 'cubic-bezier(.45,.02,.21,1)' : 'cubic-bezier(.24,.75,.18,1)',
      fill: 'both',
    };
    const play = (el, frames) => el.animate(out ? [...frames].reverse() : frames, options);
    const circle = (radius) => 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)';
    rim.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px`;
    surface.style.transformOrigin = x + 'px ' + y + 'px';
    if (minimal.matches) return [play(aperture, [{ opacity: 0 }, { opacity: 1 }])];
    return [
      play(aperture, [
        { clipPath: circle(r), opacity: 0 },
        { clipPath: circle(r + (full - r) * 0.21), opacity: 1, offset: out ? 0.79 : 0.21 },
        { clipPath: circle(full), opacity: 1 },
      ]),
      play(rim, [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(' + full / r + ')', opacity: 0 },
      ]),
      play(surface, [
        { transform: 'scale(.94)', opacity: 0 },
        { transform: 'scale(.97)', opacity: 0.86, offset: 0.5 },
        { transform: 'scale(1)', opacity: 1 },
      ]),
    ];
  }
  function clearAnimations() {
    for (const animation of animations) animation.cancel();
    animations = [];
  }
  function reset() {
    clearAnimations();
    clearTimeout(loadTimeout);
    if (surface.contains(focusPanel)) {
      focusPanel.hidden = true;
      ui.appendChild(focusPanel);
      onFocus(false);
    }
    dialog.close();
    surface.replaceChildren();
    button.setAttribute('aria-expanded', 'false');
    dialog.classList.remove('wl-closing', 'wl-open');
    closing = false;
    lock(false);
    button.focus({ preventScroll: true });
  }
  function collapse() {
    if (!dialog.open || closing) return;
    closing = true;
    dialog.classList.add('wl-closing');
    fold.focus({ preventScroll: true });
    if (animations.length) {
      // Reversing in place avoids a jump when Esc interrupts the expansion.
      for (const animation of animations) animation.reverse();
    } else animations = transition(true);
    animations[0].onfinish = reset;
  }

  function loadPage(url, title) {
    clearTimeout(loadTimeout);
    dialog.dataset.view = 'page';
    dialog.setAttribute('aria-label', title);
    const loader = document.createElement('div');
    loader.className = 'wl-wait';
    loader.setAttribute('role', 'status');
    loader.textContent = title;
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.className = 'wl-destination';
    frame.src = url;
    const fallback = () => {
      loader.textContent = '页面暂时无法加载';
      const link = document.createElement('a');
      link.href = url;
      link.textContent = '单独打开 ↗';
      link.target = '_blank';
      link.rel = 'noopener';
      loader.appendChild(link);
    };
    loadTimeout = setTimeout(fallback, 12000);
    frame.addEventListener('load', () => {
      if (!surface.contains(frame)) return;
      clearTimeout(loadTimeout);
      const doc = frame.contentDocument;
      if (!doc?.querySelector('.site-shell') || doc.querySelector('.next-error-h1')) {
        fallback();
        return;
      }
      // Maintain one navigation stack. The gallery's home arrow is replaced by
      // the island return button while the page is inside this dialog.
      const gallery = !!doc.querySelector('.gallery-page');
      dialog.dataset.view = gallery ? 'gallery' : 'page';
      const style = doc.createElement('style');
      style.textContent = `
        .gallery-route-back{visibility:hidden}
        @media(max-width:860px){
          .prism-header{padding-left:65px;padding-right:9px}
          .prism-link-english{display:none}
          .prism-rail{gap:0}
          .prism-link{padding-inline:clamp(4px,1.45vw,9px)}
        }
        @media(max-width:363px){.prism-link-symbol{display:none}}`;
      doc.head.appendChild(style);
      doc.addEventListener(
        'keydown',
        (e) => {
          if (
            e.key !== 'Escape' ||
            e.repeat ||
            e.defaultPrevented ||
            doc.querySelector('dialog[open], [role="dialog"], .gallery-plan')
          )
            return;
          e.preventDefault();
          collapse();
        },
        true,
      );
      doc.addEventListener(
        'click',
        (e) => {
          const link = e.target.closest?.('a[href]');
          if (!link || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.button !== 0)
            return;
          const dest = new URL(link.href, doc.baseURI);
          if (dest.origin !== location.origin) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return;
          }
          if (link.target === '_blank' || link.hasAttribute('download') || dest.hash) return;
          e.preventDefault();
          e.stopPropagation();
          if (dest.pathname.replace(/\/$/, '') === '/windlands') {
            collapse();
            return;
          }
          if (dest.href !== doc.location.href) frame.contentWindow.location.replace(dest.href);
        },
        true,
      );
      loader.hidden = true;
      frame.classList.add('wl-ready');
      if (gallery && !closing) frame.contentWindow.focus();
    });
    surface.replaceChildren(loader, frame);
  }

  function starGallery() {
    const stars = [
      ['25', '银河拱桥'],
      ['09', '树下的银河'],
      ['01', '星下的路'],
    ];
    surface.innerHTML = `<figure class="wl-stars">
        <img alt=""/>
        <figcaption>
          <div><small>山顶观星台</small><h2></h2></div>
          <div class="wl-star-controls">
            <button aria-label="上一张">${svg('M15 5l-7 7 7 7')}</button>
            <span aria-live="polite"></span>
            <button aria-label="下一张">${svg('m9 5 7 7-7 7')}</button>
          </div>
          <button class="wl-to-gallery">走进摄影展 ↗</button>
        </figcaption>
      </figure>`;
    const img = surface.querySelector('img');
    const [prev, next, gallery] = surface.querySelectorAll('button');
    let i = 0;
    function show(num) {
      i = (num + stars.length) % stars.length;
      const [file, title] = stars[i];
      img.src = '/photography/in-the-distance/' + file + '.webp';
      img.parentElement.style.setProperty('--stars', 'url("' + img.src + '")');
      surface.querySelector('h2').textContent = img.alt = title;
      surface.querySelector('span').textContent = i + 1 + ' / ' + stars.length;
    }
    prev.onclick = () => show(i - 1);
    next.onclick = () => show(i + 1);
    gallery.onclick = () => loadPage(places.gallery.url, places.gallery.name);
    show(0);
  }
  function expand() {
    if (!id || dialog.open) return;
    const site = places[id];
    lock(true);
    dialog.dataset.view = id;
    dialog.setAttribute('aria-label', site.name);
    button.setAttribute('aria-expanded', 'true');
    if (id === 'peak') {
      surface.appendChild(focusPanel);
      focusPanel.hidden = false;
      onFocus(true);
    } else if (id === 'observatory') starGallery();
    else if (id === 'mail') {
      surface.innerHTML = `<section class="wl-letter">
        ${svg(symbols.mail)}
        <h2>山路信箱</h2><p>在 GitHub 上给岛主留一封公开信。</p>
        <a href="${site.url}" target="_blank" rel="noopener noreferrer">${site.action}</a>
      </section>`;
    } else loadPage(site.url, site.name);
    dialog.showModal();
    animations = transition(false);
    animations[0].onfinish = () => {
      clearAnimations();
      dialog.classList.add('wl-open');
    };
  }
  listen(button, 'click', expand);
  listen(fold, 'click', collapse);
  listen(dialog, 'cancel', (e) => {
    e.preventDefault();
    collapse();
  });
  listen(window, 'resize', () => {
    size = undefined;
    if (animations.length) animations[0].finish();
  });
  return {
    select,
    unpin,
    position,
    get pinned() {
      return id;
    },
    get expanded() {
      return dialog.open;
    },
    get covered() {
      return dialog.open && !(id === 'peak' && dialog.classList.contains('wl-open'));
    },
    dispose() {
      clearTimeout(loadTimeout);
      clearAnimations();
      prefetch?.remove();
      if (dialog.open) dialog.close();
      dialog.remove();
      pin.remove();
    },
  };
}
