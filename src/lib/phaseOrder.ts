// The round-dance phase scale — its own scale, not more rungs on LEVEL_ORDER (see
// docs/design/midwinter-festival-2027.md's "Round-dance phases get their own
// second slider", since reversed for the slider but not the scale). Index i is
// phase i + 1. Labels the level-columns view's phase columns.
export const PHASES = [1, 2, 3, 4, 5, 6] as const

export const PHASE_LABELS: readonly string[] = PHASES.map((phase) => `Ph ${phase}`)
