/* Ask Chinnu: a guided chat that collects an enquiry and emails it
   through the same /api/contact endpoint as the contact form. */
(function () {
  'use strict';

  var PHONE = '+91 63665 22729';
  var TEL = 'tel:+916366522729';
  var SERVICES = [
    'DevOps', 'Data Engineering', 'Web Development', 'Software Development',
    'Cloud Computing', 'UI/UX Design', 'QA Testing', 'Data Analytics'
  ];
  var EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

  var FIELDS = {
    name: {
      label: 'Name',
      ask: function () { return 'Great, let’s get started. What’s your name?'; },
      placeholder: 'Your full name',
      type: 'text', autocomplete: 'name', max: 80,
      check: function (v) {
        if (v.length < 2) return 'Could you tell me your full name?';
        if (/[<>]/.test(v)) return 'Please use letters only in your name.';
        return '';
      }
    },
    phone: {
      label: 'Phone',
      ask: function (d) { return 'Nice to meet you, ' + firstName(d.name) + '! What’s the best phone number to reach you on?'; },
      placeholder: '+91 98765 43210',
      type: 'tel', autocomplete: 'tel', max: 20,
      check: function (v) {
        var digits = v.replace(/\D/g, '');
        if (!/^[+\d\s()-]+$/.test(v) || digits.length < 10 || digits.length > 15) {
          return 'That number doesn’t look right. Please enter 10 to 15 digits, for example +91 98765 43210.';
        }
        return '';
      }
    },
    email: {
      label: 'Email',
      ask: function () { return 'And your email address? I’ll send you a copy of your enquiry.'; },
      placeholder: 'you@company.com',
      type: 'email', autocomplete: 'email', max: 120,
      check: function (v) { return EMAIL_RE.test(v) ? '' : 'Hmm, that email doesn’t look complete. Could you check it?'; }
    },
    subject: {
      label: 'Service',
      ask: function () { return 'Which service is your enquiry about? Pick one, or type your own topic.'; },
      placeholder: 'Or type a topic…',
      type: 'text', max: 150,
      choices: SERVICES.concat(['Something else']),
      check: function (v) { return v.length < 3 ? 'Please pick a service or type a short topic.' : ''; }
    },
    message: {
      label: 'Message',
      ask: function (d) { return 'Got it: ' + d.subject + '. Now tell me a little about what you need, and by when if you have a date in mind.'; },
      placeholder: 'Describe your project or question…',
      type: 'textarea', max: 5000,
      check: function (v) { return v.length < 10 ? 'Could you add a little more detail? At least a sentence helps our team.' : ''; }
    }
  };
  var ORDER = ['name', 'phone', 'email', 'subject', 'message'];

  var data = {};
  var mode = 'idle';      // idle | field | summary | editpick | sending | done
  var current = null;     // field being asked
  var editing = false;    // true while changing one field from the summary
  var started = false;

  function firstName(n) { return (n || '').trim().split(/\s+/)[0] || 'there'; }

  var FACE = '<svg class="chinnu-face" viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M8 66c2-13 11-20 24-20s22 7 24 20z" fill="#1677f2"/>' +
    '<path d="M26 46l6 8 6-8z" fill="#fff"/>' +
    '<rect x="28" y="38" width="8" height="9" rx="3" fill="#e2a57c"/>' +
    '<circle cx="19.5" cy="30" r="3.2" fill="#e8b08a"/><circle cx="44.5" cy="30" r="3.2" fill="#e8b08a"/>' +
    '<ellipse cx="32" cy="28.5" rx="12.5" ry="14.5" fill="#f3c6a1"/>' +
    '<path d="M19 27c-2-11 5-17 13-17s16 5 13.5 17c-1.5-5-5-8.5-10.5-8.5-4.5 0-6.5 2.5-11 2.5-2.5 0-4 2.3-5 6z" fill="#1d2230"/>' +
    '<g fill="rgba(255,255,255,.35)" stroke="#0c2343" stroke-width="2"><circle cx="26.5" cy="30" r="4.6"/><circle cx="37.5" cy="30" r="4.6"/></g>' +
    '<path d="M31 29.5q1-1 2 0M21.9 29l-2.4-1M42.1 29l2.4-1" stroke="#0c2343" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
    '<circle cx="26.5" cy="30.3" r="1.3" fill="#12151c"/><circle cx="37.5" cy="30.3" r="1.3" fill="#12151c"/>' +
    '<path d="M27.5 37.2q4.5 3.6 9 0" stroke="#9a5434" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
  '</svg>';

  // ---------- Build the widget ----------
  var root = document.createElement('div');
  root.className = 'chinnu';
  root.innerHTML =
    '<button class="chinnu-launch" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="chinnu-panel">' +
      '<span class="cl-avatar">' + FACE + '<i class="cl-online"></i></span>' +
      '<span class="cl-text">Ask Chinnu</span>' +
      '<span class="cl-close" aria-hidden="true"></span>' +
    '</button>' +
    '<section class="chinnu-panel" id="chinnu-panel" role="dialog" aria-modal="false" aria-label="Chat with Chinnu" hidden>' +
      '<header class="cp-head">' +
        '<span class="cp-avatar">' + FACE + '</span>' +
        '<div class="cp-title"><b>Chinnu</b><small><i></i>Online &middot; Sanmathi assistant</small></div>' +
        '<button type="button" class="cp-restart" title="Start over" aria-label="Start over"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg></button>' +
        '<button type="button" class="cp-x" aria-label="Close chat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '</header>' +
      '<div class="cp-body" aria-live="polite"></div>' +
      '<div class="cp-chips" hidden></div>' +
      '<form class="cp-input" autocomplete="on">' +
        '<textarea rows="1" aria-label="Type your reply" placeholder="Type a message…" disabled></textarea>' +
        '<button type="submit" class="cp-send" aria-label="Send" disabled><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>' +
      '</form>' +
      '<p class="cp-foot">Your details go only to the Sanmathi team.</p>' +
    '</section>';
  document.body.appendChild(root);

  var launch = root.querySelector('.chinnu-launch');
  var panel = root.querySelector('.chinnu-panel');
  var body = root.querySelector('.cp-body');
  var chips = root.querySelector('.cp-chips');
  var form = root.querySelector('.cp-input');
  var input = form.querySelector('textarea');
  var sendBtn = form.querySelector('.cp-send');

  // ---------- Helpers ----------
  function scrollDown() { body.scrollTop = body.scrollHeight; }

  function addMsg(who, text, extraClass) {
    var row = document.createElement('div');
    row.className = 'cm ' + who + (extraClass ? ' ' + extraClass : '');
    var bubble = document.createElement('div');
    bubble.className = 'cm-bubble';
    if (text instanceof Node) bubble.appendChild(text); else bubble.textContent = text;
    row.appendChild(bubble);
    body.appendChild(row);
    scrollDown();
    return row;
  }

  function botSay(text, delay) {
    return new Promise(function (resolve) {
      var typing = addMsg('bot', '', 'typing');
      typing.querySelector('.cm-bubble').innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      var wait = delay != null ? delay : Math.min(1100, 380 + (typeof text === 'string' ? text.length * 9 : 400));
      setTimeout(function () {
        typing.remove();
        addMsg('bot', text);
        resolve();
      }, wait);
    });
  }

  function setChips(list) {
    chips.innerHTML = '';
    if (!list || !list.length) { chips.hidden = true; return; }
    list.forEach(function (c) {
      var el = document.createElement(c.href ? 'a' : 'button');
      el.className = 'chip' + (c.primary ? ' primary' : '');
      el.textContent = c.label;
      if (c.href) { el.href = c.href; if (c.newTab) el.target = '_blank'; }
      else { el.type = 'button'; el.addEventListener('click', function () { c.onClick(); }); }
      chips.appendChild(el);
    });
    chips.hidden = false;
    scrollDown();
  }

  function setInput(field) {
    if (!field) {
      input.disabled = true; sendBtn.disabled = true;
      input.value = ''; input.placeholder = 'Choose an option above';
      input.rows = 1; autosize();
      return;
    }
    input.disabled = false; sendBtn.disabled = false;
    input.value = '';
    input.placeholder = field.placeholder;
    input.maxLength = field.max;
    input.setAttribute('inputmode', field.type === 'tel' ? 'tel' : field.type === 'email' ? 'email' : 'text');
    if (field.autocomplete) input.setAttribute('autocomplete', field.autocomplete); else input.removeAttribute('autocomplete');
    input.rows = field.type === 'textarea' ? 3 : 1;
    autosize();
    if (!panel.hidden) input.focus({ preventScroll: true });
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  // ---------- Conversation ----------
  function greet() {
    started = true;
    body.innerHTML = '';
    data = {}; editing = false; mode = 'idle';
    setInput(null);
    botSay('Hi, I’m Chinnu from Sanmathi Technologies.', 500)
      .then(function () { return botSay('I can send your enquiry straight to our team. It takes about a minute. How can I help?'); })
      .then(function () {
        setChips([
          { label: 'Start an enquiry', primary: true, onClick: function () { userSay('I’d like to make an enquiry'); next(); } },
          { label: 'Get a quote', onClick: function () { userSay('I’d like a quote'); next(); } },
          { label: 'View services', href: 'services.html' },
          { label: 'Call us', href: TEL }
        ]);
      });
  }

  function userSay(text) {
    setChips(null);
    addMsg('user', text);
  }

  function next() {
    var key = null;
    for (var i = 0; i < ORDER.length; i++) { if (!data[ORDER[i]]) { key = ORDER[i]; break; } }
    if (!key) { summary(); return; }
    ask(key);
  }

  function choiceChips(f) {
    return f.choices.map(function (c) {
      return {
        label: c,
        onClick: function () {
          if (c === 'Something else') {
            userSay('Something else');
            setInput(null);
            botSay('No problem. Type your topic in a few words.').then(function () { setInput(f); });
            return;
          }
          accept(c + ' enquiry', c);
        }
      };
    });
  }

  function ask(key) {
    current = key;
    mode = 'field';
    var f = FIELDS[key];
    setInput(null);
    botSay(f.ask(data)).then(function () {
      setInput(f);
      if (f.choices) setChips(choiceChips(f));
    });
  }

  function accept(value, shown) {
    var f = FIELDS[current];
    userSay(shown || value);
    var err = f.check(value);
    if (err) {
      setInput(null);
      botSay(err).then(function () {
        setInput(f);
        if (f.choices) setChips(choiceChips(f));
      });
      return;
    }
    data[current] = value;
    if (editing) { editing = false; summary(true); return; }
    next();
  }

  function summary(afterEdit) {
    mode = 'summary';
    setInput(null);
    var intro = afterEdit ? 'Updated. Here’s your enquiry now:' : 'Thanks, ' + firstName(data.name) + '! Here’s your enquiry. Shall I send it?';
    botSay(intro).then(function () {
      var card = document.createElement('div');
      card.className = 'cm-summary';
      ORDER.forEach(function (k) {
        var row = document.createElement('div');
        var lab = document.createElement('span'); lab.textContent = FIELDS[k].label;
        var val = document.createElement('b'); val.textContent = data[k];
        row.appendChild(lab); row.appendChild(val);
        card.appendChild(row);
      });
      addMsg('bot', card, 'wide');
      setChips([
        { label: 'Send enquiry', primary: true, onClick: send },
        { label: 'Edit details', onClick: pickEdit }
      ]);
    });
  }

  function pickEdit() {
    userSay('Edit details');
    mode = 'editpick';
    botSay('Sure. What would you like to change?').then(function () {
      setChips(ORDER.map(function (k) {
        return {
          label: FIELDS[k].label,
          onClick: function () {
            userSay(FIELDS[k].label);
            editing = true;
            delete data[k];
            ask(k);
          }
        };
      }).concat([{ label: 'Nothing, looks good', onClick: function () { userSay('Looks good'); summary(true); } }]));
    });
  }

  function send() {
    userSay('Send enquiry');
    mode = 'sending';
    setInput(null);
    var typing = addMsg('bot', '', 'typing');
    typing.querySelector('.cm-bubble').innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    var payload = {
      name: data.name, phone: data.phone, email: data.email,
      subject: data.subject, message: data.message,
      company_website: '', source: 'chat'
    };
    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json().catch(function () { return { ok: false }; }); })
      .then(function (r) {
        typing.remove();
        if (r && r.ok) {
          mode = 'done';
          addMsg('bot', 'Done! Your enquiry is with our team, and a copy is on its way to ' + data.email + '.', 'success');
          botSay('We reply within one business day (Monday to Saturday, 9:30 AM to 6:30 PM IST). Anything else?').then(function () {
            setChips([
              { label: 'Start a new enquiry', onClick: function () { userSay('Start a new enquiry'); data = {}; next(); } },
              { label: 'Explore services', href: 'services.html' },
              { label: 'Close', onClick: close }
            ]);
          });
          return;
        }
        failed(r && r.fields ? 'Some details didn’t pass our checks: ' + Object.keys(r.fields).map(function (k) { return FIELDS[k] ? FIELDS[k].label : k; }).join(', ') + '.' : (r && r.error) || null);
      })
      .catch(function () { typing.remove(); failed(null); });
  }

  function failed(reason) {
    mode = 'summary';
    addMsg('bot', (reason || 'Sorry, I couldn’t send that just now.') + ' You can try again, or call us on ' + PHONE + '.', 'error');
    setChips([
      { label: 'Try again', primary: true, onClick: send },
      { label: 'Edit details', onClick: pickEdit },
      { label: 'Call us', href: TEL }
    ]);
  }

  // ---------- Open / close ----------
  function open() {
    panel.hidden = false;
    requestAnimationFrame(function () { root.classList.add('open'); });
    launch.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('chinnu-open');
    if (!started) greet(); else if (!input.disabled) input.focus({ preventScroll: true });
  }
  function close() {
    root.classList.remove('open');
    launch.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('chinnu-open');
    setTimeout(function () { if (!root.classList.contains('open')) panel.hidden = true; }, 250);
    launch.focus({ preventScroll: true });
  }

  launch.addEventListener('click', function () { root.classList.contains('open') ? close() : open(); });
  root.querySelector('.cp-x').addEventListener('click', close);
  root.querySelector('.cp-restart').addEventListener('click', function () { if (mode !== 'sending') greet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('open')) close(); });

  // Any "Ask Chinnu" link on the page opens the chat
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-open-chinnu]');
    if (t) { e.preventDefault(); open(); }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value.replace(/\r\n?/g, '\n').trim();
    if (!v || mode !== 'field') return;
    accept(v);
  });
  input.addEventListener('keydown', function (e) {
    // Enter sends; Shift+Enter adds a new line
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit'));
    }
  });
  input.addEventListener('input', autosize);

  // Gentle nudge the first time the visitor scrolls a little
  var nudged = false;
  window.addEventListener('scroll', function () {
    if (nudged || window.scrollY < 500) return;
    nudged = true;
    launch.classList.add('nudge');
    setTimeout(function () { launch.classList.remove('nudge'); }, 2400);
  }, { passive: true });
})();
