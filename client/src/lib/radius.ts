/**
 * Concentric border radius for a rounded element nested inside a rounded
 * container. See .claude/skills/concentric-radius/SKILL.md for the rule.
 *
 * outer: container radius at its outside edge; padding: space between the
 * container's inner edge and the child; border: container border width;
 * own: the child's standalone radius, used once the edges are far apart.
 */
export function concentricRadius({ outer, padding, border = 0, own }: { outer: number; padding: number; border?: number; own?: number }) {
  const gap = border + padding;
  const target = own ?? outer / 2;
  const inner = outer - gap;
  const floor = outer / 2;
  if (inner >= floor) return Math.round(inner);
  if (gap >= outer * 2) return Math.round(target);
  const t = (gap - floor) / (outer * 2 - floor);
  return Math.round(floor + (target - floor) * t);
}
