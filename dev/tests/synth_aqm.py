# SYNTHETIC AquaManager exports for the tests (the repo is public — no farm data): Site Overview (.xls, the import),
# Site Measurements (water names), Feeding (unit / store / feed names). Same columns and naming styles as the real
# exports; every number invented, dates relative to today. Deterministic (fixed seed) so the tests can assert values.
#   import synth_aqm as S; S.site_overview()  → path of the .xls (built once per session in /tmp)
#   S.LAYOUT (farm-setup layout rows), S.ROWS (the file's rows as dicts), S.expect() (totals the tests check)
import os, random, datetime as dt, subprocess, fcntl

OUT = '/tmp/synth_aqm'
HEAD = ['Unit', 'Unit Start Date', 'Fish No', 'UTD Start Av. Wt.', 'Av. Wt.', 'Biomass', 'Fish Density (Kg/m3)', 'UTD Mortality No', 'UTD Feed Kg',
        'UTD Biol. FCR', 'LTD Biol. FCR', 'UTD Av.Wt Growth/Day (gr)', 'UTD Stocking Biomass (Kg)', 'UTD Production Time', 'LTD Production Time', 'Batch']
# synthetic farm: F1 (aquaponics) 34 tanks, F2 (RAS) 57 tanks — section 10 is mixed (one concrete tank + six fibreglass)
LAYOUT = [
    {'site': 'F1', 'from': 1, 'to': 8, 'tanks': 4, 'start': 1, 'vol': 10, 'type': 'فايبر'},
    {'site': 'F1', 'from': 3, 'to': 3, 'tanks': 6, 'start': 1, 'vol': 10, 'type': 'فايبر'},
    {'site': 'F2', 'from': 1, 'to': 4, 'tanks': 10, 'start': 1, 'vol': 10, 'type': 'فايبر'},
    {'site': 'F2', 'from': 5, 'to': 9, 'tanks': 2, 'start': 1, 'vol': 100, 'type': 'خرسانة'},
    {'site': 'F2', 'from': 10, 'to': 10, 'tanks': 1, 'start': 1, 'vol': 100, 'type': 'خرسانة'},
    {'site': 'F2', 'from': 10, 'to': 10, 'tanks': 6, 'start': 2, 'vol': 10, 'type': 'فايبر'}]
TODAY = dt.date.today()

def _tanks():
    t = {}
    for L in LAYOUT:
        for s in range(L['from'], L['to'] + 1):
            for k in range(L['start'], L['start'] + L['tanks']):
                t[f"{L['site']}.S{s:02d}T{k:02d}"] = (L['vol'], L['type'])
    return dict(sorted(t.items(), key=lambda kv: (kv[0].split('.')[0], int(kv[0][4:6]), int(kv[0][7:]))))
TANKS = _tanks()

def _rows():
    rnd = random.Random(2026)
    rows, empty0, absent = [], {'F1.S08T04', 'F2.S04T09', 'F2.S04T10', 'F2.S10T07', 'F1.S05T02'}, {'F1.S08T03', 'F2.S09T02'}
    for i, (u, (vol, typ)) in enumerate(TANKS.items()):
        if u in absent: continue
        farm, sec = u[:2], int(u[4:6])
        name = u.replace('T', '.T', 1) if u.startswith('F2.S10') else u          # AquaManager writes section 10 with a dot
        if u in empty0:
            rows.append(dict(unit=u, name=name, start=TODAY - dt.timedelta(days=40), fish=0, w0=0, w=0, mort=0, feed=0, fcr=0, days=0, sb=0)); continue
        if farm == 'F2' and sec == 1: w0, w = rnd.choice([1, 2]), rnd.choice([4, 5, 6, 8])                 # nursery
        elif farm == 'F2' and 5 <= sec <= 10 and vol == 100: w0, w = rnd.choice([120, 150]), rnd.choice([280, 320, 360])   # concrete grow-out
        else: w0, w = rnd.choice([20, 40, 60]), rnd.choice([90, 120, 150, 200])
        days = rnd.randint(30, 70); start = TODAY - dt.timedelta(days=days + 2)
        fish = rnd.randint(400, 950) if vol == 10 else rnd.randint(2500, 4000); mort = rnd.randint(0, 25)
        feed = round(fish * (w - w0) / 1000 * rnd.uniform(1.2, 1.6), 1); fcr = round(feed / max(fish * (w - w0) / 1000, 0.1), 2)
        stock = fish + mort if i % 9 else fish + mort + rnd.randint(40, 90)          # every 9th tank: graded out (stock ≠ now + dead)
        rows.append(dict(unit=u, name=name, start=start, fish=fish, w0=w0, w=w, mort=mort, feed=feed, fcr=fcr, days=days, sb=round(stock * w0 / 1000, 2)))
    # the tanks the tests name, with fixed values
    fix = {'F1.S01T01': dict(fish=800, w0=200, w=250, mort=20, feed=130.5, fcr=1.85, days=58), 'F1.S01T02': dict(fish=850, w0=90, w=150, mort=5, feed=80.4, fcr=1.42, days=40)}
    for r in rows:
        if r['unit'] in fix:
            r.update(fix[r['unit']]); r['start'] = TODAY - dt.timedelta(days=r['days'] + 2); r['sb'] = round((r['fish'] + r['mort']) * r['w0'] / 1000, 2)
    return rows
ROWS = _rows()

def expect():
    live = [r for r in ROWS if r['fish'] > 0]
    return {'tanks': len(TANKS), 'f1': sum(1 for u in TANKS if u.startswith('F1')), 'f2': sum(1 for u in TANKS if u.startswith('F2')),
            'occupied': len(live), 'empty': len(TANKS) - len(live), 'fish': sum(r['fish'] for r in live),
            'bio': sum(r['fish'] * r['w'] / 1000 for r in live), 'feed': sum(r['feed'] for r in live),
            'occ_f1': sum(1 for r in live if r['unit'].startswith('F1')), 'occ_f2': sum(1 for r in live if r['unit'].startswith('F2'))}

def _xlsx(path, head, rows, title=None):
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active
    if title:
        for t in title: ws.append(t)
    ws.append(head)
    for r in rows: ws.append(r)
    wb.save(path)

def _to_xls(xlsx):   # the real exports are old-style .xls: convert with LibreOffice (kept in /tmp); own profile → parallel runs ok
    d = os.path.dirname(xlsx)
    subprocess.run(['soffice', '-env:UserInstallation=file:///tmp/lo_synth_%d' % os.getpid(), '--headless', '--convert-to', 'xls', '--outdir', d, xlsx],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    x = xlsx[:-5] + '.xls'
    if not os.path.exists(x): raise RuntimeError('LibreOffice could not write ' + x)
    return x

class _Lock:   # suites run 3 at a time: one builds a file, the others wait for it
    def __init__(self, name): os.makedirs(OUT, exist_ok=True); self.f = open(os.path.join(OUT, name + '.lock'), 'w')
    def __enter__(self): fcntl.flock(self.f, fcntl.LOCK_EX); return self
    def __exit__(self, *a): fcntl.flock(self.f, fcntl.LOCK_UN); self.f.close()
def _fresh(p): return os.path.exists(p) and dt.date.fromtimestamp(os.path.getmtime(p)) == TODAY   # dates are relative to today

def site_overview():
    with _Lock('so'): return _site_overview()
def _site_overview():
    os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, 'site_overview.xls')
    if _fresh(p): return p
    data = []
    for r in ROWS:
        bio = round(r['fish'] * r['w'] / 1000, 2); vol = TANKS[r['unit']][0]; gpd = round((r['w'] - r['w0']) / r['days'], 3) if r['days'] else 0
        data.append([r['name'], dt.datetime.combine(r['start'], dt.time()), r['fish'], r['w0'], r['w'], bio, round(bio / vol, 2), r['mort'], r['feed'],
                     r['fcr'], r['fcr'], gpd, r['sb'], r['days'], r['days'], ''])
    x = os.path.join(OUT, 'site_overview.xlsx')
    _xlsx(x, HEAD, data, title=[['Site Overview'], ['Generated ' + TODAY.strftime('%d/%m/%Y')]])   # title rows above the header, like the export
    return _to_xls(x)

def row(unit): return next(r for r in ROWS if r['unit'] == unit)

# ── Site Measurements (water): AquaManager's parameter names, spelled the way the farm's export spells them ──
def site_measurements():
    with _Lock('sm'):
        p = os.path.join(OUT, 'site_measurements.xls')
        return p if _fresh(p) else _site_measurements()
def _site_measurements():
    os.makedirs(OUT, exist_ok=True); rnd = random.Random(7); rows = []
    when = TODAY.strftime('%-m/%-d/%Y')
    rows.append(['Temperature FH1', 'Dar Aqua', when, '', 28.5])
    for s in range(1, 13):
        rows += [[f'Oxygen FH1.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(5, 8), 1)], [f'PH F1.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(6.8, 7.6), 2)],
                 [f'TOTAL AMMONIA FH1.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(0, 1), 2)], [f'Nitrite(NO2) FH1.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(0, .5), 2)],
                 [f'Nitrate(NO3) FH1.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(5, 40), 1)]]
    rows.append(['Temperature FH2', 'Dar Aqua', when, '', 27.5])
    for s in range(1, 17):
        rows += [[f'Oxygen FH2. S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(5, 8), 1)], [f'PH F2.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(6.8, 7.6), 2)],
                 [f'TOTAL AMMONIA FH2 .S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(0, 1), 2)], [f'Nitrite(NO2) FH2.S{s:02d}', 'Dar Aqua', when, '', round(rnd.uniform(0, .5), 2)]]
    rows += [['Temperature Holding', 'Dar Aqua', when, '', 28], ['Temperature Nursery', 'Dar Aqua', when, '', 28]]
    x = os.path.join(OUT, 'site_measurements.xlsx'); _xlsx(x, ['Parameter', 'Site', 'Time', 'Zone', 'Value'], rows)
    return _to_xls(x)

# ── Feeding export: Unit / Batch / Store / Feed / Feed Batch Code / Quantity, and a list sheet of every feed ──
FEEDS = {'1': 'Test Feed 40% cp 1mm', '2': 'Test Feed 36% cp 2mm', '3': 'Test Feed 36% cp 3mm'}
def feeding():
    with _Lock('fd'):
        p = os.path.join(OUT, 'feeding.xls')
        return p if _fresh(p) else _feeding()
def _feeding():
    import openpyxl
    os.makedirs(OUT, exist_ok=True); rnd = random.Random(11)
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Feeding'
    ws.append(['Unit', 'Batch', 'Store', 'Feed', 'Feed Batch Code', 'Quantity', 'Feeder', 'Feeding Method'])
    for farm, store, secs in (('F1', 'Fish House 1', range(1, 13)), ('F2', 'Fish House 2', range(1, 17))):
        for s in secs:
            for t in (1, 2):
                z = '1' if (farm, s) == ('F1', 6) else ('2' if s % 3 == 0 else '3')   # small fish in F1 S06
                name = f'{farm}.S{s:02d}.T{t:02d}' if (farm, s) == ('F2', 16) else f'{farm}.S{s:02d}T{t:02d}'
                for _ in range(3): ws.append([name, '', store, FEEDS[z], '', round(rnd.uniform(1, 9), 1), '', ''])
    # every size used at least once on each farm (the most used one per size is what the tool learns)
    for farm, store in (('F1', 'Fish House 1'), ('F2', 'Fish House 2')):
        for z, f in FEEDS.items():
            for _ in range(4): ws.append([f'{farm}.S02T01', '', store, f, '', 2.0, '', ''])
    ws2 = wb.create_sheet('Feeds')
    for f in list(FEEDS.values()) + ['Starter 44% cp POWDER', 'Other Brand 32% cp 4mm']: ws2.append([f])
    x = os.path.join(OUT, 'feeding.xlsx'); wb.save(x)
    return _to_xls(x)

if __name__ == '__main__':
    print(site_overview(), site_measurements(), feeding()); print(expect())
