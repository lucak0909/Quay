import { describe, expect, it } from 'vitest'
import { joinTextItems, type TextItem } from './text'

const piece = (str: string, x: number, y: number, width: number, hasEOL = false): TextItem => ({ str, hasEOL, width, height: 12, transform: [12, 0, 0, 12, x, y] })

describe('joinTextItems', () => {
  it('keeps a word that is stored in two pieces together', () => {
    expect(joinTextItems([piece('photo', 50, 700, 30), piece('synthesis', 80, 700, 50)])).toBe('photosynthesis')
  })

  it('puts back a space where there is a gap', () => {
    expect(joinTextItems([piece('Page', 50, 700, 26), piece('1', 82, 700, 6)])).toBe('Page 1')
  })

  it('starts a new line when the text moves down', () => {
    expect(joinTextItems([piece('Page 1', 50, 40, 36), piece('Page 2', 50, 20, 36)])).toBe('Page 1\nPage 2')
  })

  it('respects line ends the PDF marks', () => {
    expect(joinTextItems([piece('Cell biology', 50, 700, 70, true), piece('', 0, 0, 0, true), piece('Mitochondria', 50, 680, 70)])).toBe('Cell biology\n\nMitochondria')
  })

  it('separates text that jumps back to the left on the same line', () => {
    expect(joinTextItems([piece('Page 1', 36, 30, 33), piece('Page 2', 36, 30, 35)])).toBe('Page 1 Page 2')
  })

  it('does not double up spaces', () => {
    expect(joinTextItems([piece('the ', 50, 700, 22), piece('cell', 80, 700, 24)])).toBe('the cell')
  })
})
