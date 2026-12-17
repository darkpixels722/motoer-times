/* ============================================================
   MOTOR TIMES — ADMIN JS
   ============================================================ */

(function() {
  'use strict';

  // ─── Sidebar Toggle ──────────────────────────────────────────
  const sidebarToggle = document.getElementById('sidebarToggle');
  const sidebarClose = document.getElementById('sidebarClose');
  const sidebar = document.getElementById('adminSidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const main = document.getElementById('adminMain');

  function openSidebar() {
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  function closeSidebar() {
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (sidebarToggle) sidebarToggle.addEventListener('click', function() {
    if (sidebar.classList.contains('open')) closeSidebar();
    else openSidebar();
  });
  if (sidebarClose) sidebarClose.addEventListener('click', closeSidebar);
  if (overlay) overlay.addEventListener('click', closeSidebar);

  // Persist sidebar state on desktop
  const SIDEBAR_KEY = 'mt_sidebar_collapsed';
  function applySidebarState() {
    if (window.innerWidth > 1024) {
      const isCollapsed = localStorage.getItem(SIDEBAR_KEY) === 'true';
      if (isCollapsed) {
        sidebar && sidebar.classList.add('collapsed');
        main && main.classList.add('sidebar-collapsed');
      }
    }
  }
  applySidebarState();

  // Desktop collapse toggle
  if (sidebarToggle && window.innerWidth > 1024) {
    sidebarToggle.addEventListener('click', function() {
      if (window.innerWidth > 1024) {
        const isNowCollapsed = sidebar.classList.toggle('collapsed');
        main && main.classList.toggle('sidebar-collapsed', isNowCollapsed);
        localStorage.setItem(SIDEBAR_KEY, isNowCollapsed);
      }
    });
  }

  // ─── Flash Message Auto-dismiss ──────────────────────────────
  document.querySelectorAll('.flash-message').forEach(function(msg) {
    setTimeout(function() {
      msg.style.opacity = '0';
      msg.style.transform = 'translateY(-10px)';
      setTimeout(() => msg.remove(), 300);
    }, 5000);
  });

  // ─── Confirm Delete ──────────────────────────────────────────
  document.querySelectorAll('form[data-confirm]').forEach(function(form) {
    form.addEventListener('submit', function(e) {
      if (!confirm(this.dataset.confirm || 'Are you sure?')) {
        e.preventDefault();
      }
    });
  });

  // ─── Table Row Click to Edit ──────────────────────────────────
  document.querySelectorAll('tr[data-href]').forEach(function(row) {
    row.style.cursor = 'pointer';
    row.addEventListener('click', function(e) {
      if (e.target.tagName !== 'A' && e.target.tagName !== 'BUTTON' && !e.target.closest('form')) {
        window.location.href = this.dataset.href;
      }
    });
  });

  // ─── Media Upload Drop Zone ──────────────────────────────────
  const dropZone = document.getElementById('dropZone');
  const uploadInput = document.getElementById('uploadInput');
  const uploadForm = document.getElementById('uploadForm');

  if (dropZone && uploadInput) {
    ['dragenter','dragover'].forEach(evt => {
      dropZone.addEventListener(evt, function(e) {
        e.preventDefault();
        dropZone.classList.add('drag-over');
      });
    });
    ['dragleave','drop'].forEach(evt => {
      dropZone.addEventListener(evt, function(e) {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        if (evt === 'drop' && e.dataTransfer.files.length > 0) {
          uploadInput.files = e.dataTransfer.files;
          if (uploadForm) uploadForm.submit();
        }
      });
    });
  }

  // ─── Article Slug Auto-generation ───────────────────────────
  const titleInput = document.getElementById('title');
  const slugInput = document.getElementById('slug');
  if (titleInput && slugInput && !slugInput.value) {
    titleInput.addEventListener('input', function() {
      if (!slugInput.dataset.manual) {
        slugInput.value = this.value
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .trim()
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-');
      }
    });
    slugInput.addEventListener('input', function() {
      this.dataset.manual = 'true';
    });
  }

  // ─── Character Counters ──────────────────────────────────────
  const seoTitle = document.getElementById('seo_title');
  const seoDesc = document.getElementById('seo_description');

  function addCharCounter(input, limit, warningAt) {
    if (!input) return;
    const counter = document.createElement('div');
    counter.className = 'char-counter';
    input.parentElement.appendChild(counter);
    function update() {
      const len = input.value.length;
      counter.textContent = len + ' / ' + limit + ' characters';
      counter.className = 'char-counter' + (len > limit ? ' over' : len > warningAt ? ' warning' : '');
    }
    input.addEventListener('input', update);
    update();
  }
  addCharCounter(seoTitle, 60, 50);
  addCharCounter(seoDesc, 155, 130);

  // ─── Image Preview on File Select ───────────────────────────
  document.querySelectorAll('input[type="file"][accept*="image"]:not(#featuredImageInput):not([data-no-auto-preview])').forEach(function(input) {
    input.addEventListener('change', function() {
      const file = this.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function(e) {
        let preview = input.nextElementSibling;
        if (!preview || preview.tagName !== 'IMG') {
          preview = document.createElement('img');
          preview.style.cssText = 'max-width:200px;border-radius:8px;margin-top:.75rem;display:block;';
          input.parentElement.insertBefore(preview, input.nextSibling);
        }
        preview.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  });

  // ─── Responsive Tables ───────────────────────────────────────
  document.querySelectorAll('.admin-table').forEach(function(table) {
    const wrapper = document.createElement('div');
    wrapper.className = 'table-responsive-wrapper';
    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  });

  // ─── Active Nav Highlight ────────────────────────────────────
  const currentPath = window.location.pathname;
  document.querySelectorAll('.nav-item').forEach(function(item) {
    const href = item.getAttribute('href');
    if (href && href !== '#' && href !== '/' && currentPath.startsWith(href) && href !== '/admin/dashboard') {
      item.classList.add('active');
    }
  });

  // ─── Tooltip Init (simple) ───────────────────────────────────
  document.querySelectorAll('[title]').forEach(function(el) {
    const title = el.title;
    if (!title) return;
    el.removeAttribute('title');
    el.setAttribute('data-tooltip', title);
  });

})();
