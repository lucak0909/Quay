import { describe, expect, it } from 'vitest'
import { boxesFromSelection, cleanQuote } from './marks'

const page = { left: 100, top: 50 }
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height })

describe('boxesFromSelection', () => {
  it('joins the pieces of one line into one box, in page units', () => {
    // At 200% zoom: two words on the same line, slightly different heights.
    const boxes = boxesFromSelection([rect(120, 70, 40, 20), rect(164, 71, 60, 19)], page, 2)
    expect(boxes).toEqual([[10, 10, 52, 10]])
  })

  it('keeps separate lines separate, top to bottom', () => {
    const boxes = boxesFromSelection([rect(110, 100, 300, 18), rect(110, 70, 300, 18)], page, 1)
    expect(boxes.map((b) => b[1])).toEqual([20, 50])
  })

  it('ignores empty rectangles browsers sometimes add at line ends', () => {
    expect(boxesFromSelection([rect(110, 70, 0, 18), rect(110, 70, 50, 18)], page, 1)).toEqual([[10, 20, 50, 18]])
  })

  it('merges overlapping duplicates', () => {
    const boxes = boxesFromSelection([rect(110, 70, 50, 18), rect(110, 70, 50, 18), rect(130, 70, 50, 18)], page, 1)
    expect(boxes).toEqual([[10, 20, 70, 18]])
  })
})

describe('cleanQuote', () => {
  it('makes one tidy line and rejoins hyphenated words', () => {
    expect(cleanQuote('  Mitochondria are the power-\nhouse of the\n cell  ')).toBe('Mitochondria are the powerhouse of the cell')
  })
})
