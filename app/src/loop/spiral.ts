/** Position after `turn` laps, in units of the starting radius, y down. The
 *  SPIRAL shader's `at()` is the same curve with y up. */
export function spiralAt(turn: number): [number, number] {
  const angle = 2.1 - turn * Math.PI * 2;
  const r = 2 ** turn;
  return [Math.cos(angle) * r, -Math.sin(angle) * r];
}

/** How far apart `changes` points sit, and how many laps they fill. */
export function spiralLayout(changes: number) {
  const gap = changes ? Math.min(0.42, 2.55 / changes) : 0;
  return { gap, total: gap * changes };
}
