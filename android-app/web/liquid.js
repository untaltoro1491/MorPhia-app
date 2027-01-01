// Capa visual "gota" + puente con Android. Se carga después de la lógica de index.html
// y reemplaza solo las funciones de presentación; los datos no se tocan aquí.
(() => {
  const $ = (id) => document.getElementById(id);
  const native = window.MorphiaNative || null;
  const root = document.documentElement;
  const calm = () => root.classList.contains('lite') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const haptic = () => { if (native) native.haptic(); };

  // Resorte físico convertido a linear(); cubic-bezier en WebViews antiguos.
  const spring = (() => {
    if (!CSS.supports('transition-timing-function', 'linear(0, 1)')) return 'cubic-bezier(.3,1.3,.5,1)';
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      pts.push((1 - Math.exp(-7 * t) * (Math.cos(9 * t) + (7 / 9) * Math.sin(9 * t))).toFixed(4));
    }
    pts[40] = 1;
    return `linear(${pts.join(',')})`;
  })();
  const flow = 'cubic-bezier(.32,.72,.16,1)';

  // ---------- Piezas del DOM ----------
  const ICON = {
    sale: '<svg viewBox="0 0 24 24"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>',
    buy: '<svg viewBox="0 0 24 24"><path d="m4 8 8-4 8 4v8l-8 4-8-4V8Z"/><path d="m4 8 8 4 8-4M12 12v8"/></svg>',
    scan: '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M12 9v6M16 9v6"/></svg>',
    spend: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9.5 8h5M9.5 12h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="margin:auto"><path d="M9 6h11v12H9l-6-6 6-6ZM12.5 10l4 4m0-4-4 4"/></svg>',
  };
  const ACTIONS = [
    ['openSaleModal', 'sale', 'Venta', '#4ade80'],
    ['openPurchaseModal', 'buy', 'Compra', '#2ee6cf'],
    ['openScannerModal', 'scan', 'Escanear', '#b197fc'],
    ['openExpenseModal', 'spend', 'Gasto', '#ff6b8b'],
  ];

  document.body.classList.remove('cyber-grid-bg');
  document.body.insertAdjacentHTML('afterbegin', `
    <div id="wallpaper"></div>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="goo">
      <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b"/>
      <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"/></filter></svg>`);

  const shell = $('app-shell');
  const tools = shell.querySelector('header > div:last-child');
  const [, excel, gear, lock] = tools.children;
  tools.firstElementChild.remove(); // "Cotizar" ya está en el dock
  excel.innerHTML = ICON.table;
  [[excel, 'Descargar Excel'], [gear, 'Ajustes'], [lock, 'Bloquear']].forEach(([b, name]) => { b.className = 'orb'; b.setAttribute('aria-label', name); });

  const quick = $('tab-dashboard').firstElementChild;
  quick.className = 'quick';
  quick.innerHTML = ACTIONS.map(([fn, ic, label, c]) => `<button onclick="${fn}()" style="--c:${c}"><i>${ICON[ic]}</i>${label}</button>`).join('');
  const kpis = quick.nextElementSibling;
  kpis.id = 'kpis';
  $('tab-dashboard').prepend(kpis);

  $('btn-install-pwa').closest('.glass-panel').remove(); // ya está instalada
  const lite = document.createElement('label');
  lite.className = 'glass-panel p-4 flex items-center justify-between gap-3';
  lite.innerHTML = '<span><b class="text-sm">Reducir efectos</b><br><span class="text-xs text-gray-400">Menos transparencias y animación. Úsalo si el celular va lento.</span></span><input id="lite-toggle" type="checkbox">';
  $('tab-settings').firstElementChild.after(lite);
  $('lite-toggle').onchange = (e) => { root.classList.toggle('lite', e.target.checked); localStorage.setItem('morphia_lite', e.target.checked ? '1' : ''); placeDrop(true); };
  $('lite-toggle').checked = !!localStorage.getItem('morphia_lite');
  root.classList.toggle('lite', $('lite-toggle').checked);

  $('btn-inv-general').parentElement.classList.add('seg');
  document.querySelectorAll('[id^=modal-] button').forEach((b) => { if (b.textContent.trim() === '✕' && /close/.test(b.getAttribute('onclick') || '')) { b.className = 'sheet-x'; b.setAttribute('aria-label', 'Cerrar'); } });

  const keys = document.querySelectorAll('#pin-screen .grid button');
  keys[9].className = 'txt'; keys[9].textContent = 'Borrar';
  keys[11].className = 'txt'; keys[11].innerHTML = ICON.back; keys[11].setAttribute('aria-label', 'Borrar último número');

  // ---------- De dónde nace la gota ----------
  let origin = { x: innerWidth / 2, y: innerHeight - 50, t: 0 };
  addEventListener('pointerdown', (e) => {
    origin = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (e.target.closest('button')) haptic();
  }, { capture: true, passive: true });
  const birth = () => (performance.now() - origin.t < 1200 ? origin : { x: innerWidth / 2, y: innerHeight - 60 });

  // ---------- Dock ----------
  const nav = shell.querySelector('nav');
  nav.insertAdjacentHTML('afterbegin', '<div id="dock-goo"><b></b><b></b></div>');
  const [lead, tail] = $('dock-goo').children;
  let dropX = null;
  function placeDrop(still) {
    const on = nav.querySelector('.nav-btn.on');
    $('dock-goo').classList.toggle('off', !on);
    if (!on || !on.offsetWidth) return;
    const w = on.offsetWidth;
    const to = nav.clientLeft + on.getBoundingClientRect().left - nav.getBoundingClientRect().left - nav.clientLeft * 2;
    const from = dropX === null ? to : dropX;
    dropX = to;
    lead.style.width = tail.style.width = w + 'px';
    const at = (x, s = '') => `translateX(${x}px) ${s}`;
    lead.style.transform = tail.style.transform = at(to);
    if (still || from === to || calm()) return;
    // Una gota sale primero y la otra la sigue: el filtro las une y se estira.
    lead.animate([{ transform: at(from) }, { transform: at(from + (to - from) * .6, 'scale(1.06,.84)'), offset: .3 }, { transform: at(to) }], { duration: 620, easing: spring });
    tail.animate([{ transform: at(from, 'scale(.9)') }, { transform: at(from + (to - from) * .2, 'scale(.8)'), offset: .35 }, { transform: at(to) }], { duration: 560, easing: flow });
  }
  addEventListener('resize', () => placeDrop(true));

  // ---------- Gota "+" ----------
  document.body.insertAdjacentHTML('beforeend', `<div id="drops-scrim"></div><div class="drops away hidden" id="drops">
    <div class="drops-goo">${[0, 1, 2, 3, 4].map((n) => `<b style="--n:${n}"></b>`).join('')}</div>
    ${ACTIONS.map(([fn, ic, label], i) => `<button class="leaf" style="--n:${i + 1}" data-fn="${fn}"><span>${label}</span><i>${ICON[ic]}</i></button>`).join('')}
    <button class="plus" aria-label="Registrar" aria-expanded="false">${ICON.plus}</button></div>`);
  const drops = $('drops');
  function setDrops(open) {
    drops.classList.toggle('open', open);
    $('drops-scrim').classList.toggle('on', open);
    drops.querySelector('.plus').setAttribute('aria-expanded', open);
  }
  drops.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('plus')) return setDrops(!drops.classList.contains('open'));
    setDrops(false);
    window[b.dataset.fn]();
  };
  $('drops-scrim').onclick = () => setDrops(false);

  // ---------- Secciones ----------
  const TABS = ['dashboard', 'inventory', 'clients', 'shipping', 'quoter', 'settings'];
  let current = 'dashboard';
  let clean = null;
  function paintNav() {
    nav.querySelectorAll('.nav-btn').forEach((b) => {
      const on = b.dataset.nav === current;
      b.className = 'nav-btn' + (on ? ' on' : '');
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    drops.classList.toggle('away', current !== 'inventory' && current !== 'clients');
  }
  window.switchTab = (name) => {
    if (!TABS.includes(name)) return;
    setDrops(false);
    if (name === current) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (clean) clean();
    const old = $('tab-' + current);
    const next = $('tab-' + name);
    const y = scrollY;
    current = name;
    if (name === 'shipping') { populateShippingClientDropdown(); updateShippingPreview(); }
    if (name === 'quoter') { populateQuoterMaterialSources(); populateQuoterClientDropdown(); recalc3DQuote(); }
    if (name === 'settings') syncGoogleSheetsForm();
    paintNav();
    next.classList.remove('hidden');
    if (calm()) { old.classList.add('hidden'); scrollTo(0, 0); placeDrop(true); return; }

    old.style.top = `${16 - y}px`;
    old.classList.add('leaving');
    scrollTo(0, 0);
    const p = birth();
    const box = next.getBoundingClientRect();
    const r = Math.hypot(Math.max(p.x, innerWidth - p.x), Math.max(p.y, innerHeight - p.y)) + 40;
    const at = `at ${p.x - box.left}px ${p.y - box.top}px`;
    const drop = document.createElement('div');
    drop.className = 'ripple-drop';
    drop.style.left = p.x + 'px'; drop.style.top = p.y + 'px';
    document.body.append(drop);
    const anims = [
      old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: 240, easing: 'ease-out', fill: 'forwards' }),
      next.animate([{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${r}px ${at})` }], { duration: 560, easing: flow }),
      next.animate([{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 700, easing: spring }),
      drop.animate([{ transform: 'scale(.2)', opacity: .9 }, { transform: `scale(${r / 50 * .7}, ${r / 50 * .78})`, opacity: .5, offset: .55 }, { transform: `scale(${r / 50})`, opacity: 0 }], { duration: 560, easing: flow, fill: 'forwards' }),
    ];
    next.style.transformOrigin = `${p.x - box.left}px ${p.y - box.top}px`;
    clean = () => {
      clean = null;
      anims.forEach((a) => a.cancel());
      drop.remove();
      old.classList.remove('leaving');
      old.style.top = next.style.transformOrigin = '';
      TABS.forEach((t) => $('tab-' + t).classList.toggle('hidden', t !== current));
    };
    const mine = clean;
    anims[2].onfinish = () => { if (clean === mine) mine(); };
    placeDrop();
  };

  // ---------- Hojas ----------
  const origins = {};
  window.openModal = (id) => {
    const el = $(id);
    if (!el || (!el.classList.contains('hidden') && !el.classList.contains('closing'))) return;
    const panel = el.firstElementChild;
    panel.getAnimations().forEach((a) => a.cancel());
    el.classList.remove('hidden', 'closing');
    panel.scrollTop = 0;
    panel.style.transform = '';
    document.body.style.overflow = 'hidden';
    if (calm()) return;
    const box = panel.getBoundingClientRect();
    const p = birth();
    const o = origins[id] = { x: p.x - box.left, y: p.y - box.top };
    const r = Math.hypot(Math.max(o.x, box.width - o.x), Math.max(Math.abs(o.y), Math.abs(box.height - o.y)));
    panel.style.transformOrigin = `${o.x}px ${o.y}px`;
    panel.animate([{ clipPath: `circle(28px at ${o.x}px ${o.y}px)` }, { clipPath: `circle(${r + 30}px at ${o.x}px ${o.y}px)` }], { duration: 480, easing: flow });
    panel.animate([{ transform: 'scale(.72)' }, { transform: 'none' }], { duration: 680, easing: spring });
  };
  window.closeModal = (id) => {
    const el = $(id);
    if (!el || el.classList.contains('hidden') || el.classList.contains('closing')) return;
    if (document.activeElement) document.activeElement.blur();
    const panel = el.firstElementChild;
    const done = () => {
      el.classList.add('hidden'); el.classList.remove('closing');
      panel.style.transform = '';
      if (!openSheet()) document.body.style.overflow = '';
    };
    if (calm()) return done();
    el.classList.add('closing');
    const moved = panel.style.transform;
    const a = moved
      ? panel.animate([{ transform: moved }, { transform: 'translateY(110%)' }], { duration: 220, easing: 'ease-in' })
      : panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.5)' }], { duration: 230, easing: 'cubic-bezier(.5,0,.75,.3)' });
    a.onfinish = done;
  };
  const openSheet = () => [...document.querySelectorAll('[id^=modal-]:not(.hidden):not(.closing)')].filter((m) => m.classList.contains('fixed')).pop();
  const dismiss = (sheet) => sheet.querySelector('.sheet-x').click();

  document.querySelectorAll('[id^=modal-].fixed').forEach((m) => {
    const panel = m.firstElementChild;
    const head = panel.firstElementChild;
    let y0 = null;
    head.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { y0 = e.clientY; head.setPointerCapture(e.pointerId); } });
    head.addEventListener('pointermove', (e) => { if (y0 !== null) panel.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
    const end = (e) => {
      if (y0 === null) return;
      const dy = e.clientY - y0;
      y0 = null;
      if (dy > 110) return dismiss(m);
      const from = panel.style.transform;
      panel.style.transform = '';
      if (dy > 2) panel.animate([{ transform: from }, { transform: 'none' }], { duration: 500, easing: spring });
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    // Tocar afuera cierra, salvo en formularios: ahí se perdería lo escrito.
    m.addEventListener('click', (e) => { if (e.target === m && !m.querySelector('form')) dismiss(m); });
  });

  // ---------- Escáner: la cámara siempre se apaga, aunque falle o se cierre a mitad de inicio ----------
  let camera = null;
  window.openScannerModal = () => {
    activeScannedProduct = null;
    $('scan-result-box').classList.add('hidden');
    $('manual-scan-input').value = '';
    openModal('modal-scanner');
    if (camera) return;
    const reader = new Html5Qrcode('qr-reader');
    let last = '';
    let lastAt = 0;
    const started = reader.start({ facingMode: 'environment' }, { fps: 12, qrbox: { width: 240, height: 150 } }, (code) => {
      const now = Date.now();
      if (code === last && now - lastAt < 2500) { lastAt = now; return; }
      last = code; lastAt = now;
      haptic();
      $('manual-scan-input').value = code;
      lookupScannedCode(code);
    }, () => {});
    camera = { reader, started };
    started.catch(() => { if (camera && camera.reader === reader) { camera = null; showToast('Sin acceso a la cámara. Escribe el código.', 'neonAmber'); } });
  };
  window.closeScannerModal = () => {
    closeModal('modal-scanner');
    const c = camera;
    camera = null;
    if (c) c.started.then(() => c.reader.stop()).then(() => c.reader.clear()).catch(() => {});
  };

  // ---------- Confirmar antes de borrar ----------
  document.body.insertAdjacentHTML('beforeend', `<div id="modal-confirm" class="hidden fixed inset-0 z-50 flex justify-center"><div class="w-full glass-panel space-y-4">
    <div class="flex items-center justify-between gap-3"><h3 class="text-base font-bold">¿Eliminar?</h3><button class="sheet-x" aria-label="Cerrar">✕</button></div>
    <p class="text-sm" id="confirm-text"></p>
    <div class="grid grid-cols-2 gap-2"><button class="rounded-xl bg-white/10 font-semibold py-3" id="confirm-no">Cancelar</button><button class="rounded-xl bg-neonMagenta text-obsidian font-semibold py-3" id="confirm-yes">Eliminar</button></div></div></div>`);
  const noConfirm = () => closeModal('modal-confirm');
  $('confirm-no').onclick = noConfirm;
  $('modal-confirm').querySelector('.sheet-x').onclick = noConfirm;
  [['deleteProduct', 'products'], ['deleteClient', 'clients'], ['deleteWorkshopSpool', 'workshopSpools']].forEach(([fn, key]) => {
    const run = window[fn];
    window[fn] = (id) => {
      const item = (window.appState[key] || []).find((x) => x.id === id);
      $('confirm-text').textContent = `“${item ? item.name : 'Este registro'}” se borrará en todos los celulares. No se puede deshacer.`;
      $('confirm-yes').onclick = () => { noConfirm(); run(id); };
      openModal('modal-confirm');
    };
  });

  // ---------- Avisos ----------
  const TONE = { neonCyan: '#2ee6cf', neonGreen: '#4ade80', neonMagenta: '#ff6b8b', neonAmber: '#ffc24b', neonPurple: '#b197fc' };
  window.showToast = (msg, color) => {
    const el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status');
    el.style.setProperty('--c', TONE[color] || TONE.neonCyan);
    el.textContent = msg;
    $('toast-container').replaceChildren(el);
    if (!calm()) el.animate([{ transform: 'translateY(-70px) scale(.3)' }, { transform: 'none' }], { duration: 650, easing: spring });
    setTimeout(() => { el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-30px) scale(.6)' }], { duration: 220, fill: 'forwards' }).onfinish = () => el.remove(); }, 2800);
  };

  // ---------- Entrada, PIN y bloqueo ----------
  window.startSplashSequence = () => {
    $('splash-progress').style.width = '100%';
    $('splash-status').textContent = 'Abriendo tu taller…';
    setTimeout(() => {
      $('pin-screen').classList.remove('hidden');
      $('splash-screen').style.opacity = '0';
      setTimeout(() => $('splash-screen').classList.add('hidden'), 450);
    }, 900);
  };
  new MutationObserver(() => {
    const open = !shell.classList.contains('hidden');
    drops.classList.toggle('hidden', !open);
    if (!open) { setDrops(false); return; }
    placeDrop(true);
    if (calm()) return;
    const p = birth();
    const a = shell.animate([{ clipPath: `circle(36px at ${p.x}px ${p.y}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${p.x}px ${p.y}px)` }], { duration: 620, easing: flow });
    a.onfinish = () => a.cancel();
  }).observe(shell, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => {
    if ($('pin-error-msg').textContent && !calm()) $('pin-dots').animate([0, -12, 11, -7, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 });
  }).observe($('pin-error-msg'), { childList: true });
  paintNav();

  // Botón/gesto "atrás" de Android. false = no había nada que cerrar.
  window.morphiaBack = () => {
    if (drops.classList.contains('open')) { setDrops(false); return true; }
    const s = openSheet();
    if (s) { dismiss(s); return true; }
    if (!shell.classList.contains('hidden') && current !== 'dashboard') { switchTab('dashboard'); return true; }
    return false;
  };

  // ---------- Puente Android: guardar, compartir, imprimir, enlaces ----------
  if (!native) return;
  const toBase64 = (blob) => new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = bad;
    r.readAsDataURL(blob);
  });
  const saveLink = async (a) => {
    try {
      const blob = await (await fetch(a.href)).blob();
      const ok = native.saveFile(a.download, blob.type, await toBase64(blob));
      showToast(ok ? 'Guardado en Descargas' : 'No se pudo guardar el archivo', ok ? 'neonGreen' : 'neonMagenta');
    } catch (e) { showToast('No se pudo guardar el archivo', 'neonMagenta'); }
  };
  // jsPDF, SheetJS y las imágenes descargan con un enlace <a download>.
  const { click, dispatchEvent } = { click: HTMLElement.prototype.click, dispatchEvent: EventTarget.prototype.dispatchEvent };
  const isFile = (a) => a.download && /^(blob|data):/.test(a.href);
  HTMLAnchorElement.prototype.click = function () { return isFile(this) ? void saveLink(this) : click.call(this); };
  HTMLAnchorElement.prototype.dispatchEvent = function (e) {
    if (e.type === 'click' && isFile(this)) { saveLink(this); return true; }
    return dispatchEvent.call(this, e);
  };
  window.open = (url) => { native.openUrl(String(url)); return null; };
  Object.defineProperty(navigator, 'canShare', { value: (d) => !!(d && d.files && d.files.length === 1) });
  Object.defineProperty(navigator, 'share', {
    value: async (d) => {
      const f = d.files[0];
      if (!native.shareFile(f.name, f.type, await toBase64(f), d.text || '')) throw new Error('share');
    },
  });
  window.printThermalCanvas = async (canvasId, recordGuide) => {
    const guide = canvasId === 'shipping-preview-canvas';
    const h = guide ? 100 : 52;
    if (recordGuide) saveGuideRecord();
    const pdf = new jspdf.jsPDF({ orientation: guide ? 'portrait' : 'landscape', unit: 'mm', format: [100, h], compress: true });
    pdf.addImage($(canvasId).toDataURL('image/png'), 'PNG', 0, 0, 100, h);
    native.printPdf(guide ? 'Guia MorPhia 3D' : 'Etiqueta MorPhia 3D', await toBase64(pdf.output('blob')), 100, h);
  };
})();
