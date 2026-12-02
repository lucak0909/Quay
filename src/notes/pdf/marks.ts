// Highlights and other marks on a PDF. They're stored apart from the PDF (the file is never changed),
// in page units at 100% zoom, so they line up at any zoom.

export type MarkKind = 'highlight' | 'underline' | 'strike'
export type MarkColor = 'yellow' | 'green' | 'blue' | 'pink'

export const MARK_COLORS: { id: MarkColor; label: string; fill: string; line: string }[] = [
  { id: 'yellow', label: 'Yellow', fill: 'rgb(250 204 21 / 0.42)', line: '#ca8a04' },
  { id: 'green', label: 'Green', fill: 'rgb(74 222 128 / 0.38)', line: '#16a34a' },
  { id: 'blue', label: 'Blue', fill: 'rgb(96 165 250 / 0.38)', line: '#2563eb' },
  { id: 'pink', label: 'Pink', fill: 'rgb(244 114 182 / 0.38)', line: '#db2777' },
]

// [left, top, width, height]
export type Box = [number, number, number, number]

export interface Mark {
  id: string
  // 1 is the first page.
  page: number
  kind: MarkKind
  color: MarkColor
  boxes: Box[]
  // The text that was marked, for the list of highlights and for quoting in the note.
  text: string
  comment?: string
  createdAt: number
}

const round = (n: number) => Math.round(n * 10) / 10

// Selected text arrives as many small rectangles (one per word or text piece, often overlapping).
// Join those on the same line into one box per line, in page units.
export function boxesFromSelection(rects: { left: number; top: number; width: number; height: number }[], page: { left: number; top: number }, scale: number): Box[] {
  const boxes = rects
    .filter((r) => r.width > 0.5 && r.height > 0.5)
    .map((r): Box => [(r.left - page.left) / scale, (r.top - page.top) / scale, r.width / scale, r.height / scale])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const lines: Box[] = []
  for (const box of boxes) {
    const line = lines.find((l) => sameLine(l, box))
    if (!line) {
      lines.push([...box])
      continue
    }
    const right = Math.max(line[0] + line[2], box[0] + box[2])
    const bottom = Math.max(line[1] + line[3], box[1] + box[3])
    line[0] = Math.min(line[0], box[0])
    line[1] = Math.min(line[1], box[1])
    line[2] = right - line[0]
    line[3] = bottom - line[1]
  }
  return lines.map((b) => b.map(round) as Box)
}

// Two boxes are on the same line when they overlap vertically by more than half the shorter one.
function sameLine(a: Box, b: Box) {
  const overlap = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])
  return overlap > Math.min(a[3], b[3]) / 2
}

// Tidies selected text for quoting: one line, single spaces, words split by a line-end hyphen rejoined.
export function cleanQuote(text: string): string {
  return text
    .replace(/(\w)-\s*\n\s*(\w)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
}
