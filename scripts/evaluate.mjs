// Held-out evaluation of what the web page actually shows (model + rules).
// Usage: node scripts/evaluate.mjs [data/holdout.tsv]
import { readFileSync } from 'node:fs';
import { score } from '../web/model.js';
import { checkRules, verdict } from '../web/rules.js';

const model = JSON.parse(readFileSync(new URL('../web/model.json', import.meta.url), 'utf8'));
const file = process.argv[2] || new URL('../data/holdout.tsv', import.meta.url);
const rows = readFileSync(file, 'utf8').trim().split('\n').slice(1).map((l) => {
  const [id, label, lang, category, text] = l.split('\t');
  return { id, label, lang, category, text };
});

function metrics(pred) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  rows.forEach((r, i) => {
    const s = r.label === 'scam';
    if (pred[i] && s) tp++; else if (pred[i]) fp++; else if (s) fn++; else tn++;
  });
  const precision = tp / (tp + fp || 1), recall = tp / (tp + fn || 1);
  return { accuracy: (tp + tn) / rows.length, precision, recall, f1: (2 * precision * recall) / (precision + recall || 1), tp, fp, tn, fn };
}

const modelOnly = rows.map((r) => score(model, r.text).probability >= model.threshold);
const combined = rows.map((r) => verdict(score(model, r.text).probability, checkRules(r.text)).risk >= 0.5);
const fmt = (m) => `accuracy ${m.accuracy.toFixed(3)}  precision ${m.precision.toFixed(3)}  recall ${m.recall.toFixed(3)}  f1 ${m.f1.toFixed(3)}  (tp ${m.tp} fp ${m.fp} tn ${m.tn} fn ${m.fn})`;
console.log(`held-out messages: ${rows.length}`);
console.log(`model only     : ${fmt(metrics(modelOnly))}`);
console.log(`model + rules  : ${fmt(metrics(combined))}`);
rows.forEach((r, i) => {
  if (combined[i] !== (r.label === 'scam')) console.log(`  wrong: ${r.id} (${r.label}) ${r.text.slice(0, 70)}`);
});
