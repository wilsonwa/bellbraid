#!/usr/bin/env python3
"""Independent oracle for the puzzle levels (standard library only).

Holds the level definitions, solves every one exhaustively, and prints them with the
facts the game may state. Deliberately separate from the JavaScript: do not port one to
the other. GAME.md defines the rules, goals and facts.
Usage: python3 reference/make_levels.py > reference/levels.json      (about a minute)
       python3 reference/make_levels.py --self-test                  (braid tests only)
"""
import itertools, json, math, random, sys
from fractions import Fraction

# A change is written as its swaps from left to right: "1+3-" swaps places 1-2 with the
# left ribbon over, and places 3-4 with the left ribbon under. In ringing levels
# (choose = False) the lower bell always goes over and changes are written "13".
LEVELS = [
    dict(id="next-door", bells=3, choose=False, start=[], goal=dict(row="231")),
    dict(id="no-row-twice", bells=3, choose=False, start=[], noRepeat=True,
         goal=dict(home=True, allRows=True)),
    dict(id="two-at-once", bells=4, choose=False, start=[], maxRows=4, goal=dict(row="4321")),
    dict(id="queens", bells=6, choose=False, start=[], maxRows=2, goal=dict(row="135246")),
    dict(id="there-and-back", bells=4, choose=False, start=[], noRepeat=True,
         goal=dict(home=True, visit=["4321"])),
    dict(id="every-row", bells=4, choose=False, start=[], noRepeat=True,
         goal=dict(home=True, allRows=True)),

    dict(id="slip-off", bells=3, choose=True, start=["1+"], goal=dict(home=True, braid="loose")),
    dict(id="hug", bells=3, choose=True, start=[], goal=dict(home=True, braid="tangled")),
    dict(id="last-on-first-off", bells=3, choose=True, start=["1+", "2-", "1+"], maxRows=3,
         goal=dict(home=True, braid="loose")),
    dict(id="short-cut", bells=3, choose=True, start=["2+", "1+", "2+", "1-"], maxRows=2,
         goal=dict(home=True, braid="loose")),
    dict(id="other-road", bells=3, choose=True, start=["1+", "2+", "1-"], noRepeat=True,
         goal=dict(home=True, braid="loose")),
    dict(id="keystone", bells=3, choose=True, start=[],
         goal=dict(home=True, looseWithout=[2], tangledWithout=[1, 3])),
    dict(id="six-loose", bells=3, choose=True, start=[], noRepeat=True,
         goal=dict(home=True, allRows=True, braid="loose")),
    dict(id="the-plait", bells=3, choose=True, start=[], noRepeat=True,
         goal=dict(home=True, allRows=True, unlinked=True, braid="tangled")),

    dict(id="four-short-cut", bells=4, choose=True, start=["2+", "1-3+", "2-", "1+3-", "2-"],
         maxRows=3, goal=dict(home=True, braid="loose")),
    dict(id="four-heights", bells=4, choose=True, start=["1-3+", "2+", "1+3-", "2-"],
         noRepeat=True, goal=dict(home=True, braid="loose")),
    dict(id="two-pins", bells=4, choose=True, start=["1+3+", "2-"], noRepeat=True,
         goal=dict(home=True, visit=["4321"], unlinked=True, looseWithout=[2, 3],
                   tangledWithout=[1, 4])),
    dict(id="all-for-one", bells=4, choose=True, start=["2-", "1+3+", "2-", "1+3+", "2+"], maxRows=5,
         goal=dict(home=True, braid="tangled", looseWithout=[1, 2, 3, 4])),
]
STARS = [3, 7, 11, 15]  # difficulty 1 to 5: how many of these the choice bits exceed

# ---------- braids ----------
# Dynnikov coordinates: the braid group acts on integer vectors by these formulas, and only
# the trivial braid fixes (0,1,0,1,...). So the image of that vector names a braid uniquely.
up = lambda x: max(x, 0)
dn = lambda x: min(x, 0)
def origin(n): return (0, 1) * n

def cross(v, i, s):
    a, b, c, d = v[2*i-2:2*i+2]
    if s > 0:
        z = a - dn(b) - c + up(d)
        w = (a + up(b) + up(up(d) - z), d - up(z), c + dn(d) + dn(dn(b) + z), b + up(z))
    else:
        z = a + dn(b) - c - up(d)
        w = (a - up(b) - up(up(d) + z), d + dn(z), c - dn(d) - dn(dn(b) - z), b - dn(z))
    return v[:2*i-2] + w + v[2*i+2:]

def act(v, word):
    for i, s in word: v = cross(v, i, s)
    return v

def artin_trivial(word, n):
    """Second, unrelated exact test: Artin's action on the free group. Slow on long words."""
    def red(v):
        out = []
        for x in v:
            if out and out[-1] == -x: out.pop()
            else: out.append(x)
        return out
    inv = lambda v: [-x for x in reversed(v)]
    im = [[k] for k in range(1, n + 1)]
    for i, s in word:
        a, b = im[i-1], im[i]
        im[i-1], im[i] = (red(a + b + inv(a)), a) if s > 0 else (b, red(inv(b) + a + b))
    return all(im[k] == [k + 1] for k in range(n))

def without(word, bell):
    """The word left when one ribbon is taken away. Bells start in rounds."""
    out, at = [], bell
    for i, s in word:
        if i == at: at += 1
        elif i + 1 == at: at -= 1
        else: out.append((i - (i > at), s))
    return out

def self_test():
    rng = random.Random(1)
    trivial = 0
    for n in (3, 4, 5, 6):
        for _ in range(5000):
            pick = lambda k: [(rng.randint(1, n-1), rng.choice((1, -1))) for _ in range(k)]
            w = pick(rng.randint(0, 12))
            if rng.random() < .6:  # trivial by construction, sometimes spoiled
                w = []
                for _ in range(rng.randint(1, 3)):
                    i, s, u, p = rng.randint(1, n-2), rng.choice((1, -1)), pick(2), rng.randint(0, len(w))
                    rel = [(i, s), (i+1, s), (i, s), (i+1, -s), (i, -s), (i+1, -s)]
                    w = w[:p] + u + rel + [(a, -b) for a, b in reversed(u)] + w[p:]
                if rng.random() < .3:
                    p = rng.randrange(len(w)); w[p] = (w[p][0], -w[p][1])
            a = act(origin(n), w) == origin(n)
            assert a == artin_trivial(w, n), (n, w)
            trivial += a
    return f"20000 words, two exact tests agree, {trivial} trivial"

# ---------- game ----------
def swap_sets(n, i=1):
    if i >= n: return [()]
    return swap_sets(n, i + 1) + [(i,) + r for r in swap_sets(n, i + 2)]

class Game:
    def __init__(self, lv):
        self.lv, self.n, self.goal = lv, lv["bells"], lv["goal"]
        self.home = tuple(range(1, self.n + 1))
        self.sets = [s for s in swap_sets(self.n) if s]
        self.no_repeat, self.choose = lv.get("noRepeat", False), lv["choose"]
        g = self.goal
        self.taken = sorted(set(g.get("looseWithout", []) + g.get("tangledWithout", [])))
        self.targets = [tuple(map(int, t)) for t in g.get("visit", [])]
        self.need = math.factorial(self.n) if g.get("allRows") else 0

    # state: row, rows rung (or only what the goals need), braid, link sums, reduced braids
    def initial(self):
        s = (self.home, frozenset(), origin(self.n) if self.choose else None,
             (0,) * (self.n * (self.n - 1) // 2) if self.goal.get("unlinked") else None,
             tuple((b, origin(self.n - 1)) for b in self.taken))
        for text in self.lv["start"]:
            s = self.ring(s, [(int(text[k]), 1 if text[k+1] == "+" else -1) for k in range(0, len(text), 2)])
            assert s, "illegal start"
        return s

    def ring(self, s, change):
        """The next state, or None if the change is refused."""
        row, rung, braid, links, less = s
        if self.no_repeat and row == self.home and rung: return None  # finished
        new = list(row)
        for i, _ in change: new[i-1], new[i] = new[i], new[i-1]
        new = tuple(new)
        if self.no_repeat and new in rung: return None
        if self.no_repeat or self.need or new in self.targets: rung = rung | {new}
        if braid is not None: braid = act(braid, change)
        if links is not None:
            links = list(links)
            pairs = list(itertools.combinations(self.home, 2))
            for i, sg in change: links[pairs.index(tuple(sorted(row[i-1:i+1])))] += sg
            links = tuple(links)
        out = []
        for b, v in less:
            at = row.index(b) + 1
            for i, sg in change:
                if i != at and i + 1 != at: v = cross(v, i - (i > at), sg)
            out.append((b, v))
        return new, rung, braid, links, tuple(out)

    def won(self, s):
        row, rung, braid, links, less = s
        g, less = self.goal, dict(less)
        base = origin(self.n - 1)
        return ((not g.get("home") or row == self.home)
                and ("row" not in g or row == tuple(map(int, g["row"])))
                and all(t in rung for t in self.targets)
                and len(rung) >= self.need
                and ("braid" not in g or (braid == origin(self.n)) == (g["braid"] == "loose"))
                and (links is None or not any(links))
                and all(less[b] == base for b in g.get("looseWithout", []))
                and all(less[b] != base for b in g.get("tangledWithout", [])))

    def choices(self):
        if not self.choose:
            return [tuple((i, 1) for i in s) for s in self.sets]
        return [tuple(zip(s, e)) for s in self.sets for e in itertools.product((1, -1), repeat=len(s))]

    def write(self, change):
        return "".join(f"{i}{'' if not self.choose else '+' if s > 0 else '-'}" for i, s in change)

def solve(lv):
    """Every shortest solution, by exhaustive search one row at a time. Nothing is pruned."""
    g = Game(lv)
    start = g.initial()
    assert not g.won(start), lv["id"]
    layer = {start: (1, Fraction(1), ())}  # state: ways here, chance of random play being here, one way
    choices = g.choices()
    for par in range(1, 31):
        nxt, wins, luck, first = {}, 0, Fraction(0), None
        for s, (ways, chance, path) in layer.items():
            legal = [(c, t) for c in choices if (t := g.ring(s, c))]
            for c, t in legal:
                p = chance / len(legal)
                if g.won(t):
                    wins += ways; luck += p
                    way = path + (g.write(c),)
                    first = min(first or way, way)
                elif t in nxt:
                    w, q, old = nxt[t]
                    nxt[t] = (w + ways, q + p, min(old, path + (g.write(c),)))
                else:
                    nxt[t] = (ways, p, path + (g.write(c),))
        if wins:
            assert par <= lv.get("maxRows", par), f"{lv['id']}: needs {par} rows"
            bits = round(-math.log2(luck), 1)
            return dict(par=par, solutions=wins, luckOneIn=round(1 / luck), choiceBits=bits,
                        difficulty=1 + sum(bits > x for x in STARS), solution=list(first))
        layer = nxt
        assert layer, f"{lv['id']}: no solution"
    raise AssertionError(f"{lv['id']}: no solution in 30 rows")

if __name__ == "__main__":
    print(self_test(), file=sys.stderr)
    if "--self-test" not in sys.argv:
        only = [a for a in sys.argv[1:]]
        out = []
        for lv in LEVELS:
            if only and lv["id"] not in only: continue
            facts = solve(lv)
            print(lv["id"], facts, file=sys.stderr, flush=True)
            out.append({**lv, "facts": facts})
        print(json.dumps(out, indent=1))
