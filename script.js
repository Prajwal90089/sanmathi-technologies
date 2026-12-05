document.addEventListener('DOMContentLoaded', function () {
  // Mobile menu
  var toggle = document.querySelector('.nav-toggle');
  var panel = document.querySelector('.mobile-panel');
  if (toggle && panel) {
    toggle.addEventListener('click', function () {
      var open = panel.classList.toggle('open');
      toggle.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Header border once the page scrolls
  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canObserve = 'IntersectionObserver' in window;
  if (reduceMotion || !canObserve) document.documentElement.classList.add('no-anim');

  // Stagger the cards inside grids so they arrive one after another
  document.querySelectorAll('.ql-grid, .feature-grid, .process-row, .pipeline, .svc-grid, .quote-grid, .card-grid, .perks-grid, .spot-grid, .db-cards').forEach(function (grid) {
    grid.classList.add('stagger');
    Array.prototype.forEach.call(grid.children, function (el, i) {
      el.classList.add('reveal');
      el.style.setProperty('--i', i);
    });
  });

  // Fade sections in as they scroll into view
  var items = document.querySelectorAll('.reveal');
  if (canObserve && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          var el = e.target;
          el.classList.add('in');
          io.unobserve(el);
          setTimeout(function () { el.classList.add('settled'); }, 1300);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Stage steppers: complete each stage in turn, hold, then repeat while on screen
  var steppers = document.querySelectorAll('.stepper');
  steppers.forEach(function (st) {
    var steps = st.querySelectorAll('li');
    var n = steps.length, k = 0, timer = null;
    var render = function () {
      steps.forEach(function (li, i) {
        li.classList.toggle('done', i < k);
        li.classList.toggle('current', i === k && k < n);
      });
      st.style.setProperty('--p', Math.min(k, n - 1) / (n - 1));
    };
    var tick = function () {
      k = k >= n ? 0 : k + 1;
      render();
      timer = setTimeout(tick, k >= n ? 2400 : (k === 0 ? 500 : 750));
    };
    if (reduceMotion || !canObserve) { k = n; render(); return; }
    render();
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !timer) { timer = setTimeout(tick, 600); }
        else if (!e.isIntersecting && timer) { clearTimeout(timer); timer = null; }
      });
    }, { threshold: 0.4 }).observe(st);
  });

  // Phone action bar: appears after the first screen, hides while the menu is open
  var bar = document.querySelector('.mobile-cta');
  if (bar) {
    var updateBar = function () {
      var menuOpen = panel && panel.classList.contains('open');
      var nearBottom = window.innerHeight + window.scrollY > document.body.scrollHeight - 40;
      bar.classList.toggle('show', window.scrollY > 320 && !menuOpen && !nearBottom);
    };
    updateBar();
    window.addEventListener('scroll', updateBar, { passive: true });
    if (toggle) toggle.addEventListener('click', updateBar);
  }

  // Contact form: check the fields, then send them to /api/contact
  var form = document.querySelector('.contact-form');
  if (form) {
    var statusBox = form.querySelector('.form-status');
    var submitBtn = form.querySelector('button[type="submit"]');
    var btnLabel = submitBtn.querySelector('.btn-label');
    var emailRe = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

    var rules = {
      name: function (v) { return v.length < 2 ? 'Please enter your name.' : ''; },
      phone: function (v) {
        var d = v.replace(/\D/g, '');
        return (!/^[+\d\s()-]+$/.test(v) || d.length < 10 || d.length > 15) ? 'Please enter a valid phone number (10 to 15 digits).' : '';
      },
      email: function (v) { return emailRe.test(v) ? '' : 'Please enter a valid email address.'; },
      subject: function (v) { return v.length < 3 ? 'Please add a short subject.' : ''; },
      message: function (v) { return v.length < 10 ? 'Please write at least 10 characters.' : ''; }
    };

    var setError = function (name, msg) {
      var input = form.elements[name];
      var slot = form.querySelector('.field-error[data-for="' + name + '"]');
      if (input) {
        input.classList.toggle('invalid', !!msg);
        input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      }
      if (slot) slot.textContent = msg || '';
    };

    var check = function (name) {
      var msg = rules[name](form.elements[name].value.trim());
      setError(name, msg);
      return !msg;
    };

    Object.keys(rules).forEach(function (name) {
      var input = form.elements[name];
      input.addEventListener('blur', function () { if (input.value.trim()) check(name); });
      input.addEventListener('input', function () { if (input.classList.contains('invalid')) check(name); });
    });

    var showStatus = function (type, html) {
      statusBox.className = 'form-status ' + type;
      statusBox.innerHTML = html;
    };

    var setSending = function (on) {
      submitBtn.disabled = on;
      submitBtn.classList.toggle('loading', on);
      btnLabel.textContent = on ? 'Sending\u2026' : 'Send Enquiry';
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true, firstBad = null;
      Object.keys(rules).forEach(function (name) {
        if (!check(name)) { ok = false; firstBad = firstBad || form.elements[name]; }
      });
      if (!ok) {
        showStatus('error', 'Please fix the highlighted fields.');
        firstBad.focus();
        return;
      }

      var payload = {};
      ['name', 'phone', 'email', 'subject', 'message', 'company_website'].forEach(function (k) {
        payload[k] = form.elements[k].value.trim();
      });

      setSending(true);
      showStatus('', '');

      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().catch(function () { return { ok: false }; }).then(function (data) {
            return { status: res.status, data: data };
          });
        })
        .then(function (r) {
          if (r.data && r.data.ok) {
            form.reset();
            Object.keys(rules).forEach(function (name) { setError(name, ''); });
            showStatus('success', '<b>Thank you, your enquiry has been sent.</b> We\u2019ve emailed you a copy and will reply within one business day.');
            return;
          }
          if (r.data && r.data.fields) {
            Object.keys(r.data.fields).forEach(function (name) { setError(name, r.data.fields[name]); });
          }
          showStatus('error', (r.data && r.data.error) || 'Something went wrong. Please try again, or call us on +91 63665 22729.');
        })
        .catch(function () {
          showStatus('error', 'We couldn\u2019t reach the server. Please check your connection and try again, or email <a href="mailto:devopsnew63@gmail.com">devopsnew63@gmail.com</a>.');
        })
        .then(function () { setSending(false); });
    });
  }
});
