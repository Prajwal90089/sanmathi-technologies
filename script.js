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

  // Fade sections in as they scroll into view
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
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
