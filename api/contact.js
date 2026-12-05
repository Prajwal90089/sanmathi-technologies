// Vercel serverless function: POST /api/contact
// Checks the contact form fields and emails the enquiry from the company
// Gmail account. Credentials come from Vercel environment variables:
//   GMAIL_USER          the sending account (sanmathi.tecnologies@gmail.com)
//   GMAIL_APP_PASSWORD  a 16-character Google App Password for that account
//   CONTACT_TO          optional, who receives enquiries (default below)
//   SEND_AUTOREPLY      optional, "false" turns off the thank-you email

const nodemailer = require('nodemailer');

const DEFAULT_TO = 'devopsnew63@gmail.com';
const COMPANY = 'Sanmathi Technologies';
const PHONE = '+91 63665 22729';

const LIMITS = { name: 80, phone: 20, email: 120, subject: 150, message: 5000 };
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

// Basic per-instance rate limit: 5 enquiries per IP per 10 minutes.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_PER_WINDOW;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clean(v) {
  return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '';
}

function validate(body) {
  const data = {
    name: clean(body.name),
    phone: clean(body.phone),
    email: clean(body.email).toLowerCase(),
    subject: clean(body.subject),
    message: clean(body.message),
  };
  const errors = {};

  if (data.name.length < 2) errors.name = 'Please enter your name.';
  if (/[\n<>]/.test(data.name)) errors.name = 'Name contains characters that are not allowed.';

  const digits = data.phone.replace(/\D/g, '');
  if (!/^[+\d\s()-]+$/.test(data.phone) || digits.length < 10 || digits.length > 15) {
    errors.phone = 'Please enter a valid phone number (10 to 15 digits).';
  }

  if (!EMAIL_RE.test(data.email)) errors.email = 'Please enter a valid email address.';

  if (data.subject.length < 3) errors.subject = 'Please add a short subject.';
  if (/\n/.test(data.subject)) errors.subject = 'Subject must be a single line.';

  if (data.message.length < 10) errors.message = 'Please write at least 10 characters.';

  for (const [k, max] of Object.entries(LIMITS)) {
    if (data[k].length > max && !errors[k]) errors[k] = `Please keep this under ${max} characters.`;
  }
  return { data, errors };
}

function istTime() {
  return new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }) + ' IST';
}

// ---------- Email templates (table layout + inline styles for mail clients) ----------

function shell({ siteUrl, preheader, title, intro, body }) {
  const logo = `${siteUrl}/assets/logo-full.png`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#edeff4;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#12151c;">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edeff4;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
    <tr><td style="padding:0 4px 18px;">
      <a href="${siteUrl}" style="text-decoration:none;"><img src="${logo}" alt="${COMPANY}" width="120" style="display:block;border:0;width:120px;height:auto;"></a>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #dde1e8;border-radius:16px;overflow:hidden;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="height:4px;background:#1677f2;background-image:linear-gradient(90deg,#19b2ff,#1677f2,#0b3a8c);font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:32px 32px 8px;">
          <h1 style="margin:0 0 10px;font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-0.3px;color:#12151c;">${title}</h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#474d5a;">${intro}</p>
        </td></tr>
        ${body}
      </table>
    </td></tr>
    <tr><td style="padding:20px 4px 0;font-size:12.5px;line-height:1.7;color:#7c8390;">
      ${COMPANY} &middot; 706, First Floor, 5th Block, SMV Layout, Ullal, Bengaluru &ndash; 560110<br>
      <a href="tel:+916366522729" style="color:#7c8390;">${PHONE}</a> &middot; <a href="${siteUrl}" style="color:#7c8390;">${esc(siteUrl.replace(/^https?:\/\//, ''))}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function fieldRow(label, valueHtml) {
  return `<tr>
    <td style="padding:12px 0;border-bottom:1px solid #eef0f4;width:120px;vertical-align:top;font-family:Menlo,Consolas,monospace;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#7c8390;">${label}</td>
    <td style="padding:12px 0;border-bottom:1px solid #eef0f4;vertical-align:top;font-size:15px;line-height:1.5;color:#12151c;">${valueHtml}</td>
  </tr>`;
}

function messageBlock(message) {
  return `<tr><td style="padding:22px 32px 8px;">
    <div style="font-family:Menlo,Consolas,monospace;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#7c8390;margin-bottom:10px;">Message</div>
    <div style="background:#f4f5f8;border:1px solid #e3e6ed;border-radius:10px;padding:16px 18px;font-size:15px;line-height:1.65;color:#12151c;white-space:pre-wrap;">${esc(message).replace(/\n/g, '<br>')}</div>
  </td></tr>`;
}

function button(href, label, dark) {
  const bg = dark ? '#12151c' : '#f4f5f8';
  const fg = dark ? '#ffffff' : '#12151c';
  return `<a href="${href}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${bg};color:${fg};font-size:14px;font-weight:600;text-decoration:none;margin:0 6px 8px 0;">${label}</a>`;
}

const SOURCES = { chat: 'Website chat (Ask Chinnu)', form: 'Contact form' };

function enquiryEmail(d, meta) {
  const tel = d.phone.replace(/[^\d+]/g, '');
  const replySubject = encodeURIComponent(`Re: ${d.subject}`);
  const body = `
    <tr><td style="padding:16px 32px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Name', esc(d.name))}
        ${fieldRow('Phone', `<a href="tel:${esc(tel)}" style="color:#1677f2;text-decoration:none;">${esc(d.phone)}</a>`)}
        ${fieldRow('Email', `<a href="mailto:${esc(d.email)}" style="color:#1677f2;text-decoration:none;">${esc(d.email)}</a>`)}
        ${fieldRow('Subject', esc(d.subject))}
        ${fieldRow('Received', esc(meta.time))}
        ${fieldRow('Via', esc(meta.via))}
      </table>
    </td></tr>
    ${messageBlock(d.message)}
    <tr><td style="padding:18px 32px 30px;">
      ${button(`mailto:${esc(d.email)}?subject=${replySubject}`, 'Reply by email', true)}
      ${button(`tel:${esc(tel)}`, 'Call ' + esc(d.phone), false)}
      <p style="margin:12px 0 0;font-size:12.5px;line-height:1.6;color:#7c8390;">Hitting <b>Reply</b> in your mail app also goes straight to ${esc(d.email)}.</p>
    </td></tr>`;
  const html = shell({
    siteUrl: meta.siteUrl,
    preheader: `${d.name}: ${d.message.slice(0, 90)}`,
    title: 'New website enquiry',
    intro: `<b>${esc(d.name)}</b> sent an enquiry through the ${meta.source === 'chat' ? 'Ask Chinnu chat' : 'contact form'} on the ${COMPANY} website.`,
    body,
  });
  const text = [
    'New website enquiry',
    '',
    `Name:     ${d.name}`,
    `Phone:    ${d.phone}`,
    `Email:    ${d.email}`,
    `Subject:  ${d.subject}`,
    `Received: ${meta.time}`,
    `Via:      ${meta.via}`,
    '',
    'Message:',
    d.message,
  ].join('\n');
  return { html, text };
}

function autoReplyEmail(d, meta) {
  const body = `
    <tr><td style="padding:16px 32px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${fieldRow('Subject', esc(d.subject))}
        ${fieldRow('Phone', esc(d.phone))}
        ${fieldRow('Sent', esc(meta.time))}
      </table>
    </td></tr>
    ${messageBlock(d.message)}
    <tr><td style="padding:18px 32px 30px;">
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#474d5a;">Need to add something? Just reply to this email, or call us on ${PHONE} (Monday to Saturday, 9:30 AM to 6:30 PM IST).</p>
      ${button(`${meta.siteUrl}/services.html`, 'Explore our services', true)}
    </td></tr>`;
  const html = shell({
    siteUrl: meta.siteUrl,
    preheader: `Thanks ${d.name}, we've received your message and will reply within one business day.`,
    title: `Thanks, ${esc(d.name.split(' ')[0])}. We&rsquo;ve got your message.`,
    intro: `Our team will get back to you within one business day. Here&rsquo;s a copy of what you sent us.`,
    body,
  });
  const text = [
    `Thanks, ${d.name}. We've got your message.`,
    '',
    'Our team will get back to you within one business day. Here is a copy of what you sent us:',
    '',
    `Subject: ${d.subject}`,
    `Phone:   ${d.phone}`,
    '',
    d.message,
    '',
    `${COMPANY} | ${PHONE} | ${meta.siteUrl}`,
  ].join('\n');
  return { html, text };
}

// ---------- Handler ----------

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch (e) { return {}; }
  }
  return {};
}

function siteUrlFrom(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'sanmathi-technologies.vercel.app';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${host}`;
}

let transporter;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') },
    });
  }
  return transporter;
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  const body = readBody(req);

  // Honeypot: real visitors never see or fill this field.
  if (clean(body.company_website)) return res.status(200).json({ ok: true });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (rateLimited(ip)) {
    return res.status(429).json({ ok: false, error: 'Too many messages in a short time. Please try again in a few minutes.' });
  }

  const { data, errors } = validate(body);
  if (Object.keys(errors).length) {
    return res.status(400).json({ ok: false, error: 'Please check the highlighted fields.', fields: errors });
  }

  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.error('contact: GMAIL_USER or GMAIL_APP_PASSWORD is not set');
    return res.status(500).json({ ok: false, error: 'Email is not set up on the server yet. Please call us on ' + PHONE + '.' });
  }

  const source = body.source === 'chat' ? 'chat' : 'form';
  const meta = { time: istTime(), siteUrl: siteUrlFrom(req), source, via: SOURCES[source] };
  const from = `"${COMPANY}" <${process.env.GMAIL_USER}>`;
  const to = process.env.CONTACT_TO || DEFAULT_TO;
  const mail = getTransporter();

  try {
    const enquiry = enquiryEmail(data, meta);
    await mail.sendMail({
      from,
      to,
      replyTo: `"${data.name.replace(/"/g, '')}" <${data.email}>`,
      subject: `New enquiry: ${data.subject} | ${data.name}`,
      html: enquiry.html,
      text: enquiry.text,
    });
  } catch (err) {
    console.error('contact: sending enquiry failed', err && err.message);
    return res.status(502).json({ ok: false, error: 'We could not send your message right now. Please try again, or call us on ' + PHONE + '.' });
  }

  if (process.env.SEND_AUTOREPLY !== 'false') {
    try {
      const reply = autoReplyEmail(data, meta);
      await mail.sendMail({
        from,
        to: data.email,
        replyTo: to,
        subject: `We've received your message | ${COMPANY}`,
        html: reply.html,
        text: reply.text,
      });
    } catch (err) {
      // The enquiry already reached the team, so the visitor still sees success.
      console.error('contact: auto-reply failed', err && err.message);
    }
  }

  return res.status(200).json({ ok: true });
}

module.exports = handler;
module.exports.validate = validate;
module.exports.enquiryEmail = enquiryEmail;
module.exports.autoReplyEmail = autoReplyEmail;
