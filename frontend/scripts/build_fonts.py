"""產生網站用的 IBM Plex 字型子集。

    backend/.venv/Scripts/python.exe frontend/scripts/build_fonts.py

IBM Plex Sans TC 每個字重約 2.5 MB，網站只用到其中幾百個字。這支程式掃描介面文字與資料檔，
從 IBM 官方字型抽出需要的字，輸出到 frontend/src/assets/fonts/。

授權：IBM Plex 採 SIL OFL 1.1，並保留「Plex」這個名稱。抽取子集屬於修改版本，依條款不可沿用
保留名稱，所以子集的字型名稱改為「WT Sans」；字形本身沒有任何更動。
"""
from __future__ import annotations

import re
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FRONTEND = Path(__file__).resolve().parents[1]
OUT = FRONTEND / "src" / "assets" / "fonts"
CACHE = FRONTEND.parent / "backend" / "data" / "cache" / "fonts"
CDN = "https://cdn.jsdelivr.net/npm/"
SOURCES = {
    "latin": "@ibm/plex-sans@1.1.0/fonts/complete/woff2/IBMPlexSans-{w}.woff2",
    "tc": "@ibm/plex-sans-tc@1.1.1/fonts/complete/woff2/hinted/IBMPlexSansTC-{w}.woff2",
}
LICENSE = "@ibm/plex-sans-tc@1.1.1/LICENSE.txt"
WEIGHTS = {"Regular": 400, "Medium": 500, "SemiBold": 600}
FAMILY = "WT Sans"
# 西文字型優先負責的字元：英數、常用標點、上下標與數學符號
LATIN = set(range(0x20, 0x17F)) | set(map(ord, "–—‘’“”…·•−×÷≤≥≈±°µ²³⁺⁻₀₁₂₃₄₅₆₇₈₉→"))
SKIP = re.compile(r"mock\.ts|history|reference|surrogate|steady")


def used_chars() -> set[int]:
    chars: set[int] = set()
    for base in ("src", "public/data"):
        for p in (FRONTEND / base).rglob("*"):
            if p.suffix in {".ts", ".tsx", ".json"} and not SKIP.search(p.name):
                chars |= set(map(ord, p.read_text(encoding="utf-8")))
    chars |= set(map(ord, (FRONTEND / "index.html").read_text(encoding="utf-8")))
    return {c for c in chars if c >= 0x20 and c != 0xFEFF}


def fetch(path: str) -> Path:
    dst = CACHE / path.replace("/", "_")
    if not dst.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(CDN + path, dst)
    return dst


def build(src: Path, dst: Path, chars: set[int], weight: str) -> set[int]:
    opt = subset.Options(flavor="woff2", layout_features=["*"], name_IDs=["*"], notdef_outline=True, hinting=False)
    font = subset.load_font(str(src), opt)
    s = subset.Subsetter(opt)
    s.populate(unicodes=chars)
    s.subset(font)
    for rec in font["name"].names:                       # 依 OFL 改名，保留版權與授權說明
        if rec.nameID in (1, 16):
            rec.string = FAMILY
        elif rec.nameID == 4:
            rec.string = f"{FAMILY} {weight}"
        elif rec.nameID == 6:
            rec.string = f"{FAMILY.replace(' ', '')}-{weight}"
        elif rec.nameID == 3:
            rec.string = f"{FAMILY}-{weight}-subset"
    subset.save_font(font, str(dst), opt)
    return set(TTFont(dst).getBestCmap())


def ranges(chars: set[int]) -> str:
    out, run = [], []
    for c in sorted(chars):
        if run and c == run[-1] + 1:
            run.append(c)
            continue
        if run:
            out.append(run)
        run = [c]
    if run:
        out.append(run)
    return ",".join(f"U+{r[0]:X}" + (f"-{r[-1]:X}" if len(r) > 1 else "") for r in out)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    want = used_chars()
    css = ["/* 由 scripts/build_fonts.py 產生，請勿手動修改。字形取自 IBM Plex Sans 與 IBM Plex Sans TC（SIL OFL 1.1）。 */"]
    covered: set[int] = set()
    for w, num in WEIGHTS.items():
        latin = build(fetch(SOURCES["latin"].format(w=w)), OUT / f"wt-sans-latin-{num}.woff2", LATIN | {c for c in want if c < 0x2E80}, w)
        tc = build(fetch(SOURCES["tc"].format(w=w)), OUT / f"wt-sans-tc-{num}.woff2", want - latin, w) - latin
        covered = latin | tc
        for part, chars in (("latin", latin), ("tc", tc)):
            f = f"wt-sans-{part}-{num}.woff2"
            css.append(f"@font-face{{font-family:'{FAMILY}';font-weight:{num};font-display:swap;src:url('./{f}') format('woff2');unicode-range:{ranges(chars)}}}")
            print(f"{f}: {len(chars)} 字, {(OUT / f).stat().st_size / 1024:.0f} KB")
    (OUT / "fonts.css").write_text("\n".join(css) + "\n", encoding="utf-8")
    (OUT / "coverage.txt").write_text("".join(map(chr, sorted(covered))), encoding="utf-8")
    (OUT / "LICENSE.txt").write_bytes(fetch(LICENSE).read_bytes())
    missing = sorted(want - covered)
    print("官方字型沒有的字元：", "".join(map(chr, missing)) or "無", [f"U+{c:04X}" for c in missing])


if __name__ == "__main__":
    main()
