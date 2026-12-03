# A SYNTHETIC "photo" of the farm's FH1 Fish Feed Log for the paper-reading test (the repo is public: no real farm
# sheet). Fills the farm's own Word form (path given, not in the repo) with invented values, prints it with LibreOffice
# and makes it look photographed (slight turn, perspective, blur, noise). Writes dev/tests/data/fh1_synthetic.jpg and
# the values it wrote to dev/tests/data/fh1_synthetic_truth.json (read by dev/tests/paper_truth.py).
#   python3 dev/forms/make_fh1_synthetic.py /path/to/FH1_Feed_Log.docx
import sys, os, json, random, subprocess, tempfile
import docx
from PIL import Image, ImageFilter, ImageEnhance
FONT = os.environ.get('SYN_FONT', 'Comic Relief')   # a hand-like face: plain one-stroke 1s, like on the farm's sheets
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'tests', 'data')

def values():
    rnd = random.Random(31); gt = {}
    for s in range(1, 13):
        for t in range(1, 7 if s == 6 else 5):
            lab = f'{s}.{t}'; size = '1' if s == 6 and t <= 3 else ('2' if (s + t) % 4 == 0 else '3')
            v = round(rnd.choice([0.3, 0.4, 0.5]) if size == '1' else rnd.choice([0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2]), 1)
            meals = [v] * 4
            if lab == '7.3': meals = [None, 0.1, None, 0.1]          # only two meals written
            dead = {'1.2': '2+1', '3.3': '1', '4.3': '1'}.get(lab)
            gt[lab] = [meals, size, dead]
    return gt

def fill(src, gt, out):
    d = docx.Document(src); t = d.tables[0]
    def put(cell, text):
        p = cell.paragraphs[0]
        for r in list(p.runs): r._r.getparent().remove(r._r)
        if text not in (None, ''):
            r = p.add_run(str(text)); r.font.size = docx.shared.Pt(12); r.font.name = FONT; r.font.color.rgb = docx.shared.RGBColor(0x1E, 0x2A, 0x6E)   # pen-blue
    for row in t.rows[1:]:
        cells = row.cells
        for base in (0, 7):
            lab = cells[base].text.strip()
            if lab not in gt: continue
            meals, size, dead = gt[lab]
            for k in range(4): put(cells[base + 1 + k], '' if meals[k] is None else ('%g' % meals[k]))
            put(cells[base + 5], size); put(cells[base + 6], dead or '')
    d.save(out)

def photo(pdf, jpg):
    tmp = os.path.dirname(pdf)
    subprocess.run(['pdftoppm', '-r', '150', '-png', '-f', '1', '-l', '1', pdf, os.path.join(tmp, 'pg')], check=True)
    im = Image.open(os.path.join(tmp, 'pg-1.png')).convert('RGB'); W, H = im.size
    im = im.rotate(1.3, resample=Image.BICUBIC, expand=True, fillcolor=(236, 232, 224))
    W2, H2 = im.size; d = 0.012
    im = im.transform((W2, H2), Image.QUAD, (W2 * d, H2 * d * 0.5, W2 * d * 0.3, H2 * (1 - d), W2 * (1 - d * 0.4), H2 * (1 - d * 0.8), W2 * (1 - d), 0), resample=Image.BICUBIC, fillcolor=(236, 232, 224))
    im = ImageEnhance.Brightness(im).enhance(0.94); im = ImageEnhance.Contrast(im).enhance(0.92)
    im = im.filter(ImageFilter.GaussianBlur(0.7))
    rnd = random.Random(5); px = im.load()
    for _ in range(W2 * H2 // 60):
        x, y = rnd.randrange(W2), rnd.randrange(H2); c = px[x, y]; n = rnd.randint(-18, 18); px[x, y] = tuple(max(0, min(255, v + n)) for v in c)
    im.save(jpg, quality=86)

if __name__ == '__main__':
    gt = values(); os.makedirs(DATA, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        dx = os.path.join(tmp, 'fh1.docx'); fill(sys.argv[1], gt, dx)
        subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', tmp, dx], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        photo(os.path.join(tmp, 'fh1.pdf'), os.path.join(DATA, 'fh1_synthetic.jpg'))
    json.dump(gt, open(os.path.join(DATA, 'fh1_synthetic_truth.json'), 'w'), indent=0)
    print('wrote', os.path.join(DATA, 'fh1_synthetic.jpg'), len(gt), 'tanks')
