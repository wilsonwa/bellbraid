#!/usr/bin/env python3
"""Independent oracle for the test vectors (standard library only).

Deliberately separate from the JavaScript engine: do not port one to the other.
Usage: python3 reference/make_vectors.py > reference/vectors.json
"""
import itertools, json

NAMES = "1234567890ET"
P = 1_000_000_007  # Burau matrices are evaluated modulo P at t = T
T = 123_457

# name: (stage, one lead written out in full, no symmetry shorthand)
METHODS = {
    "Plain Hunt on Three": (3, "3.1"),
    "Plain Hunt on Four": (4, "x.14"),
    "Plain Bob Minimus": (4, "x.14.x.14.x.14.x.12"),
    "Plain Bob Doubles": (5, "5.1.5.1.5.1.5.1.5.125"),
    "Grandsire Doubles": (5, "3.1.5.1.5.1.5.1.5.1"),
    "Stedman Doubles": (5, "3.1.5.3.1.3.1.3.5.1.3.1"),
    "Plain Bob Minor": (6, "x.16.x.16.x.16.x.16.x.16.x.12"),
    "Cambridge Surprise Minor": (6, "x.36.x.14.x.12.x.36.x.14.x.56.x.14.x.36.x.12.x.14.x.36.x.12"),
}

def swaps(tok, n):
    places = set() if tok == "x" else {NAMES.index(c) + 1 for c in tok}
    out, i = [], 1
    while i <= n:
        if i in places: i += 1
        else:
            assert i + 1 <= n and i + 1 not in places, (tok, n)
            out.append(i); i += 2
    return out  # 1-based left positions of swapping pairs

def apply(row, sw):
    r = list(row)
    for i in sw: r[i-1], r[i] = r[i], r[i-1]
    return tuple(r)

def ring(n, toks):
    row = tuple(range(1, n+1)); rows = [row]; crossings = []
    for t in toks:
        sw = swaps(t, n)
        for i in sw: crossings.append((i, row[i-1], row[i]))
        row = apply(row, sw); rows.append(row)
    return rows, crossings

def sign(rule, c):
    """+1 = the strand on the left passes over."""
    i, l, r = c
    return (1 if i % 2 else -1) if rule == "woven" else (1 if l < r else -1)

def mul(a, b): return [[sum(x*y for x, y in zip(r, c)) % P for c in zip(*b)] for r in a]

def burau_is_identity(n, crossings, rule, t=T):
    ti = pow(t, -1, P)
    eye = [[int(i == j) for j in range(n)] for i in range(n)]
    m = eye
    for c in crossings:
        g = [r[:] for r in eye]; i = c[0]-1
        if sign(rule, c) > 0: g[i][i], g[i][i+1], g[i+1][i], g[i+1][i+1] = (1-t) % P, t, 1, 0
        else: g[i][i], g[i][i+1], g[i+1][i], g[i+1][i+1] = 0, 1, ti, (1-ti) % P
        m = mul(m, g)
    return m == eye

def linking(crossings, rule, n):
    d = {f"{a}-{b}": 0 for a, b in itertools.combinations(range(1, n+1), 2)}
    for c in crossings: d["%d-%d" % tuple(sorted(c[1:]))] += sign(rule, c)
    assert all(v % 2 == 0 for v in d.values())
    return {k: v//2 for k, v in d.items()}

def cycles(p):
    seen, k = set(), 0
    for i in range(1, len(p)+1):
        if i not in seen:
            k += 1
            while i not in seen: seen.add(i); i = p[i-1]
    return k

def s(row): return "".join(NAMES[b-1] for b in row)

def main():
    out = {}
    for name, (n, lead) in METHODS.items():
        one = lead.split("."); toks = one[:]; rounds = tuple(range(1, n+1))
        while ring(n, toks)[0][-1] != rounds: toks += one
        rows, cr = ring(n, toks)
        head = ring(n, one)[0][-1]
        out[name] = {
            "stage": n, "lead": lead, "leadLength": len(one), "leadHead": s(head),
            "leadsInCourse": len(toks)//len(one), "courseLength": len(toks),
            "trueCourse": len(set(rows[1:])) == len(rows)-1,
            "firstRows": [s(r) for r in rows[:9]], "crossings": len(cr),
            "closureComponentsOneLead": cycles(head),
            "woven": {"linking": linking(cr, "woven", n), "burauIsIdentity": burau_is_identity(n, cr, "woven")},
            "layered": {"linking": linking(cr, "layered", n), "burauIsIdentity": burau_is_identity(n, cr, "layered")},
        }
    print(json.dumps(out, indent=1))

if __name__ == "__main__": main()
