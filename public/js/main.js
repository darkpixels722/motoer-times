/* ============================================================
   MOTOR TIMES — PUBLIC JS (no dependencies, ~4 KB gzipped)
   ============================================================ */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var html = document.documentElement;
  var body = document.body;

  /* The site is always light (no dark mode). Clear any old saved choice. */
  try { localStorage.removeItem('mt_theme'); } catch (e) {}

  /* ─── Mobile drawer ─────────────────────────────────────── */
  var hamburger = $('hamburger');
  var drawer = $('mobileNav');
  var backdrop = $('drawerBackdrop');
  var drawerClose = $('drawerClose');
  var lastFocus = null;

  function openDrawer() {
    if (!drawer) return;
    lastFocus = document.activeElement;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    if (backdrop) { backdrop.hidden = false; requestAnimationFrame(function () { backdrop.classList.add('show'); }); }
    if (hamburger) { hamburger.classList.add('active'); hamburger.setAttribute('aria-expanded', 'true'); }
    body.classList.add('no-scroll');
    var first = drawer.querySelector('a, button, input');
    if (first) first.focus();
  }
  function closeDrawer() {
    if (!drawer || !drawer.classList.contains('open')) return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    if (backdrop) { backdrop.classList.remove('show'); setTimeout(function () { backdrop.hidden = true; }, 250); }
    if (hamburger) { hamburger.classList.remove('active'); hamburger.setAttribute('aria-expanded', 'false'); }
    body.classList.remove('no-scroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (hamburger) hamburger.addEventListener('click', function () {
    drawer && drawer.classList.contains('open') ? closeDrawer() : openDrawer();
  });
  if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
  if (backdrop) backdrop.addEventListener('click', closeDrawer);
  if (drawer) drawer.addEventListener('click', function (e) { if (e.target.closest('a')) closeDrawer(); });

  /* ─── "More" dropdown (keyboard + touch friendly) ───────── */
  document.querySelectorAll('.nav-more').forEach(function (btn) {
    var item = btn.parentElement;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var open = item.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (!item.contains(e.target)) { item.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    });
  });

  /* ─── Fit the main menu: links that don't fit go into "More" ─ */
  var mainNav = document.querySelector('.main-nav');
  var moreMenu = mainNav && mainNav.querySelector('.nav-dropdown');
  if (mainNav && moreMenu) {
    var navLinks = Array.prototype.slice.call(mainNav.querySelectorAll(':scope > a.nav-link'));
    var extras = navLinks.map(function (a) {
      var copy = document.createElement('a');
      copy.href = a.href; copy.textContent = a.textContent; copy.hidden = true;
      copy.className = 'nav-overflow-link';
      return copy;
    });
    extras.slice().reverse().forEach(function (c) { moreMenu.insertBefore(c, moreMenu.firstChild); });
    var fitNav = function () {
      navLinks.forEach(function (a, i) { a.hidden = false; extras[i].hidden = true; });
      if (!mainNav.offsetParent) return; // menu hidden on small screens
      var overflows = function () {
        var box = mainNav.getBoundingClientRect();
        var kids = mainNav.children;
        var first = kids[0].getBoundingClientRect(), last = kids[kids.length - 1].getBoundingClientRect();
        return first.left < box.left - 1 || last.right > box.right + 1;
      };
      for (var i = navLinks.length - 1; i > 0 && overflows(); i--) {
        navLinks[i].hidden = true; extras[i].hidden = false;
      }
    };
    fitNav();
    var fitTimer;
    window.addEventListener('resize', function () { clearTimeout(fitTimer); fitTimer = setTimeout(fitNav, 100); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNav);
  }

  /* ─── Search overlay + live suggestions ─────────────────── */
  var searchOverlay = $('searchOverlay');
  var searchInput = $('searchInput');
  var suggestions = $('searchSuggestions');
  var suggestTimer = null;

  function openSearch() {
    if (!searchOverlay) return;
    closeDrawer();
    searchOverlay.hidden = false;
    requestAnimationFrame(function () { searchOverlay.classList.add('active'); });
    body.classList.add('no-scroll');
    if (searchInput) searchInput.focus();
  }
  function closeSearch() {
    if (!searchOverlay || searchOverlay.hidden) return;
    searchOverlay.classList.remove('active');
    body.classList.remove('no-scroll');
    setTimeout(function () { searchOverlay.hidden = true; }, 200);
  }
  var searchToggle = $('searchToggle');
  if (searchToggle) searchToggle.addEventListener('click', openSearch);
  var searchClose = $('searchClose');
  if (searchClose) searchClose.addEventListener('click', closeSearch);
  if (searchOverlay) searchOverlay.addEventListener('click', function (e) { if (e.target === searchOverlay) closeSearch(); });

  if (searchInput && suggestions) {
    searchInput.addEventListener('input', function () {
      var q = searchInput.value.trim();
      clearTimeout(suggestTimer);
      if (q.length < 2) { suggestions.innerHTML = ''; return; }
      suggestTimer = setTimeout(function () {
        fetch('/api/search-suggest?q=' + encodeURIComponent(q))
          .then(function (r) { return r.json(); })
          .then(function (rows) {
            suggestions.innerHTML = '';
            rows.forEach(function (row) {
              var a = document.createElement('a');
              a.className = 'search-suggestion-item';
              a.href = '/article/' + row.slug;
              a.textContent = row.title;
              suggestions.appendChild(a);
            });
          }).catch(function () {});
      }, 180);
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSearch(); closeDrawer(); }
    if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  });

  /* ─── Scroll effects (one rAF-throttled listener) ───────── */
  var header = $('siteHeader');
  var scrollTopBtn = $('scrollTop');
  var progressBar = null;
  var article = document.querySelector('.article-content');
  if (article) {
    progressBar = document.createElement('div');
    progressBar.className = 'reading-progress';
    body.appendChild(progressBar);
  }
  var lastY = 0, ticking = false;
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (header) {
      header.classList.toggle('scrolled', y > 60);
      // Hide the header while scrolling down on phones, show it again on the way up
      header.classList.toggle('header-hidden', y > 320 && y > lastY && window.innerWidth < 1025);
    }
    if (scrollTopBtn) scrollTopBtn.classList.toggle('visible', y > 600);
    if (progressBar && article) {
      var top = article.offsetTop, h = article.offsetHeight, wh = window.innerHeight;
      var p = Math.min(100, Math.max(0, ((y - top + wh) / (h + wh)) * 100));
      progressBar.style.transform = 'scaleX(' + (p / 100) + ')';
    }
    lastY = y;
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();
  if (scrollTopBtn) scrollTopBtn.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ─── Newsletter forms (AJAX with graceful fallback) ────── */
  document.querySelectorAll('form.newsletter-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (!window.fetch) return; // plain POST still works
      e.preventDefault();
      var input = form.querySelector('input[type="email"]');
      var btn = form.querySelector('button');
      var original = btn.innerHTML;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
      btn.disabled = true;
      fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ email: input.value })
      }).then(function (r) { return r.json(); }).then(function (data) {
        if (data.success) {
          btn.innerHTML = '<i class="fas fa-check"></i> Subscribed!';
          btn.classList.add('is-success');
          input.value = '';
        } else {
          btn.innerHTML = original; btn.disabled = false;
          toast(data.message || 'Subscription failed. Please try again.', 'error');
        }
      }).catch(function () {
        btn.innerHTML = original; btn.disabled = false;
        toast('Network error. Please try again.', 'error');
      });
    });
  });

  /* ─── Toasts + auto-dismiss flash messages ──────────────── */
  function toast(msg, type) {
    var stack = document.querySelector('.flash-stack');
    if (!stack) { stack = document.createElement('div'); stack.className = 'flash-stack'; body.appendChild(stack); }
    var el = document.createElement('div');
    el.className = 'flash-alert flash-alert--' + (type || 'success');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(function () { el.classList.add('hide'); setTimeout(function () { el.remove(); }, 300); }, 4000);
  }
  window.mtToast = toast;
  document.querySelectorAll('.flash-alert').forEach(function (el) {
    setTimeout(function () { el.classList.add('hide'); setTimeout(function () { el.remove(); }, 300); }, 5000);
  });

  /* ─── Copy link buttons ─────────────────────────────────── */
  document.querySelectorAll('[data-copy-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = btn.getAttribute('data-copy-link') || location.href;
      if (navigator.share && window.innerWidth < 768) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
        .then(function () { toast('Link copied!'); })
        .catch(function () { window.prompt('Copy this link:', url); });
    });
  });

  /* ─── Image fade-in once loaded ─────────────────────────── */
  document.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
    if (img.complete) img.classList.add('loaded');
    else img.addEventListener('load', function () { img.classList.add('loaded'); }, { once: true });
  });

  /* ─── Ad impression & click tracking ────────────────────── */
  function trackAd(type, id) {
    var url = '/api/ad-' + type + '/' + encodeURIComponent(id);
    if (navigator.sendBeacon) navigator.sendBeacon(url);
    else fetch(url, { method: 'POST', keepalive: true }).catch(function () {});
  }
  document.querySelectorAll('[data-ad-id]').forEach(function (el) {
    var id = el.getAttribute('data-ad-id');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { trackAd('impression', id); io.disconnect(); }
      }, { threshold: 0.5 });
      io.observe(el);
    } else trackAd('impression', id);
    el.addEventListener('click', function (e) { if (e.target.closest('a')) trackAd('click', id); });
  });

  /* ─── Tamil / English (Google Translate loads only when needed) ── */
  if (body.getAttribute('data-translate') === '1') {
    var KEY = 'mt_lang';
    var loaded = false;
    // The site always opens in English. A Tamil choice lasts only for this
    // browsing session (sessionStorage + a session cookie), not future visits.
    function getLang() { try { return sessionStorage.getItem(KEY) || 'en'; } catch (e) { return 'en'; } }
    function setCookie(name, value) {
      var host = location.hostname;
      document.cookie = name + '=' + value + '; path=/';
      if (host && host !== 'localhost') document.cookie = name + '=' + value + '; path=/; domain=' + host;
    }
    function deleteCookie(name) {
      var past = '; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
      var host = location.hostname;
      document.cookie = name + '=' + past;
      if (host) {
        document.cookie = name + '=' + past + '; domain=' + host;
        var parts = host.split('.');
        if (parts.length > 1) document.cookie = name + '=' + past + '; domain=.' + parts.slice(-2).join('.');
      }
    }
    function paintButtons(lang) {
      document.querySelectorAll('.lang-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-lang') === lang);
      });
    }
    function applyCombo(lang) {
      var combo = document.querySelector('select.goog-te-combo');
      if (!combo) return false;
      combo.value = lang;
      combo.dispatchEvent(new Event('change'));
      return true;
    }
    function loadTranslate() {
      if (loaded) return;
      loaded = true;
      // Tamil glyphs only download when Tamil is actually shown
      var font = document.createElement('link');
      font.rel = 'stylesheet';
      font.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@400;600;700&display=swap';
      document.head.appendChild(font);
      window.googleTranslateElementInit = function () {
        new google.translate.TranslateElement({ pageLanguage: 'en', includedLanguages: 'en,ta', autoDisplay: false }, 'google_translate_element');
        var tries = 0;
        var t = setInterval(function () { if (applyCombo('ta') || ++tries > 20) clearInterval(t); }, 250);
      };
      var s = document.createElement('script');
      s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      s.async = true;
      document.body.appendChild(s);
    }
    function switchLang(lang) {
      if (lang === getLang()) return;
      try { sessionStorage.setItem(KEY, lang); } catch (e) {}
      paintButtons(lang);
      if (lang === 'ta') {
        setCookie('googtrans', '/en/ta');
        html.classList.add('is-ta');
        if (loaded) { if (!applyCombo('ta')) location.reload(); } else loadTranslate();
      } else {
        deleteCookie('googtrans');
        location.reload();
      }
    }
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () { switchLang(b.getAttribute('data-lang')); });
    });
    // Forget choices saved by older versions of the site (they lasted a year)
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (getLang() !== 'ta' && /(?:^|; )googtrans=/.test(document.cookie)) deleteCookie('googtrans');
    paintButtons(getLang());
    if (getLang() === 'ta') {
      setCookie('googtrans', '/en/ta');
      html.classList.add('is-ta');
      loadTranslate();
    }
  }
})();
