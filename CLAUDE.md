# CLAUDE.md — Farm Manager

> ⚠️ **This repository is PUBLIC.** Never commit real farm data here: no counts, weights, biomass, tank lists,
> AquaManager exports, photos of filled forms, customer names, tokens or keys. Tests use synthetic data only.

## Read first
- **`dev/HANDOFF.md` is the source of truth.** Read all of it before any change, starting with "Latest first".
- Live app: https://mohammedshehta93.github.io/Dar-aqua-farm-manager-from-Claude/

## Talking with the owner
- Egyptian Arabic, short and direct. Explain trade-offs honestly. Test before claiming.
- **Never push without first telling the owner what changed and what was tested**, and getting a go-ahead.
- Priorities come from the owner — ask before starting new work.

## How to change the code (details in HANDOFF → "How the code is extended")
1. `git pull` on `main` first.
2. New feature = a module in `dev/modules/`, merged with `node dev/tools/merge_module.js dev/modules/x.js index.html`
   (run `python3 dev/tools/check_clashes.py dev/modules/x.js` before; merge onto a clean `index.html`).
3. Changing an already-merged module: edit the module, then `node dev/tools/update_functions.js dev/modules/x.js index.html`.
   Never re-merge (wrapper blocks would stack).
4. Before every push:
   - `update_functions.js` on **every** module (on a copy of `index.html`) prints `updated: none`
   - `python3 dev/tools/verify_modules.py index.html` → "modules complete in the app"
   - `node --check` on the extracted main script
   - the test suites (HANDOFF → "Tests"); new features get their own `dev/tests/e2e_<name>.py`
5. Update `dev/HANDOFF.md` (index line in "Latest first" + an entry in "Key concepts").

## Test environment (cloud container)
```
export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
pip install "playwright==1.63.0" xlrd --break-system-packages   # must match the Chromium in /opt/pw-browsers
mkdir -p /tmp/jstools && (cd /tmp/jstools && npm install acorn xlsx@0.18.5 docx@8.5.0 exceljs@4.4.0)
export NODE_PATH=/tmp/jstools/node_modules
APP_ROOT=$PWD python3 dev/tests/e2e_auth.py      # each suite prints "N/N passed"
```
- Max 3 suites in parallel. Suites needing the owner's files (not in the repo) fail without them — expected.
- OCR suites need `/tmp/mnist.pkl.gz`. The URL in HANDOFF (mnielsen repo) returned 404 on 2026-12-02; the copy at
  `raw.githubusercontent.com/MichalDanielDobrzanski/DeepLearningPython/master/mnist.pkl.gz` downloads.

## Related tools (other repos / pages)
- **Aqua-RAS-Designer** — the owner's RAS design tool (location to be confirmed).
- **Farm Doctor (planned)** — diagnosis of water-quality, feeding and disease problems, built as a module that reads this
  app's records (water_quality, mortality + causes, feeding, density, RAS loops) and can also open standalone.
