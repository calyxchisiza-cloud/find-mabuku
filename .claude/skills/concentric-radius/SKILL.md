---
name: concentric-radius
description: Rule for nested rounded corners (a button, chip, icon tile or tab inside a rounded card, bar or dialog). Use whenever writing or reviewing UI where one rounded element sits inside another, on the web client (Tailwind) or the mobile app (React Native styles).
---

# Concentric border radius

When a rounded element sits inside a rounded container, the two corners must
share a centre. If they use the same radius, the gap looks right on the straight
edges but bulges at the corner (for example 4px on the sides and about 6px in
the corner). That mismatch is the most common reason nested UI looks "off".

## The rule

Let:

- `R` = outer (container) radius, measured at its **outside** edge
- `b` = container border width
- `p` = padding between the container's inner edge and the child
- `r0` = the child's own radius (what it would use standing alone)

```
gap = b + p
inner = R - gap                         # step 1 + 2: share the centre, count the border
floor = R / 2                           # step 3: never go below half the outer radius

if inner >= floor:      use inner
elif gap >= 2 * R:      use r0          # edges are far apart; corners no longer pair
else:                   ease from floor (at gap = R/2) to r0 (at gap = 2R)
```

1. **Share the centre.** Subtract the padding from the outer radius: 12 − 4 = 8.
2. **Count the border.** The outer radius starts at the outside edge, so the
   border counts too: 12 − 1 − 4 = 7.
3. **Large-padding exception.** Plain subtraction falls toward 0 as the padding
   grows (4, 2, 0), and the corners stop reading as a pair. Clamp at `R / 2`,
   then ease back to the child's own radius, reaching it fully at `gap = 2R`.

Full pills (`rounded-full`, or `borderRadius = height / 2`) inside full pills are
concentric automatically. Leave them alone.

Content clipped by `overflow: hidden` (images flush with the card edge) inherits
the container's corner and needs no radius of its own.

## Helpers in this repo

Use the helper instead of guessing a number:

- Web: `concentricRadius` in `client/src/lib/radius.ts`
- Mobile: `concentricRadius` in `mobile app/lib/radius.ts`

```ts
concentricRadius({ outer: 18, padding: 16, border: 1, own: 13 }) // → 10
```

In Tailwind, put the computed value in an arbitrary class (`rounded-[11px]`) and
leave a short comment with the inputs if it isn't obvious.

## Web radius tokens (don't assume Tailwind defaults)

`client/src/index.css` sets `--radius: 0.9rem` (14.4px), so:

| class        | px   |
|--------------|------|
| rounded-sm   | 10.4 |
| rounded-md   | 12.4 |
| rounded-lg   | 14.4 |
| rounded-xl   | 18.4 |
| rounded-2xl  | 16 (Tailwind default, smaller than xl!) |

Example: `rounded-xl p-1` with `rounded-lg` children is already concentric
(18.4 − 4 = 14.4). `rounded-2xl border p-1` needs `rounded-[11px]` children.

## Checklist when reviewing

- [ ] Find every rounded child sitting in a rounded parent's corner region.
- [ ] Compute `gap = border + padding` on the side that touches the corner.
- [ ] Apply the rule; round to the nearest whole pixel.
- [ ] Re-check after changing either radius, padding or border: the child must change with them.
