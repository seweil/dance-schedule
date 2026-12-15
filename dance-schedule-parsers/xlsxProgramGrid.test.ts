import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdfProgramGridParser } from './pdfProgramGrid'
import { sheetToProgramGridPage, xlsxProgramGridParser } from './xlsxProgramGrid'
import type { DanceSessionData } from '../src/types/danceSchedule'

describe('sheetToProgramGridPage', () => {
  it('draws a gridline on every cell edge except inside a merge, and centers merged text', () => {
    // A1:B1 merged across; B2:B3 merged down.
    const { lines, texts } = sheetToProgramGridPage({
      cells: [
        ['Title', ''],
        ['a', 'Block'],
        ['b', ''],
      ],
      merges: [
        { top: 0, left: 0, bottom: 0, right: 1 },
        { top: 1, left: 1, bottom: 2, right: 1 },
      ],
    })
    const verticalAt = (x: number, row: number) => lines.some((l) => l.x1 === x && l.x2 === x && l.y1 === row * 20)
    const horizontalAt = (y: number, column: number) =>
      lines.some((l) => l.y1 === y && l.y2 === y && l.x1 === column * 100)
    expect(verticalAt(100, 0)).toBe(false) // inside A1:B1
    expect(verticalAt(100, 1)).toBe(true)
    expect(horizontalAt(40, 1)).toBe(false) // inside B2:B3
    expect(horizontalAt(40, 0)).toBe(true)
    expect(texts.find((t) => t.text === 'Block')).toMatchObject({ x: 105, y: 40 })
  })

  it('joins a cell\'s wrapped lines, without a space after a hyphen', () => {
    const { texts } = sheetToProgramGridPage({ cells: [['Bruce Lowther/Ron Bell-\nRoemer', 'Trails In\nDance']], merges: [] })
    expect(texts.map((t) => t.text)).toEqual(['Bruce Lowther/Ron Bell-Roemer', 'Trails In Dance'])
  })
})

// The organizer's real spreadsheet, end to end, checked against the PDF it
// replaced: identical except the slots the organizer changed in the 2026-12-13
// version.
describe('xlsxProgramGridParser', () => {
  const contentDir = path.resolve('content/MidWinter2027')
  const configFile = path.join(contentDir, 'config.yaml')
  const parseXlsx = () => xlsxProgramGridParser.parse(path.join(contentDir, 'data', 'dance-schedule.xlsx'), configFile)
  const parsePdf = () =>
    pdfProgramGridParser.parse(path.resolve('dance-schedule-parsers/fixtures/midwinter2027-2026-11-18.pdf'), configFile)

  const key = (session: DanceSessionData) =>
    `${session.startTime} ${session.location.kind === 'located' ? session.location.rooms.join('+') : ''}`

  it('parses the real festival spreadsheet with no errors', async () => {
    const { sessions, errors } = await parseXlsx()
    expect(errors).toEqual([])
    expect(sessions).toHaveLength(99)
  })

  it('matches the PDF it replaced except the 2026-12-13 changes', async () => {
    const xlsx = new Map((await parseXlsx()).sessions.map(({ session }) => [key(session), session]))
    const pdf = new Map((await parsePdf()).sessions.map(({ session }) => [key(session), session]))
    expect([...xlsx.keys()].sort()).toEqual([...pdf.keys()].sort())

    const changed = [...xlsx].filter(([k, session]) => JSON.stringify(session) !== JSON.stringify(pdf.get(k)))
    const byStartThenRoom = (a: { start: string; room: string }, b: { start: string; room: string }) =>
      a.start.localeCompare(b.start) || a.room.localeCompare(b.room)
    const summary = changed
      .map(([, session]) => ({
        start: session.startTime,
        end: session.endTime,
        room: session.location.kind === 'located' ? session.location.rooms[0]! : '',
        callers: session.kind === 'structured' ? session.callers : [],
      }))
      .sort(byStartThenRoom)
    expect(summary).toEqual([
      // Friday: Ted Lizotte and Scott Zinser swap in Hall C; Ted moves into the
      // Holiday Inn's 8:30, and Dean Black takes its 9:30, finishing at 10.
      { start: '2027-01-29T20:30:00.000Z', end: '2027-01-29T21:30:00.000Z', room: 'Willamette North (Hall C)', callers: ['Scott Zinser'] },
      { start: '2027-01-29T20:30:00.000Z', end: '2027-01-29T21:30:00.000Z', room: 'Holiday Inn', callers: ['Ted Lizotte'] },
      { start: '2027-01-29T21:30:00.000Z', end: '2027-01-29T22:30:00.000Z', room: 'Willamette North (Hall C)', callers: ['Ted Lizotte'] },
      { start: '2027-01-29T21:30:00.000Z', end: '2027-01-29T22:00:00.000Z', room: 'Holiday Inn', callers: ['Dean Black'] },
      // Saturday at the Holiday Inn: Dean Black and Scott Zinser swap, Scott
      // finishing at 10.
      { start: '2027-01-30T19:30:00.000Z', end: '2027-01-30T20:30:00.000Z', room: 'Holiday Inn', callers: ['Dean Black'] },
      { start: '2027-01-30T21:30:00.000Z', end: '2027-01-30T22:00:00.000Z', room: 'Holiday Inn', callers: ['Scott Zinser'] },
    ].sort(byStartThenRoom))
  })
})
