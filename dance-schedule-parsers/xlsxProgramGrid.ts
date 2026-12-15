import ExcelJS from 'exceljs'
import { loadDanceScheduleProgramStaff, loadDanceScheduleStaffAliases } from '../vite-plugin-content-config'
import {
  parseProgramGridPdf,
  type PdfLineSegment,
  type PdfTextItem,
  type ProgramGridPage,
} from '../src/lib/parseProgramGridPdf'
import type { DanceScheduleParser } from './types'

// A rectangle of merged cells, 0-based and inclusive.
export interface CellRange {
  top: number
  left: number
  bottom: number
  right: number
}

export interface ProgramGridSheet {
  // Each cell's text, row by row; '' for an empty cell or one covered by a merge
  // (only a merge's top-left cell holds its text).
  cells: string[][]
  merges: CellRange[]
}

const COLUMN_WIDTH = 100
const ROW_HEIGHT = 20

// A cell's lines joined the way parseProgramGridPdf joins a PDF cell's wrapped
// lines: a line ending in "-" was a name wrapped mid-hyphen ("Ron Bell-" +
// "Roemer"), so the next line continues it with no space.
function joinLines(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .reduce((joined, line) => (joined === '' ? line : joined.endsWith('-') ? joined + line : `${joined} ${line}`), '')
}

/**
 * Lays a spreadsheet's cells out as the page geometry parseProgramGridPdf reads
 * from a PDF: every cell a COLUMN_WIDTH × ROW_HEIGHT box, with a gridline on each
 * edge except between two cells of the same merge, and each cell's text placed
 * inside it. That's exactly how the organizer's PDF export draws the same sheet,
 * so the one set of layout rules (program groups from the merged header cells,
 * rows from the Times column, merged blocks spanning rows) reads both formats.
 */
export function sheetToProgramGridPage({ cells, merges }: ProgramGridSheet): ProgramGridPage {
  const rowCount = cells.length
  const columnCount = Math.max(0, ...cells.map((row) => row.length))
  const mergeAt = (row: number, column: number) =>
    merges.find((range) => row >= range.top && row <= range.bottom && column >= range.left && column <= range.right)
  const sameCell = (row1: number, column1: number, row2: number, column2: number) => {
    const merge = mergeAt(row1, column1)
    return merge !== undefined && merge === mergeAt(row2, column2)
  }

  const lines: PdfLineSegment[] = []
  for (let row = 0; row < rowCount; row++) {
    for (let column = 0; column <= columnCount; column++) {
      if (column > 0 && column < columnCount && sameCell(row, column - 1, row, column)) continue
      const x = column * COLUMN_WIDTH
      lines.push({ x1: x, y1: row * ROW_HEIGHT, x2: x, y2: (row + 1) * ROW_HEIGHT })
    }
  }
  for (let row = 0; row <= rowCount; row++) {
    for (let column = 0; column < columnCount; column++) {
      if (row > 0 && row < rowCount && sameCell(row - 1, column, row, column)) continue
      const y = row * ROW_HEIGHT
      lines.push({ x1: column * COLUMN_WIDTH, y1: y, x2: (column + 1) * COLUMN_WIDTH, y2: y })
    }
  }

  const texts: PdfTextItem[] = []
  cells.forEach((rowCells, row) => {
    rowCells.forEach((raw, column) => {
      const text = joinLines(raw)
      if (text === '') return
      const merge = mergeAt(row, column)
      const top = merge?.top ?? row
      const bottom = merge?.bottom ?? row
      texts.push({ text, x: column * COLUMN_WIDTH + 5, y: ((top + bottom + 1) / 2) * ROW_HEIGHT })
    })
  })
  return { lines, texts }
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'object') return String(value)
  if (value instanceof Date) return value.toISOString()
  if ('richText' in value) return value.richText.map((part) => part.text).join('')
  if ('result' in value) return cellText(value.result as ExcelJS.CellValue)
  if ('text' in value) return cellText(value.text as ExcelJS.CellValue)
  if ('error' in value) return String(value.error)
  return ''
}

function columnIndex(letters: string): number {
  return [...letters.toUpperCase()].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1
}

// "H26:H27" → that range, 0-based.
function parseRange(address: string): CellRange {
  const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(address)
  if (!match) throw new Error(`unrecognized merged range ${JSON.stringify(address)}`)
  return {
    top: Number(match[2]) - 1,
    left: columnIndex(match[1]!),
    bottom: Number(match[4]) - 1,
    right: columnIndex(match[3]!),
  }
}

// Reads the workbook's first worksheet — the schedule grid. Any other sheets
// (per-person summaries, notes) are ignored.
async function readProgramGridSheet(sourceFile: string): Promise<ProgramGridSheet> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(sourceFile)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('the workbook has no worksheets')

  const cells: string[][] = []
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const rowCells: string[] = []
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const isCoveredByMerge = cell.isMerged && cell.master.address !== cell.address
      rowCells[columnNumber - 1] = isCoveredByMerge ? '' : cellText(cell.value)
    })
    cells[rowNumber - 1] = Array.from(rowCells, (text) => text ?? '')
  })
  const merges = (sheet.model.merges ?? []).map(parseRange)

  // Trim to the table: the last row and column with any text or merge in them.
  let rowCount = 0
  let columnCount = 0
  cells.forEach((row, rowIndex) =>
    row.forEach((text, columnIndex) => {
      if (text.trim() === '') return
      rowCount = Math.max(rowCount, rowIndex + 1)
      columnCount = Math.max(columnCount, columnIndex + 1)
    }),
  )
  for (const merge of merges) {
    rowCount = Math.max(rowCount, merge.bottom + 1)
    columnCount = Math.max(columnCount, merge.right + 1)
  }
  return {
    cells: Array.from({ length: rowCount }, (_, row) =>
      Array.from({ length: columnCount }, (_, column) => cells[row]?.[column] ?? ''),
    ),
    merges,
  }
}

// The pdf-program-grid layout (programs as column groups with Event/Caller/Cuer
// sub-columns, time slots as rows) straight from the organizer's spreadsheet
// rather than its PDF export — first sheet only. See
// docs/design/midwinter-festival-2027.md's "Read the organizer's spreadsheet".
export const xlsxProgramGridParser: DanceScheduleParser = {
  format: 'xlsx-program-grid',
  sourceFileName: 'dance-schedule.xlsx',
  description: 'xlsx workbook whose first sheet has the pdf-program-grid layout (programs as column groups)',
  async parse(sourceFile, configFile) {
    let page: ProgramGridPage
    try {
      page = sheetToProgramGridPage(await readProgramGridSheet(sourceFile))
    } catch (error) {
      return { sessions: [], errors: [`${error instanceof Error ? error.message : String(error)}`] }
    }
    const result = parseProgramGridPdf(page, {
      programStaff: loadDanceScheduleProgramStaff(configFile),
      staffAliases: loadDanceScheduleStaffAliases(configFile),
    })
    return {
      sessions: result.sessions.map((session, index) => ({ session, source: result.sources[index]! })),
      errors: result.errors,
    }
  },
}
