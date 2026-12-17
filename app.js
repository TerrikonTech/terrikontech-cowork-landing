(function(){
  window.addEventListener('error', function(e){ window.__err = (e.message || '') + ' @' + (e.lineno || '') + ':' + (e.colno || ''); });
  document.documentElement.classList.add('js');

  const v = document.getElementById('film');
  const beats = Array.from(document.querySelectorAll('.beat'));
  const routeBtns = Array.from(document.querySelectorAll('.route-dots button'));
  const fill = document.getElementById('routeFill');
  const loader = document.getElementById('loader');
  const loaderFill = document.getElementById('loaderFill');
  const loaderText = document.getElementById('loaderText');
  const tc = document.getElementById('timecode');
  const topCta = document.querySelector('.topbar .cta');

  const FPS = 24;
  const TOTAL = parseFloat(beats[beats.length - 1].dataset.end) || 55;
  let dur = 35.79;
  let target = 0, current = 0;
  let forced = false;
  let loaderDone = false;
  let lastIdx = -1;
  let lastRaf = 0;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- подготовка контента к анимации ---------- */

  function splitNode(node, counter){
    if (node.nodeType === 3){
      const frag = document.createDocumentFragment();
      for (const ch of node.textContent){
        if (ch === '\n' || ch === '\r') continue;
        const s = document.createElement('span');
        s.className = 'ch' + (ch === ' ' ? ' sp' : '');
        s.textContent = ch === ' ' ? '\u00A0' : ch;
        s.style.setProperty('--i', counter.i++);
        frag.appendChild(s);
      }
      return frag;
    }
    if (node.nodeType === 1){
      if (node.tagName === 'BR' || node.classList.contains('soon')) return node.cloneNode(true);
      const clone = node.cloneNode(false);
      node.childNodes.forEach(function(c){ clone.appendChild(splitNode(c, counter)); });
      return clone;
    }
    return node.cloneNode();
  }
  beats.forEach(function(b){
    b.querySelectorAll('h2, h3.big').forEach(function(el){
      const counter = { i: 0 };
      const frag = document.createDocumentFragment();
      el.childNodes.forEach(function(n){ frag.appendChild(splitNode(n, counter)); });
      el.replaceChildren(frag);
    });
  });

  beats.forEach(function(b){
    b.querySelectorAll('.term pre').forEach(function(pre){
      const lines = pre.textContent.split(/\r?\n/);
      pre.replaceChildren();
      lines.forEach(function(line, i){
        const s = document.createElement('span');
        s.className = 'ln';
        s.textContent = line || ' ';
        s.style.setProperty('--i', i);
        pre.appendChild(s);
      });
    });
  });

  beats.forEach(function(b){
    let ai = 0;
    b.querySelectorAll('.kicker, .badge, .lead, .text, .step, .card, .caption, .note, .metrics, .cases, .plans, .faq-box, .dl-grid, .footer, .legal, .hint, .models, .providers').forEach(function(el){
      el.classList.add('anim');
      el.style.setProperty('--i', ai++);
    });
    b.querySelectorAll('.chips .chip').forEach(function(ch, i){
      ch.style.setProperty('--i', i);
    });
    b.querySelectorAll('.beat-cta .btn').forEach(function(btn, i){
      btn.style.setProperty('--d', i);
    });
  });

  if (!reduced){
    document.querySelectorAll('.btn').forEach(function(el){
      el.addEventListener('mousemove', function(e){
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.22;
        el.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      });
      el.addEventListener('mouseleave', function(){ el.style.transform = ''; });
    });
  }

  /* ---------- переключатель X10 / X20 ---------- */
  document.querySelectorAll('[data-plan-box]').forEach(function(box){
    const price = box.querySelector('[data-plan-price]');
    const link = box.querySelector('[data-plan-link]');
    const btns = Array.from(box.querySelectorAll('.seg button'));
    btns.forEach(function(btn){
      btn.addEventListener('click', function(e){
        e.preventDefault();
        const plan = btn.getAttribute('data-plan') === '20' ? '20' : '10';
        btns.forEach(function(x){ x.classList.toggle('on', x === btn); });
        if (price) price.innerHTML = (plan === '20' ? '20 000' : '10 000') + ' ₽ <i>в месяц</i>';
        if (link) link.setAttribute('href', 'https://t.me/TerrikonTech_bot?start=x' + plan);
      });
    });
  });

  /* ---------- видео и прокрутка ---------- */

  function maxScroll(){ return Math.max(1, document.documentElement.scrollHeight - window.innerHeight); }
  function clamp01(x){ return Math.max(0, Math.min(1, x)); }
  function fmt(s){ s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0'); }

  function replay(idx){
    const b = beats[idx];
    if (!b) return;
    b.classList.remove('play');
    void b.offsetWidth;
    b.classList.add('play');
  }

  function hideLoader(){
    if (loaderDone) return;
    loaderDone = true;
    loaderFill.style.width = '100%';
    loader.classList.add('hide');
    replay(lastIdx);
  }

  v.addEventListener('loadedmetadata', function(){ if (isFinite(v.duration) && v.duration > 0) dur = v.duration; });
  v.addEventListener('loadeddata', function(){ loaderFill.style.width = '70%'; });
  v.addEventListener('canplay', hideLoader);
  v.addEventListener('canplaythrough', hideLoader);
  v.addEventListener('progress', function(){
    if (v.buffered && v.buffered.length && !loaderDone){
      const end = v.buffered.end(v.buffered.length - 1);
      loaderFill.style.width = Math.max(8, Math.min(96, Math.round(end / dur * 100))) + '%';
    }
  });
  v.addEventListener('error', function(){
    loaderText.textContent = 'Видео недоступно — показываю постер';
    setTimeout(hideLoader, 600);
  });
  setTimeout(hideLoader, 6000);
  v.muted = true;

  function onScroll(){
    if (forced) return;
    target = clamp01(window.scrollY / maxScroll());
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function(){ if (!forced) target = clamp01(window.scrollY / maxScroll()); });

  function setBeat(idx){
    beats.forEach(function(b, i){
      b.classList.toggle('on', i === idx);
      if (i !== idx) b.classList.remove('play');
    });
    routeBtns.forEach(function(b, i){ b.classList.toggle('on', i === idx); });
    replay(idx);
  }

  function jumpTo(i){
    const b = beats[i]; if (!b) return;
    const start = parseFloat(b.dataset.start) || 0;
    const frac = clamp01((start + 0.15) / TOTAL);
    window.scrollTo({ top: frac * maxScroll(), behavior: reduced ? 'auto' : 'smooth' });
  }

  document.querySelectorAll('[data-jump]').forEach(function(el){
    el.addEventListener('click', function(e){
      e.preventDefault();
      jumpTo(parseInt(el.getAttribute('data-jump'), 10) || 0);
    });
  });

  const params = new URLSearchParams(location.search);
  function applyDebug(){
    let p = null;
    if (params.has('p')) p = clamp01(parseFloat(params.get('p')));
    else if (params.has('t')) p = clamp01(parseFloat(params.get('t')) / TOTAL);
    if (p !== null){
      forced = true;
      document.documentElement.style.scrollBehavior = 'auto';
      target = current = p;
      if (loader){ loader.style.display = 'none'; }
      if (params.has('still')) {
        // отладочный стоп-кадр: без прокрутки, с мгновенным показом текста
        window.scrollTo({ top: 0, behavior: 'auto' });
        const st = document.createElement('style');
        st.textContent = '.beat{transition:none!important}.js .beat .anim,.js .beat h2 .ch,.js .beat h3.big .ch,.js .beat .chips .chip,.js .beat .beat-cta .btn,.js .beat .term pre .ln{transition:none!important;animation:none!important;opacity:1!important;transform:none!important;filter:none!important}';
        document.head.appendChild(st);
        return;
      }
      window.scrollTo({ top: p * maxScroll(), behavior: 'auto' });
      setTimeout(function(){
        window.scrollTo({ top: p * maxScroll(), behavior: 'auto' });
        target = current = p;
        forced = false;
      }, 120);
    }
  }
  window.addEventListener('load', applyDebug);

  let lastT = 0;
  function step(){
    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.004, (now - lastT) / 1000 || 0.016));
    lastT = now;

    if (!forced){
      if (reduced) current = target;
      else {
        const a = 1 - Math.exp(-dt * 12);
        current += (target - current) * a;
        if (Math.abs(target - current) < 0.0002) current = target;
      }
    }

    const t = clamp01(current) * TOTAL;
    const vEnd = Math.max(0.1, dur - 0.06);
    const vt = Math.min(t, vEnd);

    try {
      if (v.readyState >= 2 && isFinite(dur)){
        const want = Math.round(vt * FPS) / FPS;
        if (!v.seeking && Math.abs(v.currentTime - want) > 0.012){
          v.currentTime = Math.min(want, vEnd);
        }
      }
      // после конца ролика — очень медленный наезд, чтобы финальный кадр не был «мёртвым»
      if (t > vEnd && TOTAL > vEnd) {
        const k = clamp01((t - vEnd) / (TOTAL - vEnd));
        v.style.transform = 'scale(' + (1 + 0.075 * k).toFixed(4) + ')';
      } else if (v.style.transform) {
        v.style.transform = '';
      }
    } catch(e){}

    let idx = 0;
    for (let i = 0; i < beats.length; i++){
      const s = parseFloat(beats[i].dataset.start) || 0;
      const e = parseFloat(beats[i].dataset.end) || 1e9;
      if (t >= s && t < e){ idx = i; break; }
      if (t >= e) idx = i;
    }
    if (idx !== lastIdx){ lastIdx = idx; setBeat(idx); }

    if (topCta){
      const show = t > 4.2;
      if (topCta.classList.contains('show') !== show) topCta.classList.toggle('show', show);
    }

    fill.style.width = (clamp01(current) * 100).toFixed(2) + '%';
    tc.textContent = fmt(vt) + ' / ' + fmt(vEnd);
  }

  function loop(){
    lastRaf = performance.now();
    step();
    requestAnimationFrame(loop);
  }

  onScroll();
  current = target;
  lastT = performance.now();
  requestAnimationFrame(loop);
  setInterval(function(){ if (performance.now() - lastRaf > 200) step(); }, 200);
})();
