export interface TextItem {
  str: string
  hasEOL: boolean
  width: number
  height: number
  // [a, b, c, d, x, y]: x and y are where the piece starts on the page.
  transform: number[]
}

// PDFs store text as pieces placed on the page. Put spaces and line breaks back where the gaps are,
// without splitting words that happen to be stored in several pieces.
export function joinTextItems(items: TextItem[]): string {
  let text = ''
  let last: { y: number; end: number; height: number } | null = null
  for (const item of items) {
    const x = item.transform[4]
    const y = item.transform[5]
    const height = item.height || 10
    if (last && item.str && !/\s$/.test(text) && !/^\s/.test(item.str)) {
      if (Math.abs(y - last.y) > Math.max(height, last.height) * 0.6) text += '\n'
      // A gap, or the text jumping back (another column, or pieces placed on top of each other).
      else if (x - last.end > height * 0.15 || x < last.end - height * 0.5) text += ' '
    }
    text += item.str
    if (item.hasEOL) text += '\n'
    if (item.str) last = { y, end: x + item.width, height }
  }
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
