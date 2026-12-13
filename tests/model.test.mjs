import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { score, preprocess, charWbNgrams } from '../web/model.js';
import { checkRules, verdict } from '../web/rules.js';

const model = JSON.parse(readFileSync(new URL('../web/model.json', import.meta.url), 'utf8'));
const vectors = JSON.parse(readFileSync(new URL('../web/test_vectors.json', import.meta.url), 'utf8'));

const ids = (text) => checkRules(text).map((r) => r.id);

test('browser model matches the python export on every test vector', () => {
  assert.ok(vectors.length >= 20);
  for (const v of vectors) {
    const p = score(model, v.text).probability;
    assert.ok(Math.abs(p - v.p) < 1e-5, `${v.text.slice(0, 40)}: js ${p} vs py ${v.p}`);
  }
});

test('preprocess replaces urls, phone numbers and digits', () => {
  assert.equal(preprocess('Call 0300-1234567 or visit http://x.com/a now 42').replace(/\s+/g, ' ').trim(),
    'call _phone_ or visit _url_ now 00');
  assert.match(preprocess('pay at hbl-verify-pk.com today'), /_url_/);
  assert.match(preprocess('from 0301xxxx981'), /_phone_/);
});

test('char_wb n-grams pad words and handle short words like sklearn', () => {
  const g = charWbNgrams('ok', 3, 5);
  assert.deepEqual([...g].sort(), [' ok', ' ok ', 'ok ']);
  const u = charWbNgrams('کوڈ', 3, 3);
  assert.ok(u.has(' کو') && u.has('کوڈ') && u.has('وڈ '));
});

test('empty and unknown text gives the intercept-only probability', () => {
  const p = score(model, '').probability;
  assert.ok(p > 0 && p < 1);
  assert.equal(score(model, '').known, 0);
});

test('asks-secret fires on code sharing requests but not on real OTP messages', () => {
  assert.ok(ids('Bhai ghalti se code chala gaya, please wo code mujhe bhej dein').includes('asks-secret'));
  assert.ok(ids('آپ کے نمبر پر جو کوڈ آیا ہے وہ فوراً بتائیں').includes('asks-secret'));
  assert.ok(!ids('Your HBL OTP is 482913. Do not share this code with anyone.').includes('asks-secret'));
  assert.ok(!ids('آپ کا جاز کیش تصدیقی کوڈ 5521 ہے۔ یہ کوڈ کسی کے ساتھ شیئر نہ کریں۔').includes('asks-secret'));
});

test('aid program rule respects the official BISP warning', () => {
  assert.ok(ids('BISP 8171 ki qist aayi hai, apna CNIC is number par bhejein').includes('aid-program'));
  assert.ok(!ids('BISP never asks for fees or PIN by SMS. Official number 8171.').includes('aid-program'));
});

test('lookalike links are caught, official domains are not', () => {
  assert.ok(ids('Update now at http://hbl-verify-pk.com').includes('lookalike-link'));
  assert.ok(!ids('Track on tcs.com.pk').includes('lookalike-link'));
  assert.ok(ids('claim at http://pak-relief-fund.xyz/apply').includes('cheap-link'));
});

test('family, wrong transfer, job and investment patterns', () => {
  assert.ok(ids('Mom this is my new number, send 10000 on easypaisa').includes('new-number-money'));
  assert.ok(ids('I sent Rs 5,000 to your Easypaisa by mistake. Please return it').includes('wrong-transfer'));
  assert.ok(!ids('Mere account mein galti se 500 zyada aa gaye, kal wapis kar doon ga tumhe').includes('wrong-transfer'));
  assert.ok(ids('Online job, earn 5000 daily, registration fee 1500').includes('job-fee'));
  assert.ok(ids('Invest 10000 and get double in 7 days, guaranteed profit').includes('too-good-returns'));
});

test('verdict uses the stronger of model and rules', () => {
  assert.equal(verdict(0.2, []).level, 'safe');
  assert.equal(verdict(0.6, []).level, 'suspicious');
  assert.equal(verdict(0.2, [{ weight: 0.92 }]).level, 'scam');
  assert.equal(verdict(0.9, [{ weight: 0 }]).level, 'scam');
});

test('normal messages stay safe', () => {
  for (const t of [
    'Yar kal shaam ko chai pe chalte hain, 6 baje F-7 aa jana',
    'Your Daraz order 1823349902 has been shipped and will arrive in 2-3 days.',
    'امی جان، میں دس منٹ میں گھر پہنچ رہا ہوں',
  ]) {
    const v = verdict(score(model, t).probability, checkRules(t));
    assert.equal(v.level, 'safe', t);
  }
});
