import { describe, expect, it } from 'vitest'
import { computeRoomHeaderLevels } from './computeRoomHeaderLevels'
import type { DanceSessionPlacement } from './computeDanceScheduleLayout'
import type { DanceSession, LevelCode } from '../types/danceSchedule'

function structured(levels: LevelCode[], extra: Partial<DanceSession> = {}): DanceSession {
  return {
    kind: 'structured',
    date: new Date('2026-07-02T00:00:00.000Z'),
    startTime: new Date('2026-07-02T12:00:00.000Z'),
    endTime: new Date('2026-07-02T13:00:00.000Z'),
    location: { kind: 'located', rooms: ['Hall'] },
    levels,
    eventType: 'Dancing',
    callers: ['Ted Lizotte'],
    ...extra,
  } as DanceSession
}

function place(session: DanceSession, columnStart: number, columnSpan = 1): DanceSessionPlacement {
  return { session, rowStart: 1, rowSpan: 1, columnStart, columnSpan }
}

const LUNCH: DanceSession = {
  kind: 'freeform',
  date: new Date('2026-07-02T00:00:00.000Z'),
  startTime: new Date('2026-07-02T12:00:00.000Z'),
  endTime: new Date('2026-07-02T13:00:00.000Z'),
  location: { kind: 'roomless' },
  description: 'Lunch Break',
}

describe('computeRoomHeaderLevels', () => {
  it('names the level of a column whose cards all share it, and only that column', () => {
    const plus1 = place(structured(['Plus']), 0)
    const plus2 = place(structured(['Plus']), 0)
    const ms = place(structured(['MS']), 1)
    const a1 = place(structured(['A1']), 1)
    const { headerLevels, isLevelInHeader } = computeRoomHeaderLevels([plus1, plus2, ms, a1], 2)

    expect(headerLevels).toEqual(['Plus', ''])
    expect([plus1, plus2, ms, a1].map(isLevelInHeader)).toEqual([true, true, false, false])
  })

  it('compares the whole level text, so a multi-level card breaks a column', () => {
    const { headerLevels } = computeRoomHeaderLevels(
      [place(structured(['Plus']), 0), place(structured(['Plus', 'A1']), 0)],
      1,
    )
    expect(headerLevels).toEqual([''])
  })

  it('ignores a card with no level (a freeform session in a room), which keeps its own cell', () => {
    const seminar: DanceSession = { ...LUNCH, location: { kind: 'located', rooms: ['Hall'] } }
    const { headerLevels } = computeRoomHeaderLevels([place(structured(['Plus']), 0), place(seminar, 0)], 1)
    expect(headerLevels).toEqual(['Plus'])
  })

  describe('one or two exceptions', () => {
    const ms = () => place(structured(['MS']), 0)
    const msPlus = () => place(structured(['MSX']), 0)
    const plus = () => place(structured(['Plus']), 0)

    it('names MS in an MS room with one or two MS+ cards, which keep their level', () => {
      const plain = [ms(), ms(), ms()]
      const exceptions = [msPlus(), msPlus()]
      const { headerLevels, isLevelInHeader } = computeRoomHeaderLevels([...plain, ...exceptions], 1)
      expect(headerLevels).toEqual(['MS'])
      expect([...plain, ...exceptions].map(isLevelInHeader)).toEqual([true, true, true, false, false])
    })

    it('names Plus in a Plus room with an Intro to Plus (for MS and MS+ dancers)', () => {
      const intro = place(structured(['MS', 'MSX']), 0)
      const cards = [plus(), plus(), intro, plus()]
      const { headerLevels, isLevelInHeader, isLevelException } = computeRoomHeaderLevels(cards, 1)
      expect(headerLevels).toEqual(['Plus'])
      expect(cards.map(isLevelInHeader)).toEqual([true, true, false, true])
      expect(cards.map(isLevelException)).toEqual([false, false, true, false])
    })

    it('marks no exceptions in a column with no header level', () => {
      const cards = [ms(), plus()]
      const { isLevelException } = computeRoomHeaderLevels(cards, 1)
      expect(cards.map(isLevelException)).toEqual([false, false])
    })

    it('keeps the column per-card with three exceptions', () => {
      expect(computeRoomHeaderLevels([ms(), ms(), ms(), ms(), msPlus(), msPlus(), plus()], 1).headerLevels).toEqual([
        '',
      ])
    })

    it('keeps the column per-card unless the exceptions are outnumbered', () => {
      expect(computeRoomHeaderLevels([ms(), ms(), msPlus(), plus()], 1).headerLevels).toEqual([''])
      expect(computeRoomHeaderLevels([ms(), msPlus()], 1).headerLevels).toEqual([''])
      expect(computeRoomHeaderLevels([ms(), ms(), msPlus()], 1).headerLevels).toEqual(['MS'])
    })
  })

  it('names no level for a column with only level-less cards', () => {
    const seminar: DanceSession = { ...LUNCH, location: { kind: 'located', rooms: ['Hall'] } }
    expect(computeRoomHeaderLevels([place(seminar, 0)], 1).headerLevels).toEqual([''])
  })

  it('ignores roomless sessions, which span every column', () => {
    const lunch = place(LUNCH, 0, 2)
    const { headerLevels, isLevelInHeader } = computeRoomHeaderLevels(
      [lunch, place(structured(['MS']), 0), place(structured(['Plus']), 1)],
      2,
    )
    expect(headerLevels).toEqual(['MS', 'Plus'])
    expect(isLevelInHeader(lunch)).toBe(false)
  })

  it('keeps the level on a spanning card unless every column it covers names it', () => {
    const spanning = place(structured(['Plus']), 0, 2)
    const mixed = computeRoomHeaderLevels([spanning, place(structured(['MS']), 1)], 2)
    expect(mixed.headerLevels).toEqual(['Plus', ''])
    expect(mixed.isLevelInHeader(spanning)).toBe(false)

    const uniform = computeRoomHeaderLevels([spanning, place(structured(['Plus']), 1)], 2)
    expect(uniform.headerLevels).toEqual(['Plus', 'Plus'])
    expect(uniform.isLevelInHeader(spanning)).toBe(true)
  })

  it('treats round-dance phases as part of the level text', () => {
    const round = (phases: number[]) => structured([], { danceForm: 'round', phases } as Partial<DanceSession>)
    expect(computeRoomHeaderLevels([place(round([3, 4, 5]), 0), place(round([3, 4, 5]), 0)], 1).headerLevels).toEqual(
      ['Rounds Ph 3-5'],
    )
    expect(computeRoomHeaderLevels([place(round([3, 4, 5]), 0), place(round([2]), 0)], 1).headerLevels).toEqual([''])
  })
})
