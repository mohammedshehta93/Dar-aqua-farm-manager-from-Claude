# Farm Manager — developer handoff

Single-file web app for aquaculture farms (RAS, aquaponics, ponds). Multi-farm SaaS:
a platform owner creates farms + licences; each farm's data is isolated by Supabase RLS.
**Live:** https://mohammedshehta93.github.io/Dar-aqua-farm-manager-from-Claude/
**Language with the owner:** Egyptian Arabic, short and direct; explain trade-offs honestly; test before claiming.

## Latest first (index — the detailed entries below are NOT in strict date order)
Search the capitalised name in "Key concepts". Newest at the top:
2026-12-30 FISH WELFARE CHECK IN THE SAMPLES SHEET (merged at the owner's word after his laptop run: all suites pass), 2026-12-30 REVIEW FIXES: FCR + RATION + QUEUE, 2026-12-28 TANKS PER USER (SECTIONS / SINGLE TANKS INSIDE A SITE) + HATCHERY: DAILY NURSING DEATHS, 2026-12-27 A SITE-LIMITED USER SEES ONLY HIS SITE ON EVERY PAGE, 2026-12-09 HATCHERY OPENS FROM THE FARM PICKER, 2026-12-08 HATCHERY: WHAT EACH FEMALE CARRIED, COLLECTION SHEET (all tanks, one page), STOCK SEVERAL TANKS ON ONE PAGE, NURSING STAGE + DATE MAPS + hapas apart + page keeps its place, 2026-12-07 HATCHERY (phases 1 + 2 of 4: broodstock + LOTS jar → hapa → move), 2026-12-06 METER CALIBRATION + TEST KITS, 2026-12-05 WEEKLY PRINT: FREE NH₃, DELETE-WORKER CONFIRMATION FORGIVES PHONE KEYBOARDS, FEEDS GIVEN + TIMES (feed sheet → print), PRINT: WEEKLY + NURSERY TESTING LOGS, EMPTY-TANK ENTRIES → REVIEW (+ review ordered by tank), UPDATE NOTICE ONLY ON REAL CHANGES, 2026-12-03 ONE-SCREEN DASHBOARD, FREE AMMONIA (calculator + alerts), FARM DOCTOR RELIABLE DATA, AUDIT TRAIL REPORT, PRINT THE PAPER LOGS, SYNTHETIC TEST FILES + same-date re-import fix, small fixes (doctor system volume, restore needs name + password, synthetic test tanks) · 2026-12-02 FARM DOCTOR · 2026-11-29 COMPARE → TAKE AQUAMANAGER'S NUMBERS, AQUAMANAGER RESTOCK · 2026-11-26 SHARED SETTINGS MERGE, reset gap closed (DATA MANAGEMENT) · 2026-11-25 DATA MANAGEMENT · 2026-11-23 OPEN IN CHROME · 2026-11-22 WORKER WITH TWO SITES,
NOTIFICATIONS THAT SAY WHAT IS NEEDED · 2026-11-18 REVIEW, "PLEASE RECORD THIS DAY" REMINDERS · 2026-11-14 COUNT SURPLUS, GOING BACK IN TIME,
AUDIT · 2026-11-13 WEEKLY STOCK COUNT, MAINTENANCE + PURCHASES + "TODAY" · 2026-11-12 PHONE NOTIFICATIONS, DAILY RATION, WORK ORDERS v2.
Everything older is in the long list below (the first ~110 lines of it are the foundations: tenancy, units, sync, feeding, RAS, alerts, tabs).

## Stack
- `index.html` (~1.6 MB): all HTML/CSS/JS inline. GitHub Pages hosting. IndexedDB (local) + Supabase (auth, data, RLS).
- Supabase project `mjtxibdxqxrgykuyftsr` — only the **publishable** key is in the app (public by design).
- AI: Cloudflare Worker `farm-ai-2.mohammedshehta86.workers.dev` (`dev/ai-worker.js`): Workers AI **binding** (no API token),
  accepts only the app origin + a valid Supabase session; tries a list of models, `MODEL` env var overrides.
- No secrets anywhere in the repo or app. A deploy token is given by the owner in chat (repo-scoped, Contents R/W, expires 2027-10-26).

## How the code is extended (important)
- New features are written as a JS module and merged with `node dev/tools/merge_module.js module.js index.html`
  (inserts before `// ── Init ──`, removes older duplicate top-level function declarations — **last definition wins**).
- Wrappers pattern for existing functions: `var _core = fn; fn = function(){ ... _core.apply(this, arguments) ... }`.
- Small edits: exact-string replacements that assert exactly one match (fail loudly otherwise).
- After every change: `node --check` on the extracted main script + run the test suites.
- ⚠️ The merge tool de-duplicates **function declarations only**. Wrapper blocks (`var _x = fn; fn = function…`) are NOT
  de-duplicated: merging the same module twice stacks them (→ infinite recursion). Always merge onto a clean `index.html`
  (`git checkout index.html` first) and watch for `replaced: <name>` — it means you overwrote an existing app function.
- ⚠️ `VIEWS = {daily: renderDaily, …}` captures render functions **by reference**: reassigning `renderDaily` later has no
  effect on `show('daily')`. Patch the render source with exact edits, or also update `VIEWS[...]`.

## Key concepts / modules (search these names)
- Tenancy: `resolveAccess`, `daEnsureTenant`, `daWipeLocalTenant`, `TENANT_KEY`, platform: `renderPlatform`, `platform_*` RPCs.
- Units (tanks) live in Supabase `farm_units`, cached in IDB; `RAW` array is filled at runtime (no farm data in code).
  Layout builder (`daLayoutBuild`), site systems (`daSites`: aquaponics/ras/...), unit editor/rename (`daOpenUnitEditor`, `daRenameUnit`).
- Live state: `_txLiveRows` replays transactions **by date** (`daTxOrder`), memoized by `_dataVer`; per-unit index `daTxByUnit()`.
- Timeline consistency for back-dated entries: `daSimulateUnit`, `daTimelineCheck`, `validateTX` (blocks emptying a tank before later records, over-removal, entries before stocking/opening balance).
- AquaManager "Site Overview" import with opening balances (`u.open`): `daParseAquaManager`; Excel template import/export: `daParseImport`, `daExportBackup`.
- Sync: server-stamped `transactions.synced_at` → incremental `loadTXFromSB`, `daRealtimePull` (30 s), weekly id reconcile `daMaybeReconcile`,
  tombstone deletes (`deleteTX` uploads `{deleted:true}`; `_txDead`), offline queue `syncOfflineQueue` (batch, keeps failures).
- Farm settings shared via `farm_settings` (localStorage keys in `DA_SYNC_PREFIXES` auto-push).
- Feeding: weekly grid `renderFeedWeek` (paste from Excel, real dates), printable sheet `renderFeedingPrint` (meals by temperature, A4 pages).
- RAS: per-filter loops `daRasLoops`, capacity fixed in TAN from proven max feed × protein (or media), protein per pellet size, max feed & max biomass per section.
- Mortality causes: optional, one farm-wide list `daCauseList()` (synced key `daracqua_settings_v2_mortcauses`, edited in
  Settings → المعايير). New entries store the Arabic label; legacy keys (disease…) mapped by `daCauseLabel`. Wiring = `dev/tools/patch_mort_causes.py`.
- Harvest-soon alert: `daHarvestSoon/daHarvestSoonAlerts` (module `dev/modules/mort_causes_harvest.js`): per section, ≤14 days,
  skips brood/quarantine, SGR from samples ≥7 days apart, projected from the last sample date; per-farm `harvestTargetWt` → global. Shown in `smart`.
- FCR by stage (`fcr-stage`, module `dev/modules/fcr_weekly.js`): `daUnitPeriods` → periods between weight observations per tank;
  gain credits dead fish (bio FCR) / not (economic); stage = mid-weight in the feed-size bands; totals Σfeed/Σgain; `daPeriodIssue`
  excludes periods with no/partial feed (<60% of days). Expected FCR per stage: synced key `daracqua_plan_v1_fcr`. Alert `daFcrAlerts` (>125% over 28 d).
- Weekly report (`weekly-report`): `daWeeklyData/daWeeklyText`, live (late entries update it), feed completeness %, week end day in synced
  `daracqua_plan_v1_weekend` (default Saturday). Dashboard card until opened (`daracqua_wr_seen`, per device).
- Menu: "التنبيهات الذكية" now opens `smart` (all alerts); `alarms` (density only) listed separately.
- Pilot kit (module `dev/modules/pilot_kit.js`, edits `dev/tools/patch_pilot_kit.py`): `help` (guide, tab per role, every
  menu path in it is checked against `DA_NAV` by `e2e_pilot`) and `legal` (privacy + terms, public, linked from login).
  **Fill `DA_LEGAL` (operator, contact, dataRegion) before inviting a pilot farm**; keep the pages true when features change.
  Supabase region (owner, 2026-10-28): Northeast Asia (Tokyo) ap-northeast-1, Free plan, Nano, no backups. Region can't change without a new project.
  Owner decision: legal name/e-mail + lawyer review deferred until the first external pilot farm; backups first.
  AI advisor prompt now uses `daFarmName()` / settings species & location (was hard-coded to one farm).
- Tabs (module `dev/modules/tabs.js`, edits `dev/tools/patch_tabs.py`), AquaManager-style: one tab per page, each tab
  owns a pane; only the active pane is attached to `#content` (hidden panes detached → no duplicate ids). Typing in a data
  field marks the tab dirty (●); a real save (`_dataVer` changed by add/update/deleteTX, or applySettings) clears it.
  Dirty tabs: kept when re-opened from the menu, never wiped by background re-renders (`daBgRefresh` replaced the
  auto-refresh/sync/realtime `show(currentView…)` calls — realtime used to wipe a half-filled weekly feed grid), confirm on
  close / logout / leaving the site. Max 10 tabs (LRU, dirty never dropped). Logout/tenant switch clears all tabs.
  Unsaved input is in memory only: a page reload or the phone killing the browser loses it.
- Daily feed sheet (`feed-sheet`, module `dev/modules/feed_sheet.js`): the paper Feed Log (AQU-FR-25-01-07) on screen,
  LTR like the paper. Meal times per section group per farm in synced `daracqua_plan_v1_sheets` (owner enters them in the
  page; the farm layout is NOT in the public repo). One feeding record per tank/day id `fs-<unit>-<date>` (kg = Σ meals,
  `meals` breakdown, `size`, `feed` = inventory product chosen per pellet size in the header) + mortality `fsm-<unit>-<date>`.
  Saving again edits (history kept); asks before double counting with other screens; never touches mortality without permission.
  Next: the printable sheets with digit boxes + on-device photo reading (no external AI; kg like 2.5, size 1/2/3 mm).
- Daily testing log (`wq-sheet`, module `dev/modules/wq_sheet.js`, edits `dev/tools/patch_wq_sheet.py`) — owner chose ONE
  reading per SECTION: water_quality record with unit = section id ("F2.S01"), scope:'section', id ws-<section>-<date>.
  ✓/✗ computed from per-farm limits (getSettings(farm): tempLo/tempHi/phMin/phMax/doCrit, edited in the page). WQ alerts
  now use each reading's farm limits (were: pH hard-coded 6.5–9, no low temp, one farm's settings for all). Trends page
  shows the section's readings for each tank. Out of range without corrective action → confirm.
- FEEDING FROM ONE SCREEN ONLY (owner, 2026-10-29; module `dev/modules/feed_single.js`): quick-feed, tx-feeding,
  feed-week, photo-entry removed from the menu (opening them shows a pointer to the sheet), the daily sheet lost its feed
  tab, addTX refuses feeding unless source 'sheet' / 'import' (or _skipValidation). Old records stay valid; the sheet's
  yellow warning has "📥 انقلها للشيت" (engineer+) → one fs- record per tank (meal kept if it matches a sheet meal, else
  first meal), originals deleted. `window.DA_SINGLE_FEED=false` = legacy mode, used ONLY by e2e_tabs/e2e_week that test
  the retired screens' code. Tests that check validation via addTX send feeding with source:'sheet'.
  Next asked by owner: photo entry as an option INSIDE the feed / water / sampling sheets (not a separate tab).
- Register forms like AquaManager's detail windows (owner 2026-11-01): harvest by SIZE categories (synced
  `daracqua_plan_v1_sizes`, default owner's: صغير <450, طبيعي 450–550, كبير 550–750, كبير جداً ≥750;
  editable on the page) with fish / kg / invoiced kg / price → avg, %, sale value; avg outside its size range shown red.
  Options on both forms: Is Sampling (harvest default ON, transfer OFF) → a sampling record; Close Unit → remainder as
  adjustment (source 'close'); Adjustments + type. Every companion record carries `link` = harvest id / transfer txGroup
  and is deleted/replaced with it (`daLinked`). Transfer destinations show Fish/Av.Wt before → New fish / New Av.Wt
  (weighted), ⚠️ when the incoming size differs > 30 %.
- HARVEST & TRANSFER REGISTERS (module `records.js`, test `e2e_records`): VIEWS tx-harvesting / tx-transfer = registers:
  From/To (default last 30 days; saving a record dated before From widens it — on the 1st of a month a back-dated record
  "vanished"), filter, totals, Excel, right-click / ⋮ menu (new, edit, copy, delete; edit/delete engineer+). Transfer = one
  txGroup: 1 transfer_out + N transfer_in, destinations carry the source cycle's batch (LTD continuity). Harvest: avg wt
  computed, optional `adjustment` saved alongside (source 'harvest'). Never more out than `daRegFishAt` (fish that day,
  excluding the record being edited). Generic `daCtxMenu(ev, items)` for right-click menus.
- Site Overview header right-click menu (`daOvMenu`, test `e2e_ovmenu`): sort asc/desc, clear sort (natural tank order),
  hide column, column chooser; hidden columns per device in `daov_hidden_cols` (not synced); Unit always shown.
- DAILY OVERVIEW FROM RECORDS (module `daily_am.js`, test `e2e_daily`): the old page showed frozen snapshots taken when
  the app was opened (late entries never reached them; unopened days missing). Now each day is computed: end-of-day stock
  (`daUnitEndSeries`, one replay per tank), that day's feed / dead / harvest, and how many stocked tanks have feed entered.
  Totals equal the Site Overview for the same date. VIEWS['all-units'] (legacy alias) → dated Site Overview too.
- SITE OVERVIEW IS DATED, AquaManager style (owner: no new pages; module `overview_am.js`): VIEWS['site-overview'] =
  renderOverviewAM (old renderSiteOverview kept, unused). Date → tanks with fish THAT day (end of day, `daStateEnd`),
  AquaManager columns; UTD = tank's cycle up to the date, LTD = same batch name across tanks; green ≥ harvest weight,
  yellow ≥ 75 %; sort, filter, totals; click a row → its cycles card (close cycle). `tank-cycles` page removed from the menu
  (view redirects). Imported cycles start at the AquaManager unit start date/weight and carry the imported totals
  (raw.open.feed/mort/gain) — e2e_aqm A12 checks a real imported tank equals AquaManager (feed 89.6, FCR 1.51).
- TANK CYCLES + FARM ON ANY DATE (module `cycles.js`, edit `dev/tools/patch_cycles.py`, test `e2e_cycles`): cycles are
  DERIVED (no input): open when an empty tank gets fish (stocking / transfer in / opening balance), close at 0 fish; a day
  that empties AND restocks closes the old cycle first. Page `tank-cycles`: state of every tank on a chosen date (daStateAt)
  + per-tank cycle history (days, start/end, feed, dead, adjustment, out kg, economic FCR). New record type `adjustment`
  (count) = "close cycle" for a count difference — NOT mortality; added to DA_SUB_FIELD/DA_TX_PHASE (date engine) AND
  _txLiveRows (live engine, hard-codes types). Note: daStateAt on the event day itself = start-of-day state (by design).
- Plan/twin corrections (owner 2026-10-31): free-text stage editor let a paste land on an old line → stage "1–∞" swallowed
  every tank (97 instead of 42). Now a form + `daPlanStageIssues` refuses overlaps, '=' in names, missing/non-increasing
  transfer weights; per-stage minimum tank volume (grow-out = 21 concrete tanks: min 100 m³). Default TGC 1.8 gave
  50→450 g in 79 days (owner: wrong) → TGC order: samples → the farm's KNOWN CYCLE (cycFrom/cycTo/cycDays, twin settings,
  also on the plan page) → default 1.1; source shown everywhere. Expected survival % for the plan (no mortality on record
  showed 100% survival).
- FARM PLAN, OPTIONAL (owner: "متعملش حاجه اجبارى"; module `plan.js`, test `e2e_plan` vs Python): stages per farm (F2:
  "1-3 = تحضين | 50 / 4-5 = وسط | 150 / 6- = تسمين"), batches (date, count, start g, harvest g) simulated with the twin's
  farm TGC / temperature / mortality → transfer + harvest dates, harvest kg, stage occupancy vs capacity (volume × density
  warning), weekly feed by pellet size; goal mode (kg/month → fish to stock per month, one-click add). Plan vs actual is
  automatic: stocking records match by batch name, else date ±7 d. Advisory alerts only (info/warn). Never blocks entries.
  Synced key `daracqua_plan_v1_farmplan`; daPlanRun cached by _dataVer.
- Keyboard in entry tables (module `grid_keys.js`, test `e2e_keys`): ↑/↓/Enter (Shift+Enter up) = same column across rows
  and across a sheet's group tables, skipping locked rows; ←/→ = neighbour cell in the table's visual direction (caret moves
  first while editing text); arrows never step number inputs; reached cell is selected. Works for every td input.
- DIGITAL TWIN phase 1 (`twin`, module `dev/modules/twin.js`, test `e2e_twin` checks the math against Python): per tank
  TGC from its own samples (≥7 d apart) × its section's measured temperature (fallback section → farm median → setting),
  mortality = section last-28-day rate, feed = getSFRAdjusted table; per section TAN = feed × protein(size band) × 0.092,
  O₂ = feed × kg/kg, filter load % = TAN ÷ TAN at the PROVEN feed (setting, raised automatically by weekly NH₃ readings
  ≤ limit using the section's mean feed of the 7 days BEFORE the reading). Scenarios: feed %, ±°C, horizon; assumption:
  feed above table adds no growth, below scales growth. Backtest = predict 3rd sample from 1st→2nd. Weekly NH₃/NO₂ entry
  on the page (water_quality, unit = section, id wn-<sec>-<date>). Settings in synced `daracqua_plan_v1_twin` per farm.
  One-pass index (`daTwinIdx`, cached by _dataVer) — never rescan getTX() inside loops. Next (phase 2): predict TAN/NO₂
  concentration (needs flow per section + water exchange %).
- Photo-readable revision of the farm's OWN Word forms (owner chose "Rev جديد"): `dev/forms/build_wq_form.py` adds corner
  marks, digit boxes, date boxes to the farm's original FH1 Daily Testing Log .docx (original not in the repo). Draft sent
  for review 2026-10-31; reader NOT yet bound to it (measure box positions from the rendered PDF when approved).
- PHONE NOTIFICATIONS (owner 2026-11-12; module `push_notify.js`, Worker `dev/push-worker.js` = "farm-push", SQL
  `dev/sql/push_notifications.sql`, tests `e2e_push` + `node dev/tests/push_worker_test.mjs`). Web Push WITHOUT payload
  (only the VAPID ES256 signature, no encryption): sw.js 'push' shows "🔔 Dar Aqua — order or routine, open the app" in
  the worker's language (cache "da-meta" /lang, written on enable and on daLangPick; activate keeps da-meta), click →
  ?wo=1 → wo-mine. Table push_subs (id = sha256(endpoint), farm_id, user_id, role, sites, lang, endpoint; RLS own rows).
  App: card "🔔 فعّل الإشعارات" on wo-mine (until on) and account (on → "test"); daWoSave → POST /notify {farm};
  Worker: /notify (supervisors; workers of that site, not the sender; 404/410 subs deleted), /test (own phones), cron
  */10 → routine items due in the last 10 min (Bahrain UTC+3) per site. VAPID public key in DA_VAPID_PUBLIC; the private
  JWK was given to the owner ONLY (outputs/farm-push-SECRETS.txt), never in the repo. iPhone: needs the home-screen app.
  DONE (owner, 2026-11-26): SQL run, Worker + 3 secrets + cron set, notifications arrive with their text. daPushEnable names the failing step in the
  toast ([permission|service|subscribe|save]; "table not set up" for 42P01 / 404) and keeps window._daPushErr. Worker URL assumed
  farm-push.mohammedshehta86.workers.dev (change DA_PUSH_URL if different).
- HATCHERY, phase 1 of 4 (owner 2026-12-07; module `hatchery.js`, test `e2e_hatchery` on synthetic tanks M1–M4 / R1–R2).
  Owner's spec (not in the repo): every egg / fry lot traceable from the broodstock tank to the grow-out tank; ISO forms
  printed from the records. Built in phases, each tested + handed over before the next: (1) site, tanks, broodstock rounds,
  the Plan sheet; (2) the LOT: plan + approval → collection (eggs / fry, quantity ESTIMATED for now, room for "counted")
  → jar (in / out / duration) → outer net = hapa in open outdoor ponds (~2.5 × 4 × 1 m, 10 m³) → transfer, mortality at
  every stage, timing + quantity rules, one worker screen per stage; (3) transfer = a fish entry on the destination tank
  (a REAL farm_units tank, chosen from the list; the existing entry + review flow), A4 trace page per lot, reverse search
  from a tank or an AquaManager batch code (typed by hand at the transfer — NO AquaManager link); (4) Collection Log +
  Broodstock Log prints in the farm's form style, periodic lab tests. Owner's answers: the hatchery is its OWN site
  (F3 "Nursery" stays as it is — fry are moved there); form codes / Rev are blank until the owner assigns them.
  PHASE 1 (done): add-on 'hatch' (🧩 card, off by default; turning it on registers the site in the farms registry).
  Synced setting DA_HT_KEY 'daracqua_settings_v2_hatch' {site 'HT', siteName, tanks:[{name, kind mate|rest}], collects 2,
  soon 2, firstMin 19, firstMax 24, gap 15 (suggestion only), minRest 0 (= no check), days 42, start, forms {collect,
  brood}:{code, rev}}. Hatchery tanks live ONLY there (owner agreed): never in farm_units → never in the feed sheet, FCR,
  density, AquaManager compare. No tank names in the code (setup adds a series: prefix + from–to). Records in
  transactions (unit '', farm = site, status 'ok' — not in the review queue): hatch_round id hr-<tank>-<n> {tank, round,
  date, females, males, fSize, mSize, source, restStart (→ rest days, ⚠️ short when < minRest), check ok|bad, checkNote,
  doneBy, note, outDate, outF, outM (blank = all), outTo, outNote}; hatch_collect id hc-<tank>-<round>-<daHtUid = base36 time + 4 random chars; two saves in one millisecond once
  shared an id and the cloud kept one — e2e H28c> {no,
  plan, planBy, planAt, apBy, apAt, actual, time, kind eggs|fry|both, note, noPlan, doneBy, date = actual || plan}.
  Statuses = the farm's Excel Plan sheet: collection done / noplan / overdue (plan < today) / noapproval / soon
  (≤ soon days) / planned; tank empty / change (≥ collects done in the round) / the next collection's. An actual saved
  without a plan approved (and written) BEFORE it is still saved, flagged noPlan ("No prior plan (recorded after the
  event)"); the worker is told before saving. NOTHING DELETED: deleteTX refuses hatch_* (window._daHtAllowDelete is the
  only escape, for tests / admin repair); ✏️ correction needs a reason (fixReason + fixAt, old values in history) and
  🚫 void = void + voidReason (struck through, not counted). Checks: no future dates, nothing before the round start, a
  round change not before a recorded collection. Permissions (getPermsList, before the 📍 sites): hatch_view ·
  hatch_input · hatch_approve (plan + approve) · hatch_manage (setup, plan, correct) — and the user's 📍 sites must
  include the hatchery site (daHtSiteOk). Pages: 'hatch' (🏠 menu; office: Plan table like the sheet, status chips,
  day timeline 🟦 to the first collection / 🟩 after / ✓ / H / today red; tank card: rounds = Broodstock record,
  collections, plan / approve / record / change broodstock / ✏️ / 🚫; ⚙️ setup) and 'hatch-w' (worker bar 🐣; home page
  of a hatchery-only worker; tiles per tank → ✅ collected (today / yesterday / date, eggs / fry / both) or 🔄 changed
  broodstock (out ♀ ♂ + where, in ♀ ♂ + from which resting tank, condition) — 4 languages ar / en / ur / bn from its OWN
  chips (localStorage da_hatch_lang, per device; Bengali exists only here — the Urdu / Bengali texts need a native
  speaker's check). Dashboard "today" lists collections and broodstock changes. DA_TYPE names both record kinds.
  PHASE 2 (done, owner 2026-12-07; test `e2e_hatchery2`, synthetic tanks M1 + J1–J2 + H1–H2 + farm tanks F2.*):
  worker languages are now ar / en ONLY (owner: Urdu / Bengali later, for the phone worker only — DA_HT_W keeps their
  phase-1 texts, DA_HT_LANGS ['ar','en'] decides the chips; daHtLang falls back to ar). Tank kinds + 'jar' and 'hapa'
  (daHtPlaces(kind); daHtMate = mate or no kind). A collection now has time (required), eggs and / or fry quantities
  (ESTIMATED: qtyCnt / qCnt false, chip "تقديري"; "معدود" exists for later) and method volume|weight|count (DA_HT_METH).
  Each product of a collection = one LOT: hatch_lot id hl-<tank>-<daHtUid> {code <tank>-<date>-<seq>, tank, round,
  collect, kind eggs|fry, date, time, qty, qtyCnt, method}. Each step = its own hatch_stage record id
  hs-<lot id part>-<stage>[-uid] {lot, code, tank, stage, at 'YYYY-MM-DDTHH:MM', date, q, qCnt, dead + why (out stages),
  place (jar / hapa name), unitTo + farmTo + size + sizeU + code (move: a REAL farm tank from daHtDest = RAW +
  getFarmUnits minus the hatchery site, nurseries first; AquaManager code optional, filled later from the lot page with
  no reason since it was empty), note}. Steps (DA_HT_STG): eggs jarIn → jarOut → netIn → netOut → move; fry skip the jar.
  Rules (daHtCheckStage / daHtLotProblems): order, no future, not before the previous step, in ≤ what came out before,
  out + dead ≤ what went in, dead needs a reason, move needs a tank. Losses nobody recorded are NOT refused (estimates):
  daHtLotGaps shows them as a warning on the lot page. Pages: 🥚 Lots tab (open lots; ☑ all) → lot page (chain table with
  durations daHtDur "3 يوم 1 س", gaps, ✏️ / 🚫 per stage — a stage with later stages can't be voided; voiding the move
  reopens the lot). Corrections re-run the chain rules (daHtLotCheckWith); correcting a collection's time / date moves its
  lots (refused if a jar-in would then be before it); voiding a collection voids its lots. daHtFixOpen opens the page that
  shows the form (tank card for rounds / collections, lot page for lots / stages). Worker screen: open lots under the
  tanks with their next step, one stage per screen; "in" starts with the previous quantity, "out" is typed. Dashboard
  2026-12-08 (owner: "you forgot the nursing; the hapa is OUTSIDE the hatchery; editing / deleting a tank sends me to the
  top; I need a date map like the sheet"): real flow = jar → hapa (outside, until ~1–2 g) → the hatchery's NURSING tanks
  (kind 'nurse', ~24 tanks, 1–2 months) → grow-out; or hapa → grow-out straight when nursing is full / per plan. Stages
  nurseIn {place: a 'nurse' tank} / nurseOut added between netOut and move; after the hapa the next step is a CHOICE
  (daHtLotCan: nurseIn or move; worker screen 'choose' with .htw-go nurseIn | move, f.stg); daHtLotSteps(l, St) drops
  the nursing steps once a lot is moved without a nursing-in; daHtLotPrev walks back to the last RECORDED step (a skipped
  nursing → the hapa). Voiding the move reopens the lot at the choice. Setup: hapas in their own card "🌊 outside the
  hatchery" (#ht-hapas; kind label "هابا (برا المفرخ)"). daHtKeepScroll: renderHatch re-renders of the SAME page
  (tab|tank|lot) restore the scroll after show()'s scroll-to-top; another page still opens at the top. 🗓️ Map tab:
  daHtTimelineHtml restyled like the Excel Plan sheet (month row, day row, today red, blue to the first collection,
  green after it up to the day before H / today, ✓ green, H orange, tank → its card) + daHtLotMapHtml (#ht-lmap: one row per
  open lot or moved in the last 30 days; jar purple, hapa blue, nursing yellow, waiting grey, ✓ collected, 🚚 moved).
  STOCK SEVERAL TANKS AT ONCE (owner 2026-12-08: "not one tank at a time"): Plan page button #ht-bulk-open (input or
  manage, when empty mating tanks exist) → s.form 'bulk' → daHtBulkHtml (#ht-bulk-t): one row per EMPTY mating tank
  (.ht-b-row, ☑ .ht-b-on, #ht-b-allon) + an "all tanks" row #ht-b-all; a row's empty cell takes the all-tanks value
  (daHtBulkRow; date boxes show it since they have no placeholder). daHtBulkSave checks every ticked row with
  daHtCheckRound FIRST — one wrong row → nothing saved, the row turns red — then daHtSaveRound per tank (same records as
  the tank card). Broodstock CHANGES stay on the tank card (closing a round needs its own out numbers).
  COLLECTION SHEET (owner 2026-12-08: "collections, the second one, the quantity — all in ONE sheet, by date"): Plan page
  button #ht-cs-open → s.form 'csheet' → daHtCsHtml (#ht-cs-t): one row per STOCKED mating tank (.ht-cs-row): round,
  "Collection 1..N" cells (.ht-cs-c[data-n]; N = max(collects, most done): date + time + 🥚/🐟 quantities summed from its
  lots, ⚠️ = no prior plan; the next column shows the plan + ✔️), status + days, then inputs: next plan (.ht-cs-plan,
  daHtCanPlan; suggestion under it), approve ☑ (.ht-cs-ap, daHtCanApprove, only a written plan), and the collection
  (.ht-cs-date / -time / -eggs / -fry / -method / -note; input or manage). Green row #ht-cs-all = default day / time /
  method for empty cells. Kind comes from the quantities (eggs, fry, both). daHtCsSave checks EVERY row first (plan date
  ≥ round start, daHtCheckCollect) — one wrong row → nothing saved (row red); a tank past its collections asks once; then
  plans (same fields as daHtPlanSave), approvals, daHtSaveCollect (lots made as on the tank card). The sheet stays open
  after saving.
  WHAT EACH FEMALE CARRIED (owner 2026-12-08: after a tank's harvest the worker says how many females carried fertilised
  eggs, fry, white unfertilised eggs, nothing): hatch_collect + mEggs / mFry / mWhite / mEmpty (integers). daHtCheckCollect
  REQUIRES all four (0 allowed, at least one > 0, sum ≤ the round's females) on every entry point: worker screen
  (#htw-mEggs…), tank card (#ht-f-mEggs…), collection sheet (.ht-cs-mEggs…). Shown as "♀ 🥚n 🐟n ⚪n ⭕n" (daHtMomTxt) in
  the tank card notes and the sheet cells; correctable (DA_HT_FIXF / DA_HT_FIXNUM). Collections saved before this have
  no counts (shown blank). daHtMom() lists the four keys.
  FARM PICKER → HATCHERY (owner 2026-12-09: on the phone, picking "المفرخ" showed an empty farm page like F3): the
  hatchery site is in the farms registry, so it is in the farm picker / phone chips, but setFarm only filtered the farm
  pages. Wrapper (in the _daHtWrapped block): setFarm → daHtFarmGo(f) opens daHtSiteView() ('hatch' for view, else
  'hatch-w' for input) when the hatchery site is picked, and goes back to homeView() when another farm is picked from a
  hatchery page; show → daHtRoute(v) sends 'dashboard' to the hatchery while farmFilter is the hatchery site. Test P31.
  The ROOT copies the owner uploaded (hatchery.js, e2e_hatchery*.py, HANDOFF.md at the repo root, 2026-12-08) belong in
  dev/modules, dev/tests, dev — move them there.
  DAILY NURSING DEATHS (owner 2026-12-28: "daily"): record hatch_ndead {lot, date, dead, note} — one per lot per day
  (id hn-<lot>-<date>; the same day again = updateTX, history kept; 0 = "checked, none"). Only while the lot is in
  nursing (nurseIn, no nurseOut), day from nursing-in to today, whole number, total ≤ what went in (daHtNDCheck).
  They come off what went in: daHtLotPrev('nurseOut') and daHtLotNow (dead includes them). Sheet daHtNDHtml(phone):
  worker home button #htw-ndead ("N lots not recorded today") → step 'ndead' (cards); office: #ht-nd-open on the lots
  tab → s.form 'ndead' (table #ht-nd-t); date box #ht-nd-date (past days editable), rows .ht-nd-row, inputs
  .ht-nd-dead/.ht-nd-note, ⚠️ days with no entry (daHtNDMiss); daHtNDSaveAll checks all rows first. Lot page card
  #ht-nd-lot (.ht-nd-day rows + total). DA_TYPE.hatch_ndead. Tests e2e_hatchery2 P32–P38b.
  NOTE for vars: update_functions.js only replaces functions — DA_HT_TKIND / DA_HT_STG / DA_HT_W2
  were copied into index.html by exact edits (check `module statement in index.html` before a push).
  "today" lists stages. Phase 3 next (move → fish entry on the destination tank, A4 trace, reverse search) — only when
  the owner asks.
- ONE-SCREEN DASHBOARD (owner 2026-12-03 "one page, attractive, fits the screen — no scrolling"; module
  `dash_onepage.js`, test `e2e_dashone`). VIEWS.dashboard (wraps the final one, so it is merged LAST) = renderDashOne:
  #dash1 = title line (greeting, #wr-card restyled as a chip, #d1-crit, #d1-full) + 6 KPI tiles (.d1-k) + 3 columns
  (.d1-col: #d1-week feed/deaths 7 days with today hatched · #d1-water latest day per parameter — DO shows the LOWEST,
  TAN the worst free NH₃ via daNH3Status — + #d1-secs biomass by section with the farms' split · #da-today, the same
  card). daD1Fit sets #dash1's height to the window (≥1000×600 only) and clears the .shell min-height (100vh − 56 px
  ignored the menu row → every page scrolled ~90 px); show() restores it on other pages. Lists scroll inside their card.
  Phones stack and scroll. "العرض التفصيلي" = the previous dashboard (localStorage da_dash_full, #d1-short back); an empty
  farm keeps its onboarding. Maintenance data loads after render (daMtLoad → #da-today outerHTML), as before. English
  phrases added to DA_EN (short words are in their own <span>: the phrase matcher skips words under 4 letters inside a
  sentence, and the Arabic ٪ sign keeps a line untranslated — use %).
- FREE AMMONIA (owner 2026-12-03; module `ammonia.js`, test `e2e_ammonia`). The farm's "ammonia" box holds TAN (mg/L N,
  owner confirmed), nitrite = NO₂-N, fresh water. Before: labelled "NH₃" and compared with free-NH₃ limits → normal TAN
  raised red alarms (and WQ_PARAMS warn/alarm for ammonia, nitrite, nitrate, turbidity were the wrong way round: values
  BELOW the limit were flagged). Now: (1) view 'nh3-calc' (prod menu after ras-load; admin / engineer / manager only — the
  worker page set is unchanged; workers see the live value on the weekly sheet): TAN·pH·°C → free NH₃-N, % free,
  level, highest safe TAN (limit ÷ fraction), pH table, "fill from a section"; (2) weekly sheet: live free NH₃ under each
  TAN box (#wqw-<i>-nh3) from that section's pH/°C of the day or the 3 before (daNH3Pair, highest of the day) — shown,
  never saved; (3) alerts: generateAlerts + the WQ block of the wrapper use daNH3Status (free NH₃ vs per-farm nh3Warn /
  nh3Crit, default 0.05 / 0.2, editable on the alert page st-nh3-* and the settings standards tab al-nh3w / al-amm;
  added to DA_LIM_KEYS); no pH/°C near → TAN vs 2 / 4 (DA_NH3_TAN), said in the message. The wrapper now takes the
  latest TAN of the last 10 days per unit (the weekly record was hidden behind the newer daily one). Old ammCrit /
  ammWarn keys are no longer read for ammonia. Labels: TAN / NO₂-N in WQ_PARAMS, the weekly sheet, the dashboard, the
  audit report. Same formula as the Farm Doctor (Emerson 1975).
- AUDIT TRAIL REPORT "who recorded what and when" (owner 2026-12-03, ISO audit; module `audit_report.js`, test
  `e2e_auditreport`). View 'audit-report' (reports menu, right after paper-print; admin/engineer/manager only via a
  canAccessView wrapper; a button on the old 'audit-log' page links to it — VIEWS['audit-log'] is wrapped). For a period
  (by the RECORD's date) + farm / person / type / "only what needs a look" (late > 1 day, entered before its day, edited,
  no name): each record with by/byName/byRole, `at` shown in LOCAL time, delay = local day of `at` − record date
  (imports `aqm-import`/`import` have no delay), source label (DA_AR_SRC), reviewedBy, and every `history` entry (field
  old → new, who, when). Summary KPIs + per-person table (records, % same day, late, edits made, deletes). Deleted records
  of the period: cloud tombstones fetched on demand (`transactions?data->>deleted=eq.true`, deletedBy/deletedAt — every
  device) merged with this device's DEL_LOG_KEY. Print = hidden iframe `#ar-frame` (A4 landscape, logo/company from the
  paper-print config), Arabic (rtl) or English; Excel via exceljs (daPpLib): sheets Summary / Records / Deleted. Read-only.
  Limits: `at` is the device clock (not server time); records saved before the stamp have no name. Mock: harness supports
  the `data->>deleted` filter.
- PRINT THE PAPER LOGS (owner 2026-12-03, ISO audit: the farm records only in the tool now; module `paper_print.js`, test
  `e2e_paperprint` on synthetic farms F7/F8). View 'paper-print' (🖨️ first item of التقارير; admin / engineer / manager only —
  canAccessView wrapper, VIEW_PERMS view_reports). Feed Log (Letter) and Daily Testing Log (A4) shaped like the farm's Word
  forms (header logo | company + title | Rev + Date + Feed Type / Testing Time; colours #215E99 / #1B6CA8 / #DAE9F7 /
  grid #83CAEB; Calibri→Carlito→Arial), one sheet per day for a range ≤ 62 days, filled from the records:
  feed = Σ kg of every feeding record of the tank/day; a single record with a `meals` breakdown is printed as recorded
  (positional when the day's meal count = the group's), else the TOTAL is split EQUALLY over the day's meals in order
  (daPpSplit: 0.01 kg steps when the total allows, whole grams for grams groups, remainder to the first meals, sum exact);
  fasted → X in every meal; size; dead (countRaw "2+1" kept); Total feed / Total mortality; Reviewed / Approved blank.
  Layout from daSheetGroups: each meal group → halves of ≤ 28 tanks (split evenly, snapped to a section boundary within 2
  rows) → two halves per table, one table per page ("Feeding Schedule" / "Feeding Schedule k — Section …").
  Testing log: per section the ws-<sec>-<date> record, else the average of that day's readings of the section / its
  tanks; ✔/✘ from daWqLimits (acceptance row printed from them); Testing Time = record time; Checked by = record tech.
  Owner's choices: meal TIMES and the NUMBER of meals change with the water temperature → editable per day and per group
  (header cells; − / +; "same meals every day"); EVERY cell editable before printing — edits live in window._pp only
  (yellow on screen, never printed, never written to the records; "↩️ back to the tool numbers"); NO footer line, NO
  scan look (owner dropped it). Days without records are listed and not printed unless "print the empty days too".
  Output (owner 2026-12-03, same day): 🖨️ prints straight away (hidden iframe #pp-frame; phones: a new window, their
  browsers print the parent page from an iframe), ⬇️ Word (.docx: docx@8.5.0, one SECTION per sheet so each has its own
  header table with logo / Date / Feed Type, Letter or A4, fixed widths in cm) and ⬇️ Excel (.xlsx: exceljs@4.4.0, one
  worksheet per day 'dd-mm-yyyy', numbers as numbers, merged header with the logo, page break between a day's tables,
  fit to 1 page wide, Letter / A4). Libraries loaded from jsDelivr (unpkg fallback) only when a download is asked for —
  offline → toast. Built from daPpModel(st, day) = the sheet as plain data (same values the HTML shows). Excel merged
  ranges: style every cell, value on the first, merge LAST (ExcelJS writes a slave cell's value to the master).
  Dar Aqua's logo is BUILT IN (DA_PP_LOGO_DA, 240×180 PNG ≈ 10 KB) when the tenant name matches /dar\s*aqua/ and no other
  logo is set; company line defaults to 'Dar Aqua Agriculture' there. logo 'none' = no logo; '↩️ لوجو الشركة' = back to it.
  e2e_paperprint routes the jsDelivr URLs to /tmp/jstools/node_modules (npm install docx@8.5.0 exceljs@4.4.0) and opens
  the downloaded files with python-docx / openpyxl (needs `pip install python-docx openpyxl`). Form look in the synced sheets config: 'print' =
  {company, logo (data URL, resized ≤ 400×200), titles:{farm}}, Rev codes 'rev:feed' / 'rev:wq' (same keys as the sheets).
  The farm's logo is NOT in the repo — the owner uploads it on the page. Screen: daPpCss neutralises the app's table
  styles inside .pp-page (sticky / uppercase th, !important padding, tr:last-child no bottom border).
- FARM DOCTOR (owner 2026-12-02 chose fixed rules, no AI service; module `farm_doctor.js`, test `e2e_doctor` — chemistry vs
  Python, rules, records, page). View 'doctor' (🩺, first item of the المستشار group, owner 2026-12-02: admin, engineer and
  manager ONLY — never workers, even with view_dashboard: canAccessView wrapper in the module's block, D31/D32); the المستشار tab now has 2 pages → opens a menu, e2e_nav N3/N6 updated). Water FIRST, then disease: daDocWater computes free NH₃ (Emerson pKa from °C), DO saturation (Benson–Krause),
  RELIABLE DATA (owner 2026-12-03 "reliable data, realistic results"; checks D36–D42). Units confirmed by the owner: the
  farm's "ammonia" box = TAN (kit reading), nitrite = NO₂-N, water is fresh (<1 ppt) — so the doctor's chemistry stands.
  daDocContext: water per field = the LATEST day, and the WORST tank of that day (DO min, TAN/NO₂/NO₃ max, alk/Cl min,
  temp/pH furthest from 28 / 7.5; DA_DOC_WORST); free NH₃ chosen per tank with that tank's own pH/°C of the same day
  ('pair', only when that day is as new as the latest pH/°C); srcInfo {unit, n, note} shown under each box ("أسوأ تانك
  T03 من 6", old readings amber). Feed trend: whole past days only (today never counted — workers record late), a day
  with no record skipped (not 0), fasting days out, only tanks in the section now AND fed in both windows; needs ≥2 days
  vs ≥3. Mortality: 3-day window ends today only if today's deaths are in; causes of those days → handlingShare (regex
  DA_DOC_HANDLING) and o2dead3. Diagnose: a disease with no sign ticked on the fish is capped at "احتمال ضعيف", never
  critical; TiLV no longer fires on sudden deaths + transfer when ≥60 % of the deaths were recorded as handling → card
  'handling' instead; deaths recorded as low oxygen → 'o2cause' card (or a reason on the DO card); missing DO / °C / pH /
  TAN / NO₂ listed (#doc-missing, and in the copied text). NOT changed (owner to decide): the app's general water alerts
  label the ammonia box "NH₃" with free-NH₃ limits (0.02 / 0.05) although it holds TAN.
  SYSTEM VOLUME (owner 2026-12-03): salt / bicarbonate use the section's WHOLE water volume (tanks + sump + filters)
  saved per farm / section in synced 'daracqua_plan_v1_docvol' {farm:{sec:m³}} (💾 under the field, daDocSaveVol);
  without it the field holds the tanks only (ctx.tankVol) and the field + the dose rows warn the real amount is bigger.
  CO₂ from alkalinity + pH (pK1 by °C), Cl⁻:NO₂ ratio, salt kg (to 10× NO₂, NaCl 60.66 % Cl) and NaHCO₃ kg (1.68 per mg/L as
  CaCO₃, to 120) for the system volume; limits = farm's (daWqLimits / daFarmLIM: DO, pH, temp) + tilapia constants DA_DOC_SP
  (NH₃ 0.05/0.2, NO₂ 0.5/1, CO₂ 20/30, alk 80/50, NO₃ 150/300). DA_DOC_DIS = tilapia rules (strep, columnaris, aeromonas,
  external parasites, ich, saprolegnia, TiLV, francisella, gas bubble): symptom weights + context points (temp, recent
  stocking / transfer, mortality pattern), a KEY symptom (or need()) required, score ≥ 3; conf strong ≥ 6 / likely ≥ 4.
  Cards sorted by severity (critical / urgent / watch) then score; each = why · first steps · confirm · prevent. NEVER a
  drug dose (owner's rule: medicines through a vet) — e2e D17 checks. daDocContext(farm, sec, date) reads the section:
  latest daily reading ≤ 3 days, weekly ≤ 10 days (water_quality scope section; fields ammonia→tan, nitrite, nitrate,
  alkalinity, chloride), tanks / fish / volume (r.volume, same fallback as _txLiveRows) / top density, mortality last 3 days vs
  the 14 before (% of fish per day → none / chronic / sudden) + causes, feed last 3 days vs the 7 before (drop %), stocking /
  transfer in 14 days. All fields editable; "إدخال يدوي" = no farm. State in window._doc (inputs data-nodirty → no ● mark).
  Saves nothing (no new record type). "📋 انسخ التقرير" = daDocText. Next (owner's plan): barramundi / sobaity rules,
  standalone page without login, case history + 24/48 h follow-up.
- COMPARE → TAKE AQUAMANAGER'S NUMBERS (owner 2026-11-29; module `aqm_cmp_apply.js` + daCmpFile keeps the workbook
  (window._cmp.wb) and daCmpCard shows the box #cmp-apply when not all match; test `e2e_cmpapply`). Site Overview →
  "⚖️ قارن بالأكوامانجر" → "📥 خد أرقام الأكوامانجر": the SAME import (daParseAquaManager → daRunImport incl. the
  aqm_replace emptying) limited to tanks with a difference + only in AquaManager (open.date = the file's date) and tanks
  only in the tool → emptied (adjustment the day before). Matching tanks untouched. Farm ticks .cmp-farm: farms in the
  file, ticked except a nursery / hatchery by name (daCmpIsNursery: nurs|hatch|مفرخ|حضان|تفريخ in daSites name or the farms
  registry); farms not in the file never touched (listed). Refused (alert) unless the page date = the file's date.
  Admin / whoever can open farm-setup only. Afterwards the comparison runs again on the same file.
  Emptying is done by daCmpApply itself (p.emptied = [] for the import step): adjustment on the day before, count = the
  fish at the file's day → exactly 0, also small leftovers (owner 2026-11-29 saw F2.S02T12 = 4, F2.S03T02 = 1: transfers
  recorded with a count not matching AquaManager, hidden before by the double subtraction); a new id when an older
  'adj-aqm-<unit>-<day>' exists (the import's step skipped it → the tank kept its leftover; C12).
- AQUAMANAGER RESTOCK (owner 2026-11-29: "imported today's file, the new tanks don't show"; core daSimulateUnit,
  test `e2e_aqmrestock` on synthetic AquaManager files — 5/8 fail on the old code). daSimulateUnit flagged records dated
  before a tank's AquaManager balance ("pre|… اللي قبله محسوب في الرصيد") but STILL applied them, while daUnitCycles
  skipped them. So a tank recorded empty by an earlier import ('adj-aqm-…' adjustment) and restocked later stayed at 0
  (or old fish minus new) after the new file → not on the feed sheet; and a mortality recorded in the tool before the
  balance was taken twice. Now a unit WITH raw.open skips the days before open.date (probs still listed); units without
  an opening (manual) unchanged. Owner's real file 2911.xlsx (not in the repo) reproduced it: 9 restocked tanks
  (F2.S03T04/T12/T13/T14, S10T01, S11T01, S16T04-06) at 0 → shown with their fish. Existing data fixes itself on
  update (no re-import). Farm setup card #aqo-card reworded ("📥 آخر ملف أكوامانجر — الأداة بتبدأ تحسب من يوم …",
  button "↩️ ابدأ من اليوم ده"), same for the import preview line and the confirm.
- SHARED SETTINGS MERGE, NOT REPLACE (2026-11-26; module `settings_merge.js`, test `e2e_setrace`, fails 6/11 on the old
  code). farm_settings.data is ONE blob of every synced key and each push sent the device's WHOLE local copy → a device
  that had not pulled (pulls: start, 🔄, every ~2 min) put back OLD values of settings other devices had just changed, and
  the next pull spread the old value to them too (S9: a new routine came back as the old one everywhere). Now
  daScheduleSettingsPush(k, op) (setItem/removeItem pass the key) marks the key in DA_SET_DIRTY 'daracqua_set_dirty_v1'
  (per device, not synced, wiped with the tenant); daPushSettings GETs the cloud blob and writes only the marked keys onto
  it (no cloud row yet → seeds everything), clears the marks it sent (a key changed again mid-upload stays), retries in 30 s
  on failure; daPullSettings never overwrites a marked key and re-schedules a push for marks from an earlier session.
  GUARD: writes before this session's first pull (window._daSetReady, reset by forceLogout) are NOT marked — start-up
  defaults on a device must not overwrite the farm's real values (S13 fails without it). Same key on two devices: the
  later upload wins. Remaining window: the milliseconds between the GET and the POST of two devices. Deleted keys are
  removed from the cloud, but other devices keep their local copy (pull never deletes) — as before.
  Also found: `feed_single.js` still had the pre-2026-11-08 daSingleFeed (legacy switch); update_functions would have put it
  back into the app → module aligned to the app (returns true). All 56 modules print "updated: none".
- SAME-DATE RE-IMPORT (found 2026-12-03 while moving the tests to synthetic files; aqm_replace.js run wrapper + daCmpApply):
  since AQUAMANAGER RESTOCK, records before a tank's balance date are skipped — so the 'emptied' adjustment (day before the
  file) of a file with the SAME date as the tank's balance was skipped and the tank stayed full. The adjustment is now dated
  max(day before the file, the tank's own open.date). e2e_aqmreplace R3/R7 fail on the 2026-12-03 live code, pass now.
- RESTORE needs the farm name + the admin's password like a reset (owner 2026-12-03; daDaRestoreObj → daDaConfirm, file and
  archive; e2e_dataadmin D18).
- DATA MANAGEMENT (owner 2026-11-25; module `data_admin.js`, SQL `dev/sql/farm_archives.sql`, test `e2e_dataadmin`;
  harness MockSB now deletes transactions / farm_units by farm and patches profiles by farm + id=neq). Admin-only view
  'data-admin' (setup group): 📦 full JSON backup (units, every tx, synced settings, feed stock, maintenance, users) +
  the old Excel; ♻️ restore (saveUnitsToCloud, daUploadTxBatch, settings → daPushSettings, inv, maintenance; then
  local wipe + reload). 🗂️ archive = gzip backup to PRIVATE bucket farm-archives/<farm_id>/<at>__<label>.json.gz
  (policy: own farm folder, admin) + reset level 1; list / download / restore. ⚠️ reset 1 records · 2 + tanks · 3
  everything (rpc wipe_my_farm_data) + other profiles active:false. Safeguards: backup downloaded first, farm name
  typed, password checked against /auth/v1/token. Records / tanks must delete (else stop before touching the device);
  side tables (inventory, snapshots, maintenance) never stop it. Levels 1-2 put the synced settings back after the
  local wipe BEFORE pushing the reset mark (the push replaces the cloud settings with every local synced key — the
  test caught it emptying them). Mark: synced 'daracqua_settings_v2_reset' {at, level}; every device (daDaCheckReset
  at start + every 20 s) wipes its local copy once if it holds records older than the mark ('da_reset_seen' is not
  synced and survives the wipe). Offline phone gap CLOSED 2026-11-26: the start-up sync pulled the settings and uploaded the offline
  queue BEFORE daDaCheckReset ran (it waits for _cloudSyncDone) → a pre-reset record came back to life. Now a wrapper of
  syncOfflineQueue (in data_admin.js) pulls the settings and runs daDaCheckReset first when the queue is not empty; a wipe
  drops the queue with it (test D17, fails on the old code). Handover / new-farm steps are on the page (Supabase project transfer, GitHub, Cloudflare, accounts).
  Owner's purpose: be able to leave a farm with its data and start elsewhere taking nothing — nothing was removed.
- OPEN IN CHROME (owner 2026-11-23; module `chrome_hint.js`, test `e2e_chrome`): a worker used another Android browser
  (PHX-like; its "home screen" item is a bookmark): no push, no install menu, and our install steps sent him in
  circles. daWeakBrowser() = Android and no serviceWorker / PushManager / Notification, or an in-app web view / known
  limited browser UA. Then daInstallApp (when no beforeinstallprompt) opens a sheet and the notifications card adds:
  "🌐 افتح في Chrome" = intent://<host><path>#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=…
  and "📋 انسخ اللينك"; ar / en / ur. Chrome itself is unchanged.
- WORKER WITH TWO SITES (owner 2026-11-22; module `site_switch.js`, test `e2e_twosites`): daEnforceSite puts a worker
  on his first site and the top farm menu is hidden for workers; the sheets offer a farm choice only when no farm is
  set → a worker with farm:F1 + farm:F2 was stuck on F1 everywhere. Now on his entry pages (feed / readings /
  sampling / harvest / transfer) a worker with >1 site gets "📍 F1 | F2" (#da-site-sw, .da-site) → setFarm(f) and
  redraw. Checked the rest: his work orders come from both sites, push_subs keeps both, an office account with two
  sites switches through the farm menu and a site not given is refused.
- NOTIFICATIONS THAT SAY WHAT IS NEEDED (owner 2026-11-22): Web Push payload now ENCRYPTED in farm-push (RFC 8291
  aes128gcm with WebCrypto: encryptPayload; verified against the http_ece library in push_worker_test.mjs, incl. a
  decrypt on a fake phone). push_subs gets p256dh + auth (SQL dev/sql/push_message_keys.sql); daPushSaveSub stores
  sub.toJSON().keys — existing phones fill them at their next open (daPushResync). Every send carries msg
  {ar:{t,b}, en:{t,b}, ur:{t,b}, url, tag} (client helper daPushMsg); the Worker picks the subscriber's lang; a phone
  without keys still gets the old no-payload ping (sw.js falls back to the cached-language generic text). Texts: work
  order (daWoLabel + text), manual reminder, urgent fault, purchase request / decision, stock count saved; cron:
  routine items' own text, stock count day, and entryReminders now scan TODAY + the 7 days before (a day with fewer
  tanks / sections than the day before, incl. a day nobody recorded) → one reminder order per site/day/kind (ignore-
  duplicates) and ONE notification per worker listing up to 4 of them ("فاضلك تسجيل: علف F2 النهارده (5 تانك) · …"),
  re-sent every day at the time until done; the app closes each reminder when that day is complete.
- REVIEW 2026-11-18 (errors + repetition): menu (53 items) no view twice / no dead target; permissions unique; static
  check clean. Dashboard: (1) the green "today" strip (#es-strip) said "all recorded" before the cut-off while the
  "today" card showed feed 0/2 in red → ONE card: #da-today now has feed / readings per site via daEsFarm (green done,
  amber before the cut-off, red after) + the missing line #da-today-miss; entry_status no longer draws the strip when
  daTodayCard exists (e2e_entrystatus E9 reads #da-today-miss). (2) weight trend came from the old XLS snapshots →
  daDashWtTrend (audit_fixes.js): per week the latest sample of each tank, averaged (last 8 weeks). (3) water card read
  the old log only → daDashLogs (entry_single.js) also maps water_quality records (temp, do, ph, ammonia), newest
  first. (4) "Farm 1 vs Farm 2" (hard-coded) → #da-farms-cmp, every farm with its name (core renderDashboard edit).
  Worker bar: refresh button ⟳ (🔄 is the transfer icon; e2e_workerui expects ⟳).
- "PLEASE RECORD THIS DAY" REMINDERS (owner 2026-11-18; module `reminders.js`, test `e2e_remind`, Worker test in
  push_worker_test.mjs). A reminder = work_order kind "remind" {what feed|wq, farm, date = the day to record, targets
  uids|null, targetNames, auto?}. Manual (supervisors, daWoCanIssue): "📨 ذكّره" next to missing feed / readings on the
  entry status board → panel of the site's active workers with that permission (profiles, farm:<site> or none) to
  untick + a note → push audience "users" {uids}. Workers: daWoMine hides targeted reminders from others; wo-mine card
  gets "📋 افتح الشيت" (feed-sheet / wq-sheet on that farm and date); daWoSweep closes it when daEsFarm says the day is
  complete. Board shows "📨 اتبعت لـ … HH:MM" / "⏰ تلقائي" and "✅ اتسجل HH:MM". AUTOMATIC: synced DA_REMIND_KEY
  'daracqua_settings_v2_remind' {on (default true), time (default 16:30), feed, wq} (admin card #rm-cfg on the board);
  farm-push cron entryReminders(): at the time, per site, distinct tanks fed (feed) / sections read (wq) TODAY fewer
  than YESTERDAY (farm_units give a unit's site, else its prefix) → inserts transactions row id rm-auto-<site>-<day>-
  <what> (ignore-duplicates; clients pull it) and notifies the site's workers holding input_feeding / input_wq.
- COUNT SURPLUS (owner 2026-11-14; module `count_gain.js`, test `e2e_gain`): a transfer / harvest of MORE fish than the
  tool holds was refused in daRegSave ("had only 1,589 — cannot transfer 1,850"). A daRegSave wrapper catches that
  alert (Arabic text, before the language layer), asks (3 languages), records the surplus as {type:'transfer_in',
  gain:true, no txGroup, source 'count-gain', reason "زيادة في العد", avgWt = daRegWtAt} on the same day, re-runs the
  save, then links it (link = the new record's txGroup or id) so deleting / editing takes it along (daLinked); no
  record made → the surplus is deleted. Guard: an empty tank (needs stocking) or more than DOUBLE the recorded count
  (a wrong number) is still refused. daRegFishAt ignores surpluses linked to the record being edited; daTransRows
  hides gains. Engines: cycles.js and alloc.js count "adds" for the same-day "emptied then restocked" rule WITHOUT
  gains (else a phantom new cycle of the surplus opened). The shortage side: "count difference" (adjustment) as before;
  dead entered after a whole-tank move: absorb_dead.js.
- GOING BACK IN TIME WITH MOVES (owner 2026-11-14; module `absorb_dead.js`, test `e2e_flex`). Checked: any past day shows
  the tanks that had fish THAT day; on a transfer / harvest day the source, the destination and the harvested tank are
  all open; the day after, emptied tanks are locked. FIXED 1: dead entered after a whole-tank transfer / harvest were
  refused ("dead + moves > fish") → validateTX wrapper: a mortality refused for stock is accepted when shrinking the
  first emptying move on/after its day by k ≤ 20 % of that move makes the history right (daAbsorbPlan: binary search
  with daTimelineCheck {add}; for edits daNegStock = daSimulateUnit probs "neg|"; _dataVer bumped around each try —
  results are memoised); after daFsSave the move (and the biggest transfer_in of its txGroup) is reduced
  (absorbedDead, absorbNote) and a toast says so. FIXED 2: AquaManager import "not in the file → empty" used to replace
  the tank with an opening of 0, which wiped its earlier days → now an adjustment ('adj-aqm-<unit>-<day>', source
  aqm-import) on the day BEFORE the file's date (the file is the start of its day), history kept. Tanks emptied the
  old way before this lost their earlier days: re-import an older AquaManager file to restore them.
  verify_modules.py now also compares each wrapper block's CONTENT (found a stale absorb block and a feed_single block
  that kept a part of the removed daily sheet — the module was aligned to the app).
- AUDIT 2026-11-14: all 65 suites pass. Static check (acorn over the whole script): no duplicate functions; two names
  called but never defined → `audit_fixes.js` adds getUnitLive (unit-tx page broke on open) and wqLabel (log book with a
  water entry); push used daReportError (does not exist) → daLogError. New `dev/tests/audit_crawl.py`: every view ×
  admin(ar,en) / engineer / worker(ar,en,ur) / technician(ur) with all add-ons on — 266 openings, 0 errors, 0 broken,
  0 sideways overflow (fixed: stock count table on phones). Worker pages in en/ur: no leftovers (added DA_EN/DA_UR for
  the new permission names, CaCO₃ / NaHCO₃, password change, "Site"; units on the count page via daScUnit). Audit log
  names the new record kinds (DA_TYPE). Phone speed, a year of data (70 776 records, 4× CPU): first page 2.1 s; new
  pages 50–410 ms; twin 2.2 s, site overview 1.1 s, save feed sheet (108 tanks) 1.3 s; "cloud sync done" 25 s in the
  benchmark is only the test uploading its locally generated year (same on a 2-week-old version). No secrets in the
  repo or its history; the app holds only the publishable Supabase key.
- WEEKLY STOCK COUNT (owner 2026-11-13; module `stock_count.js`, test `e2e_stock`): add-on "stock" (🧩 row added to
  daFeatCard). Synced DA_STOCK_KEY 'daracqua_settings_v2_stock' {day (default 4 = Thursday), time '14:00', items
  [{id,name,unit,cat feed|chem|other,min}]} — defaults: the AquaManager feed names (or Maram 1/2/3 mm) + CaCO₃ +
  NaHCO₃. View 'stock': tab count (perm "stock_count" or manage_inventory; per site and day → transactions
  {type:'stock_count', id sc-<site>-<date>, items:{id:qty}}; save → push "perm" manage_inventory), tabs balance + items
  (manage_inventory / admin). daScBalance: last count, weekly use = drop between the last two counts / days × 7, days
  left, low if ≤ min or ≤ 7 days → "🛒 order" fills a purchase (qty ≈ max(2×min, 2 weeks of use) − stock; urgent if
  ≤ 3 days). Due on count day until a count of the week exists (week ends on count day): bell (+1 via daWoPending),
  card #sc-due on wo-mine, 📦 in the worker bar; farm-push cron reminds holders of "stock_count" at the time (reads
  the stock + features keys from farm_settings). Dashboard "today" lists counts with items running low.
- MAINTENANCE + PURCHASES + "TODAY" (owner 2026-11-13; module `maintenance.js`, SQL `dev/sql/maintenance_in_app.sql`, test
  `e2e_maint`). The standalone tool (daraqua_standalone.html: same Supabase, table maintenance_requests, bucket
  maintenance-images, hard-coded admin password) is merged: view 'maint' (anyone signed in reports: area FH1/FH2/NURSERY/
  OUTSIDE ↔ site F1/F2/F3/'', common faults DA_MT_FAULTS, priority, type, target date, ≤4 photos uploaded to the
  bucket with the user token) — online only (sbFetch), cache da_mt_cache. Rows of the old tool (farm_id null) are given
  this farm by the first fixer who opens it (PATCH farm_id=is.null). Fix: daCanFix = admin/manager/engineer or perm
  "fix_maint" (technician = worker account with only that perm); open → in_progress → closed (+ root cause, action,
  parts, technician; verified_by supervisors only). Urgent → push audience "supervisors". "🛒 request parts" →
  purchases. Purchases = transactions {type:'purchase', ref PR-YY-xxxxx, item, qty, unitName, reason, urg, farm, maint,
  status requested→approved|rejected→ordered→received, decidedByName…, requesterUid}; approve = daCanApprovePR (admin,
  manager or perm "approve_purchase") — NOTE an older daCanApprove exists (data review), do not reuse the name.
  Worker push audiences: workers (default, supervisors only) · supervisors (anyone) · user {uid} (supervisors).
  Dashboard card #da-today: counts (feed sheets k/n, open faults + urgent, purchases waiting) + every event of the day
  grouped per type / site / person, newest first. Worker bar: 🔧 for all, 🛒 for fixers. Old tool: keep 2 weeks, then a
  "moved to Farm Manager" message and drop policy maint_legacy_anon. DONE (owner, 2026-11-26): SQL run, policy maint_legacy_anon dropped.
  2026-11-13 (owner): ADD-ONS — maintenance and purchases are OFF until the admin turns them on (Settings → card
  #feat-card "🧩 الإضافات"; synced DA_FEATURES_KEY 'daracqua_settings_v2_features' {maint, purchases}); then only by
  PERMISSION (admin always): report_fault · fix_maint · request_purchase · approve_purchase (daCanReport / daCanFix /
  daCanRequestPR / daCanApprovePR via daHas) — no role gets them automatically, the admin ticks them per account.
  Notifications: urgent fault → audience "perm" fix_maint; purchase → "perm" approve_purchase (the Worker reads
  profiles.perms; admins always). The old tool was never used (empty table; SQL now creates table + bucket if missing).
- DAILY RATION + "ALL THE FEED GIVEN?" (owner 2026-11-12; module `feed_daily.js`, test `e2e_feedday`): card #fd-card above
  the feed sheet: "✅ Full" → daFdFill writes each tank's daily ration (daFsRation: newest of the pinned DA_FRATION_KEY
  'daracqua_plan_v1_fration' {unit:{kg, from}} and a "feed" work order's kgs, by date) — kg, or grams ×1000 in a grams
  table (r.gunit), split evenly over r.meals in per-meal mode; X rows / empty tanks untouched; missing rations named.
  "⚠️ Less" → reason required (daFsSave wrapper refuses without it). On save a transactions record {type:'feed_day',
  id fd-<farm>-<date>, full, reason, status:'ok'} (upserted). Supervisors: "📌 ثبّت الكميات دي كعلف يومي" (#fd-pin,
  daFsCanPin) pins the sheet's amounts from its day. Entry status card #es-fd lists sites whose feed was less + reason.
- NOTIFICATIONS FIRST PHONE (2026-11-12): subscribed while push_subs did not exist yet → the phone kept its subscription,
  the card said "on", no row → /test total 0. daPushResync() (on open once synced, and before every test) upserts the
  existing subscription; daPushSaveSub() is the one save. Worker + 3 secrets confirmed by its GET health check.
- WORK ORDERS v2 + DAILY ROUTINE (owner 2026-11-12; module `work_orders.js` rewritten, test `e2e_workorders`).
  v1 lost the ticks: the page is redrawn by the background sync (daBgRefresh) — so EVERY choice lives in window._wo
  (daWoState) and is painted from it (daWoToggle / daWoPaint, chips not checkboxes). Page tabs: ➕ new · 📋 orders
  (open / coming / today / all) · 📅 routine. Kinds: nofeed (tanks, a day) · feed = a NEW FEED SHEET (o.kgs {unit:kg},
  table with the last amount + "same for all") · transfer MANY → ONE or ONE → MANY (o.tanks → o.to, empty tanks allowed
  as destination) · grade · harvest · clean (o.what filters/tanks/both/place + o.secs from daWqSections) · visit (shown
  to workers from issue until its day, "✔ OK" only) · text. Tank picker grouped by section with "سكشن N ☑" (toggle all).
  Records: transactions {type:'work_order', unit:'', farm, kind, tanks, to, kgs, what, secs, text, status, issued…}.
  daWoSweep closes: nofeed (all tanks saved fasted that day), transfer / grade (transfer_out from EVERY from-tank on/after
  the day), harvest (harvesting|harvest from every tank) — after daFsSave, daRealtimePull, addTX of those types, every
  10 s. ROUTINE: synced DA_ROUTINE_KEY 'daracqua_plan_v1_routine' {farm:[{id,time,text,days:[0..6]|null}]}; editor in
  the routine tab; workers tick each item → transactions {type:'routine', id rt-<farm>-<task>-<date>}. Worker page
  wo-mine: today (orders + routine per site), coming, done; bell = due orders + visits + routine items whose time came.
  Entry status card #es-wo: routine k/n per site + open / not-done orders. Texts DA_WO_T ar/en/ur.
- AQUAMANAGER OPENING DATE (owner 2026-11-11; module `aqm_opendate.js`, test `e2e_aqmopen`): today's Site Overview
  import made today the opening date, so yesterday's feed (not in AquaManager yet) was refused as "before the opening
  balance" (daSimulateUnit probs key "pre|"). The import preview now asks "الأرقام دي لحد أول يوم" (#imp-opendate, max
  the file's date; applied to p.units + p.emptied in daRunImport); Farm setup card #aqo-card moves the LAST import's
  group (units with open.source ^AquaManager at the latest open.date) to an earlier date (daAqmShiftOpen) — records on
  the days in between then count. In the FEED SHEET (not workers): a day before a tank's AquaManager balance shows a
  banner #fs-aqmback "↩️ ابدأ الرصيد من <day>" (daAqmShiftFarm: that farm's AquaManager tanks that already had fish
  then — startDate ≤ day, not the "empty" ones — start at that day). daFsRows wrapper: a tank with an opening balance
  is EMPTY on days before its startDate. NOTE: the container was reset this session — after cloning also fetch
  /tmp/mnist.pkl.gz (raw.githubusercontent.com/mnielsen/neural-networks-and-deep-learning/master/data/mnist.pkl.gz)
  for the OCR suites.
- READINGS PASTE (2026-11-10): AquaManager finally said it: "The columns in excel must be: Parameter/Site/Time/Value" —
  its PASTE template has NO Zone column (its EXPORT 588.xls does). With 5 columns it read the empty Zone as the Value →
  "Please check the value format" (header removal and 4 time formats were not the cause). DA_AQW_COLS = 4 columns; rows
  keep a Zone slot inside and daAqwOut(r) drops it for the copy (header + rows), the Excel download and the preview. Time stays M/D/YYYY — same as AquaManager's own 588.xls (cell format
  "M/d/yyyy"). Owner fixed the 1 mm feed in AquaManager (duplicate made inactive) → feed paste saves.
- FEED BATCH CODE (2026-11-10): AquaManager has TWO feeds named "Maram 40% cp 1mm" (one without stock) and matches the
  paste by name, so it picked the empty one ("no stock"). Root fix is in AquaManager (rename / deactivate the empty
  duplicate). The tool now has an optional Feed Batch code per farm per size (c.fbatch[farm][size], paste column 5) to
  point at the stocked lot (e2e_aqx X12c).
- FEED SIZE PER TANK (owner 2026-11-10; module `feed_size.js`, test `e2e_fsize`): the sheet no longer suggests the pellet
  size from fish weight (daFwDefaultFeed). daFsDefSize(unit, date) = the size last fed before the day (daTxByUnit()[unit]),
  unless a supervisor pinned a newer one (synced DA_FSIZE_KEY 'daracqua_plan_v1_fsize' {unit:{size, from}}; pin wins when
  from ≥ the last fed date). Nothing → empty (written once). Supervisors (not workers): "حجم السكشن: 1 · 2 · 3" per group
  (fills, not saved) and "📌 ثبّت الأحجام دي" (pins the sheet's sizes from its date). A worker's change, once saved, is
  the tank's normal from the next day. Pinned sizes carry title "📌 الحجم الثابت".
- ALL FARMS IN ONE AQUAMANAGER COPY (owner 2026-11-09: AquaManager keeps the whole site in one Feeding / Mortality screen;
  aqm_export.js): daAqxFarms = farms whose tank names were learned (others e.g. the nursery F3: "not in AquaManager — not
  copied"); daAqxAll / daAqxMortAll concatenate every such farm; panel shows each farm (tanks · kg · dead, amber when its
  feed is not saved) and asks before copying when a farm is missing; store / feed names per farm in one table; files
  AquaManager_Feeding_<date>.xlsx; copy log key "ALL|date|kind". Testing copy: farms with no learned names are noted
  (not copied, no "name missing" warning). e2e_aqx X11–X13, e2e_aqw W3h.
  LESSON: removing a module's LAST function by hand also cut the next module's header vars (DA_AQW_*) → new
  `dev/tools/verify_modules.py index.html` checks every module function / var / wrapper block is in the app — RUN IT
  BEFORE EVERY PUSH.
- LANGUAGE SPEED (owner 2026-11-09 "very slow on the phone, especially choosing the language"; benchmark
  `dev/tests/perf_lang.py`, 4× CPU): switching to English took 110 s. Causes: daEnNode walked the page's own <script>
  text (1.3 MB) and one rule "(\S+) يومها فيه …" backtracked catastrophically on it. Now daEnNode / the Urdu walker skip
  SCRIPT / STYLE / TEXTAREA / NOSCRIPT; rules run only when their fixed words are in the text (daRuleKey); open-ended
  \S+ pieces bounded ([^\s]{1,40}); phrase patterns built once (_daEnPhraseRe / _daUrKeyRe); results memoised
  (_daEnMemo / _daUrMemo, reset at 5000). Switch now ≈ 0.15 s at phone speed.
- INSTALL AS AN APP (module `install_app.js`, test `e2e_install`): sw.js is now REGISTERED — with NO fetch handler (a
  pass-through handler made Playwright mocks miss requests and adds latency for nothing); it only clears old caches.
  beforeinstallprompt → "📲 install" button (login card #inst-login, worker bar #inst-bar) opens the phone's prompt; else
  (iPhone / no prompt) a bottom sheet with 3 steps; texts per language in DA_INST_T (not translated afterwards: <b>
  splits sentences); hidden in standalone mode.
- AQUAMANAGER IMPORT = TODAY'S PICTURE (module `aqm_replace.js`, test `e2e_aqmreplace` on 2510.xls + a "today" copy
  without 3 tanks and one at 0 fish): tanks of the file's farms that are not in it (or with 0 fish) and have fish in the
  tool get an opening balance of 0 at the file's date (open:{fish:0 …}); preview lists them with a tick box (on by
  default); farms not in the file untouched; nothing deleted. daParseAquaManager now also returns emptyNames.
- FCR ONLY FROM REAL GAIN (owner 2026-11-09: Site Overview showed FCR 317,901,150,167,329 for nursery tanks stocked that
  day with one dead; module `fcr_safe.js`, test `e2e_fcrsafe`): daFcrSafe(feed, gain, base) = null unless gain ≥ max(0.1 kg,
  1 % of starting biomass), and null above 50 — used in daAllocAt (fcr/lfcr), daUnitCycles (efcr), daCycleTo + batch lot
  (overview_am), daUnitPeriods + daFcrSum (fcr_weekly), sampling sheet. Site Overview totals row = Σfeed ÷ Σgain ("FCR=")
  per UTD and LTD (rows now carry lfeed), not the mean of tank ratios. e2e_aqm (real AquaManager file) unchanged.
  Also found two daCopyText (fcr_weekly + username_login; the first called the removed daCopyFallback) → one helper in
  username_login.js with a hidden-textarea fallback; no function is defined in two modules any more.
- URDU FOR WORKERS (owner 2026-11-09; module `i18n_ur.js`, test `e2e_urdu`): workers and the login page get a 3-way language
  menu (عربي · English · اردو) from #lang-btn; office users keep the Arabic / English toggle (a stored "ur" reads as "en"
  for them). Urdu = the English rendering (isAr false) + English → Urdu (DA_UR exact phrases, DA_UR_KEYS ≥ 4 chars at word
  boundaries, DA_UR_RULES for messages with numbers), dir rtl, Urdu day / month names in daFmtDate and the calendar,
  worker guide in Urdu. daUrText skips any text that already has Urdu-only letters (DA_UR_DONE) — without it,
  translations that keep a Latin symbol ("DO (mg/L)" → "آکسیجن DO (mg/L)") looped forever. toggleLang(true) = the app
  switching itself (start-up), toggleLang() = the button (menu); the choice is stored AFTER the switch (the English
  layer's wrapper writes ar / en). New worker-visible text: add English (DA_EN) AND Urdu (DA_UR).
- SECTIONS LAYOUT (owner 2026-11-09: the nursery's 7 tanks are 7 sections but were added as one; Settings showed "no tanks";
  module `tank_layout.js` + tank_add.js, test `e2e_tanklayout`). Add card asks "ترتيب التانكات": all in one section /
  each tank its own section (names F3.S01T01 … F3.S07T01, section per name). "🔀 ترتيب" per farm in the status card:
  one section · each tank its own · N per section → plan old → new shown, ONE confirm, daRenameUnit through temporary
  names (no clashes; records move with the tank), old + temporary names queued for cloud deletion, units re-uploaded.
  Settings → Tanks: card #st-tanks lists every farm's real tanks by section (+ add / manage buttons); the old Settings
  list is hidden when empty, else titled as old with its add button hidden. 2026-11-09: owner saw a leftover
  "F3.TMP<ms>_3" tank after rearranging (not reproduced locally; likely the shared upload queue across browser tabs or a
  sync landing mid-rename). Closed every way back: localStorage lock daracqua_units_busy (90 s, all tabs) during
  daLayApply — pulls and flushes skip; temporary names (DA_TMP_RE) are never uploaded from the queue; daRenameUnit wrapper
  drops the old name from the upload queue and queues it for deletion; daTmpCleanup after every pull deletes temporary
  tanks with no records everywhere (fixes the owner's leftover by itself).
- DAILY ENTRY STATUS (owner 2026-11-09; module `entry_status.js`, test `e2e_entrystatus`): view 'entry-status' (Home menu,
  perm approve_data — the supervisors; workers with view_dashboard must NOT see it, e2e_nav N3). Per farm for a day
  (daEsFarm): feed = stocked tanks (daFsRows fish > 0) with a feeding record that day (fasted X counts) + missing labels +
  "open the feed sheet" (window._fs {farm, date}); mortality total; daily testing = daWqSections with temp/pH/DO that
  day + missing; weekly = sections with a weekly reading in the last 7 days; who (byName); pending reviews. Colours
  green / amber / red (past day, or today after DA_ES_CUTOFF = 16 h) / grey. Dashboard strip #es-strip lists what is
  missing today. es-date uses the app's date control.
- TANKS REACH THE CLOUD · DELETED EVERYWHERE (owner 2026-11-09: nursery tanks re-added, still "no tanks" on the phone;
  module `units_sync.js`, test `e2e_unitsync`). ROOT CAUSES: saveUnitsToCloud returned SILENTLY when !sbReady and a
  failed upload was never retried; the next daPullUnitsIfChanged then replaced RAW with the cloud list (tanks vanished),
  or — when the device list matched at start — kept them local forever (computer yes, phones never). farmRegDelete kept
  the farm's tanks; deleting in one list left the other. NOW: saveUnitsToCloud queues every unit (with its data) in
  localStorage daracqua_units_pending BEFORE uploading, throws when not ready, clears on success; daUnitsFlush retries
  adds + queued deletes (daracqua_units_pending_del) before every pull; after a pull queued adds are put back and queued
  deletes dropped. daDeleteUnit / unitDeleteFromSetup / farmRegDelete delete from RAW + settings list + cloud (farm
  delete offers its tanks). Farm setup "📋 حالة التانكات": per farm tanks / ☁️ in the cloud (live query) / ⏳ waiting /
  ⚠️ old Settings tanks, with "⬆️ ارفع دلوقتي" (also uploads ANY tank of this device missing from the cloud) and "🔄 انقل التانكات القديمة" (moves them to RAW + cloud, same names).
  Names: daTankNo label = "s.t" for standard names (as on paper), the tank's OWN name otherwise (owner saw "1.1" for N1).
- ADDING TANKS (owner 2026-11-09 "fix it at the root"; module `tank_add.js`, test `e2e_tankadd`): there were two places
  with free-text names — Farm setup "add a unit by hand" (section optional, no empty tanks) and Settings "➕ new tank"
  (NO section → the nursery). Now ONE card "➕ Add tanks" replaces the manual card in Farm setup (DOM swap after render
  of the card holding #mu-unit): farm (or new farm code + name → registry), section REQUIRED (existing sections shown,
  next suggested), count + first tank number (next free suggested), volume, with fish (count/weight/date/batch) or
  EMPTY; names made as <farm>.S##T##, preview, existing skipped; units go to RAW + cloud like before. Settings'
  settingsAddUnitRow now opens it. Tanks without a section get a warning card with one-click "put them in section N"
  (section field set, names kept — records stay linked); daSecFix stays as a safety net.
- HATCHERY ON THE PHONE (2026-11-09): owner saw no sections on the phone, yes on the computer. Reproduced both add paths
  (setup form → farm_units cloud table; settings units → synced key): the CURRENT version delivers them to an open phone
  after 🔄 and both sheets list them → the phone was most likely an older version. 🔄 (daTabRefresh) now also runs
  daCheckUpdate so pressing it brings a newer version at once. REAL CAUSE (worker Sajed, site F3 "Nursery"): its tanks
  were added from the settings units list WITHOUT sections (names like "N1") → no section number → feed sheet "no
  tanks". daSecFix(sec, farm): a section without "S<n>" = the farm's single section "<farm>.S01" — applied in
  _txLiveRows (wrapper, custom_units.js), daRawUnit (perf_tune.js) and daUnitSecMap; daTankNo then numbers by the name's
  last number, or the order in the section. Test `e2e_nursery` (worker on a phone: feed, daily/weekly log, sampling).
- FH2 REAL PHOTOS (2026-11-09; the photos, their truth file and test `e2e_paper_f2_real` were REMOVED from the public
  repo on 2026-12-03 — real farm data; they remain in git history before that date). The farm feeds meal 1 and the last meal; X = not fed (empty tank or fish not fed) → meal {x:true},
  row fast when only X; a note written across a row (16.3 "176kg 600g 343PES") must not become feed. FINDINGS: the
  PRINTED form is a newer revision than FH2_Feed_Log docx (headers "7|11|3", "6:30|9:15|12:15|3:30", front "7:00|11:00|3:00")
  → column widths differ; photos taken at an angle (keystone). Grid now: table top edges = ends of the black header
  band measured over its thickness with ABSOLUTE darkness (g < 0.5) and gaps ≤ 2 % W; columns = every long straight
  line across the table on the RAW dark mask D2 (VM misses tilted lines), slope s0 ± 0.06; used when exactly as many as
  the form has (colsFull), else per-column search from the template. Page chosen by colFit + 1.5 × rowFit (both 0–1).
  TRUST RULE: reading trusted only if rowFit ≥ 0.6 AND colsFull; else every cell yellow + alert. FH1 real photo:
  rowFit .85, 15/15 cols → trusted (27–30/48 exact, 0 wrong unflagged). FH2 real: page detection right, 0 wrong
  unflagged, but rows drift (front rowFit .45, back .80 with 10/14 cols) → all yellow. NEXT: rows by the same "every
  long line" search (perspective), ask the owner for the CURRENT FH2 Word form (the printed revision).
- FH2 PAPER READING (owner 2026-11-08; paper_ocr.js, test `e2e_paper_f2` on SYNTHETIC photos in dev/tests/data — the
  farm's FH2 Word form filled with values via LibreOffice, rotated/blurred; truth in fh2_synthetic_truth.json).
  DA_PAPER_TPL is now {farm:{pages:[{cols, rows, headH, rowH, unit, maxV, halves:[{c0, meals, labels[], maxV?}]}]}},
  generated from the Word forms (labels = the tank numbers printed per half). FH2 page 1 = sections 1–3, 5 meals, GRAMS
  (no "12"→1.2 rule); page 2 = sections 4–5 (3 meals, max 8 kg) | 6–16 (4 meals, max 40 kg: concrete tanks eat 12 kg).
  The page is chosen by grid fit score. Grid changes that helped FH1 too (real photo 29 → 30/48): header band = first
  dark block merged with the pieces white header text splits it into; vertical lines at the angle perpendicular to the
  rows (no free angle search on faint lines). Tried and REVERTED (hurt FH1): row spacing from peak gaps, from the
  table's bottom border. SAFETY: rowFit < 0.45 (most row lines not seen) → every cell incl. empty ones yellow + alert
  "grid lines not clear". Paper fallback only when NO corner marks (an outdated print stays refused — e2e_ocr R10).
  Synthetic: page detection, tanks, units right; 0 wrong without yellow; page 2 values 124/192 right even with faint
  lines. NEEDS real FH2 photos (both pages) to calibrate.
- OLD ENTRY SCREENS REMOVED (owner agreed 2026-11-08; patch `dev/tools/patch_retire_legacy.py`): quick-feed, tx-feeding,
  feed-week, photo-entry, the old daily sheet and the old mortality form — VIEWS entries now null (the retired-notice
  wrappers show "feed is entered in one place" / the causes page), daSingleFeed() always true (window.DA_SINGLE_FEED gone).
  48 functions used ONLY by them removed (call-graph fixpoint over the whole file, script /tmp/dead_graph.js approach:
  a function goes only if every reference to it is inside removed functions) — 77 KB; index.html 1.40 → 1.32 MB.
  Tests moved to current pages: e2e_tabs (feed-sheet / wq-sheet / tx-sampling), e2e_mortharv M1–M4 (causes page),
  e2e_ai S5; e2e_week deleted (its screen is gone). 47 suites.
- SPEED + CLEAN-UP (owner 2026-11-08 "clean it and make it faster"; module `perf_tune.js`, patch `dev/tools/patch_perf.py`,
  benchmarks `dev/tests/perf_year.py` (pages, 70k local records) and `dev/tests/perf_boot.py` (a year ON THE SERVER:
  first login + daily open); PHONE=1 → CDP 4× CPU throttle). No duplicate functions existed (merge tool replaces);
  26 never-called functions removed (core + fcr_weekly/plan/paper_ocr modules). Phone-speed before → after: daily open
  4.1 → 2.1 s, first login 6.3 → 5.0 s, feed sheet 1.24 → 0.55 s, save feed sheet 2.0 → 1.0 s, sampling 1.1 → 0.3 s,
  daily overview 1.06 → 0.27 s, twin 2.1 → 1.3 s. How: generateAlerts memo (key _dataVer|day|hour|farm|lang|role);
  no alert monitor for users who cannot see alerts (workers); daRawUnit indexed (RAW + setup tanks); daBgRefresh skipped
  when the page was drawn at the same _dataVer; txStoreInit no longer rewrites the whole IndexedDB copy at every opening;
  feed-sheet helpers (daFwDefaultFeed, daFsRows, daSheetDefaultProduct) use daTxByUnit / memo instead of scanning all
  records; sampling sheet uses daTxByUnit; daFixEmptySheet returns unless a sheet is open; the worker observer no longer
  reads #content.textContent on every change. daTimelineCheck KEPT for feeding (its 'pre' / 'empty' checks apply to
  feed). Retired legacy screens (quick-feed, tx-feeding, feed-week, per-tank WQ) are still in the code, hidden; tests
  updated: e2e_fprint FP10, e2e_week W12 (workers no longer reach office / retired pages). e2e_week W1 still the known
  date-dependent failure.
- TANKS ADDED IN THE TOOL (the hatchery, owner 2026-11-08; module `custom_units.js`, test `e2e_tanknames`): two bugs
  made them invisible / locked in the feed sheet: (1) daTankNo only read "S01T01" → now also S01.T01, S1-T1, S01 T01,
  S01.Tank1, and names without T (section from the tank's setup + last number); (2) daRawUnit read the imported list
  only, so daStateAt saw a setup tank (with its fish count) as empty → now falls back to getFarmUnits (fishNo, avgWt,
  startWt, stock date, vol; flag custom:true). Wide regression clean. STILL missing for the owner → (3) daTankNo now
  works for ANY name: section from the tank's own data (daUnitSecMap = RAW + setup tanks, cached by _dataVer), number =
  last number in the name, or its place in the section; (4) the weekly log, sampling sheet and AquaManager readings
  picked a farm's tanks by NAME PREFIX ("HA.") — now by the tank's own farm (r.farm / daInFarm), like the daily log.
- SITES PER USER (owner 2026-11-08; module `sites_scope.js`, test `e2e_sites`): owner could not find the boxes at the end
  of the permissions grid → umPermsHTML now renders them in their own box "📍 المكان — يشتغل فين؟" (add + edit forms),
  and the users list shows each user's site (daSiteBadges, "كل الأماكن" when none). sites are extra items of
  getPermsList ("farm:<id>", label 📍 الموقع) → tick boxes in add/edit user, saved in profile perms (no schema change).
  daUserFarms() (null for admin / none ticked): daFarms + getFarmList filtered ("all" only when >1 site), farmFilter
  forced to the first site at login (updateUserUI), setFarm refuses others. A forced site never carries over to the next
  user on the same device; unrestricted workers (no farm picker on top) start on "all" so the sheets show their farm
  field (the feed sheet hides it when farmFilter is a farm). NEW FARMS ON PHONES: 🔄 (daTabRefresh) now also runs
  daPullSettings (custom units + farms registry are synced settings, pulled only every 4th realtime tick before), and
  after a pull that changed data an open feed / testing / sampling sheet redraws when nothing is typed or focused.
- SITE LIMIT APPLIED TO THE DATA (owner 2026-12-27; module `site_data_limit.js`, test `e2e_sitedata`): the owner asked
  for workers to reach only their own tanks (FH1 → FH1's tanks), chosen per user — he chose the SITE level (not
  sections / single tanks), which "📍 المكان" already offered; but an audit (user with farm:F1 opening every page it
  can) found F2 tanks / records on ~12 pages that read records or RAW directly (unit-tx, tx-reports, survival,
  farm-report, review-queue, audit-log, ras-load, audit-report, traceability, dashboard's last activity, Settings →
  farms card). Now, for a limited user (daScopeFarms() = daUserFarms(), memo per user/role/_dataVer; null for the admin
  or no site ticked): getTX() returns only records whose farm — else the unit's prefix ("F2.S01T01" → F2) — is allowed
  (no farm & no unit → kept); _txLiveRows and allUnitNames only allowed farms; renderSettings / renderTraceability run
  with RAW and getFarmsRegistry swapped to the allowed farms and restored in finally (daScopeRender; VIEWS entries
  re-pointed). SAFETY: saveTX(arr) with only allowed records puts back the other sites' records from the full list
  (_getTXPreSc) → add / edit / delete on a filtered list never drops another site; a list holding other sites' records
  is saved as given. daMergeRows / daApplyFull / daRunImport / daRenameUnit run with the full list (daScopeOffRun,
  window._daScopeOff; for async ones the part before the first await). This hides data in the app only — the cloud
  still sends every site's rows to a limited phone (true isolation would need per-site row security in Supabase).
  TANKS INSIDE A SITE (owner 2026-12-28, "why aren't FH1's / FH2's tanks there?"): user management gets a "🎯 التانكات"
  box under "📍 المكان" (daTkBoxHTML, wrapped umPermsHTML): per site a folded <details> with each section ("كل سكشن N" =
  perm 'sec:F1.S01', also covers tanks added later) and its tanks ('tank:F1.S01T02'); ticking ticks the site too
  (daTkTick), a ticked section locks its tanks; readPerms is wrapped (daTkRead: the section, not its tanks, + farm:<site>).
  The users list badge adds "· 🎯 N سكشن + N تانك". Scope: daScopeTanks() {F1:{sec,tank}}; daTankOk(unit, farm) — a
  site with no section / tank ticked = all its tanks; a section record ("F1.S01" readings) shows when the section or one
  of its tanks is allowed. Applied in getTX, _txLiveRows, allUnitNames and the RAW swap. Tank → section comes from the
  tank lists only (daScopeSecMap: RAW + getFarmUnits + daSecFix) — NEVER from records (it ran inside getTX's filter →
  recursion → the try/catch returned the full list). CACHES: memos keyed on _dataVer (daTxByUnit …) built while the
  scope was off (before sign-in, during the cloud merge) kept the full data → daScopeSync() bumps _dataVer when the
  user / role / session changes (setSession, clearSession, updateUserUI, show, getTX) and daScopeOffRun bumps it after
  the full-list run. Wrapper vars end in "PreSdl" (an earlier "_showPreSc" clashed with another module's → infinite
  show() loop). Test e2e_sitedata T1–T12.
- FISH WELFARE CHECK IN THE SAMPLES SHEET (owner 2026-12-30; module `welfare.js`, hooks in `samp_sheet.js`, tests
  `node dev/tests/welfare_unit_test.mjs` (logic, no browser) + `e2e_welfare`). Owner: workers are few → no separate round;
  it rides on the weekly weighing, and ONLY users ticked "🩺 فحص صحة السمك مع العينات" (perm `welfare_check`, after
  input_sampling in getPermsList; admin always) see it. Sheet: extra column 🩺 per tank → panel row under it (.wf-row):
  "✅ الخمسة سليمين" one tap, 5 fish chips, SVG fish with tappable spots (eye, skin, fins, gills, operculum, jaw, spine) +
  parasites chip; tap 1 = mild (2), tap 2 = severe (organ max), tap 3 clears; appetite 1 tap (أكل كويس 1 / أقل 3 /
  ماأكلش 4); optional mean length (→ K) and one photo (JPEG ≤480 px, dataURL in the record, ~30–60 KB). State in
  window._wf (per unit|date; follows the saved record unless typed-not-saved). Saved by daSpSave → daWfSaveAll: ONE
  record type 'welfare', id wf-<unit>-<date>, status 'observation' (stays out of the review queue). Scoring
  (daWfAssess, memo by _dataVer): bands from Pedrazzani et al. 2020 (Front. Vet. Sci. 7:606388): DO % saturation
  (daClbDoSat, freshwater) with RAS adaptation >95 % → 2, temp, pH, free NH₃ (daNH3Pair/daNH3Calc), NO₂ — worst of the 7
  days up to the check; density vs farm densAlarm; cycle mortality %; K; FCR of the last clean sampling period
  (daUnitPeriods, periods with no/partial feed dropped) vs the stage's expected FCR; no appetite tap → feed of last 7 d vs
  the 7 before. Paper gives no index → ours: indicator (max−score)/(max−1), fish part = mean of each fish's WORST spot,
  category mean, overall mean of categories. Alerts: ≥3 of the fish with the same spot, any severe spot, parasites, did
  not eat / ate less, worst water band, density, mortality, FCR, weakest category < 60 % — each with likely causes
  (DA_WF_CAUSE). Page `welfare` (reports menu; welfare_check or view_reports): latest check per tank, 4 categories,
  weakest point, trend sparkline, tank detail, A4 print (daWfPrint). generateAlerts gets each tank's latest check ≤14 days.
  Worker strings added to DA_EN / DA_UR at load (daWfI18n resets the translation caches).
  Fish drawing (owner's laptop run 2026-12-30: the gills could not be tapped — the test clicked the zone's box centre,
  which fell on the skin): skin is the bottom layer, smaller parts on top, thin ones (gills, gill cover, jaw, eye) get an
  invisible 10 px tap edge (.wf-hit), labels are tappable. e2e_welfare H4b taps a point inside every part. Own port 8960.
- SAMPLING SHEET + IN-APP CALENDAR (owner 2026-11-08; module `samp_sheet.js`, test `e2e_sampsheet`): VIEWS['tx-sampling']
  = one sheet per farm (tanks with fish on the day, grouped by section): last sample shown, avg g + fish weighed, change
  g / g-per-day while typing, yellow when < 97 % or > 2× last; same day edited in place (id sp-<unit>-<date>); ids
  sp-date / sp-wt-<unit> / sp-n-<unit> kept for the printed-sheet photo. Date control now opens OUR calendar (`daCalOpen`,
  month grid in the app's language, future days disabled) — the native picker follows the PHONE's language, so the
  native input is pointer-events:none. Workers: no password change on the account page (admin's job; admin reset of a
  worker's password still needs a server-side call — TODO via the Cloudflare Worker).
- WORKER PHONE SCREEN (owner 2026-11-08; module `worker_ui.js`, test `e2e_workerui`): workers get #da-wbar (big buttons
  for their pages: Feed / Water / Samples / Harvest / Transfer / Review / Guide + pinned 🔄) instead of #topnav +
  #da-tabbar (office users keep tabs; e2e_tabs T17 phone check runs as admin); header without farm picker / back; chip
  "👤 name"; connection status = dot (+ waiting count) on ≤560 px (`daCompactStatus`). Date control `daDateCtl` on
  fs-date / wqs-date / wqw-date / sp-date / rf-date: ◀ day ▶ · Today, label in the APP's language (the native date field
  follows the phone's language), tap opens the calendar. `daFixEmptySheet`: a sheet opened before the tanks arrived
  (first login on a new phone) picks a farm and redraws when daSetRAW runs. Daily-total mode hides the repeated total
  column (.fs-tot). i18n: whole phrases only — a text with Arabic left after translation stays as it was (no mixing).
- WORKER SCOPE + ENGLISH (owner 2026-11-08; modules `worker_scope.js`, `i18n_en.js`, test `e2e_workerview`):
  role worker → canAccessView only: one entry page per input permission (DA_WORKER_PAGES: feeding / mortality →
  feed-sheet, input_wq → wq-sheet, sampling, harvest → harvest+transfer, approve_data → review-queue, input_health → its
  pages), view_/manage_/export_ permissions → their pages, help/account always. homeView → feed-sheet first. Office
  buttons hidden by body.da-worker CSS (AquaManager, print, photo, entry mode, feed types). Guide: worker sees the worker
  part only (daTabs filtered), engineer worker+engineer. Worker toasts about smart alerts suppressed.
  English: phrase list + regex rules applied by a MutationObserver (text, placeholder, title) + alert/confirm when
  !isAr; worker guide written in English; language remembered (localStorage da_lang). Covers worker screens only —
  office pages may still show Arabic. Adding a worker-visible Arabic string? add it to DA_EN / DA_EN_RULES.
- METER CALIBRATION + TEST KITS (owner 2026-12-06; module calibration.js, prefix daClb (daCal* is the date picker), view
  'calib' in ✏️ entry, test e2e_calib). Meters (pH & EC, DO) and kits (ammonia, pH, KH, nitrite) in the synced setting
  daracqua_settings_v2_calib {devices, warn:2, kitWarn:30} — serials live there, never in code. The owner calibrates
  (admin, or perm "calibrate"). A calibration = transactions record "calibration" {device, kind, form, result, ph, ec,
  why, next}. Verdicts = the paper form's criteria: pH ±0.05 of buffer 4.00/7.00 + stable; EC ±2% of the standard +
  stable (high N/A → single-point); DO ±0.3 mg/L, 3 stable readings, probe temperature settled (tempStable); water
  outside 26–30 °C is only a NOTE, not a fail (owner 2026-12-06: the meter compensates); DO reference offered from the
  saturation table (APHA, temp + salinity). Next due = date + every (15). Alerts via generateAlerts (only for who may
  calibrate): due ≤ warn days → warn; today / overdue / last failed → critical; never → warn; kit expiry ≤ kitWarn →
  warn, expired → critical; plus a 🎯 chip on the one-page dashboard. Print = the company form (Calibration_Record.docx:
  DO page, pH & EC page), filled from a record or blank with the meter's details. No push to phones yet (in-app only).
  DO SATURATION TABLE (owner 2026-12-06): daClbSatTable — mg/L at 100 % air saturation, 760 mmHg, 0.5 °C steps,
  salinity 0 / 0.5 / 1 / 2 ppt (+ the typed salinity). On the DO form (folded; the typed temperature's row lit, live),
  printed as page 2 of every DO form (20–35 °C), and alone from "📊 جدول المرجع" on a DO meter (daClbPrintSat).
- WEEKLY PRINT: FREE NH₃ (owner 2026-12-05; paper_print.js daPpFreeNH3 / daPpOk, test e2e_paperprint2 W4–W4d). The
  weekly sheet stores TAN; the printed NH₃ column is now FREE ammonia = TAN × fraction from the section's pH/°C of that
  day or the 3 before (daNH3Pair, same as the alerts), judged against the form's < 0.5. No pH/°C → cell empty, ✔/✘
  shows "?", the note carries "TAN x — no pH/°C". Header "NH₃ free (mg/L)", criteria "Free NH₃: < 0.5".
- DELETE WORKER CONFIRMATION (owner 2026-12-05; base code beside adminDeleteUserForever, test e2e_deluser D9/D10). Owner
  typed the right email and got "الإيميل مش مطابق": a phone's Arabic keyboard types ١٢٣ digits, invisible direction
  marks, a full-width ＠ or a trailing space. daConfirmNorm/daConfirmMatch strip those; the worker's name also confirms.
  An empty value never matches.
- FEEDS GIVEN + TIMES (owner 2026-12-05; feed_sheet.js + paper_print.js daPpFeedDay, test `e2e_feedtimes`). In the
  feed sheet's daily-TOTAL mode each section group shows "🕐 علفات النهارده: − n +" and n time boxes (#fs-ftbox-<gi>,
  st.ft[gi], reset per farm|date; starts from the records' feedTimes, else the group's set times). ± changes the boxes
  in place (typed numbers stay). Saved on every feeding record of the group as feedTimes (new records and edits; a
  change of times alone is saved). Print: a group's times for a day = the first non-fasted record's feedTimes, else the
  group's set times; the total splits over that count (daPpMeals). Meals mode is unchanged (fixed headers).
- PRINT: WEEKLY + NURSERY TESTING LOGS (owner 2026-12-05; paper_print.js, test `e2e_paperprint2`). st.kind = feed | wq |
  wqw (Fish House Weekly Testing Log: NH₃ · NO₂ · NO₃, + Alkalinity only when the farm has alkalinity records — FH1's
  form has none, FH2's has it; Technician + Testing Time lines; criteria NH₃ < 0.5 · NO₂ < 0.3 · NO₃ < 50 · Alk 80–150
  as printed on the forms; records 'wn-<sec>-<date>' / any reading with those fields; technician = tech || byName) | nwq
  (Nursery Daily Testing Log: "Fish Nursery", every farm daCmpIsNursery() says is nursery / hatchery — falls back to the
  chosen farm — sections named as on the form, FH.S01 …; fixed criteria Temp 21–32 · pH 6–8 · DO > 4). One builder for
  all testing forms: daPpSpec(st) → {title, house, meta lines, fields [{k, h, crit, dp, bad}], secs, isBad}; daPpWqDay /
  daPpWqPage / daPpModel / Word / Excel read the spec (daPpWqW = column widths, >16 sections → .pp-dense rows). A day
  only counts readings that have the form's fields (a daily reading never fills the weekly sheet). Rev: daPpRev(kind,
  farm) — weekly per farm 'rev:wqw:<farm>' (default from the house name: "…2" → AQU-FR-25-01-01, "…1" → AQU-FR-25-01-02),
  nursery 'rev:nwq' (AQU-LG-25-01-01); set on the page. The Word forms themselves are not in the repo. A NURSERY FEED
  form was not given — nursery farms print on the existing Fish Feed Log meanwhile.
- EMPTY-TANK ENTRIES → REVIEW (owner 2026-12-05; module `empty_tank_review.js`, test `e2e_emptyreview`, fsheet S5).
  Fish-in / transfers reach the app days late, so a tank with fish shows empty (or the reverse). The feed sheet no longer
  disables rows of tanks the app shows empty (tr.fs-off stays as a marker: dashed amber inputs, "فاضي في الأداة — هيروح
  للمراجعة"). daFsSave: on such a row (r.fish ≤ 0) feeding / mortality adds carry t._allowEmpty into validateTX, where the
  timeline problem "التانك فاضي يوم…" becomes a WARN (all other timeline problems still block; other screens unchanged —
  E0), then emptyTank:true → flagged + pending; "not fed" (X) on such a row records nothing. Review queue (base
  renderReviewQueue): ordered by daRqOrder (farm → section → tank → day → type), tank first column; emptyTank rows show
  daEtCell (warning + "📥 سجّل دخول السمك" → #et-modal: transfer from a farm tank with fish that day, or stocking; date
  defaults to and is capped at the entry's day; addTX transfer_out/in or stocking). rqApprove returns true/false and
  refuses while daEtStillEmpty (biomass / FCR would be wrong); rqApproveAll skips those and says how many wait. The
  entries count in feed totals from saving (like any pending entry) — delete them if the tank really was empty.
  Tests that assumed locked empty rows were updated: fsheet S5, cycles C8 (fs-off marker per date), keys K3/K4.
- UPDATE NOTICE ONLY ON REAL CHANGES (owner 2026-12-05: the "new version" notice came with no upload). GitHub Pages
  changes the page's ETag / Last-Modified on its own (CDN servers, rebuilds). daCheckUpdate (and mobile_ui's
  daStaleCheck) now call daUpdReal() when the tag/date moves: one GET of the page, DOMParser, compare daPageSig (hash +
  length of the largest inline script + the first <head> style) with the running page's; same → no notice and _verTag
  takes the new tag; any error → notice as before. daShowUpdateBanner itself is unchanged (tests call it directly).
  e2e_sync Y11 = date-only change → nothing; Y10 = served page with a changed script (page.route) → update applies.
- PHONE + UPDATES (owner 2026-11-08; module `mobile_ui.js`, test `e2e_mobile` at 390×844): body.da-out (not logged in)
  hides farm picker / back / user chip / connection; ≤560 px header = one compact row. Updates: daShowUpdateBanner now
  reloads by itself when daUpdateSafe() (no dirty tab, empty offline queue, not typing), else banner "احفظ شغلك…" and a
  20 s retry; daStaleCheck at start (server Last-Modified newer than document.lastModified → update). Version
  (document.lastModified) on the login card and in the guide. Tests opening wa.me must route it locally (no internet →
  slow teardown).
- TESTING LOG DAILY + WEEKLY (owner 2026-11-08; module `wq_weekly.js`, test `e2e_wqweekly`): the wq-sheet has a mode
  toggle (window._wqs.mode): daily = the original sheet (temp/pH/DO); weekly = TAN · NO2 · NO3 · alkalinity per section,
  saved as wn-<sec>-<date> (same record the twin's weekly card writes and reads). The AquaManager copy of a day carries
  both (kinds no3 + alk added; alkalinity is NOT an AquaManager parameter at this farm (owner confirmed) → tool only, never warned about).
  Panel shows per farm "يومي x من y · أسبوعي z".
- WORKER USERNAMES (owner 2026-11-08; module `username_login.js`, edits `dev/tools/patch_username_login.py`, test
  `e2e_userlogin`): Supabase Auth needs an email → username "irfan" = irfan@workers.dar-aqua.app (never shown: list shows
  "👤 irfan", via text-node rewrite after adminLoadUsers). Login field "username or email"; latin [a-z0-9._-]{3,30};
  recovery blocked for them (admin changes the password). VIEWS['user-management'] re-pointed (the views table held the
  original function). REQUIRES Supabase Auth → Email → "Confirm email" OFF, otherwise signup returns no session and the
  account waits for a confirmation that can never arrive (alert explains it). Admin password reset for workers still TODO
  (needs a server-side admin call — e.g. the Cloudflare Worker with the service key, admin-checked). WhatsApp share:
  message in ENGLISH (owner). Right after creating an account a card offers "📲 ابعت على واتساب" (wa.me with link + username + password — the only
  moment the password is known) and "📋 انسخ"; 📲 next to every user in the list sends link + username only.
- TESTING LOG → AQUAMANAGER (module `aqm_wq_export.js`, test `e2e_aqw` on the owner's 588.xls): Site Measurements =
  Parameter / Site / Time / Zone / Value; the SECTION is inside the parameter name, spelled inconsistently ("Oxygen FH2. S01",
  "PH F1.S01", "TOTAL AMMONIA FH2 .S16") → `daAqwParse` + names learned per farm/section/kind (do, ph, tan, no2, no3);
  temperature is ONE per house ("Temperature FH1") → average of the sections that day, shown before copying. Date M/D/YYYY
  in the clipboard, real date in the Excel. Button "📤 للأكوامانجر" on the testing log. WHOLE SITE in one sheet (owner:
  AquaManager has every farm in one Site Measurements sheet) — `daAqwAll(date)` gathers every farm, rows in the learned
  order of AquaManager's own file (`order` = names in file order; AquaManager sorts by parameter name, houses inside);
  panel shows per farm "sections recorded of total" + its average temperature. 2026-11-09 (owner): the daily copy sends
  the WEEKLY readings (TOTAL AMMONIA, Nitrite, Nitrate) as 0 for every section measured that day when they were not
  measured (alkalinity never); AquaManager's extra temperature parameters not tied to a house ("Temperature Holding",
  "Temperature Nursery" = the hatchery) are learned as c.tempExtra and get FH1's average temperature. NOT YET CONFIRMED that the paste
  accepts these 5 columns (the feeding export had 5 but the paste wanted 8) — owner testing.
- FEEDING → AQUAMANAGER (module `aqm_export.js`, test `e2e_aqx` on the owner's 2.xls): AquaManager's Feeding "Paste From
  Clipboard" demands the columns Unit / Batch / Store / Feed / Feed Batch Code / Qty / Feeder / Feeding Method (its own error
  message, 2026-11-07). Feed sheet button "📤 للأكوامانجر": names learned once from the farm's AquaManager feeding Excel
  (unit names e.g. F2.S16.T01, store per farm, feed name per pellet size; list sheet = all feeds) → synced
  `daracqua_plan_v1_aqmexport`; copies header + one row per tank fed that day (Batch / Feeder / Method blank) or Excel.
  CONFIRMED by the owner 2026-11-07: 119/124 rows pasted with blank Batch. Rejected 5 ("<unit>/ is not a valid
  Unit/Batch": F1.S09T01, F2.S04T01/T07/T10/T14) — blank Batch works only when the tank has exactly ONE batch on that date
  (test file was 31-10 data pasted on another day → likely empty then; else mixed batches → would need AquaManager's
  batch name). Waiting for the owner's check. MORTALITY too (same panel, from the feed sheet's dead column): AquaManager
  Mortality paste = Unit / Batch / Mortality No / Cause. 2026-11-09: owner got "cause missing" on paste (the tool never
  requires a cause — AquaManager refuses a blank Cause in a paste) → panel field "سبب النفوق في الأكوامانجر" (synced
  c.mcause) fills Cause for every row; copying without it asks first. Owner then: typing by hand, AquaManager picks the
  cause from the count (≤ 100 = the usual one) and asked to paste "numbers only" — NOT done: a numbers-only column pastes
  by row order and AquaManager's Mortality grid rows change daily (125 rows vs 132 known tanks) → dead could land on the
  wrong tank. Instead daAqxCause(n): ≤ c.mthr (default 100) → c.mcause, above → c.mcause2 (if set) — typed ONCE.
  Owner's test: Ctrl+V of 3 cells into one Quantity cell gave "123" (no multi-cell paste), and AquaManager picked
  Cause "Normal" by itself even for 123 → c.mcause defaults to "Normal" (no setup, no warning); fields stay to override. Was: Cause left blank (AquaManager has its own cause names — map later
  if wanted). Harvest / transfer export not wanted (owner). Panel UX (owner confused, 2026-11-07): numbered steps
  (save → copy → paste + Save in AquaManager; the tool sends nothing by itself), copy disabled with a plain reason when
  nothing is saved that day, "save first" when the sheet is dirty, per-day copy log on this device (`daaqx_copied`) →
  "✅ copied at hh:mm" or "⚠️ changed after copying — copy and paste again".
- READING THE FARM'S OWN PAPER (owner 2026-11-07: "make the tool rely on my paper"; module `paper_ocr.js`, test
  `e2e_paper` — since 2026-12-03 on the SYNTHETIC photo dev/tests/data/fh1_synthetic.jpg + its truth json via paper_truth.py). Only FH1 feed log so far
  (DA_PAPER_TPL.F1 from FH1_Feed_Log docx: 14 cols, header + 26 rows). Grid: lines are LIGHT GREY (separate sensitive
  mask), skew found by projection-angle search per half page (perspective), header = first dark block, rows walked from
  it; columns = profile peaks walked left→right from the real previous line (printout ≠ Word widths). Cells sampled a bit
  outside, lines removed (full-height / dotted slanted near edges), pieces → digits/dots, CNN. Rules: one decimal,
  "12"→1.2, row majority fills unclear meals (yellow), ties flag all, total == yesterday's → trusted, size = yesterday's
  (paper only flags a change), dead ALWAYS yellow, handwritten date not read (alert names the screen date).
  Real photo: 60 % daily totals exact, 0 wrong without yellow, ~26/48 yellow. Fallback inside daOcrReadFiles when no
  corner squares. Pen came out black (no colour separation). TODO: FH2 feed log, testing logs.
- COMPARE WITH AQUAMANAGER (parallel run; module `aqm_compare.js`, e2e_aqm A13–A15 on 2510.xls): Site Overview button
  "⚖️ قارن بالأكوامانجر" → AquaManager Site Overview export (parsed by daAqmHeader) vs daOverviewRows on the page date.
  Rules: fish & mortality exact; wt & biomass > 1 %; feed > 0.5 kg and > 1 %; FCR > 0.05; tanks stocked in one only.
  Each run logged in synced `daracqua_plan_v1_aqmcmp` (last 60) — shown as the trend line. BACKUPS: live and verified by
  the owner 2026-11-05 (first run green, manifest counts checked).
- BACKUPS (owner chose 2026-11-02): separate PRIVATE repo `Dar-aqua-backups` (the app repo is public — never put
  data there). GitHub Actions nightly 23:00 UTC: backup.py dumps farms, profiles, farm_units, farm_settings,
  feed_inventory, transactions, snapshots, daily_logs, platform_admins (paged, service key from repo secrets
  SUPABASE_URL / SUPABASE_SERVICE_KEY) → backups/<date>/*.json.gz + manifest; keeps 90 days + 1st of each month; exits 1
  (email) when a table shrinks > 50 %; daily request also keeps the free project from pausing. restore.yml = manual
  merge-restore (type RESTORE). Auth accounts are not included. Source kept in /home/claude/backups-repo during the
  session; the token used for the app repo cannot create repos — owner creates the repo + secrets.
- WEIGHED weights after a transfer (owner 2026-11-01, `dev/tools/patch_set_weights.py`): transfer form has "وزن الباقي بعد
  النقل" (→ transfer_out.remainWt) and an editable New Av.Wt per destination (→ transfer_in.newWt); blank = computed
  (shown as placeholder, from `daRegWtAt` = weight after the day's OTHER records). Engines, cycles and daAlloc use them;
  with both parts weighed the feed split uses out kg ÷ (out kg + remaining kg).
- PARTIAL / GRADED TRANSFERS & HARVESTS (owner 2026-11-01; module `alloc.js`, edit `dev/tools/patch_partial_out.py`,
  test `e2e_alloc` = the worked example): (1) remaining weight = (biomass before − n × measured out weight) ÷ remaining,
  in BOTH engines (+ cycles), `daRemainWt` (kept if outside 0.3×–3× old). Samples carrying `link` (made with a
  harvest/transfer) never set the tank weight. (2) `daAlloc` global replay splits feed / start biomass / dead biomass by
  BIOMASS share at every partial out; transfer_out packets (by txGroup) go to destinations by their received biomass.
  UTD = fish now in the tank since entering; LTD adds the inherited history. Imported tanks: S = bio − open.gain (keeps
  AquaManager's FCR). Site Overview feed / UTD FCR / LTD FCR / stocking biomass come from it. Harvest Is Sampling only
  when the tank is emptied; transfers save no sample.
- Feed sheet DAILY-TOTAL mode is the default (owner 2026-11-01, like AquaManager's Feeding screen): per tank one
  "Quantity" (g for gram groups) + size + dead; saved with meals {} (no breakdown). Per-meal mode one click away;
  mode per farm in synced `daracqua_plan_v1_fsmode` (NOT in DA_SHEET_KEY — saving meal times rewrote it). "📋 نسخ من يوم"
  fills quantities + sizes (+X) from any day, never dead; screen only, asks before overwriting. The printed sheet keeps
  meals; photo reading SUMS them into the total. Per-meal suites set fsmode=meals; `e2e_fstotal` covers total mode.
- Density ALERTS by COUNT (fish/m³) are OFF (owner 2026-11-01: the farm alerts on kg/m³ only; count stays DISPLAYED).
  `daFarmLIM` sets cntAlarm/cntWarn = Infinity unless `cntOn` (farm → global) is true; optional switch + limits on the
  alert-settings page; density page hides the count chip while off (`dev/tools/patch_count_density.py`).
- ALERT LIMITS PER FARM (module `alert_scope.js`, edits `dev/tools/patch_alert_scope.py`): settings live per farm
  (…_F1/_F2) + global (…_global); getSettings() picks a HIDDEN farm (`_settingsFarm`, set by the settings page) and a farm
  object without a key never falls back to global → saved limits silently ignored. Now each tank uses `daFarmLIM(farm)`:
  farm key → global key → default (also `daWqLimits`). Alert page has an explicit scope selector (كل المزارع / F1 / F2).
  Other code still calling getSettings() for limits has the same trap — use daRawSettings + fallback when touching it.
- Settings respond at once (owner report 2026-10-30): the alert-settings page wrote alertDensity/warnDensity/alertDO/
  alertTemp that NOTHING read — alerts read densAlarm/densWarn/doCrit/tempHi (`dev/tools/patch_alert_settings.py` makes the
  page read/write those). saveSettings now also clears the active tab's unsaved mark (a saved settings page kept "●" →
  false "Reload site?" warning). 🔄 تحديث in the tab bar: pulls (daRealtimePull) + redraws, asks if unsaved. Cache
  invalidation on settings was already there (saveSettings and synced-key writes bump _dataVer). Test: `e2e_live`.
- ONE ENTRY SCREEN PER KIND (owner, 2026-10-30; module `dev/modules/entry_single.js`, edit `dev/tools/patch_entry_single.py`):
  dead counts only from the feed sheet's dead column (addTX refuses mortality unless source 'sheet'/'import'/_skipValidation);
  tx-mortality became "أسباب النفوق" (adds cause/notes to recorded mortality, never counts); the old daily sheet is
  retired as an entry screen — it saved to the separate LOGS store that never reached stock/FCR/reports (logbook still
  shows the old logs); dashboard 7-day feed/mortality charts now read TX (`daDashLogs`, they read LOGS); sampling stays on
  tx-sampling with print/photo (sheet kind 'samp': avg weight g [ ][ ][ ][ ], fish weighed [ ][ ][ ]; code strip now
  kind 2 bits / page 4 / hash 8). Feed sheet opens to mortality-only users (meals + size locked, never touches feeding).
  "انقلها للشيت" also moves mortality (sum, "4+2" kept, single cause kept). Legacy switch: window.DA_SINGLE_FEED=false
  (e2e_tabs, e2e_week, e2e_mortharv only).
- PHOTO READING, ON THE PHONE, NO AI SERVICE (owner chose option A, 2026-10-30; modules `ocr_model.js` (generated,
  int8 CNN 145 KB, MNIST + photo-like augmentation; scripts in `dev/ocr/`) + `sheet_ocr.js`): one mm layout drives print
  and reader. Printed sheet = farm's form + 4 corner squares, 16-cell code strip (kind/page/9-bit layout hash → copies
  printed before tanks/meal times changed are refused), digit boxes kg [ ][ ].[ ] / grams [ ][ ][ ], size bubbles 1/2/3,
  "not fed" bubble, dead (1)+(2), date boxes; Rev code per sheet in the settings panels. Reader: 4 largest solid blobs
  (rotation-proof moments test) → homography (4 orientations tried) → strip → boxes (border removal on outer 4 px,
  edge-hugging thin lines dropped, neighbour pieces dropped) → 28×28 → CNN. Review flags (yellow, conf 0.5): model prob
  < 0.85, gap inside the integer part, a digit split over two boxes (ink both sides of the shared line, or ink pressed
  against the side next to a written box — this is what turned 0.7 into 10.7), a meal ≥1.6× off the tank's other meals.
  Values only fill the on-screen sheet; nothing saved until Save. `e2e_ocr` = synthetic phone photos (MNIST TEST set,
  perspective/rotation/light/noise/blur/JPEG) on the real F2 layout: ~92% exact, ≤1% wrong-and-unflagged, circles 100%.
  NOT YET TRIED ON REAL PAPER — next step is the owner printing a page, a worker filling it, photo → tune on that.
  To retrain: dev/ocr/train.py (JAX, CPU; MNIST from github raw), dev/ocr/export.py → regenerate ocr_model.js.
- `daStateAt` fixed (`dev/tools/patch_feed_sheet.py`): after the last event day it returns the END-of-day state; it used to
  return start-of-day, so emptied tanks kept their fish (validateTX + weekly report were affected).
- To change an ALREADY-merged module: edit `dev/modules/x.js`, then `node dev/tools/update_functions.js dev/modules/x.js
  index.html` (replaces/insert functions in place via AST; never re-merge — that duplicates non-function code). Running it
  on every module must print "updated: none" (= index.html and modules in sync). Non-function code → exact edits in both.
- Before merging a new module run `python3 dev/tools/check_clashes.py dev/modules/x.js` — a same-name function in index.html
  is silently replaced by the merge tool (this almost broke the Excel import: `daSheetRows`).
- Real data checks (2026-10-28, owner's 2510.xls): aqm/backdate/edit/loops/ras3 pass; e2e_week W1 fails on today's date
  ALSO on pre-session code (a25edf3) — date-dependent (no feed records two months after the export's start dates), not a
  regression; pin the clock in that test. Needs `pip install xlrd`. Units are F1.S01T01 style (feed sheet OK); the export
  has fewer tanks than the paper (F2 S1 12/14, S3 10/14, S5 12/14, S12 1/2, S15 1/2, S16 missing) → empty tanks must
  exist in farm setup to show on the sheets.
- Filled paper feed logs seen: Western digits; FH2 S1–3 written in GRAMS (500/200/700) while others kg (FH1 .8/1.2);
  dead written as sums "2+1"; X = not fed; size as "2m/3r"; technician/feed type/totals left blank.
  Owner answers (2026-10-29), all implemented (`e2e_fsheet2`): grams per group ("1-3 = 8, 10 | g", stored as kg; <1 in a
  grams table refused as typed kilos); dead "a+b" = two removals → summed, `countRaw` kept; X = not fed (fasting or empty)
  → per meal, or ✕ for the day → record kg 0 `fasted:true` (FCR counts it as a recorded day, weekly report lists it, not
  "missing"). Backups: postponed by owner. Photo reading postponed until the on-screen sheets are used 1–2 weeks.
- Error logging: `daLogError` → `client_errors`; platform page shows grouped errors. Dates are local (`daToday`, `daYmd`).
- Navigation: top tabs `DA_NAV` (8 groups, permission-aware via `canAccessView`); old sidebar kept hidden in DOM (tests use it).

- **REVIEW FIXES: FCR + RATION + QUEUE** (2026-12-30, from a review of the owner's tools; branch `fix/fcr-feed-sync-review`):
  1. `daUnitPeriods` (fcr_weekly.js): an `adjustment` (count shortage saved with a harvest/transfer, or cycle close) is
     lost fish like a death — biological FCR credits it, economic FCR does not (it used to be counted as fish moved out, so
     economic FCR looked far better: 10,000 × 100 g, 600 kg feed, 2,000 short, sample 150 g → 1.33 before, 3.00 now).
     `daFcrAlerts` (owner's choice, 2026-12-30): two separate alerts. "FCR أعلى من المتوقع" stays on biological FCR vs
     expected (feeding). New "فاقد عالي — <section>" (📉): deaths + count shortages took > `DA_LOSS_ALERT` (15 %) of the
     growth, share = (gain − gainE) ÷ gain, warn over `DA_LOSS_WARN` (30 %) (losses). Tests: e2e_fcr F9, review_fixes_test.
  2. `renderFeedCostCalc` / `renderBatchComparison` (new module fcr_pages.js, replaces the old core versions): FCR, feed
     and cost/kg from the same periods (`daPagePeriods` → `daAllPeriods`, untrusted periods dropped); economic FCR;
     totals Σfeed ÷ Σgain (was an average of tank FCRs). Before: all feed ever ÷ (biomass now − first stocking), moved or
     harvested fish never credited (example: 1.5 shown as 3.0).
  3. Sample FCR (`daSpSave`, legacy `sampSaveAll`): feed window is (last sample day, this day] — the last sample's own
     day was counted in two periods. `daSpPeriod` takes feed + biological FCR from `daUnitPeriods` (deaths/moves between
     samples counted) when its period starts at the last sample.
  4. Daily ration (feed_daily.js): `daFsRation` returns `fish` at the ration's day (pins now store it; older pins and
     orders use `daStateEnd`). "✅ Full" does not fill a tank whose fish count moved > 10 % since (`daFdMoved`); the toast
     lists them (`DA_FD_T.*.moved`) so the supervisor pins a new ration.
  5. `syncOfflineQueue`: re-reads the queue after the uploads — items queued meanwhile are kept; if the queue was cleared
     (data reset) the failed items are not written back.
  6. `dev/ai-worker.js`: also requires `rpc/my_farm` (active member of an active farm) or `am_platform_admin`, plus a
     best-effort per-user limit (40 / 10 min per Worker instance). Needs a redeploy of `farm-ai-2` to take effect.
  Tests: `node dev/tests/review_fixes_test.js` (no browser; NODE_PATH not needed).

## SQL (in `dev/sql`, all idempotent) — ✅ all four have been run on the live database (confirmed by the owner)
`multi_farm_setup.sql` (tenancy + RLS + platform RPCs) · `delete_user.sql` · `error_logging.sql` · `sync_timestamps.sql` (synced_at + trigger).
Later ones (owner, 2026-11-26): ✅ run — `push_notifications.sql`, `push_message_keys.sql`, `maintenance_in_app.sql` (+ policy `maint_legacy_anon` dropped). ⏳ `farm_archives.sql` — the owner was about to run it (not confirmed yet; data-management archives need its bucket + policy).
The app degrades gracefully if a later one is missing (e.g. full download without `synced_at`).
✅ `error_retention.sql` (2026-10-28, trigger deleting error reports >90 days — the privacy page promises this) — run 2026-10-28.
The platform page also prunes once a day when opened (harmless fallback).

## Tests (Playwright + mock Supabase with RLS-like rules)
```
pip install playwright --break-system-packages && python -m playwright install chromium
mkdir -p /tmp/jstools && cd /tmp/jstools && npm install acorn xlsx@0.18.5
APP_ROOT=<folder containing index.html> python3 dev/tests/e2e_auth.py      # each suite prints "N/N passed"
```
Every suite runs WITHOUT the owner's files since 2026-12-03 (`pip install xlrd`; LibreOffice for the .xls): the AquaManager
suites (e2e_aqm, aqmopen, aqmreplace, backdate, edit, loops, ras3, aqw, aqx, wqweekly) use SYNTHETIC exports from
`dev/tests/synth_aqm.py` (Site Overview .xls with title rows + a dotted section-10 name + graded tanks, Site Measurements,
Feeding; invented numbers on a synthetic 91-tank farm: F1 34, F2 57 with mixed section 10; built in /tmp/synth_aqm),
e2e_paper uses `dev/tests/data/fh1_synthetic.jpg` (dev/forms/make_fh1_synthetic.py: the farm's form filled with invented
values, Comic Relief pen-blue — plain one-stroke 1s like handwriting; Inter / Fira 1s read as 7). Run in batches (<300 s per command). harness.DEFAULT_UNITS are SYNTHETIC since 2026-12-03 (800@250, 850@150, 950@100, 900@80, 700@400, 1000@40 — the old ones
matched a real farm report; the repo is public); cycles / daily / fcr / fsheet / keys / records follow them.
Logic-only suites (node, no browser): `node dev/tests/push_worker_test.mjs`, `NODE_PATH=/tmp/jstools/node_modules node dev/tests/welfare_unit_test.mjs`.
Every suite also reports app-side errors (must be 0; `e2e_push` shows exactly 1 on purpose: the mocked missing table push_subs).
Container setup that worked (2026-11-26): Chromium is already in /opt/pw-browsers → `export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`; `pip install playwright xlrd --break-system-packages`; acorn/xlsx in /tmp/jstools and `NODE_PATH=/tmp/jstools/node_modules` for `update_functions.js`; `curl -L -o /tmp/mnist.pkl.gz` the mnist URL above for the OCR suites. Do NOT run 6+ suites in parallel (e2e_sync Y11 'Failed to fetch' under load; 13/13 alone). e2e_tanklayout sometimes stops at the F4 arrange click only at the end of a FULL 3-at-a-time run (2 of 4 full runs); alone, under heavy load and in a partial runner it passes 16/16, state checked correct — a timing flake, not a bug.

## Deploy
Edit `index.html` → run tests → commit → push to `main` with the owner's token (never store it in the repo/app) →
GitHub Pages updates in ~1–2 min; open apps show a "new version" banner.

## Next
Priorities come from the owner — ask before starting; the 2026-10-28 list (causes + harvest-soon, FCR per stage, guide + terms) is DONE.
**Owner's side (not code; confirmed by the owner 2026-11-26):**
- Done: push / maintenance SQL, Worker `farm-push` with its 3 secrets + cron, notifications with text arrive, `maint_legacy_anon` dropped, old GitHub token deleted (a new one is given in chat).
- Pending: `farm_archives.sql` (about to be run) — ask before relying on archives in the live app.
- Fill `DA_LEGAL` (operator, contact, data region) + lawyer review before the first external pilot farm.
- Real paper for the photo reader: the CURRENT printed FH2 form and photos of filled FH1 / FH2 / testing logs (nothing more can be tuned without them).

## Known open points
Supabase plan (free tier pauses, no daily backups) · iOS Safari may evict local storage (install to home screen) ·
last-write-wins on simultaneous edits of the SAME record / the same setting key (settings are merged per key since 2026-11-26) · photo AI entry disabled · SFR/growth tables are tilapia defaults.
