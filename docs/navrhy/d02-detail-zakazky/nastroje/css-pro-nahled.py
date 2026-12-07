"""Převede CSS appky (výstup `vite build`, nebo ručně psané zdroj/navrh.css) na CSS pro náhledy v návrhu.

Proč: D01 vyhodnotil media queries napevno pro dvě šířky (1440 a 390). Tady se
z `@media (min-width…)` stanou `@container vp (min-width…)`, takže se náhled
chová podle šířky SVÉHO rámečku – jde ukázat 320 i 1920 px se stejným CSS,
bez iframe. Dotyk vs. myš (`hover`, `pointer`) se nedá odvodit z šířky, proto
se pravidla z těch dotazů zapíšou pod `.vp-touch` / `.vp-mouse`.

Použití:  python3 css-pro-nahled.py vstup.css [dalsi.css …] > vystup.css

Rámeček náhledu:
  <div class="vp vp-touch" style="width:390px;height:844px;--vp-h:844px">
    <div class="vp-scroll"> …markup appky… </div>
  </div>
`.vp` je kontejner (container-type: inline-size), takže `position: fixed`
uvnitř (patka, sheet) se drží rámečku, ne okna.
"""
import re
import sys


def blocks(css):
    """Rozdělí CSS na (hlavička, tělo) nejvyšší úrovně."""
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find("{", i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while depth:
            c = css[k]
            if c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
            elif c in "\"'":
                k = css.index(c, k + 1)
            k += 1
        out.append((head, css[j + 1 : k - 1]))
        i = k
    return out


def split_sel(s):
    parts, depth, cur = [], 0, ""
    for ch in s:
        if ch == "(":
            depth += 1
        if ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [p.strip() for p in parts if p.strip()]


def scope_sel(head, prefix):
    out = []
    for s in split_sel(head):
        m = re.match(r"^(:root|html|body)\b(.*)$", s)
        if m:
            rest = m.group(2)
            out.append(prefix + rest if rest.startswith((":", ".", "[")) or not rest else prefix + rest)
        else:
            out.append(f"{prefix} {s}")
    return ",".join(out)


def units(body):
    body = re.sub(r"env\(safe-area-inset-[a-z]+(?:\s*,\s*[^)]*)?\)", "0px", body)
    body = re.sub(r"(?<![\w.-])(\d*\.?\d+)vw\b", r"\1cqw", body)

    def vh(m):
        n = float(m.group(1))
        return "var(--vp-h)" if n == 100 else f"calc(var(--vp-h) * {n / 100:g})"

    return re.sub(r"(?<![\w.-])(\d*\.?\d+)d?vh\b", vh, body)


def classify(query):
    """@media hlavička → (podmínky šířky, režim vstupu, zahodit?, ponechat jako @media?)."""
    q = query[len("@media") :].strip()
    if "," in q:
        raise SystemExit(f"Seznam media queries neumím: {query}")
    width, mode, drop, keep = [], None, False, False
    for cond in re.findall(r"\(([^)]*)\)", q):
        k, _, v = [x.strip() for x in cond.partition(":")]
        if k in ("min-width", "max-width"):
            width.append(f"({k}:{v})")
        elif k == "hover":
            mode = "touch" if v == "none" else "mouse"
        elif k == "pointer":
            mode = "touch" if v == "coarse" else "mouse"
        elif k in ("max-height", "min-height"):
            drop = True  # výška okna se v náhledu nesimuluje
        elif k == "prefers-reduced-motion":
            keep = True
        else:
            raise SystemExit(f"Neznámá podmínka: {cond}")
    return width, mode, drop, keep


def convert(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"@import[^;]*;", "", css)
    out = []
    for head, body in blocks(css):
        if head.startswith("@font-face"):
            continue
        if head.startswith("@keyframes"):
            out.append(f"{head}{{{body}}}")
            continue
        if head.startswith("@media"):
            width, mode, drop, keep = classify(head)
            if drop:
                continue
            prefix = {None: ".vp", "touch": ".vp-touch", "mouse": ".vp-mouse"}[mode]
            inner = "".join(f"{scope_sel(h, prefix)}{{{units(b)}}}" for h, b in blocks(body))
            if keep:
                out.append(f"{head}{{{inner}}}")
            elif width:
                out.append(f"@container vp {' and '.join(width)}{{{inner}}}")
            else:
                out.append(inner)
            continue
        if head.startswith("@"):
            raise SystemExit(f"Neznámé at-pravidlo: {head}")
        out.append(f"{scope_sel(head, '.vp')}{{{units(body)}}}")
    return "\n".join(out)


if __name__ == "__main__":
    print("\n".join(convert(open(p, encoding="utf-8").read()) for p in sys.argv[1:]))
