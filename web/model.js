// Scores a message with the exported logistic regression model.
// Must match preprocess() and the char_wb n-grams in train/train.py exactly.

const URL_RE = /(https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|pk|info|xyz|top|site|online|shop|live|click|help|co|ly|me|io)(?:\/\S*)?)/g;
const PHONE_RE = /(?:\+92|0092|0)3[0-9]{2}[- ]?(?:[0-9]{7}|x+[0-9]+)/g;
const DIGIT_RE = /[0-9]/g;

export function preprocess(text) {
  let t = String(text).toLowerCase();
  t = t.replace(URL_RE, ' _url_ ');
  t = t.replace(PHONE_RE, ' _phone_ ');
  t = t.replace(DIGIT_RE, '0');
  return t;
}

// Same as sklearn's _char_wb_ngrams. Array.from keeps code points together
// so emoji count as one character like they do in Python.
export function charWbNgrams(text, lo, hi) {
  const grams = new Set();
  const cleaned = text.replace(/\s\s+/g, ' ');
  for (const word of cleaned.split(/\s+/)) {
    if (!word) continue;
    const w = Array.from(' ' + word + ' ');
    for (let n = lo; n <= hi; n++) {
      let offset = 0;
      grams.add(w.slice(offset, offset + n).join(''));
      while (offset + n < w.length) {
        offset += 1;
        grams.add(w.slice(offset, offset + n).join(''));
      }
      if (offset === 0) break;
    }
  }
  return grams;
}

export function score(model, text) {
  const [lo, hi] = model.ngram_range;
  const grams = charWbNgrams(preprocess(text), lo, hi);
  let num = 0;
  let den = 0;
  const contributions = [];
  for (const g of grams) {
    const f = model.features[g];
    if (f) {
      num += f[0];
      den += f[1];
      contributions.push([g, f[0]]);
    }
  }
  const norm = den > 0 ? Math.sqrt(den) : 1;
  const z = model.intercept + (den > 0 ? num / norm : 0);
  const p = 1 / (1 + Math.exp(-z));
  contributions.sort((a, b) => b[1] - a[1]);
  return {
    probability: p,
    known: contributions.length,
    // the n-grams that pushed the score up the most, for debugging
    top: contributions.slice(0, 8).map(([g, w]) => ({ ngram: g, weight: w / norm })),
  };
}
