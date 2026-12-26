# Project Memory

## 2026-08-12 — Splendor visual/audio overhaul: SVG + synthesized sound over licensed assets

**Decided:** Rebuild Splendor's gem tokens, development cards, and noble
cards as original inline SVG (faceted gem-cut geometry, paper-grain card
texture, vector medallion) rather than sourcing artwork, and add sound via
a small synthesized Web Audio engine rather than licensed/recorded SFX
files. Sound triggers off a diff of the server-authoritative `GameState`
(not just local click handlers) so both players hear the table react to
each other's moves. Mute toggle in the turn bar, persisted to
`localStorage`.

**Why:** Splendor is a commercial licensed board game — reusing real
Splendor artwork or photographed chip/card assets would be an IP risk.
Staying in SVG/CSS + synthesized audio requires no asset sourcing or
licensing pipeline and keeps the client a single static bundle (no
`public/` assets folder needed).

**Rejected:**
- *CSS-only enhancement (gradients/shadows, no SVG rewrite)* — faster, but
  flat gradients can't produce real facet/light-plane variation, which is
  the actual "lifelike gem" payoff.
- *Full production (licensed art + recorded SFX + drag physics)* — highest
  fidelity ceiling, but introduces external asset licensing as a
  dependency and was deferred until we see whether the SVG+synth approach
  isn't enough. Kept as the fallback option if the current pass reads as
  insufficient.

**How to apply:** If further visual work is requested on Splendor, extend
the existing `GemFace` component (shared facet artwork used by both the
gem bank tokens and the card mini-icons) rather than introducing a second
gem-rendering approach. If sound needs richer texture than oscillator/
noise synthesis can provide, that's the trigger to revisit the "Full
Production" option this decision deferred.

Branch: `splendor-tactile-refresh`, PR #1.

## 2026-08-13 — Card layout matched to the real game; art stays original

**Decided:** Rebuild `DevelopmentCard` and add a real `CardBack` so cards
match the real Splendor card *structure* — full-bleed illustration with
points/gem-icon overlaid and cost chips stacked bottom-left (front), and a
tier-colored back with an emblem + dot count for deck piles (previously
just a bordered count box) — using original vintage-engraving-style
vignettes (`CardArt`): duotone silhouette scenes keyed to tier (bust
portraits / trade scenes / grand architecture) and tinted per gem color,
variant chosen deterministically from the card's id.

**Why:** The user compared the app directly against a photo of the real
physical cards and it read as schematic. The layout/composition (picture
area + corner stats + stacked cost chips; tier-coded back with dots) is a
generic trading-card convention, not protectable expression, so it can be
matched exactly. The specific photographed portraits/scenes on the real
cards can't be — original art was required there.

**Rejected** (see the 3-option menu offered to the user):
- *Trade-good motif icons* (flat woodcut-style resource icons instead of
  people/scenes) — sidesteps portraiture entirely but reads less like the
  reference photo's "old print" feel.
- *Abstract atmosphere only* (gradient/grain wash, no figures) — fastest,
  zero resemblance risk, but too far from "looks like the real cards."
- User picked vintage engraving vignettes as the closest match to the
  reference while staying original.

**How to apply:** New tier/category or color added to the game → extend
`CardArt`'s `PALETTE`/`SCENES` tables rather than starting a new art
system. If two variants per category starts feeling repetitive across a
full 40-card tier, that's the point to add a third variant rather than
switch approaches.

Branch: `splendor-card-art`.

## 2026-08-13 — Harmonies added as a third game, Phase 1 (engine + plain UI)

**Decided:** Build Harmonies following the exact pattern Spirit Island
established: `shared/src/harmonies/{h-types,h-data,h-engine,index}.ts`
(pure-function reducer, `applyHAction` — not `applyAction`, which collides
with Splendor's export from the shared barrel), `gameType: 'harmonies'` +
`hGameState` on `Room`, parallel `h_start_game`/`h_action` socket events,
`hGameStore.ts` client store, and `client/src/components/Harmonies/` with
`HLobbyScreen`/`HBoard`/`HGameOver`. Scoped as Phase 1 of 3 (engine
correctness with plain CSS; 3D-look board/chips and animal-card art are
later phases) per the user's explicit choice on how to pace this build.

**Why:** Harmonies didn't exist in the codebase at all — this needed a full
rules engine from scratch, not a visual pass on existing code. Matching
the established third-party-game-addition pattern (rather than inventing a
new one) keeps the codebase consistent and was verified against the actual
Spirit Island source before starting.

**Rules fidelity — what's confirmed vs. assumed** (cross-checked against
multiple public rules summaries, not the official rulebook PDF directly,
since it wasn't accessible):
- Confirmed with high confidence: central-board drafting (5 spaces × 3
  tokens), 6 token colors and their stacking rules (blue/yellow
  single-layer, grey-on-grey mountains height ≤3, green-on-brown trees
  height ≤3, red-on-{grey,brown,red} buildings height ≤2), scoring
  formulas for trees/mountains (1/3/7 by height), fields (flat 5/group,
  ≥2 contiguous), buildings (flat 5, needs ≥3 distinct adjacent colors),
  end-game triggers (pouch exhausted at refill, or ≤2 empty personal-board
  spaces) with round-completion wraparound.
- **Original/invented, not from the real game:** the personal board's
  hex-grid outline (a radius-2 hexagon, 19 cells — the real board's exact
  shape wasn't findable), the token pool's exact per-color counts, and the
  entire Animal Card roster (14 starter cards — names, habitat patterns,
  and point tracks are all made up; the real game's ~40+ cards and their
  specific patterns/art aren't available to reproduce).
- **Flagged as genuinely ambiguous** in `h-types.ts` next to
  `AnimalCardDef.track`: whether an animal card's score decays with each
  cube placed (implemented) or stays flat until full completion then
  drops to 0 (the alternative reading of "score the topmost uncovered
  slot" — this is the interpretation that would explain why over-matching
  a card is sometimes described as a trap). Worth verifying against a real
  rulebook copy if it matters.
- River scoring's exact low-end per-token rate (first 6 tokens) was also
  not confirmed; implemented as 1pt/token up to 6, 4pt/token beyond.

**Bug caught during verification, fixed same pass:** `endTurn` originally
only checked `pendingTokens.length === 0`, which is true both before
drafting AND after placing all 3 tokens — letting a player pass an entire
turn with zero actions. Added a `hasDraftedThisTurn` flag, reset per turn.
Caught by actually playing the game in-browser, not by code review.

**How to apply:** Card content and board shape are cheap to revise later —
they're plain data in `h-data.ts`, the engine doesn't hardcode assumptions
about either. If Phase 2/3 visual work reveals the 19-cell board reads too
small/large in practice, resize `PERSONAL_BOARD_CELLS`' radius there, not
in the engine.

Branch: `harmonies-engine`.

## 2026-08-14 — Harmonies rules audit: Animal Card mechanic was backwards, plus 3 other real bugs

**Decided:** Do a second, much deeper rules research pass (the user reported gameplay "doesn't work like the actual game") and fix everything found, rather than patch symptoms. Found a confirmed, well-sourced rule I'd gotten fundamentally wrong in the Phase 1 build, plus three enforcement gaps.

**The big one — Animal Card cubes work in reverse of what Phase 1 implemented:**
- Real rule: taking a card immediately places a cube on *every* one of its scoring spaces (card starts fully covered, scoring 0). Each successful habitat match moves the **bottom-most** cube from the card onto a specific board hex (permanently occupying it — "cannot place a token on a space occupied by an Animal cube"), uncovering the next space up. Score = whatever the topmost still-*un*covered space shows. Net effect: 0 matches scores 0, full completion scores the card's best value. A completed card also stops counting against the 4-card limit.
- Phase 1 had this precisely backwards: modeled cubes as accumulating *onto* the board with no board-occupation effect, and scored the *first* match as best, decaying toward 0 — the opposite incentive structure, and it never blocked re-using a matched hex.
- Rewrote as: `PlayerAnimalCard.cubesRemainingOnCard` (starts at `track.length`, counts down), `HPlayerState.cubedHexes` (blocks `placeToken`), `cubeCellIndex` on each card definition (which habitat cell receives the cube — all 14 starter cards use index 0 by convention). Score formula: `matches === 0 ? 0 : track[track.length - matches]`. Verified the full 0→1→2→full progression via direct engine script against `computeScore`.

**Three enforcement gaps, none of which threw an error before (silently allowed):**
1. `takeTokens` had no per-turn guard — a player could draft a *second* (or third...) batch of 3 tokens in the same turn after placing the first. This is likely what "number of chips to take" in the report was pointing at.
2. `takeAnimalCard` had no per-turn guard either, despite "once per turn" being explicit in every source.
3. The 4-card-limit check counted *all* held cards including completed ones, so it never actually freed up as designed (moot until the cube-mechanic rewrite above made "completed" a real state).

**Also found and fixed, unrelated to rules but blocking verification:** a real connection race in `App.tsx`/`socket.ts` — the server emits `player_id` immediately on connect, which can arrive before React's `useEffect` attaches its listener, leaving `playerId` null and making the host see "waiting for host to start" in their own room. Fixed by buffering the first `player_id` at module scope in `socket.ts` (registered synchronously, before any network round-trip can complete) and having `App.tsx` consume the buffered value on mount. Pre-existing, not Harmonies-specific — just never surfaced before because the timing usually resolves in React's favor.

**Why this happened:** Phase 1's rules research (previous session) relied on a handful of web-search snippets and didn't cross-check the Animal Card mechanic specifically — the description of "topmost space without a cube" is genuinely easy to misread in the direction Phase 1 took it. This session fetched multiple independent how-to-play sources specifically for the turn structure and card mechanics and cross-confirmed before touching code.

**How to apply:** Any future engine change to Animal Cards must preserve the invariant that `cubedHexes` entries are permanent (never removed) and that `cubesRemainingOnCard` only counts down, never up. If new cards are added to `h-data.ts`, `cubeCellIndex` must point at a habitat cell that's sensible to occupy permanently (avoid making it a cell likely needed for many other cards' overlapping patterns).

Branch: `harmonies-rules-fix`.

## 2026-08-14 — Harmonies Phase 2: 3D-look board and chips

**Decided:** Built the 3D-look visuals per the plan chosen earlier (CSS/SVG
faux-isometric, no new 3D-rendering dependency). Three new components:
- `HexToken` — a hex-coin token for loose/central-board/pending display:
  a darker beveled rim behind a glossy radial-gradient top face. Modeled on
  Splendor's `GemFace` (same "polished token" technique) but in matte
  natural tones instead of gem-cut facets, since Harmonies pieces are
  wood/stone/clay, not jewels.
- `HexTile` — a flat-top hex rendered as a raised block: SVG top face plus
  a darker extruded "skirt" along the three front-facing edges, faking a 3D
  prism without any real 3D transform on the board (hit-testing stays
  simple — cells are still ordinary flat DOM elements). Cells are painted
  back-to-front (sorted by y) so each tile's skirt is correctly occluded by
  whatever sits in front of it.
- `TokenPiece` — original low-poly, flat-shaded (light-left/dark-right)
  pieces sitting on top of a `HexTile`: pine-tree cones and rocky mountain
  peaks that grow taller with stack height, a house-on-a-base for
  buildings, a glossy flat disc for water, subtle furrow lines for fields,
  and a wood stump for an uncapped brown filler. A small gold marker
  overlays pieces that have an Animal cube on them.

**Why:** This is where "the 3D map" payoff actually shows up — Phase 1's
plain colored squares worked but didn't look like anything. Reusing the
gem-facet *technique* (not the literal look) for loose tokens keeps visual
language consistent across games while fitting Harmonies' different
material (nature pieces vs. jewels). Low-poly flat-shading for the placed
pieces was chosen over gradient-based shading because it reads clearly at
small size and composes well with the extruded hex-tile silhouette style.

**Bug found and fixed during this pass (real UX bug, not just testing
friction):** `handlePlaceToken` cleared the armed color selection
immediately after emitting the placement action, before knowing whether
the server would accept it. If a placement was illegal (e.g., stacking a
second green directly on a green — trees are capped once green is
placed), the token stayed in hand but the UI looked like nothing was
selected, silently forcing a re-select on every misclick. Fixed by not
clearing the selection optimistically — it now only clears via the
existing reset-on-new-state effect, which only fires after a *successful*
placement actually broadcasts a new state.

**Tooling note:** `agent-browser screenshot` was intermittently hanging
mid-session (0% CPU on the browser process during the hang — not a render
loop, a CDP/daemon issue) badly enough to require killing and restarting
the daemon a few times. A short `wait` before each screenshot call and
falling back to `snapshot`-only checks when screenshots misbehave worked
around it. Not a code issue; noting it in case it recurs.

**How to apply:** All three components take a plain `TokenColor` (or
`HexStack`) and are stateless/presentational — future phases (e.g. adding
a 7th terrain type, or re-theming) only need to extend the color tables
and `TokenPiece`'s per-color branch, not touch `HBoard.tsx`'s game logic.

## 2026-08-14 — Stacking wasn't broken; there was no way to see where it worked

**Decided:** Investigated a report that "the game does not allow placing
any token over another." Traced the full pipeline end to end with direct
engine scripts and live debug logging before touching anything — the
engine's `canPlaceColor` correctly allows legal stacks (verified grey-on-
grey and brown-then-green directly), the click reaches `handlePlaceToken`,
the server correctly rejects illegal combinations, and the client
correctly receives and displays the rejection via `ErrorToast`. Every
piece of the mechanic already worked.

The actual gap: nothing on the board told a player *where* a stack would
succeed before they clicked. Every hex looked equally clickable regardless
of the armed color, so a player who didn't already know "brown is a
filler, cap it with green or red; grey only stacks on grey; blue/yellow
never stack" would rack up silent-feeling rejections and reasonably
conclude the feature didn't work — especially since the rejection toast
is a small 4-second popup, easy to miss while looking at the board.

Fixed by exporting `canPlaceColor` from `h-engine.ts` (single source of
truth, same predicate the server uses to validate) and using it
client-side: while a color is armed, legal target hexes get a green glow
and illegal ones (including already-cubed hexes) are dimmed and disabled
outright. A placement can no longer fail as a surprise — you only ever
click hexes that are shown as valid.

**Why:** This is a case where the fix is UX, not logic. Changing
`canPlaceColor` would have "fixed" a bug that didn't exist and left the
real problem (invisible rules) in place. Worth remembering when a bug
report describes an experience ("X doesn't work") rather than a specific
wrong output — the mechanism and the report can both be individually
correct if the gap is discoverability.

**How to apply:** If another action gets a similar "is this even a legal
target" question in the future (e.g. Animal cube placement already has
this via `findHabitatMatches` highlighting), prefer exposing the same
predicate the engine uses for validation rather than re-deriving legality
client-side — keeps the two from silently drifting apart.

Branch: `harmonies-stack-fix`.

Branch: `harmonies-3d-visuals`.

## 2026-08-14 — Personal board shape rounded out; Phase 3 watercolor Animal Cards

**Decided (board shape):** Replaced the 19-cell plain hexagon-of-hexagons
personal board with a 37-cell shape: the same radius-2 hexagon core plus a
3-cell fan filling out each of the 6 corners. `PERSONAL_BOARD_CELLS` in
`shared/src/harmonies/h-data.ts` is still just a flat list of axial
coordinates, so the engine needed no changes — only `HBoard.tsx`'s per-cell
pixel offset and `HBoard.module.css`'s `.hexGrid` height grew to fit the
larger bounding box (x:[-117,117], y:[-135,135] at HEX_SIZE=26).

**Why:** User feedback that the board "is not identical to the real one...
missing the corners" — a plain hexagon-of-hexagons comes to a sharp single-
cell point at each corner, reading as cut off next to the real board's
rounder outline. Extensive search (BGG, Libellud, retailer/review pages)
still couldn't turn up an authoritative source for the exact real outline,
so this is an explicit best-interpretation fix, not a confirmed match —
flagged to the user before implementing.

**Decided (Phase 3 art):** Built painterly-watercolor original
illustrations for all 14 Animal Cards (`AnimalIllustration.tsx`), a
different invented technique from Splendor's vintage-engraving card art —
chosen to fit Harmonies' nature theme rather than reuse Splendor's look.
Each animal is a handful of simple SVG primitives (ellipses/polygons) piped
through a shared per-instance `<filter>`: `feTurbulence` +
`feDisplacementMap` wobbles the edges away from crisp vector outlines, then
a second turbulence pass masked to the shape's own alpha (`feComposite
operator="in"`) adds pigment-grain texture. Fine details (eyes, antlers,
whiskers) render unfiltered on top so the animal stays legible at card
size. Also built `HabitatDiagram.tsx` (small hex-pattern preview of a
card's required colors/heights) and a unified `AnimalCard.tsx` used in both
the central Animal Row (`layout="card"`, vertical) and the player's held
cards (`layout="row"`, horizontal thumbnail + progress track) — replacing
the plain text rows in `HBoard.tsx`.

**Why watercolor via filter, not hand-drawn paths:** Hand-crafting organic
bezier silhouettes for 14 animals via text would be slow and inconsistent;
letting the displacement/turbulence filter add the "hand-painted"
irregularity to simple geometric primitives gets a cohesive painterly look
across the whole roster for much less code, and keeps every animal's art
data as a small declarative list (easy to tweak one animal without
touching the filter or the others).

**Why the habitat diagram is a genuine feature add, not just decoration:**
Previously a card's required pattern was only discoverable by drafting it
and using "Match" to see highlighted board hexes (see the stacking-
discoverability entry above) — the card itself showed no pattern info at
all. Rendering the actual `habitat` cells as small colored hexes closes
that same kind of discoverability gap up front.

**How to apply:** If more animals are added later, follow the
`ANIMAL_ART` entry shape in `AnimalIllustration.tsx` (a few `washes`
ellipses for body/head, `polys` for ears/beaks/fins, unfiltered `dots`/
`lines` for eyes and thin details) — no new filter or component work
needed. If the board shape still doesn't look right once compared against
a real photo, only `PERSONAL_BOARD_CELLS` needs to change; nothing else
depends on the exact coordinate list.

Branch: `harmonies-phase3`.

## 2026-08-15 — Board rebuilt as a mat + modest grid, from an actual reference photo

**Decided:** The user supplied a real photo of the physical Harmonies board
for the first time this project. It showed the previous fix was solving the
wrong problem: the actual board is a big rounded wooden mat with painted
terrain decoration (contour lines, a river/lake accent) filling a wide
border around a comparatively modest, plain hex cluster — not a mat whose
outline IS the hex grid. Reverted `PERSONAL_BOARD_CELLS` in
`shared/src/harmonies/h-data.ts` from the 37-cell "corner fan" shape back
to a plain 19-cell radius-2 hexagon, and added a `.boardMat` layer in
`HBoard.tsx`/`HBoard.module.css`: a fixed-size div with an asymmetric
`border-radius` (flatter top, generously rounded bottom) and a wood-tone
gradient, containing a small decorative SVG (contour-line paths bottom-left,
a teal blob right side) plus the hex grid positioned as a smaller inset
cluster rather than filling the mat.

**Why the previous "corner fan" fix was wrong:** It was based on comparing
the hex grid's own outline to the real board's outline, since no reference
photo was available yet — a reasonable inference from the user's "missing
the corners" description, but it targeted the wrong shape. The real
mismatch was structural (mat vs. grid, two different shapes at two
different sizes), not the grid's cell arrangement. Once an actual photo
was available this became unambiguous; extrapolating too far from a
verbal description alone, when no image exists yet, is a trap worth
naming explicitly.

**Also fixed (unrelated to the reference photo, from direct usage
feedback):** the "Your Animal Cards" list stacked vertically, growing the
page indefinitely as a player collected cards — changed `.myCards` to
`flex-direction: row` with wrapping. Also tightened spacing throughout
`HBoard.module.css` (page padding/gaps, section margins) and shrank the
`AnimalCard` "card" layout (132px → 100px wide) so all 5 central Animal
Row cards fit on one line and the whole board view fits on one screen
without scrolling, at least at the 1280px-wide viewport this was verified
against.

**Rejected / open question — Animal Card habitat-token layout:** The user
also asked to match the real card's token layout exactly, but the supplied
photo turns out to show the rulebook/box cover propped up next to the
board (a landscape painting + two token icons), not an actual Animal Card
— so there was nothing to match it against. Left `HabitatDiagram` as-is
(a small hex-pattern preview using the same colors as the board tokens).
Revisit if a photo of an actual card becomes available.

**How to apply:** Trust a real reference photo over an inferred one — if
another visual complaint comes in without an image attached, ask for one
before redesigning, rather than guessing at a shape/layout from words
alone a second time. The 3-column layout (Central Board | board mat |
Players) still has to fight for horizontal space at narrow viewports;
if a user reports wrapping/scrolling again at a specific window size,
that's the first place to look.

Branch: `harmonies-board-v2`.

## 2026-08-15 — Board column profile corrected; cube-placement UX overhauled; rotation matching investigated (no bug found)

**Decided (board shape):** User gave an exact column spec against the
real board: 5,4,5,4,5 hexes per column (23 total), vs. the previous plain
radius-2 hexagon's 3,4,5,4,3 (19 total). Implemented by extending only
the two end columns (q=±2) by one cell on each side in
`shared/src/harmonies/h-data.ts` — the 4,5,4 middle columns are
untouched. Coincidentally the pixel bounding box is unchanged (208x232 at
HEX_SIZE=26), so no `HBoard.tsx`/`.module.css` layout changes were needed.

**Investigated (rotation matching): no logic bug found.** User reported
"if the chips are rotated the system doesn't recognize the match."
Tested `findHabitatMatches`/`matchesHabitat`/`rotateOffset` directly via
a standalone script (`npx tsx`, not through the UI) against a
hand-built board state for all 6 rotations of the Fox card's pattern —
every rotation was correctly recognized. Confirmed the client has no
duplicate/independent matching logic (`grep` for `matchesHabitat` outside
`shared/` found nothing) and that the exact `rotation` value from a
match flows unchanged from `findHabitatMatches` through the "Match"
button to the `placeAnimalCube` server action. Conclusion: the rotation
math itself was never broken — see the UX fix below for what almost
certainly drove the "doesn't work" perception. Live-verified after the
UX fix by placing a card's 2-cell pattern in a genuinely rotated
orientation (direction (1,-1) vs. the card's raw (1,0) offset) and
confirming the system found and placed it correctly.

**Decided (cube-placement UX):** Replaced the "Place cube at (0,0)"
text-button list with the same interaction already used for token
placement: `findHabitatMatches` now also returns each match's cube
*destination* hex (`slotQ`/`slotR`, computed from the already-existing
`cubeSlotHex` internally) rather than just the anchor search coordinate.
`HBoard.tsx` uses this to make the actual destination hex glow gold
(new `.hexTileCubeMatch` pulse animation) and directly clickable —
clicking it fires `placeAnimalCube` with that match's original
anchor+rotation. No coordinate list remains; a small hint line explains
what to do or says no match exists yet.

**Why this likely explains the original "rotation" complaint:** the old
list showed the *anchor* cell's raw axial coordinates, which often isn't
even the hex that receives the cube (see `cubeCellIndex`), and meant
nothing spatially to a player looking at their board. If a rotated
placement matched but the resulting anchor coordinate didn't obviously
correspond to anything the player could relate to their board, it would
be easy to conclude "nothing matched" even when the engine found it —
the same discoverability-gap pattern as the earlier stacking-legality fix.

**How to apply:** If a future report says an engine mechanism "doesn't
work," reproduce it directly against the engine functions first (as
here and in the stacking fix) before touching game logic — most of this
project's "bugs" have turned out to be the UI not surfacing a correct
result clearly enough, not incorrect results.

**Also:** see `ERRORS.md` for a worktree/node_modules isolation pitfall
hit while testing this — a worktree with no local `node_modules` can
silently run against the *primary checkout's* code.

Branch: `harmonies-match-fix`.

## 2026-12-26 — Splendor "3D feel" + sound polish pass: hybrid tilt, not full 3D everywhere

**Decided:** User asked to make Splendor "look significantly better... give
it a 3d feel and look more like the original game" plus improve sound.
Offered 3 options each (flat CSS depth-pass / hybrid real-3D-on-gems-only /
full 3D everywhere; sound: minimal-jitter / jitter+reverb / jitter+reverb+
new-event-coverage) and the user picked the recommended middle option both
times. Built:
- `GemToken`/`GemFace`: added a per-color acrylic "coin body" behind the
  existing faceted gem-cut SVG face — a domed glass sheen
  (`mix-blend-mode: screen` gradient), a beveled rim (`box-shadow`
  inset light/dark), and a darker offset underside layer (`::after`,
  `translateY(4%) scale(0.97)`) to sell thickness/weight. All via layered
  CSS, no real `transform-style: preserve-3d` — cheap enough to render
  dozens of instances at once (gem bank + every card's cost chips + every
  player panel).
- New shared `useTilt` hook (`client/src/components/Game/useTilt.ts`):
  mouse-tracked `rotateX`/`rotateY` + a glare sweep (`useMotionTemplate`
  radial-gradient at cursor position) + a cardstock "edge" layer whose
  offset grows with the current tilt (`useTransform` off the same
  rotate values). `DevelopmentCard` already had an inline version of the
  tilt math (pre-existing) — extracted it into the hook specifically
  *because* `NobleCard` needed the same treatment too (smaller
  `maxTilt`/`edgeReach`), not as a speculative abstraction.
- `soundEngine.ts`: kept the synthesized-Web-Audio-only approach from the
  original Splendor decision (see above) — added `jitterFreq`/`jitterTime`
  (±2–3%) on every effect so repeated taps/clinks don't sound robotic, a
  generated convolution-reverb send bus (`ensureReverb`/
  `buildImpulseResponse`, per-voice `send` gain into a shared
  `ConvolverNode`) so sounds read as being on a wooden table rather than
  dry, and a `warmNote()` helper (triangle + quiet detuned lowpassed
  sawtooth + octave-up sine) for the noble/win fanfares specifically.

**Why hybrid over full 3D everywhere:** real `preserve-3d` extruded
geometry applied to every gem token *and* every card in all 3 tiers'
rows simultaneously (plus reserved cards, plus opponent panels) was the
most "true tabletop" option but risked jank with that many simultaneous
3D elements on screen at once; the user picked the hybrid specifically
to avoid that tradeoff. Gems get the heavier treatment because there are
few of them and they're the single most iconic "chunky" object in the
physical game.

**Verified:** `tsc --noEmit` and `vite build` clean; ran the actual app
in-browser via the tutorial flow (gem take + confirm, card hover tilt,
noble hover) with `agent-browser` — confirmed the tilt transform applies
via a direct DOM eval (`rotateX(6.4deg) rotateY(-6deg)` etc.), cropped
screenshots show the glossy beveled tokens and a visible card edge/glow
on hover, and the console stayed clean (one unrelated pre-existing
tutorial-engine warning — `Invalid gem selection` from taking 3 distinct
colors mid-tutorial — not touched, not caused by this pass).

**How to apply:** Any future tilt-on-hover treatment (e.g. `CardBack`
deck piles, if that's ever requested) should use `useTilt` rather than
re-deriving the mouse-tracking math a third time. If gem tokens need yet
more realism later, extend the per-color gradients in
`GemToken.module.css` (`.white`/`.blue`/etc.) rather than introducing a
second token-rendering approach — same precedent as the original
`GemFace` decision above.

Branch: `worktree-splendor-3d-polish`.
