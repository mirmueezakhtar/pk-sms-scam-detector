# pk-sms-scam-detector

**Live: https://mirmueezakhtar.github.io/pk-sms-scam-detector/**

[![tests](https://github.com/mirmueezakhtar/pk-sms-scam-detector/actions/workflows/tests.yml/badge.svg)](https://github.com/mirmueezakhtar/pk-sms-scam-detector/actions/workflows/tests.yml)

A simple web page where anyone in Pakistan can paste a suspicious SMS and get a scam score, the reasons behind it, and what to do next, in English or Urdu. It understands English, Urdu script and Roman Urdu. The check runs fully in the browser: the message is never uploaded, and after the first visit the page works offline. You can also install it on your phone.

<img src="docs/screenshot.png" alt="Screenshot of the checker flagging a fake TCS customs message" width="360">

## Why I made it

Almost every phone in Pakistan gets messages like "BISP 8171 ki qist aa gayi hai", "Jeeto Pakistan me inaam nikla hai", "your JazzCash account is blocked", "ghalti se code chala gaya, wapis bhej dein". A lot of people, especially older relatives, can't always tell which ones are real, because the real ones (bank OTPs, delivery updates, BISP notices) use the same words.

There are spam filters inside phones, but they are mostly trained on English data and don't explain anything. I wanted something I could send to my parents as a link: paste, press one button, get a clear answer in Urdu, with the reason.

There is also a developer version with a Python API and CLI: [pk-scam-sms-detector](https://github.com/mirmueezakhtar/pk-scam-sms-detector). This repo is the one for ordinary people.

## How to use it

1. Open https://mirmueezakhtar.github.io/pk-sms-scam-detector/ on your phone or computer.
2. Copy the SMS and paste it in the box.
3. Press **Check message** (or Ctrl+Enter).
4. Read the verdict: **Likely a scam**, **Be careful** or **Looks normal**, the reasons, and the advice.

The **اردو** button switches the whole page to Urdu. On Android, after installing the page ("Add to Home screen"), you can share a message straight to it from your SMS app.

## How it works

Two parts work together:

**1. A small machine learning model.** `train/train.py` trains a logistic regression on character n-grams (3 to 5 characters, sklearn's `char_wb`). Character n-grams work well here because Roman Urdu has no fixed spelling (`bhejein`, `bhejen`, `bhej dein`) and they handle Urdu script without a tokenizer. Before that, URLs become `_url_`, Pakistani mobile numbers become `_phone_`, and digits become `0`, so the model learns "there is a phone number" instead of memorizing numbers.

With binary term frequency and L2 normalization, the score is just

```
z = intercept + sum(idf_j * coef_j) / sqrt(sum(idf_j^2))     over n-grams j in the message
p = 1 / (1 + e^-z)
```

so the export (`web/model.json`, about 160 KB) stores two numbers per n-gram, and `web/model.js` computes the same thing in the browser. A test checks that the browser gives the same probability as Python (to 5 decimal places) on 24 messages.

**2. Red-flag rules** (`web/rules.js`). These look for things like "share your code/PIN" (but not when the message itself says *do not share*), a government aid program plus a fee or link, prize plus fee, a link like `hbl-verify-pk.com`, "sent by mistake, send it back", "new number, send money", a job that needs a fee, guaranteed returns, and threats to block your SIM or account. Each rule has an English and an Urdu explanation. Strong rules can push the risk up. The rules don't lower the score, so they can't hide something the model flags.

Final risk = the higher of the model probability and the strongest rule. 75% and above is "Likely a scam", 50 to 75% is "Be careful".

## The data

I wrote the data myself, modelled on the scam patterns described in PTA, bank and wallet warnings and on the normal messages banks, couriers and telcos send:

| File | Messages | Scam / normal | Used for |
|---|---|---|---|
| `data/messages.tsv` | 240 | 120 / 120 | training and cross-validation |
| `data/holdout.tsv` | 60 | 30 / 30 | final test only, never used for tuning |

The training set covers BISP/Ehsaas aid, prizes, bank and wallet "account blocked", OTP sharing, fake courier fees, job and investment scams, wrong-transfer, "new number" family scams, PTA/FIA threats, loans and FBR. The normal messages are deliberately hard: real bank OTPs, JazzCash/Easypaisa receipts, TCS deliveries, NADRA and BISP notices, and chats that mention prizes or codes.

During training each message gets up to two variants with swapped brands, names, amounts and phone numbers (JazzCash to Easypaisa, TCS to Leopards and so on). That makes 539 training rows. Variants of the same message always stay in the same fold, so they can't leak into the test fold.

## Results

These are real numbers from `python train/train.py` and `npm run evaluate`:

| | Accuracy | Precision | Recall | F1 |
|---|---|---|---|---|
| 5-fold grouped cross-validation (model only) | 0.898 | 0.898 | 0.925 | 0.911 |
| Held-out set, model only | 0.900 | 0.929 | 0.867 | 0.897 |
| Held-out set, model + rules (what the page shows) | 0.917 | 0.903 | 0.933 | 0.918 |

On the held-out set the page still gets 5 of 60 wrong:

- missed a fake FBR "NTN suspended, pay penalty" message and a fake free Hajj ticket offer (no training example looked like them)
- flagged "hamari team ko hackathon me pehla inaam mila" (a normal message about a prize) and "passport print ho gaya hai, office se wasool kar lein"
- flagged "My cousin got a call saying he won a car lol, obviously a scam", which talks about a scam without being one

So treat it as a second opinion, not a guarantee. 300 hand-written messages is a small dataset, and real scammers change their wording all the time.

## Run it locally

```bash
git clone https://github.com/mirmueezakhtar/pk-sms-scam-detector
cd pk-sms-scam-detector
python -m http.server 8000 -d web
# open http://localhost:8000
```

There's no build step and no dependencies for the page.

### Retrain the model

```bash
pip install -r train/requirements.txt
python train/train.py
```

This picks `C` with grouped cross-validation, trains on all training data, scores the held-out set, and rewrites `web/model.json`, `web/test_vectors.json` and `data/metrics.json`. CI runs `python train/train.py --check` to make sure the committed model matches the data.

### Tests

```bash
npm test             # node --test, no packages needed (Node 22)
npm run evaluate     # held-out metrics for model + rules
```

## Project layout

```
web/            the whole site (deployed to GitHub Pages as is)
  index.html, style.css, app.js
  model.js      preprocessing, n-grams and scoring (mirrors train.py)
  rules.js      red-flag rules, Urdu/English text, safety tips
  model.json    exported weights
  sw.js         offline cache
train/train.py  training, evaluation and export
data/           hand-written dataset, held-out set, metrics.json
scripts/        evaluation of the full page logic
tests/          node tests
```

## Compared to other tools

- **Phone spam filters** (Google Messages, Truecaller) block known senders and bulk spam well, but they work mostly on sender reputation and don't explain anything. Scammers here send from normal personal SIMs, which those filters often let through.
- **Generic SMS spam datasets/models** (like the UCI SMS Spam Collection) are English and full of 2000s UK marketing spam. They don't know BISP, JazzCash, Roman Urdu or what a real HBL OTP looks like.

## Limitations

- Small hand-written dataset. Expect mistakes on scam types it hasn't seen.
- It only reads the text. It can't see the sender, so a message from the real 8171 and a fake one with the same words look the same. Check the sender yourself.
- Roman Urdu spellings vary a lot; very unusual spellings lower accuracy.
- Not legal or financial advice. If you've lost money, contact your bank right away.

## Things I want to add

- Collect more real (anonymized) messages through a "was this right?" button that only saves locally and lets the user export.
- Sender check: tell the user which short codes are official (8171, bank short codes).
- Pashto and Sindhi messages.
- Read the message from a screenshot (OCR in the browser).

## License

MIT, see [LICENSE](LICENSE).
