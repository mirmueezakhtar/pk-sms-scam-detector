// Hand-written red flags. They explain *why* a message looks like a scam
// and can raise the model score when a very strong sign is present.

const has = (re, t) => re.test(t);

// Real banks and wallets put these warnings in their own OTP messages.
const SAFETY_WARNING = /(do not|don't|never|kabhi|mat)\s+(share|disclose|batayen|bataen|bata)|share na kar|kisi (ko|ke sath) (na|share na)|kisi ko mat|کسی (کو|کے ساتھ).{0,15}(نہ|مت)|شیئر نہ|مت بتائیں|nahi poochta|never asks?|never call|will never/i;

const SECRET = /\b(otp|m-?pin|pin|cvv|password|passcode|verification code|code|kod)\b|کوڈ|پن کوڈ|پاس ورڈ|ایم پن|اے ٹی ایم پن/i;
const SHARE = /\b(share|send|reply|forward|tell|bata|batayen|bata dein|bataen|bhej|bhejein|bhej dein|confirm|enter)\b|بتائیں|بتا دیں|بھیجیں|بھیج دیں|درج کریں/i;
const PRIZE = /\b(prize|won|winner|lucky draw|lucky customer|jeet|jeeta|jeete|inaam|qura|qurra|mega draw|selected for)\b|انعام|جیت|قرعہ/i;
const FEE = /\b(fee|fees|charges|tax|deposit|load|processing|registration|advance|jama|jama karw|easypaisa karein|bhejein)\b|فیس|جمع کرائیں|لوڈ/i;
const AID = /\b(bisp|8171|ehsaas|benazir|kafalat|relief|imdad|subsidy|sehat card|rashan)\b|احساس|بینظیر|ریلیف|امداد/i;
const THREAT = /\b(block|blocked|suspend|suspended|deactivat\w*|freeze|frozen|band|cancel\w*|arrest|fir|legal action|penalty)\b|بند|بلاک|غیر فعال|جرمانہ/i;
const URGENT = /\b(urgent|urgently|immediately|now|today|within \d+ (hours?|minutes?)|24 ghante|fauran|foran|fori|jaldi|abhi|before midnight|expires?)\b|فوری|فوراً|ابھی/i;
const MISTAKE = /\b(by mistake|mistake|ghalti|galti|wrong transfer|accidentally)\b|غلطی/i;
const RETURN = /\b(send (it )?back|return|wapas|wapis|forward)\b|واپس/i;
const NEW_NUMBER = /\b(new number|naye number|naya number|temporary number|friend'?s phone|phone (kho|broke|is broken|dropped))\b|نیا نمبر|نئے نمبر/i;
const MONEY_ASK = /\b(send|bhej|bhejo|transfer|easypaisa|jazzcash|chahiye|need)\b/i;
const JOB = /\b(job|naukri|naukriyan|bharti|hiring|earn|kamay\w*|work from home|part.?time|online work|task)\b|کمائیں|بھرتی|نوکری/i;
const INVEST = /\b(invest\w*|returns?|profit|double your|guarantee\w*|crypto|bitcoin|usdt|trading)\b|منافع/i;
const URL = /(https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|pk|info|xyz|top|site|online|shop|live|click|help|co|ly|me|io)(?:\/\S*)?)/i;
const CHEAP_TLD = /\.(xyz|top|site|online|shop|live|click|help|info)\b/i;
const BRAND_LOOKALIKE = /\b(hbl|ubl|mcb|meezan|alfalah|jazz|jazzcash|easypaisa|telenor|zong|ufone|bisp|ehsaas|daraz|tcs|leopards|pakpost|fbr|pta|nadra|sbp|sadapay|nayapay|usps|dhl|mnp)[a-z0-9]*-[a-z0-9-]+\.[a-z]{2,}/i;
const OFFICIAL = /\b(tcs\.com\.pk|daraz\.pk|jazzcash\.com\.pk|easypaisa\.com\.pk|hbl\.com|bisp\.gov\.pk|nadra\.gov\.pk|fbr\.gov\.pk|chughtailab\.com|khaadi\.com)\b/i;

export const RULES = [
  {
    id: 'asks-secret',
    weight: 0.92,
    test: (t) => has(SECRET, t) && has(SHARE, t) && !has(SAFETY_WARNING, t),
    en: 'Asks you to share a code, PIN or password. Banks, wallets and telcos never ask for these.',
    ur: 'آپ سے کوڈ، پن یا پاس ورڈ مانگا جا رہا ہے۔ بینک، والیٹ یا موبائل کمپنی یہ کبھی نہیں مانگتی۔',
  },
  {
    id: 'aid-program',
    weight: 0.88,
    test: (t) => has(AID, t) && (has(SHARE, t) || has(FEE, t) || has(URL, t) || /cnic|shanakhti|شناختی/i.test(t)) && !has(SAFETY_WARNING, t),
    en: 'Uses a government aid program (BISP, Ehsaas, relief) and asks for details, a fee or a link. BISP only messages from 8171 and never asks for money or PIN.',
    ur: 'سرکاری امدادی پروگرام کا نام لے کر معلومات، فیس یا لنک مانگا جا رہا ہے۔ بی آئی ایس پی صرف 8171 سے پیغام بھیجتا ہے اور کبھی پیسے یا پن نہیں مانگتا۔',
  },
  {
    id: 'prize-fee',
    weight: 0.9,
    test: (t) => has(PRIZE, t) && (has(FEE, t) || has(SECRET, t) || /call|rabta|contact|whatsapp|claim|رابطہ/i.test(t)),
    en: 'Says you won a prize and asks you to pay, call or share something first. Real prizes don\'t need a fee.',
    ur: 'انعام جیتنے کا کہہ کر پہلے فیس، کال یا معلومات مانگی جا رہی ہیں۔ اصل انعام کے لیے فیس نہیں دینی پڑتی۔',
  },
  {
    id: 'lookalike-link',
    weight: 0.9,
    test: (t) => has(BRAND_LOOKALIKE, t) && !has(OFFICIAL, t),
    en: 'Contains a link that looks like a bank or company site but isn\'t its real domain.',
    ur: 'اس میں ایسا لنک ہے جو بینک یا کمپنی کی ویب سائٹ جیسا لگتا ہے مگر اصلی نہیں۔',
  },
  {
    id: 'wrong-transfer',
    weight: 0.86,
    test: (t) => has(MISTAKE, t) && has(RETURN, t) && !/kal wapis kar doon|i will return/i.test(t),
    en: 'Claims money or a code was sent to you by mistake and asks you to send it back. Check your real balance in the app first.',
    ur: 'کہا جا رہا ہے کہ غلطی سے پیسے یا کوڈ آپ کو چلا گیا اور واپس بھیجیں۔ پہلے ایپ میں اپنا اصل بیلنس چیک کریں۔',
  },
  {
    id: 'new-number-money',
    weight: 0.86,
    test: (t) => has(NEW_NUMBER, t) && has(MONEY_ASK, t) && /\d{3,}|rs|rupay|روپے|paise|money/i.test(t),
    en: 'Someone on a "new number" asking for money. Call the person on their old number before sending anything.',
    ur: 'نئے نمبر سے کوئی پیسے مانگ رہا ہے۔ کچھ بھیجنے سے پہلے اس شخص کو اس کے پرانے نمبر پر کال کریں۔',
  },
  {
    id: 'job-fee',
    weight: 0.86,
    test: (t) => has(JOB, t) && has(FEE, t),
    en: 'A job or earning offer that wants a fee or deposit first. Real employers don\'t charge you to hire you.',
    ur: 'نوکری یا کمائی کی پیشکش جس میں پہلے فیس مانگی جا رہی ہے۔ اصل ادارے نوکری کے لیے پیسے نہیں لیتے۔',
  },
  {
    id: 'too-good-returns',
    weight: 0.85,
    test: (t) => has(INVEST, t) && /(\d{2,3}\s?%|double|guarantee|guaranteed|100 percent|no risk|daily)/i.test(t),
    en: 'Promises guaranteed or very high returns. No real investment can promise that.',
    ur: 'یقینی یا بہت زیادہ منافع کا وعدہ۔ کوئی اصل سرمایہ کاری ایسا وعدہ نہیں کرتی۔',
  },
  {
    id: 'threat',
    weight: 0.7,
    test: (t) => has(THREAT, t) && /(account|sim|card|wallet|number|cnic|imei|اکاؤنٹ|سم|کارڈ)/i.test(t) && (has(SHARE, t) || has(URL, t) || /call|rabta|رابطہ|pay|jama/i.test(t)),
    en: 'Threatens to block your account, SIM or card unless you act. Scammers use fear to rush you.',
    ur: 'اکاؤنٹ، سم یا کارڈ بند کرنے کی دھمکی دی جا رہی ہے۔ دھوکہ باز جلدی کروانے کے لیے ڈراتے ہیں۔',
  },
  {
    id: 'cheap-link',
    weight: 0.75,
    test: (t) => has(URL, t) && has(CHEAP_TLD, t) && !has(OFFICIAL, t),
    en: 'Has a link on a cheap domain (.xyz, .top, .site, .online and similar) that real banks and government sites don\'t use.',
    ur: 'اس میں سستے ڈومین والا لنک ہے جو بینک یا سرکاری ادارے استعمال نہیں کرتے۔',
  },
  {
    id: 'urgent',
    weight: 0,
    test: (t) => has(URGENT, t),
    en: 'Pushes you to act fast.',
    ur: 'جلدی کرنے پر زور دیا جا رہا ہے۔',
  },
];

export function checkRules(text) {
  return RULES.filter((r) => r.test(text)).map(({ id, weight, en, ur }) => ({ id, weight, en, ur }));
}

export const TIPS = {
  en: [
    'Never share an OTP, MPIN, ATM PIN or CVV with anyone, even if they say they are from the bank.',
    'BISP messages only come from 8171. Check at 8171.bisp.gov.pk, never by replying to an SMS.',
    'Open your banking or wallet app yourself to check a "blocked" account or a "wrong transfer".',
    'Call the official helpline from the back of your card, not the number in the message.',
    'Report spam to PTA: type the sender\'s number, a space, then the message, and send it to 9000. For money lost, complain on PTA\'s CMS app and to your bank right away.',
  ],
  ur: [
    'او ٹی پی، ایم پن، اے ٹی ایم پن یا سی وی وی کسی کو نہ بتائیں، چاہے وہ خود کو بینک کا نمائندہ کہے۔',
    'بی آئی ایس پی کا پیغام صرف 8171 سے آتا ہے۔ تصدیق \u20668171.bisp.gov.pk\u2069 پر کریں، ایس ایم ایس کا جواب دے کر نہیں۔',
    'اکاؤنٹ بند ہونے یا غلط ٹرانسفر کی بات ہو تو خود اپنی بینک یا والیٹ ایپ کھول کر چیک کریں۔',
    'کارڈ کے پیچھے لکھے سرکاری نمبر پر کال کریں، پیغام میں دیے گئے نمبر پر نہیں۔',
    'پی ٹی اے کو رپورٹ کریں: بھیجنے والے کا نمبر، پھر خالی جگہ، پھر پیغام لکھ کر 9000 پر بھیجیں۔ پیسے کا نقصان ہو تو فوراً اپنے بینک اور پی ٹی اے کی سی ایم ایس ایپ پر شکایت کریں۔',
  ],
};

export function verdict(probability, rules) {
  const strongest = rules.reduce((m, r) => Math.max(m, r.weight), 0);
  const risk = Math.max(probability, strongest);
  let level = 'safe';
  if (risk >= 0.75) level = 'scam';
  else if (risk >= 0.5) level = 'suspicious';
  return { risk, level };
}
