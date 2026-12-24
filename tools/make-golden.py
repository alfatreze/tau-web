#!/usr/bin/env python3
"""Reference vectors for test/files.test.mjs, made by the player's own Python tools:  python3 tools/make-golden.py TAU_ALPHA_CHECKOUT PACKAGE [PACKAGE ...]   (the first package is Winamp Bars)"""
import base64, copy, hashlib, io, json, random, sys, tempfile, zipfile, zlib
from pathlib import Path
SITE = Path(__file__).resolve().parents[1]; tau = Path(sys.argv[1]).resolve(); pk = [Path(p).resolve() for p in sys.argv[2:]]
sys.path.insert(0, str(tau / "tools"))
import meter_bin as mb, meter_package as mp, tau_assets as ta, gen_themes as gt
FX = SITE / "test/fixtures"; FX.mkdir(parents=True, exist_ok=True); rnd = random.Random(8); sha = lambda b: hashlib.sha256(b).hexdigest(); b64 = lambda b: base64.b64encode(b).decode()
g = {"packages": [p.name for p in pk]}
for p in pk: (FX / p.name).write_bytes(p.read_bytes())
with tempfile.TemporaryDirectory() as td:
    td = Path(td); mp.compose(td / "a.bin", pk); full = (td / "a.bin").read_bytes(); g["compose"] = sha(full)
    # damaged meter files: byte flips and cuts, with the code the reference reader gives; checksums repaired in half of them so the later rules are reached
    def fix(b):
        po = int.from_bytes(b[24:28], "little")
        if 40 <= po <= len(b): b[32:36] = zlib.crc32(bytes(b[40:po])).to_bytes(4, "little")
        b[-4:] = zlib.crc32(bytes(b[40:-4])).to_bytes(4, "little"); return b
    g["bins"] = []
    toc = 40 + 256 * len(pk)
    for k in range(400):
        b = bytearray(full); at = rnd.randrange(0, toc) if k % 4 else rnd.randrange(0, len(b)); v = rnd.randrange(1, 256); b[at] ^= v; r = k % 2 == 1
        if r: fix(b)
        try: mb.check_file(bytes(b)); code = 0
        except mb.BinError as e: code = e.code
        g["bins"].append([at, v, r, code])
    g["cuts"] = []
    for n in (0, 3, 7, 8, 43, 44, 300, len(full) - 1):
        try: mb.check_file(full[:n]); code = 0
        except mb.BinError as e: code = e.code
        g["cuts"].append([n, code])
    # hostile and damaged packages
    src = {i.filename: zipfile.ZipFile(pk[1]).read(i) for i in zipfile.ZipFile(pk[1]).infolist()}; man = json.loads(src["meter.json"])
    def z(files, dup=None):
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as f:
            for n, d in files.items(): f.writestr(zipfile.ZipInfo(n), d, zipfile.ZIP_DEFLATED)
            if dup: f.writestr(zipfile.ZipInfo(dup), b"x")
        return b.getvalue()
    def pinned(files, **m):
        f = dict(files); x = {**copy.deepcopy(man), **m}; x["files"] = {n: sha(d) for n, d in f.items() if n != "meter.json"}; f["meter.json"] = json.dumps(x).encode(); return z(f)
    def pack(edit, repair=True):
        b = bytearray(src["meter.bin"]); edit(b)
        if repair: b[20:24] = zlib.crc32(bytes(b[48:])).to_bytes(4, "little")
        return pinned({**src, "meter.bin": bytes(b)})
    u32 = lambda b, o, v: b.__setitem__(slice(o, o + 4), v.to_bytes(4, "little"))
    import warnings; warnings.simplefilter("ignore")
    cases = {"good": pinned(src), "not a zip": b"hello", "empty": b"", "cut": pk[1].read_bytes()[:-9], "bomb": z({**src, "source/zero": bytes(5 << 20)}), "dotdot": z({**src, "../evil": b"x"}), "absolute": z({**src, "/etc/x": b"x"}),
             "drive": z({**src, "C:/x": b"x"}), "backslash": z({**src, "source\\x": b"x"}), "duplicate": z(src, dup="README.md"), "stray file": pinned({**src, "run.sh": b"x"}), "no licence": pinned({k: v for k, v in src.items() if k != "LICENSE"}),
             "unpinned": z({**src, "source/a.c": b"x"}), "changed": z({**src, "README.md": b"x"}), "bad json": z({**src, "meter.json": b"{"}), "list json": z({**src, "meter.json": b"[]"}), "bad id": pinned(src, id="ABC"), "long name": pinned(src, name="x" * 24),
             "bad version": pinned(src, version="1.0"), "schema 2": pinned(src, schema=2), "signature": pinned(src, signature="x"), "params text": pinned(src, params_rev="1"), "abi lie": pinned(src, abi="1.0"), "no author": pinned(src, author=" "),
             "image damaged": pack(lambda b: b.__setitem__(100, b[100] ^ 1), False), "wrong window": pack(lambda b: u32(b, 12, 0x24900000)), "state too big": pack(lambda b: u32(b, 44, 0x10001)), "no descriptor": pack(lambda b: u32(b, len(b) - 4, 0))}
    g["cases"] = {}
    for n, b in cases.items():
        f = td / "x.tmeter"; f.write_bytes(b)
        try: why = len(mp.verify(f))
        except AttributeError: why = -1          # "list json": the Python tool stops with an error instead of a reason; the site has to refuse it
        g["cases"][n] = [b64(b), why]
# themes
sunset = json.loads((tau / "themes/user_examples/sunset.json").read_text()); bi = gt.load(); two = {**copy.deepcopy(bi[1]), "name": "SEA-2"}
g["themes"] = {"input": [sunset, two], "file": b64(ta.pack_container([(b"THEM", ta.pack_themes([sunset, two]))])), "with": b64(ta.pack_container([(b"METR", b"abc"), (b"THEM", ta.pack_themes([sunset])), (b"XYZW", bytes(range(9)))]))}
g["contrast"] = [[a, b, gt.contrast(a, b)] for a, b in ((rnd.randrange(65536), rnd.randrange(65536)) for _ in range(200))]
g["accent"] = [[c, gt.acc_eff(c, "light"), gt.grad_top(c, l), l] for c, l in ((rnd.randrange(65536), rnd.randrange(20, 236)) for _ in range(300))]
g["snap"] = [[h, gt.snap(h)] for h in ("#%06X" % rnd.randrange(1 << 24) for _ in range(300))]
g["verdicts"] = []
for _ in range(80):
    t = copy.deepcopy(rnd.choice([sunset] + bi)); t["name"] = "T"; k = rnd.choice(["text_primary", "text_secondary", "surface", "base", "bg_bottom"]); p = rnd.choice(("dark", "light")); t[p][k] = "#%06X" % rnd.randrange(1 << 24); g["verdicts"].append([t, len(gt.check_theme(t))])
(FX / "golden.json").write_text(json.dumps(g)); print("golden.json: %d B" % (FX / "golden.json").stat().st_size)
