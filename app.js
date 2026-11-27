/* إذاعة القرآن الكريم — player logic */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var audio = $('#audio');
  var listEl = $('#list'), qEl = $('#q'), tabsEl = $('#tabs'), emptyEl = $('#empty');
  var playBtn = $('#playBtn'), ring = $('#ring'), eq = $('#eq'), statusEl = $('#status');
  var nowName = $('#nowName'), nowSub = $('#nowSub'), libCount = $('#libCount');
  var volEl = $('#vol'), muteBtn = $('#muteBtn');
  var sleepBtn = $('#sleepBtn'), sleepMenu = $('#sleepMenu'), sleepLabel = $('#sleepLabel');
  var mini = $('#mini'), miniName = $('#miniName'), miniState = $('#miniState'), miniPlay = $('#miniPlay');
  var toastEl = $('#toast'), shareBtn = $('#shareBtn'), installBtn = $('#installBtn'), hero = $('#hero');

  var S = window.STATIONS || [];
  var CAT = { live: 'بث مباشر', reciter: 'قارئ', other: 'دروس وأذكار' };
  var state = { i: 0, playing: false, loading: false, vol: 0.8, muted: false, filter: 'all', q: '', sleepEnd: 0, retries: 0, timer: null };

  var ICON_RADIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a1 1 0 0 1 1-1zm3 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 .5h5v1.5h-5zm0 3h5V17h-5zM15.5 3l-6 5.2" fill="currentColor"/><path d="M15.5 3l-6 5.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var ICON_MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21m-3 0h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  function norm(s) {
    return (s || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 4500);
  }

  /* ---------- rendering ---------- */
  function renderList() {
    var q = norm(state.q);
    var items = S.filter(function (s) {
      if (state.filter !== 'all' && s.cat !== state.filter) return false;
      if (!q) return true;
      return norm(s.name).indexOf(q) > -1 || norm(s.tag).indexOf(q) > -1;
    });
    var frag = document.createDocumentFragment();
    items.forEach(function (s) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'station';
      btn.dataset.id = s.id;
      btn.setAttribute('aria-label', 'تشغيل ' + s.name);

      var ico = document.createElement('span');
      ico.className = 's-ico';
      ico.innerHTML = s.cat === 'live' ? ICON_RADIO : ICON_MIC;

      var main = document.createElement('span');
      main.className = 's-main';
      var nm = document.createElement('span');
      nm.className = 's-name';
      nm.textContent = s.name;
      main.appendChild(nm);
      if (s.tag) {
        var tg = document.createElement('span');
        tg.className = 's-tag';
        tg.textContent = s.tag;
        main.appendChild(tg);
      }

      var bars = document.createElement('span');
      bars.className = 's-bars';
      bars.innerHTML = '<i></i><i></i><i></i>';

      btn.appendChild(ico); btn.appendChild(main); btn.appendChild(bars);
      li.appendChild(btn);
      frag.appendChild(li);
    });
    listEl.innerHTML = '';
    listEl.appendChild(frag);
    emptyEl.hidden = items.length > 0;
    libCount.textContent = items.length + ' إذاعة';
    paintActive();
  }

  function paintActive() {
    var cur = S[state.i];
    if (!cur) return;
    var nodes = listEl.querySelectorAll('.station');
    for (var k = 0; k < nodes.length; k++) {
      var el = nodes[k];
      var on = el.dataset.id === cur.id;
      el.classList.toggle('is-active', on);
      el.classList.toggle('is-playing', on && state.playing);
    }
  }

  function renderNow() {
    var st = S[state.i];
    if (!st) return;
    nowName.textContent = st.name;
    nowSub.textContent = st.cat === 'live'
      ? (st.tag ? st.tag + ' · على مدار الساعة' : 'بث مباشر على مدار الساعة')
      : CAT[st.cat] + ' · بث مستمر';
    miniName.textContent = st.name;
    document.title = st.name + ' — إذاعة القرآن الكريم';
    paintActive();
    setMediaSession();
  }

  function setMediaSession() {
    if (!('mediaSession' in navigator)) return;
    var st = S[state.i];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: st.name,
        artist: 'إذاعة القرآن الكريم',
        album: 'بث مباشر'
      });
      navigator.mediaSession.setActionHandler('play', function () { start(); });
      navigator.mediaSession.setActionHandler('pause', function () { stop(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
    } catch (e) {}
  }

  function syncUI() {
    playBtn.classList.toggle('is-playing', state.playing);
    ring.classList.toggle('is-playing', state.playing);
    eq.classList.toggle('is-on', state.playing);
    mini.classList.toggle('is-playing', state.playing);
    playBtn.setAttribute('aria-label', state.playing ? 'إيقاف البث' : 'تشغيل البث');
    miniState.textContent = state.loading ? 'بجيب البث…' : (state.playing ? 'شغّال دلوقتي' : 'متوقف');
    if (!state.loading) statusEl.textContent = state.playing ? 'شغّال دلوقتي' : 'اضغط للتشغيل';
    paintActive();
    updateMini();
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused'; } catch (e) {}
    }
  }

  function setLoading(v) {
    state.loading = v;
    playBtn.classList.toggle('is-loading', v);
    ring.classList.toggle('is-loading', v);
    syncUI();
  }

  /* ---------- playback ---------- */
  function start() {
    var st = S[state.i];
    if (!st) return;
    setLoading(true);
    try { audio.src = (state.usedAlt && st.alt) ? st.alt : st.url; audio.load(); } catch (e) {}
    var p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function (err) {
        setLoading(false);
        state.playing = false;
        syncUI();
        if (err && err.name === 'NotAllowedError') {
          statusEl.textContent = 'دوس على زرار التشغيل عشان تبدأ';
        } else {
          toast('مش قادر أشغّل البث ده. جرب إذاعة تانية.');
        }
      });
    }
  }

  function stop() {
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) {}
    state.playing = false;
    setLoading(false);
    statusEl.textContent = 'متوقف';
    syncUI();
  }

  function toggle() { (state.playing || state.loading) ? stop() : start(); }

  audio.addEventListener('playing', function () {
    state.playing = true;
    state.retries = 0;
    setLoading(false);
    syncUI();
  });
  audio.addEventListener('pause', function () {
    state.playing = false;
    syncUI();
  });
  audio.addEventListener('waiting', function () {
    if (state.playing) setLoading(true);
  });

  var errTimer;
  function onStreamError() {
    if (!state.playing && !state.loading) return;
    clearTimeout(errTimer);
    errTimer = setTimeout(function () {
      var st = S[state.i];
      if (!state.usedAlt && st && st.alt) {
        state.usedAlt = true;
        toast('المصدر الأول مش راضي يفتح… بجرب مصدر تاني');
        start();
      } else if (state.retries < 2) {
        state.retries++;
        toast('البث اتقطع… بحاول تاني (' + state.retries + '/2)');
        start();
      } else {
        setLoading(false);
        state.playing = false;
        syncUI();
        statusEl.textContent = 'تعذر الاتصال';
        toast('مش قادر أوصل للبث ده. جرب إذاعة تانية أو راجع الإنترنت.');
      }
    }, 1800);
  }
  audio.addEventListener('error', onStreamError);
  audio.addEventListener('stalled', onStreamError);
  audio.addEventListener('ended', onStreamError);

  /* ---------- controls ---------- */
  playBtn.addEventListener('click', toggle);
  miniPlay.addEventListener('click', toggle);

  function applyVolume() {
    var v = state.muted ? 0 : state.vol;
    audio.volume = v;
    audio.muted = state.muted;
    volEl.style.setProperty('--fill', Math.round(state.vol * 100) + '%');
    muteBtn.classList.toggle('is-muted', state.muted || state.vol === 0);
  }
  volEl.addEventListener('input', function () {
    state.vol = Number(volEl.value) / 100;
    if (state.vol > 0) state.muted = false;
    applyVolume();
  });
  muteBtn.addEventListener('click', function () {
    state.muted = !state.muted;
    applyVolume();
  });

  /* sleep timer */
  sleepBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = sleepMenu.hidden;
    sleepMenu.hidden = !open;
    sleepBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', function (e) {
    if (!sleepMenu.hidden && !sleepMenu.contains(e.target) && e.target !== sleepBtn) {
      sleepMenu.hidden = true;
      sleepBtn.setAttribute('aria-expanded', 'false');
    }
  });
  sleepMenu.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-min]');
    if (!b) return;
    var min = Number(b.dataset.min);
    clearInterval(state.timer);
    if (!min) {
      state.sleepEnd = 0;
      sleepLabel.textContent = 'مؤقت النوم';
      toast('اتلغى مؤقت النوم');
    } else {
      state.sleepEnd = Date.now() + min * 60000;
      toast('البث هيقف بعد ' + (min === 60 ? 'ساعة' : min + ' دقيقة'));
      state.timer = setInterval(function () {
        var left = state.sleepEnd - Date.now();
        if (left <= 0) {
          clearInterval(state.timer);
          state.sleepEnd = 0;
          sleepLabel.textContent = 'مؤقت النوم';
          if (state.playing) { stop(); toast('تم إيقاف البث بمؤقت النوم'); }
          return;
        }
        var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
        sleepLabel.textContent = 'هيقف بعد ' + m + ':' + String(s).padStart(2, '0');
      }, 1000);
    }
    sleepMenu.hidden = true;
    sleepBtn.setAttribute('aria-expanded', 'false');
  });

  /* search + tabs */
  qEl.addEventListener('input', function () { state.q = qEl.value; renderList(); });
  tabsEl.addEventListener('click', function (e) {
    var t = e.target.closest('.tab');
    if (!t) return;
    state.filter = t.dataset.cat;
    var tabs = tabsEl.querySelectorAll('.tab');
    for (var k = 0; k < tabs.length; k++) {
      var on = tabs[k] === t;
      tabs[k].classList.toggle('is-active', on);
      tabs[k].setAttribute('aria-selected', String(on));
    }
    renderList();
  });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.station');
    if (!btn) return;
    var sid = btn.dataset.id;
    var idx = S.findIndex(function (s) { return s.id === sid; });
    if (idx < 0) return;
    if (idx === state.i && (state.playing || state.loading)) { stop(); return; }
    state.i = idx;
    state.usedAlt = false;
    state.retries = 0;
    renderNow();
    saveStation();
    start();
    if (window.innerWidth < 920) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  /* share / install */
  var SITE = 'https://enga88med-creator.github.io/';
  function pick() {
    var D = window.DAILY || [];
    var d = new Date();
    var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return D.length ? D[day % D.length] : null;
  }
  var today = pick();
  if (today) {
    document.getElementById('dailyText').textContent = today.k === 'a' ? '﴿ ' + today.t + ' ﴾' : today.t;
    document.getElementById('dailyRef').textContent = today.r;
    document.getElementById('dailyKicker').textContent = today.k === 'a' ? 'آية اليوم' : 'ذكر اليوم';
  } else { document.getElementById('daily').hidden = true; }

  function waOpen(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); }
  function ayahText() {
    var body = today.k === 'a' ? '﴿ ' + today.t + ' ﴾\n' + today.r : today.t;
    return (today.k === 'a' ? 'آية اليوم 🤲' : 'ذكر اليوم 🤲') + '\n\n' + body + '\n\nإذاعة القرآن الكريم بث مباشر، بدون إعلانات، نسألكم الدعاء:\n' + SITE;
  }
  function siteText() { return 'إذاعة القرآن الكريم بث مباشر بدون إعلانات، 176 إذاعة وقارئ. نسألكم الدعاء 🤲\n' + SITE; }

  function shareSite() {
    var data = { title: 'إذاعة القرآن الكريم — بث مباشر', text: 'إذاعة القرآن الكريم بث مباشر — نسألكم الدعاء 🤲', url: SITE };
    if (navigator.share) {
      navigator.share(data).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(data.text + '\n' + SITE).then(function () { toast('اتنسخ اللينك — ابعتو لحد تدعو لك'); })
        .catch(function () { toast('انسخ اللينك من شريط العنوان'); });
    }
  }
  shareBtn.addEventListener('click', shareSite);
  var shareSadaqaBtn = document.getElementById('shareSadaqa');
  if (shareSadaqaBtn) shareSadaqaBtn.addEventListener('click', shareSite);
  document.getElementById('waSite').addEventListener('click', function () { waOpen(siteText()); });
  document.getElementById('waAyah').addEventListener('click', function () { if (today) waOpen(ayahText()); });

  /* ayah image (canvas, made on the phone) */
  function wrapLines(ctx, text, maxW) {
    var words = text.split(' '), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function drawCard() {
    var W = 1080, H = 1350, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var g = x.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, H * 0.8);
    g.addColorStop(0, '#2a6a58'); g.addColorStop(1, '#0c211b');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(217,180,91,.55)'; x.lineWidth = 3; x.strokeRect(48, 48, W - 96, H - 96);
    x.strokeStyle = 'rgba(217,180,91,.25)'; x.lineWidth = 1.5; x.strokeRect(66, 66, W - 132, H - 132);
    x.fillStyle = '#d9b45b';
    x.font = '700 44px Amiri, serif';
    x.fillText(today.k === 'a' ? 'آية اليوم' : 'ذكر اليوم', W / 2, 190);
    x.fillRect(W / 2 - 70, 232, 140, 3);
    var body = today.k === 'a' ? '﴿' + today.t + '﴾' : today.t;
    var size = 76, lines;
    while (true) {
      x.font = '400 ' + size + 'px Amiri, serif';
      lines = wrapLines(x, body, W - 260);
      if (lines.length * size * 1.9 < 720 || size <= 40) break;
      size -= 4;
    }
    var lh = size * 1.9, top = 660 - (lines.length * lh) / 2 + lh / 2;
    x.fillStyle = '#f5f0e4';
    lines.forEach(function (l, i) { x.fillText(l, W / 2, top + i * lh); });
    x.fillStyle = '#9db3a8'; x.font = '400 38px Cairo, sans-serif';
    x.fillText(today.r, W / 2, 1060);
    x.fillStyle = '#f2d99a'; x.font = '700 46px Amiri, serif';
    x.fillText('نسألكم الدعاء', W / 2, 1160);
    x.fillStyle = '#9db3a8'; x.font = '400 32px Cairo, sans-serif';
    x.fillText('إذاعة القرآن الكريم · enga88med-creator.github.io', W / 2, 1230);
    return c;
  }
  function shareImage() {
    if (!today) return;
    var fonts = (document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('400 40px Amiri'), document.fonts.load('700 40px Amiri'), document.fonts.load('400 30px Cairo')]) : Promise.resolve();
    fonts.catch(function () {}).then(function () {
      var c = drawCard();
      c.toBlob(function (blob) {
        if (!blob) { toast('مقدرتش أعمل الصورة'); return; }
        var file = new File([blob], 'quran-ayah.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], text: 'نسألكم الدعاء 🤲 ' + SITE }).catch(function () {});
        } else {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = 'quran-ayah.png';
          document.body.appendChild(a); a.click(); a.remove();
          toast('الصورة اتحفظت على جهازك، ابعتها لمين تحب');
        }
      }, 'image/png');
    });
  }
  document.getElementById('imgAyah').addEventListener('click', shareImage);

  /* install (PWA) */
  var installEvent = null;
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (standalone) installBtn.hidden = true;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvent = e;
    installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', function () { installBtn.hidden = true; toast('اتثبّت التطبيق على الشاشة'); });
  installBtn.addEventListener('click', function () {
    if (installEvent) {
      installEvent.prompt();
      installEvent.userChoice.finally(function () { installEvent = null; });
    } else if (isIOS) {
      toast('من زرار المشاركة في سفاري اختار: إضافة إلى الشاشة الرئيسية');
    } else {
      toast('من قائمة المتصفح (⋮) اختار: تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية');
    }
  });

  /* mini player visibility */
  function updateMini() {
    var r = hero.getBoundingClientRect();
    var heroVisible = r.bottom > 140 && r.top < window.innerHeight - 120;
    mini.hidden = heroVisible || !(state.playing || state.loading);
  }
  window.addEventListener('scroll', updateMini, { passive: true });
  window.addEventListener('resize', updateMini);

  /* keyboard */
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space') return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'BUTTON' || t.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    toggle();
  });


  /* visitor counter — GoatCounter (anonymous, no cookies) */
  function bumpCounter() {
    var wrap = document.getElementById('visitCount');
    var num = document.getElementById('visitNum');
    if (!wrap || !num) return;
    /* rotate a harmless ?start= key so the counter is not stuck on a cached value */
    var bucket = new Date(Date.UTC(2020, 0, 1) + (Math.floor(Date.now() / 300000) % 60) * 86400000).toISOString().slice(0, 10);
    fetch('https://quran-radio.goatcounter.com/counter/TOTAL.json?start=' + bucket, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d) return;
        var v = parseInt(String(d.count || '0').replace(/[^0-9]/g, ''), 10);
        if (!isFinite(v)) return;
        num.textContent = v.toLocaleString('en-US');
        wrap.hidden = false;
      })
      .catch(function () {});
  }

  function saveStation() {
    try { localStorage.setItem('quran-radio:last', S[state.i].id); } catch (e) {}
  }

  /* boot */
  (function boot() {
    var last = null;
    try { last = localStorage.getItem('quran-radio:last'); } catch (e) {}
    if (last) {
      var i = S.findIndex(function (s) { return s.id === last; });
      if (i > -1) state.i = i;
    }
    applyVolume();
    bumpCounter();
    renderNow();
    renderList();
    statusEl.textContent = 'اضغط للتشغيل';
    syncUI();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        reg.update().catch(function () {});
      }).catch(function () {});
      var hadController = !!navigator.serviceWorker.controller;
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded || !hadController) return;
        reloaded = true;
        location.reload();
      });
    }
  })();
})();
