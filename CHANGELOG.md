# Changelog

## 1.0.0 (2026-12-13)

First release.

- Web page to check an SMS for scam signs, in English and Urdu (right-to-left layout)
- Understands English, Urdu script and Roman Urdu
- Logistic regression on character n-grams, trained in Python and run in the browser from a 160 KB JSON file
- 10 red-flag rules with English and Urdu explanations (code/PIN requests, fake BISP/Ehsaas, prize fees, lookalike links, wrong transfer, new number, job fees, guaranteed returns, threats, cheap domains)
- Safety tips and next steps for each verdict
- Works offline after the first visit (service worker), installable, Android share target
- Hand-written dataset (240 training, 60 held-out), grouped 5-fold CV and held-out metrics
- Tests that the browser and Python give the same score, CI check that the model matches the data
- GitHub Pages deployment
