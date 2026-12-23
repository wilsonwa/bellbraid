# Bellbraid, the puzzles

A second page, `play.html`. On the first page a pattern rings itself. Here **you** choose which neighbours swap and, from the second chapter, which ribbon goes over. Each row you ring grows the ribbons by one step. When everyone is home you give the ribbons a tug, and they come apart or they don't.

It is for someone who knows neither ringing nor braids. Each level teaches one idea, in one plain sentence before and one after.

## The turn

1. The ribbons hang down the screen. Below them are the bells in their present order, with a gap between each pair of neighbours.
2. Choose swaps. A bell can be in only one swap at a time. At least one swap is needed.
3. Press **Ring**. The new row sounds and the ribbons grow.

**Choosing who goes over.** Take hold of a bell and drag it across its neighbour: *the ribbon you move goes over*. Or tap a gap: first tap, left goes over; second, right goes over; third, no swap. In chapter 1 there is no such choice: a tap means swap or not, and the lower number is drawn on top.

Undo is unlimited and free. There are no lives, timers or scores. A level is **solved** when its goal is met, and marked **in the fewest rows** when the solver proves no shorter way exists.

## Rules and goals, exactly

`rows` begins with rounds (`123…`). Ribbons already in place when a level opens are ordinary changes that cannot be undone; their rows count.

Rules (a change that breaks one is refused, with a reason; nothing is lost):

| Rule | Meaning |
|---|---|
| `noRepeat` | No row twice. The opening rounds does not count until you come back to it. Coming back to rounds ends the ringing: only Undo is possible then. |
| `maxRows` | The most rows you may add. |

Goals (all of a level's goals must hold together, checked after each change you ring):

| Goal | Meaning |
|---|---|
| `row` | The present row is this one. |
| `home` | The present row is rounds. |
| `visit` | These rows have been rung, at any point after the opening. |
| `allRows` | Every possible order has been rung. |
| `braid: loose` | With both ends held still, the ribbons can be straightened. |
| `braid: tangled` | They cannot. |
| `unlinked` | For every pair, crossings with the left ribbon over and with the left ribbon under are equal in number. |
| `looseWithout: [b]` | Take ribbon b away and the rest is loose, for each b listed. |
| `tangledWithout: [b]` | Take ribbon b away and the rest is still tangled, for each b listed. |

Every braid goal comes with `home`; the words loose and tangled are never used before the bells are home.

## Deciding loose or tangled

The first page's matrix check can prove “tangled” but never “loose”, so the game does not use it. Three exact methods are used, each where it fits:

| Where | Method | Why it is safe |
|---|---|---|
| The game | **Handle reduction** (Dehornoy) | Every step is a legal move of the ribbons, so reaching the empty word *shows* they come apart. It always stops, and stopping anywhere else proves they are tangled. |
| The solvers | **Dynnikov coordinates** | The braid acts on whole numbers, and only the trivial braid fixes (0,1,0,1,…). The result is a unique name for the braid, so equal positions can be merged. |
| The tests | **Artin's action on the free group** | A third, unrelated exact test. Slow on long words. |

They were compared on 80,000 random braids on 3 to 6 ribbons, 31,280 of them trivial, with no disagreement. `reference/make_levels.py` repeats a 20,000-braid comparison of the last two every time it runs. On words of about 140 crossings, handle reduction took at most 0.01 s.

**Handle reduction.** Write crossings as signed positions: `+i` left over, `−i` left under. A *handle* is `e·i … −e·i` with no `i` or `i−1` of either sign between. Take the handle that **ends first**. Delete its two ends and replace each `d·(i+1)` between them by `−e·(i+1), d·i, e·(i+1)`. Repeat until there is no handle. Empty means loose. An adjacent pair `+i −i` is simply the shortest handle.

**Taking ribbon b away.** Follow it from its start. Drop the crossings it is part of; lower by one the position of crossings to its right.

## Levels

`reference/make_levels.py` holds the definitions and solves each by exhaustive search, one row at a time, pruning nothing. Its output, `reference/levels.json`, is the authority for definitions and facts; this table is a summary.

*Fewest* is the smallest number of rows added. *Answers* counts different shortest answers. *Luck* is one over the chance that someone choosing evenly among the allowed changes solves it in exactly the fewest rows. **Difficulty** comes from that: `choiceBits = log2(luck)`, then 1 to 5 for bits up to 3, 7, 11, 15 and above.

Luck is measured, but it is not the same as how hard a person finds a level: “There and back” scores 4 yet falls to one simple habit. The page says “by luck, about 1 in N” and shows the five-step mark; it claims no more. The *order* of levels follows the ideas, not the number.

### Chapter 1: Ringing (no over or under yet)

| # | id: title | Bells | Goal and rules | Fewest | Answers | Luck 1 in | Difficulty |
|---|---|---|---|---|---|---|---|
| 1 | `next-door`: Next door | 3 | row 231 | 2 | 1 | 4 | 1 |
| 2 | `no-row-twice`: No row twice | 3 | all 6 rows, home, no repeat | 6 | 2 | 2 | 1 |
| 3 | `two-at-once`: Two at once | 4 | row 4321, at most 4 rows | 4 | 2 | 128 | 2 |
| 4 | `queens`: Queens | 6 | row 135246, at most 2 rows | 2 | 1 | 144 | 3 |
| 5 | `there-and-back`: There and back | 4 | visit 4321, home, no repeat | 8 | 2 | 5,832 | 4 |
| 6 | `every-row`: Every row there is (long; marked optional) | 4 | all 24 rows, home, no repeat | 24 | 10,792 | 473 | 3 |

### Chapter 2: Over and under (three ribbons)

| # | id: title | Already there | Goal and rules | Fewest | Answers | Luck 1 in | Difficulty |
|---|---|---|---|---|---|---|---|
| 7 | `slip-off`: Slip off | 1+ | home, loose | 1 | 1 | 4 | 1 |
| 8 | `hug`: Hug | | home, tangled | 2 | 4 | 4 | 1 |
| 9 | `last-on-first-off`: Last on, first off | 1+ 2- 1+ | home, loose, at most 3 rows | 3 | 1 | 64 | 2 |
| 10 | `short-cut`: Short cut | 2+ 1+ 2+ 1- | home, loose, at most 2 rows | 2 | 1 | 16 | 2 |
| 11 | `other-road`: The other road | 1+ 2+ 1- | home, loose, no repeat | 3 | 1 | 8 | 1 |
| 12 | `keystone`: Keystone | | home; loose without 2, tangled without 1 or 3 | 4 | 8 | 32 | 2 |
| 13 | `six-loose`: Six rows, no tangle | | all 6 rows, home, no repeat, loose | 6 | 12 | 21 | 2 |
| 14 | `the-plait`: The plait | | all 6 rows, home, no repeat, unlinked, tangled | 6 | 4 | 64 | 2 |

### Chapter 3: Four ribbons

| # | id: title | Already there | Goal and rules | Fewest | Answers | Luck 1 in | Difficulty |
|---|---|---|---|---|---|---|---|
| 15 | `four-short-cut`: Short cut for four | 2+ 1-3+ 2- 1+3- 2- | home, loose, at most 3 rows | 3 | 1 | 1,000 | 3 |
| 16 | `four-heights`: Who lies highest? | 1-3+ 2+ 1+3- 2- | home, loose, no repeat | 4 | 1 | 2,304 | 4 |
| 17 | `two-pins`: Two pins | 1+3+ 2- | visit 4321, home, no repeat, unlinked; loose without 2 or 3, tangled without 1 or 4 | 6 | 1 | 110,592 | 5 |
| 18 | `all-for-one`: All for one | 2- 1+3+ 2- 1+3+ 2+ | home, tangled, at most 5 rows; loose without any one | 5 | 1 | 100,000 | 5 |

### The turning point

Levels 13 and 14 are the reason for the game. Going once round all six rows, each pair of ribbons meets twice, so 64 ways to choose over and under each way round. “Unlinked” means the same one of the pair is on top both times: one ribbon *beats* the other.

- If the beating is a **line** (1 beats 2 beats 3), each ribbon lies at its own height and all comes apart. Six lines, two directions: the 12 answers of level 13.
- If it is a **circle** (1 beats 2, 2 beats 3, 3 beats 1: rock, paper, scissors), it is the hair plait. Two circles, two directions: the 4 answers of level 14.

This is the first page's Layered and Woven, found by hand. Level 16 asks the player to read a line of four; level 17 to build two overlapping circles.

## Words on the page

Use these as written. *Before* is shown at the start, *hint* on request, *after* when solved in the fewest rows. Some of the *after* lines are only true of the shortest answers, so a longer one gets “Solved. It can be done in N rows.” instead.

| id | Before | Hint | After |
|---|---|---|---|
| `next-door` | Bells may only swap with a neighbour. Walk bell 1 to the far end. | Swap 1 with whoever is on its right. Then again. | Listen: the highest bell went from first to last. |
| `no-row-twice` | Ring every order of three bells, none twice, and finish where you began. | After the first swap there is always only one new way to go. | Six orders, and you heard them all. Home sounds like a scale running down. |
| `two-at-once` | Two pairs can swap in the same row. Turn the bells right round in four rows. | Swap both outside pairs, then the middle pair. Repeat. | Six swaps in four rows. |
| `queens` | Ringers love this row: odds, then evens. Reach 135246 in two rows. | Work backwards: which pairs are out of order? | Ringers call this row Queens. |
| `there-and-back` | Turn the bells right round, then bring them home, with no row twice. | Whatever took you there, keep doing it. | You have rung Plain Hunt, the first pattern most ringers learn. |
| `every-row` | Four bells have 24 orders. Ring them all, none twice, and come home. | Do not leave a row with all its neighbours used. The grid shows what is left. | All 24. Ringers call that an extent. |
| `slip-off` | Ribbon 1 went over ribbon 2. Swap them back so they come apart. | The ribbon you drag goes over. Which one was on top? | Same ribbon on top both times, so it just lifts off. |
| `hug` | Now bring everyone home so that they cannot come apart. | Let a different ribbon go over the second time. | Each went over once, so they are wound round each other. |
| `last-on-first-off` | Undo this tangle in three rows. | Start with the last crossing. Keep the same ribbon on top. | Last on, first off, like shoes and socks. |
| `short-cut` | Four crossings to undo, but only two rows to do it. | Ribbons 2 and 3 have met twice. Who was on top each time? | 2 was on top of 3 both times, so those crossings came to nothing. Only ribbon 1 had to come back. |
| `other-road` | Bring them home loose, without ringing any row twice. So no going back the way you came. | Which ribbon is on top of both others? Keep it there. | Two roads, same tangle, as long as each ribbon keeps its height. |
| `keystone` | Make ribbon 2 hold the other two. Take 2 away and they fall free; take away 1 or 3 and there is still a tangle. | Wind 2 round one neighbour, come home, then the other. | Ribbon 2 is linked to both. They are not linked to each other. |
| `six-loose` | Ring all six rows, and still have it come apart. | Give every ribbon its own height. | Each pair met twice, and the same ribbon was on top both times. |
| `the-plait` | All six rows. No two ribbons linked, yet the three will not come apart. | Rock, paper, scissors. | 1 beats 2, 2 beats 3, 3 beats 1, or the other way about. You have made the hair plait. |
| `four-short-cut` | Five rows of tangle, three rows to undo it. | Compare the first row of the tangle with the last. | The two ends undid each other once the middle slid aside. |
| `four-heights` | Bring them home loose, without ringing any row twice. | Every pair has met once. Put the four in order, top to bottom. | 3 over 2 over 1 over 4. |
| `two-pins` | No two linked. Take away 2 or 3 and the rest falls apart; take away 1 or 4 and it does not. | You need two circles of three. Both contain 2 and 3. | 1 beats 2 beats 3 beats 1, and 2 beats 3 beats 4 beats 2. |
| `all-for-one` | Four ribbons that will not come apart. Take any one away, and the other three fall loose. Five rows to go. | Try the same swaps again, in the same order. What must change? | All four hold, or none do. |

“Tangled” and “loose” always mean with both ends held still. Say so in the page's help, with a sentence on how the game knows. Do not say anything about joining the ends of level 18 into loops: that has not been checked.

## Feedback

- **Each row sounds** as it is rung, highest to lowest when home. Home is recognisable by ear.
- **Refused:** no bell sounds. The offending bells shake (not under reduced motion) and one line says why: “213 has been rung already.”
- **Goals are chips** that fill in as they come true: “Home”, “No row twice”, “Comes apart”, “At most 3 rows: 2 left”. Until home, braid chips read “when home”.
- **Home but not solved:** the ribbons are tugged at once, so the player sees the answer, and one line names what is missing. Any press carries on.
- **Solved:** the whole piece is played back quickly with the ribbons lighting row by row (any press skips), then the tug. If it comes apart, the last row is left ringing; if it holds, the bells are damped.
- **Take one away** (levels 12, 14, 17, 18, when home): choose a bell, its ribbon fades, the rest is tugged, a sentence says what happened, and it comes back.
- **Pairs** (levels 14 and 17): one small mark per pair, “1–2 level” or “1–2 off by one”. Until home this is a running count, and is labelled so.
- **Rows grid** (levels 2, 6, 13, 14): all orders, the rung ones lit.
- **Hints:** first the words, then “Show the next change”, taken from the stored answer. If the player has left that answer's path, it offers to go back to where they parted. It never moves without being asked.

Everything said by sound or colour is also said in words or numbers.

## Phone and desktop

- **Phone (from 360 × 640):** no page scrolling while playing. From top: a slim bar (level list, title, sound), the sentence, the chips, the ribbons taking all remaining height, the bells and gaps, then Undo, **Ring**, Hint. Targets are at least 44 px; with six bells at 360 px the gap buttons may overlap the discs' outer edges but not each other. Dragging a bell must not scroll the page; dragging the ribbons scrolls them.
- **Desktop:** ribbons left, everything else right, as on the first page.
- The chosen swaps appear at once as a faint next step on the ribbons, crossing the right way, so over and under is seen before it is rung.
- **Keyboard:** left and right move between gaps, Space cycles a gap, Enter rings, Backspace undoes. The same is reachable with Tab and buttons alone.
- **Screen reader:** gap buttons speak their state (“1 and 2: 1 goes over”); each row, refusal and result is announced once.
- **Level list:** three chapters, all levels open from the start, solved and fewest-rows marks, difficulty and luck.
- Progress is kept in the browser only. If storage is refused, the game plays the same.
- Links: `play.html#level=the-plait`. An unknown level opens the list with a short message.

## Scope

In: the 18 levels, the above, a link each way between the two pages.

Not in: a level editor, daily or random puzzles, matching a row by ear, accounts, network requests, more than six bells, changes to the first page beyond the link.

Ideas for later: generated untangling puzzles (the solver is quick enough for three and four ribbons); a level played by ear with the numbers available on request; using handle reduction on the first page, so that it never has to answer “cannot tell”; playing the tug as the actual reduction, step by step.
