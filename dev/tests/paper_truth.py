# What the SYNTHETIC FH1 feed-log photo says (dev/tests/data/fh1_synthetic.jpg, made by dev/forms/make_fh1_synthetic.py
# from the farm's form filled with invented values — the repo is public, no real sheet). label → (meals, size, dead).
import json, os
_T = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'fh1_synthetic_truth.json')))
FH1_SYNTH = {k: (v[0], v[1], v[2]) for k, v in _T.items()}
