"""Sestaví index.html (zdroj artifactu) ze souborů ve zdroj/.

  python3 nastroje/sestav.py            → index.html
  python3 nastroje/sestav.py --lokalne  → navíc nahled.html (s kostrou stránky,
                                          na otevření z disku a pro snímky)

index.html nemá <html>/<head>/<body>: kostru doplní Artifact při publikaci.
"""
import json
import os
import re
import subprocess
import sys

KOREN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z = os.path.join(KOREN, "zdroj")


def cti(jmeno):
    with open(os.path.join(Z, jmeno), encoding="utf-8") as f:
        return f.read()


def pro_nahled(*soubory):
    cesty = [os.path.join(Z, s) for s in soubory]
    return subprocess.run(
        [sys.executable, os.path.join(KOREN, "nastroje", "css-pro-nahled.py"), *cesty],
        check=True, capture_output=True, text=True,
    ).stdout


def snimky():
    popis = {
        "k-zamereni": "K zaměření", "k-naceneni": "K nacenění",
        "k-montazi-bez-terminu": "K montáži bez termínu",
        "k-montazi-s-terminem": "K montáži s termínem", "zruseno": "Zrušeno",
    }
    out = []
    for zar, nazev in (("pc", "PC"), ("telefon", "Telefon")):
        for slug, text in popis.items():
            soubor = f"pred/{zar}-{slug}.png"
            if os.path.exists(os.path.join(KOREN, soubor)):
                out.append(
                    f'<figure><button type="button" aria-label="Zvětšit snímek: {nazev}, {text}">'
                    f'<img src="{soubor}" alt="Dnešní appka: {nazev}, {text}" loading="lazy"></button>'
                    f"<figcaption>{nazev} · {text}</figcaption></figure>"
                )
    return f'<div class="st-snimky">{"".join(out)}</div>'


def sestav():
    html = cti("stranka.html")
    css = cti("stranka.css") + "\n/* --- styly appky (vite build), převedené pro náhled --- */\n" + pro_nahled("app.css", "navrh.css")
    rail = re.sub(r"\s+", " ", cti("rail.html")).strip()
    js = cti("navrh.js")
    js = js.replace("/*IKONY*/ {}", cti("ikony.json").strip())
    js = js.replace('/*RAIL*/ ""', json.dumps(rail, ensure_ascii=False))
    assert "/*IKONY*/" not in js and "/*RAIL*/" not in js, "zástupné značky v JS zůstaly"
    overeno = cti("overeno.html") if os.path.exists(os.path.join(Z, "overeno.html")) else "<p>Doplním po snímcích.</p>"
    html = html.replace("/*CSS*/", css).replace("/*JS*/", js)
    html = html.replace("<!--OVERENO-->", overeno).replace("<!--SNIMKY-->", snimky())
    assert "</script>" not in js and "</style>" not in css
    return html


KOSTRA = """<!doctype html>
<html lang="cs"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
</head><body>
@@OBSAH@@
</body></html>
"""

if __name__ == "__main__":
    html = sestav()
    with open(os.path.join(KOREN, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    print(f"index.html {len(html.encode()) // 1024} kB")
    if "--lokalne" in sys.argv:
        with open(os.path.join(KOREN, "nahled.html"), "w", encoding="utf-8") as f:
            f.write(KOSTRA.replace("@@OBSAH@@", html))
        print("nahled.html")
