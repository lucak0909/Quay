import { describe, expect, it } from 'vitest'
import { hasMath, splitMath } from './mathText'

describe('splitMath', () => {
  it('finds maths between single dollar signs', () => {
    expect(splitMath('Kinetic energy is $\\frac{1}{2}mv^2$.')).toEqual([
      { math: false, text: 'Kinetic energy is ' },
      { math: true, text: '\\frac{1}{2}mv^2' },
      { math: false, text: '.' },
    ])
  })

  it('finds maths between double dollar signs', () => {
    expect(splitMath('$$E = mc^2$$')).toEqual([{ math: true, text: 'E = mc^2' }])
  })

  it('handles several equations in one line', () => {
    expect(splitMath('$a$ and $b$').filter((p) => p.math).map((p) => p.text)).toEqual(['a', 'b'])
  })

  it('leaves money alone', () => {
    expect(hasMath('It cost $5 and later $10.')).toBe(false)
    expect(hasMath('Prices rose from $20 to $30')).toBe(false)
    expect(hasMath('$ 5 or 6 $')).toBe(false)
  })

  it('leaves escaped dollar signs alone', () => {
    expect(hasMath('Costs \\$5 or \\$6')).toBe(false)
  })

  it('returns plain text unchanged', () => {
    expect(splitMath('No maths here')).toEqual([{ math: false, text: 'No maths here' }])
    expect(splitMath('')).toEqual([])
  })

  it('does not run across lines', () => {
    expect(hasMath('$x\ny$')).toBe(false)
  })
})
