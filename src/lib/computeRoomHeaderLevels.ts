import type { DanceSessionPlacement } from './computeDanceScheduleLayout'
import { formatSessionLevels } from './formatDanceSession'

export interface RoomHeaderLevels {
  // One entry per visible room column: the level every card in that column
  // shows, or '' when the column is mixed (or has a card with no level at all,
  // e.g. a freeform session in a room).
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
// "Rounds Ph 3-5" and "Rounds Ph 2". Roomless sessions (they span every column
// and carry no level) are ignored.
export function computeRoomHeaderLevels(
  placements: readonly DanceSessionPlacement[],
  roomCount: number,
): RoomHeaderLevels {
  const levelsByColumn: Array<Set<string>> = Array.from({ length: roomCount }, () => new Set())
  for (const placement of placements) {
    if (placement.session.location.kind === 'roomless') continue
    const levels = formatSessionLevels(placement.session)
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
