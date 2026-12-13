"""Train the SMS scam model and export it as JSON for the web page.

Usage:
    pip install -r train/requirements.txt
    python train/train.py            # train, evaluate, write web/model.json
    python train/train.py --check    # fail if web/model.json is out of date

The browser re-implements the same preprocessing and n-gram extraction
(web/model.js), and tests/model.test.mjs checks that both give the same
probability for the texts in web/test_vectors.json.
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import re
import sys
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import GroupKFold

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "messages.tsv"
HOLDOUT = ROOT / "data" / "holdout.tsv"
MODEL_OUT = ROOT / "web" / "model.json"
VECTORS_OUT = ROOT / "web" / "test_vectors.json"
METRICS_OUT = ROOT / "data" / "metrics.json"

NGRAM_RANGE = (3, 5)
MAX_FEATURES = 6000
MIN_DF = 2
THRESHOLD = 0.5
SEED = 7

# Keep these three regexes byte-for-byte the same as web/model.js.
URL_RE = re.compile(
    r"(https?://\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\."
    r"(?:com|net|org|pk|info|xyz|top|site|online|shop|live|click|help|co|ly|me|io)(?:/\S*)?)"
)
PHONE_RE = re.compile(r"(?:\+92|0092|0)3[0-9]{2}[- ]?(?:[0-9]{7}|x+[0-9]+)")
DIGIT_RE = re.compile(r"[0-9]")


def preprocess(text: str) -> str:
    t = text.lower()
    t = URL_RE.sub(" _url_ ", t)
    t = PHONE_RE.sub(" _phone_ ", t)
    t = DIGIT_RE.sub("0", t)
    return t


def load(path: Path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh, delimiter="\t", quoting=csv.QUOTE_NONE))


# Swaps used to make realistic variants of each hand-written message. The
# variants of one message always stay in the same CV fold (GroupKFold), so
# they can't leak between train and test.
SWAPS = [
    ["JazzCash", "Easypaisa", "SadaPay", "NayaPay"],
    ["TCS", "Leopards", "M&P", "Trax"],
    ["Jazz", "Zong", "Telenor", "Ufone"],
    ["HBL", "UBL", "MCB", "Meezan Bank", "Bank Alfalah"],
    ["Ali", "Usman", "Hamza", "Bilal"],
    ["Islamabad", "Lahore", "Karachi", "Peshawar"],
]


def variant(text: str, rng: random.Random) -> str:
    out = text
    for group in SWAPS:
        for word in group:
            if re.search(rf"\b{re.escape(word)}\b", out):
                choice = rng.choice([w for w in group if w != word])
                out = re.sub(rf"\b{re.escape(word)}\b", choice, out)
                break

    def new_phone(_m):
        return f"03{rng.randint(0, 4)}{rng.randint(0, 9)}-{rng.randint(1000000, 9999999)}"

    out = re.sub(r"03[0-9]{2}-?[0-9]{7}", new_phone, out)

    def new_amount(m):
        n = int(m.group(0).replace(",", ""))
        if n < 100:
            return m.group(0)
        scaled = max(100, int(round(n * rng.choice([0.5, 0.8, 1.5, 2, 3]), -2)))
        return f"{scaled:,}" if "," in m.group(0) else str(scaled)

    out = re.sub(r"(?<![0-9-])[0-9]{1,3}(?:,[0-9]{3})+(?![0-9])|(?<![0-9-])[0-9]{3,6}(?![0-9-])", new_amount, out)
    return out


def build_training_set(rows: list[dict], n_variants: int = 2):
    rng = random.Random(SEED)
    texts, labels, groups = [], [], []
    for r in rows:
        y = 1 if r["label"] == "scam" else 0
        texts.append(r["text"]); labels.append(y); groups.append(r["id"])
        for _ in range(n_variants):
            v = variant(r["text"], rng)
            if v != r["text"]:
                texts.append(v); labels.append(y); groups.append(r["id"])
    return texts, np.array(labels), np.array(groups)


def make_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(analyzer="char_wb", ngram_range=NGRAM_RANGE, preprocessor=preprocess,
                           lowercase=False, binary=True, use_idf=True, smooth_idf=True,
                           sublinear_tf=False, norm="l2", min_df=MIN_DF, max_features=MAX_FEATURES)


def make_model(c: float) -> LogisticRegression:
    return LogisticRegression(C=c, max_iter=2000, class_weight="balanced")


def scores(y_true, y_pred) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def cross_validate(texts, y, groups, c: float, k: int = 5) -> dict:
    preds = np.zeros_like(y)
    for train_idx, test_idx in GroupKFold(n_splits=k).split(texts, y, groups):
        vec = make_vectorizer()
        x_train = vec.fit_transform([texts[i] for i in train_idx])
        clf = make_model(c).fit(x_train, y[train_idx])
        x_test = vec.transform([texts[i] for i in test_idx])
        preds[test_idx] = (clf.predict_proba(x_test)[:, 1] >= THRESHOLD).astype(int)
    return scores(y, preds)


def export(vec: TfidfVectorizer, clf: LogisticRegression) -> dict:
    # With binary tf and l2 norm, the score is
    #   sum(idf_j * coef_j) / sqrt(sum(idf_j^2)) + intercept
    # over the n-grams present, so each n-gram only needs two numbers.
    idf = vec.idf_
    coef = clf.coef_[0]
    features = {}
    for ngram, j in vec.vocabulary_.items():
        features[ngram] = [round(float(idf[j] * coef[j]), 6), round(float(idf[j] ** 2), 6)]
    return {
        "format": 1,
        "ngram_range": list(NGRAM_RANGE),
        "threshold": THRESHOLD,
        "intercept": round(float(clf.intercept_[0]), 6),
        "features": dict(sorted(features.items())),
    }


def predict_from_export(model: dict, text: str) -> float:
    """Pure-python version of web/model.js, used to build test vectors."""
    t = re.sub(r"\s\s+", " ", preprocess(text))
    grams = set()
    lo, hi = model["ngram_range"]
    for w in t.split():
        w = f" {w} "
        for n in range(lo, hi + 1):
            offset = 0
            grams.add(w[offset:offset + n])
            while offset + n < len(w):
                offset += 1
                grams.add(w[offset:offset + n])
            if offset == 0:
                break
    num, den = 0.0, 0.0
    for g in grams:
        f = model["features"].get(g)
        if f:
            num += f[0]
            den += f[1]
    z = model["intercept"] + (num / den ** 0.5 if den > 0 else 0.0)
    return 1.0 / (1.0 + np.exp(-z))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="exit 1 if web/model.json would change")
    args = ap.parse_args()

    rows = load(DATA)
    texts, y, groups = build_training_set(rows)
    print(f"training messages: {len(rows)} hand-written, {len(texts)} with variants "
          f"({int(y.sum())} scam / {int((1 - y).sum())} ham)")

    # Pick C with grouped CV on the training data only.
    best_c, best = None, None
    for c in [0.5, 1.0, 2.0, 5.0, 10.0, 20.0]:
        m = cross_validate(texts, y, groups, c)
        print(f"  C={c:<5} cv f1={m['f1']:.3f} precision={m['precision']:.3f} recall={m['recall']:.3f}")
        if best is None or m["f1"] > best["f1"]:
            best_c, best = c, m
    print(f"chosen C={best_c}")

    vec = make_vectorizer()
    x = vec.fit_transform(texts)
    clf = make_model(best_c).fit(x, y)

    hold = load(HOLDOUT)
    hy = np.array([1 if r["label"] == "scam" else 0 for r in hold])
    hp = clf.predict_proba(vec.transform([r["text"] for r in hold]))[:, 1]
    held = scores(hy, (hp >= THRESHOLD).astype(int))
    mistakes = [{"id": r["id"], "label": r["label"], "p_scam": round(float(p), 3), "text": r["text"]}
                for r, p, t in zip(hold, hp, hy) if (p >= THRESHOLD) != bool(t)]

    model = export(vec, clf)
    metrics = {"C": best_c, "cv_5fold_grouped": best, "holdout": held, "holdout_mistakes": mistakes,
               "n_features": len(model["features"]), "n_train": len(texts), "n_holdout": len(hold)}
    print("5-fold grouped CV:", json.dumps(best))
    print("held-out set     :", json.dumps(held))
    for m in mistakes:
        print(f"  missed {m['id']} ({m['label']}, p={m['p_scam']}): {m['text'][:80]}")

    samples = [r["text"] for r in hold[::3]] + ["", "ok", "Aap ka OTP 1234 hai", "WIN WIN WIN www.free-prize.top"]
    vectors = [{"text": s, "p": round(predict_from_export(model, s), 6)} for s in samples]
    # sanity: exported model must match sklearn on real data
    for r, p in zip(hold, hp):
        assert abs(predict_from_export(model, r["text"]) - p) < 1e-4, r["id"]

    new_model = json.dumps(model, ensure_ascii=False, separators=(",", ":"))
    if args.check:
        if not MODEL_OUT.exists():
            print("web/model.json is missing, run python train/train.py", file=sys.stderr)
            return 1
        old = json.loads(MODEL_OUT.read_text(encoding="utf-8"))
        # Different scikit-learn/numpy versions can pick slightly different
        # n-grams at the max_features cut-off, so compare what the models
        # predict instead of the raw weights.
        texts = [r["text"] for r in rows] + [r["text"] for r in hold]
        diffs = [abs(predict_from_export(old, t) - predict_from_export(model, t)) for t in texts]
        flips = sum((predict_from_export(old, t) >= THRESHOLD) != (predict_from_export(model, t) >= THRESHOLD)
                    for t in texts)
        print(f"committed vs retrained: max probability difference {max(diffs):.4f}, "
              f"{flips} of {len(texts)} verdicts differ")
        if max(diffs) > 0.25 or flips > len(texts) // 100:
            print("web/model.json is out of date, run python train/train.py", file=sys.stderr)
            return 1
        print("web/model.json is up to date")
        return 0

    MODEL_OUT.write_text(new_model + "\n", encoding="utf-8")
    VECTORS_OUT.write_text(json.dumps(vectors, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    METRICS_OUT.write_text(json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {MODEL_OUT.relative_to(ROOT)} ({MODEL_OUT.stat().st_size // 1024} KB), "
          f"{VECTORS_OUT.relative_to(ROOT)}, {METRICS_OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
