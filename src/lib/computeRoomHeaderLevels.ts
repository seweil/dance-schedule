import type { DanceSessionPlacement } from './computeDanceScheduleLayout'
import { formatSessionLevels } from './formatDanceSession'
import type { DanceSession } from '../types/danceSchedule'

export interface RoomHeaderLevels {
  // One entry per visible room column: the level the column's cards share
  // (allowing up to EXCEPTION_LIMIT exceptions, and leaving aside cards with no
  // level), or '' when the column is too mixed or has no leveled card at all.
  headerLevels: string[]
  // Whether a card's level line is redundant with its column header(s) and
  // should be left off the card: its level text matches the header of every
  // column it covers. An exception (an "Intro to Plus" in a Plus room) doesn't,
  // so it keeps its level line.
  isLevelInHeader: (placement: DanceSessionPlacement) => boolean
  // Whether a card is one of a column's exceptions: it has a level of its own,
  // in a column whose header names a different one. Its level line is styled
  // to stand out from the header's (per direct product decision).
  isLevelException: (placement: DanceSessionPlacement) => boolean
}

// How many cards in a column may differ from its header level and still let
// the header name it — per direct product decision, a cell or two at another
// level (one or two MS+ cards in an MS room, or an "Intro to Plus", which is
// for MS and MS+ dancers, in a Plus room) is noted in the cell as an exception
// rather than keeping the whole column per-card.
const EXCEPTION_LIMIT = 2

function coveredColumns(placement: DanceSessionPlacement): number[] {
  return Array.from({ length: placement.columnSpan }, (_, offset) => placement.columnStart + offset)
}

// The most common level text among a column's cards, if every other card is
// one of at most EXCEPTION_LIMIT exceptions and they're outnumbered by it.
function headerLevelFor(cards: ReadonlyMap<DanceSession, string>): string {
  const counts = new Map<string, number>()
  for (const text of cards.values()) {
    counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  let main = ''
  let mainCount = 0
  for (const [text, count] of counts) {
    if (count > mainCount) {
      main = text
      mainCount = count
    }
  }
  const exceptions = cards.size - mainCount
  return exceptions <= EXCEPTION_LIMIT && mainCount > exceptions ? main : ''
}

// The Room Schedule's "a column that's (nearly) all one level says so once, in
// its header" rule (per direct product decision): the level text every card in
// a room column on the selected day — after the level filter — shows, give or
// take one or two exceptions (EXCEPTION_LIMIT), moves to the column header and
// off those cards. Compares formatSessionLevels' text exactly, so "Plus" and
// "Plus, A1" differ, as do "Rounds Ph 3-5" and "Rounds Ph 2". Cards with no
// level (freeform sessions in a room) and roomless sessions (which span every
// column) are ignored.
export function computeRoomHeaderLevels(
  placements: readonly DanceSessionPlacement[],
  roomCount: number,
): RoomHeaderLevels {
  // Keyed by session, not placement, so a session split across a column's
  // non-contiguous fallback placements still counts once.
  const cardsByColumn: Array<Map<DanceSession, string>> = Array.from({ length: roomCount }, () => new Map())
  for (const placement of placements) {
    if (placement.session.location.kind === 'roomless') continue
    const levels = formatSessionLevels(placement.session)
    // A card with no level (a freeform session in the room, e.g. "Education:
    // Seminar") neither breaks nor sets the column's level — it shows as usual.
    if (!levels) continue
    for (const column of coveredColumns(placement)) {
      cardsByColumn[column]?.set(placement.session, levels)
    }
  }
  const headerLevels = cardsByColumn.map(headerLevelFor)
  const isLevelInHeader = (placement: DanceSessionPlacement) => {
    const levels = formatSessionLevels(placement.session)
    return (
      placement.session.location.kind !== 'roomless' &&
      !!levels &&
      coveredColumns(placement).every((column) => headerLevels[column] === levels)
    )
  }
  return {
    headerLevels,
    isLevelInHeader,
    isLevelException: (placement) =>
      placement.session.location.kind !== 'roomless' &&
      !!formatSessionLevels(placement.session) &&
      !isLevelInHeader(placement) &&
      coveredColumns(placement).some((column) => !!headerLevels[column]),
  }
}
