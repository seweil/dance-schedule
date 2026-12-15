import type { DanceSessionPlacement } from './computeDanceScheduleLayout'
import { formatSessionLevels } from './formatDanceSession'

export interface RoomHeaderLevels {
  // One entry per visible room column: the level every card in that column
  // shows (cards with no level aside), or '' when the column is mixed or has
  // no leveled card at all.
  headerLevels: string[]
  // Whether a card's level line is redundant with its column header(s) and
  // should be left off the card. True only when every column the card covers
  // has a header level — which, by construction, is then the card's own.
  isLevelInHeader: (placement: DanceSessionPlacement) => boolean
}

function coveredColumns(placement: DanceSessionPlacement): number[] {
  return Array.from({ length: placement.columnSpan }, (_, offset) => placement.columnStart + offset)
}

// The Room Schedule's "a column that's all one level says so once, in its
// header" rule (per direct product decision): if and only if every card in a
// room column on the selected day — after the level filter — shows the same
// level text, that text moves to the column header and off each card. Compares
// formatSessionLevels' text exactly, so "Plus" and "Plus, A1" differ, as do
// "Rounds Ph 3-5" and "Rounds Ph 2". Cards with no level (freeform sessions in
// a room) and roomless sessions (which span every column) are ignored.
export function computeRoomHeaderLevels(
  placements: readonly DanceSessionPlacement[],
  roomCount: number,
): RoomHeaderLevels {
  const levelsByColumn: Array<Set<string>> = Array.from({ length: roomCount }, () => new Set())
  for (const placement of placements) {
    if (placement.session.location.kind === 'roomless') continue
    const levels = formatSessionLevels(placement.session)
    // A card with no level (a freeform session in the room, e.g. "Education:
    // Seminar") neither breaks nor sets the column's level — it shows as usual.
    if (!levels) continue
    for (const column of coveredColumns(placement)) {
      levelsByColumn[column]?.add(levels)
    }
  }
  const headerLevels = levelsByColumn.map((levels) => {
    const [only] = levels
    return levels.size === 1 && only ? only : ''
  })
  return {
    headerLevels,
    isLevelInHeader: (placement) =>
      placement.session.location.kind !== 'roomless' &&
      coveredColumns(placement).every((column) => !!headerLevels[column]),
  }
}
