import { score } from './model.js';
import { checkRules, verdict, TIPS } from './rules.js';

const STRINGS = {
  en: {
    title: 'SMS Scam Checker',
    intro: 'Got a strange message about BISP, a prize, your JazzCash account or a parcel? Paste it here to check it.',
    label: 'Message',
    placeholder: 'Paste the SMS here...',
    check: 'Check message',
    clear: 'Clear',
    examples: 'Try an example',
    why: 'Why',
    what: 'What you should do',
    tipsTitle: 'Stay safe',
    privacy: 'Your message never leaves this device. The check runs in your browser and works without internet after the first visit.',
    foot: 'This is a helper, not a guarantee. When in doubt, call the official helpline.',
    scam: 'Likely a scam',
    suspicious: 'Be careful',
    safe: 'Looks normal',
    risk: (p) => `Scam risk: ${p}%`,
    empty: 'Paste a message first.',
    modelReason: 'The wording is very similar to scam messages the checker was trained on.',
    modelSafe: 'The wording looks like normal messages (bank alerts, deliveries, chats).',
    adviceScam: [
      'Do not reply, call the number or open the link.',
      'Do not send money, load, a code or your PIN.',
      'Delete the message and report it to PTA (send the number and message to 9000).',
    ],
    adviceSuspicious: [
      'Do not share any code, PIN or CNIC details.',
      'Check with the company yourself using its official app or helpline.',
    ],
    adviceSafe: [
      'Nothing obvious found. Still, never share your OTP or PIN with anyone.',
    ],
  },
  ur: {
    title: 'ایس ایم ایس فراڈ چیکر',
    intro: 'بی آئی ایس پی، انعام، جاز کیش اکاؤنٹ یا پارسل کے بارے میں عجیب پیغام آیا ہے؟ یہاں پیسٹ کر کے چیک کریں۔',
    label: 'پیغام',
    placeholder: 'ایس ایم ایس یہاں پیسٹ کریں...',
    check: 'چیک کریں',
    clear: 'صاف کریں',
    examples: 'مثال آزمائیں',
    why: 'وجہ',
    what: 'آپ کو کیا کرنا چاہیے',
    tipsTitle: 'محفوظ رہیں',
    privacy: 'آپ کا پیغام اس فون سے باہر نہیں جاتا۔ جانچ آپ کے براؤزر میں ہوتی ہے اور پہلی بار کھولنے کے بعد انٹرنیٹ کے بغیر بھی چلتی ہے۔',
    foot: 'یہ صرف مدد کے لیے ہے، ضمانت نہیں۔ شک ہو تو سرکاری ہیلپ لائن پر کال کریں۔',
    scam: 'یہ فراڈ لگتا ہے',
    suspicious: 'احتیاط کریں',
    safe: 'عام پیغام لگتا ہے',
    risk: (p) => `فراڈ کا خطرہ: ${p}%`,
    empty: 'پہلے پیغام پیسٹ کریں۔',
    modelReason: 'اس کے الفاظ ان فراڈ پیغامات سے بہت ملتے ہیں جن پر یہ چیکر سیکھا ہے۔',
    modelSafe: 'اس کے الفاظ عام پیغامات (بینک الرٹ، ڈیلیوری، بات چیت) جیسے ہیں۔',
    adviceScam: [
      'جواب نہ دیں، نمبر پر کال نہ کریں اور لنک نہ کھولیں۔',
      'پیسے، لوڈ، کوڈ یا پن ہرگز نہ بھیجیں۔',
      'پیغام ڈیلیٹ کریں اور پی ٹی اے کو 9000 پر رپورٹ کریں۔',
    ],
    adviceSuspicious: [
      'کوئی کوڈ، پن یا شناختی کارڈ کی معلومات نہ دیں۔',
      'کمپنی کی سرکاری ایپ یا ہیلپ لائن سے خود تصدیق کریں۔',
    ],
    adviceSafe: [
      'کوئی واضح خطرہ نہیں ملا۔ پھر بھی اپنا او ٹی پی یا پن کسی کو نہ بتائیں۔',
    ],
  },
};

const EXAMPLES = [
  'Mubarak ho! Aap ki BISP 8171 ki qist Rs 25000 jari ho chuki hai. Raqam wasool karne ke liye apna CNIC aur code is number par bhejein 03417765210',
  'Your HBL OTP is 482913. Do not share this code with anyone, including bank staff. Valid for 5 minutes.',
  'TCS: Your parcel is on hold due to unpaid customs duty of Rs 850. Pay now at tcs-delivery-pk.com/track to avoid return.',
  'السلام علیکم، غلطی سے میرا کوڈ آپ کے نمبر پر چلا گیا ہے، مہربانی کر کے وہ چھ ہندسوں والا کوڈ مجھے بھیج دیں',
  'Bhai notes bhej do PDC ke, kal quiz hai',
];

const $ = (id) => document.getElementById(id);
let lang = 'en';
let model = null;
let lastText = '';

try {
  const saved = localStorage.getItem('lang');
  if (saved === 'ur' || saved === 'en') lang = saved;
} catch { /* storage can be blocked, English is fine */ }

function applyLang() {
  const s = STRINGS[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = s[el.dataset.i18n]; });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = s[el.dataset.i18nPlaceholder]; });
  $('lang').textContent = lang === 'en' ? 'اردو' : 'English';
  $('tips').innerHTML = '';
  for (const tip of TIPS[lang]) {
    const li = document.createElement('li');
    li.textContent = tip;
    $('tips').append(li);
  }
  if (lastText) show(lastText);
}

function list(el, items) {
  el.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    el.append(li);
  }
}

function show(text) {
  const s = STRINGS[lang];
  const { probability } = score(model, text);
  const rules = checkRules(text);
  const { risk, level } = verdict(probability, rules);
  const pct = Math.round(risk * 100);

  $('result').hidden = false;
  $('result').dataset.level = level;
  $('badge').textContent = s[level];
  $('risk-text').textContent = s.risk(pct);
  $('meter-fill').style.width = `${Math.max(4, pct)}%`;

  const reasons = rules.map((r) => r[lang]);
  if (probability >= 0.5) reasons.push(s.modelReason);
  if (!reasons.length) reasons.push(s.modelSafe);
  list($('reasons'), reasons);
  list($('advice'), level === 'scam' ? s.adviceScam : level === 'suspicious' ? s.adviceSuspicious : s.adviceSafe);
}

function check() {
  const text = $('sms').value.trim();
  if (!text) {
    $('sms').focus();
    $('sms').placeholder = STRINGS[lang].empty;
    return;
  }
  lastText = text;
  show(text);
  $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function init() {
  const res = await fetch('model.json');
  model = await res.json();

  for (const ex of EXAMPLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dir = 'auto';
    b.textContent = ex.length > 60 ? ex.slice(0, 58) + '...' : ex;
    b.addEventListener('click', () => { $('sms').value = ex; check(); });
    $('example-list').append(b);
  }

  $('check').addEventListener('click', check);
  $('clear').addEventListener('click', () => {
    $('sms').value = '';
    lastText = '';
    $('result').hidden = true;
    $('sms').focus();
  });
  $('sms').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) check();
  });
  $('lang').addEventListener('click', () => {
    lang = lang === 'en' ? 'ur' : 'en';
    try { localStorage.setItem('lang', lang); } catch { /* ignore */ }
    applyLang();
  });

  // Text shared from another app (Android share target) arrives in ?text=
  const shared = new URLSearchParams(location.search).get('text');
  if (shared) { $('sms').value = shared; check(); }

  applyLang();
}

init();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
