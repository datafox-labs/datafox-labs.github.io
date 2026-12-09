/**
 * Datafox Labs contact form: receives submissions from /contact/ and appends
 * them to the "Submissions" sheet of the spreadsheet this script is bound to.
 *
 * Setup: see README.md in this folder. Script Properties used:
 *   TURNSTILE_SECRET   (required) Cloudflare Turnstile secret key.
 *   ALLOWED_HOSTNAMES  (optional) Comma-separated hostnames Turnstile tokens may
 *                      come from. Default: datafox-labs.github.io
 *   NOTIFY_EMAIL       (optional) Address to email about each new submission.
 *
 * Security notes:
 * - Only doPost exists, and it only ever appends rows. Nothing in the sheet is
 *   read back or returned to the caller.
 * - Every value is length-capped and written as plain text, so text such as
 *   "=IMPORTXML(...)" is stored, never run as a formula.
 * - Errors return a generic message; details go to the Apps Script log only.
 */

const SHEET_NAME = 'Submissions';
const HEADERS = ['Received', 'Name', 'Email', 'Company', 'Topic', 'Message'];
const TOPICS = ['General enquiry', 'App support', 'Custom development', 'Partnership', 'Other'];
const LIMITS = { name: 100, email: 254, company: 150, message: 5000 };
const MIN_MESSAGE = 10;
const ALLOWED_KEYS = ['name', 'email', 'company', 'topic', 'message', 'contact_ref', 'token'];
// Global flood guard: at most this many accepted submissions per window.
const MAX_PER_WINDOW = 30;
const WINDOW_SECONDS = 600;

const GENERIC_ERROR = 'Sorry, your message could not be sent. Please try again later, or email us instead.';

function doPost(e) {
  try {
    let data;
    try {
      data = JSON.parse((e && e.postData && e.postData.contents) || '');
    } catch (err) {
      return reply_(false, 'Invalid request.');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return reply_(false, 'Invalid request.');
    if (Object.keys(data).some((k) => ALLOWED_KEYS.indexOf(k) === -1)) return reply_(false, 'Invalid request.');

    // Honeypot: people never see this field, bots fill it in. Pretend it worked.
    if (str_(data.contact_ref)) return reply_(true);

    const name = clean_(data.name);
    const email = clean_(data.email).toLowerCase();
    const company = clean_(data.company);
    const topic = clean_(data.topic);
    const message = clean_(data.message, true);

    if (!name || name.length > LIMITS.name) return reply_(false, 'Please enter your name (up to ' + LIMITS.name + ' characters).');
    if (email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply_(false, 'Please enter a valid email address.');
    if (company.length > LIMITS.company) return reply_(false, 'Please shorten the company name (up to ' + LIMITS.company + ' characters).');
    if (TOPICS.indexOf(topic) === -1) return reply_(false, 'Please choose a topic.');
    if (message.length < MIN_MESSAGE || message.length > LIMITS.message) {
      return reply_(false, 'Please enter a message between ' + MIN_MESSAGE + ' and ' + LIMITS.message + ' characters.');
    }

    if (!verifyTurnstile_(str_(data.token))) {
      return reply_(false, 'The spam check failed or expired. Please complete it again and resend.');
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return reply_(false, GENERIC_ERROR);
    try {
      const cache = CacheService.getScriptCache();
      const count = Number(cache.get('submissions') || 0);
      if (count >= MAX_PER_WINDOW) return reply_(false, 'We are receiving too many messages right now. Please try again later, or email us instead.');
      cache.put('submissions', String(count + 1), WINDOW_SECONDS);

      sheet_().appendRow([new Date(), name, email, company, topic, message].map(cell_));
    } finally {
      lock.releaseLock();
    }

    notify_(name, email, company, topic, message);
    return reply_(true);
  } catch (err) {
    console.error(err);
    return reply_(false, GENERIC_ERROR);
  }
}

/**
 * Run this from the editor (select checkSetup, click Run) after setup or after
 * changing permissions. It triggers the authorisation prompt and logs whether
 * each part works. It sends no email and writes nothing to the sheet.
 */
function checkSetup() {
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('TURNSTILE_SECRET');
  console.log('Script Properties found: ' + JSON.stringify(Object.keys(props.getProperties())));
  console.log(secret ? 'TURNSTILE_SECRET is set (' + secret.length + ' characters).' : 'PROBLEM: TURNSTILE_SECRET is not set.');

  const res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post',
    payload: { secret: secret || 'missing', response: 'setup-check' },
    muteHttpExceptions: true,
  });
  const result = JSON.parse(res.getContentText());
  const codes = result['error-codes'] || [];
  console.log('Cloudflare replied HTTP ' + res.getResponseCode() + ': ' + JSON.stringify(codes));
  if (codes.indexOf('invalid-input-secret') !== -1) console.log('PROBLEM: Cloudflare does not recognise TURNSTILE_SECRET. Copy the secret key again.');
  else if (codes.indexOf('invalid-input-response') !== -1) console.log('OK: the secret key is valid (the test token is rejected, as expected).');

  console.log('Spreadsheet: ' + SpreadsheetApp.getActiveSpreadsheet().getName());
  console.log('Email quota left today: ' + MailApp.getRemainingDailyQuota());
}

function verifyTurnstile_(token) {
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('TURNSTILE_SECRET');
  if (!secret) throw new Error('TURNSTILE_SECRET is not set');
  if (!token || token.length > 2048) return false;

  const res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post',
    payload: { secret: secret, response: token },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    console.error('Turnstile siteverify HTTP ' + res.getResponseCode());
    return false;
  }
  const result = JSON.parse(res.getContentText());
  if (!result.success) {
    console.warn('Turnstile rejected token: ' + JSON.stringify(result['error-codes'] || []));
    return false;
  }
  if (result.action && result.action !== 'contact') {
    console.warn('Turnstile token for unexpected action: ' + result.action);
    return false;
  }
  const allowed = (props.getProperty('ALLOWED_HOSTNAMES') || 'datafox-labs.github.io')
    .split(',').map((h) => h.trim()).filter(Boolean);
  if (allowed.indexOf(result.hostname) === -1) {
    console.warn('Turnstile token from unexpected hostname: ' + result.hostname);
    return false;
  }
  return true;
}

function notify_(name, email, company, topic, message) {
  const to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (!to) return;
  try {
    MailApp.sendEmail({
      to: to,
      replyTo: email,
      subject: oneLine_('Contact form: ' + topic + ' from ' + name).slice(0, 200),
      body: [
        'Name: ' + name,
        'Email: ' + email,
        'Company: ' + (company || '-'),
        'Topic: ' + topic,
        '',
        message,
        '',
        '(Also saved to the "' + SHEET_NAME + '" sheet. Reply to this email to answer the sender.)',
      ].join('\n'),
    });
  } catch (err) {
    // The submission is already saved; a failed notification must not fail it.
    console.error('Notification email failed: ' + err);
  }
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function str_(v) {
  return typeof v === 'string' ? v : '';
}

// Trim, drop control characters (keeping newlines in multi-line fields), and
// normalise line endings.
function clean_(v, multiline) {
  let s = str_(v).replace(/\r\n?/g, '\n');
  s = multiline ? s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return s.trim();
}

function oneLine_(s) {
  return s.replace(/[\r\n]+/g, ' ');
}

// Stop spreadsheet formula injection: a leading ' makes Sheets store the value as text.
function cell_(v) {
  return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function reply_(ok, error) {
  const body = ok ? { ok: true } : { ok: false, error: error || GENERIC_ERROR };
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
