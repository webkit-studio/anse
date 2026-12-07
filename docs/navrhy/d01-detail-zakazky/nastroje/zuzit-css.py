"""Scope minified app CSS to a fixed viewport: .vp-desk (1440x900) / .vp-mob (390x844).
Media queries are evaluated for that viewport, vw/vh become px, selectors get the scope prefix."""
import re, sys

def blocks(css):
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find('{', i)
        if j < 0: break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while depth:
            c = css[k]
            if c == '{': depth += 1
            elif c == '}': depth -= 1
            elif c in '"\'':
                k = css.index(c, k + 1)
            k += 1
        out.append((head, css[j + 1:k - 1]))
        i = k
    return out

def split_sel(s):
    parts, depth, cur = [], 0, ''
    for ch in s:
        if ch == '(': depth += 1
        if ch == ')': depth -= 1
        if ch == ',' and depth == 0:
            parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    return [p.strip() for p in parts]

def media_ok(q, W, H, mobile):
    q = q.replace('@media', '').strip()
    for alt in q.split(','):
        ok = True
        for cond in re.findall(r'\(([^)]*)\)', alt):
            k, _, v = [x.strip() for x in cond.partition(':')]
            if k == 'min-width': ok &= W >= float(v[:-2])
            elif k == 'max-width': ok &= W <= float(v[:-2])
            elif k == 'max-height': ok &= H <= float(v[:-2])
            elif k == 'hover': ok &= (v == 'none') == mobile
            elif k == 'pointer': ok &= (v == 'coarse') == mobile
            elif k == 'prefers-reduced-motion': ok = False
            else: ok = False
        if ok: return True
    return False

def scope(css, cls, W, H, mobile):
    css = re.sub(r'@font-face\{[^}]*\}', '', css)
    css = re.sub(r'(-?[\d.]+)d?vh', lambda m: f'{float(m.group(1))*H/100:.2f}px', css)
    css = re.sub(r'(-?[\d.]+)vw', lambda m: f'{float(m.group(1))*W/100:.2f}px', css)
    out = []
    def emit(head, body):
        sels = []
        for s in split_sel(head):
            s2 = re.sub(r'^(:root|html|body)\b', '', s).strip()
            sels.append(f'.{cls}' + (' ' + s2 if s2 else '') if not s.startswith(('html','body',':root')) or True else s)
        out.append(','.join(sels) + '{' + body + '}')
    for head, body in blocks(css):
        if head.startswith('@media'):
            if media_ok(head, W, H, mobile):
                for h2, b2 in blocks(body): emit(h2, b2)
        elif head.startswith('@'):
            out.append(head + '{' + body + '}')
        else:
            emit(head, body)
    return '\n'.join(out)

src = open(sys.argv[1]).read()
res = scope(src, 'vp-desk', 1440, 900, False) + '\n' + scope(src, 'vp-mob', 390, 844, True)
# keyframes are emitted twice; harmless
open(sys.argv[2], 'w').write(res)
print(len(res))
