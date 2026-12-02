// Cards and notes write maths as LaTeX between dollar signs: "$\frac{1}{2}mv^2$".
// A dollar sign only starts maths when text follows it directly, and only ends it when
// text comes right before it and no digit right after, so "$5 and $10" stays plain text.

export interface TextPart {
  math: boolean
  text: string
}

const MATH = /\$\$([^$\n]+?)\$\$|(?<![\\$])\$(?=[^\s$])([^$\n]*?[^\s\\$])\$(?![\d$])/g

export function splitMath(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  for (const match of text.matchAll(MATH)) {
    const latex = (match[1] ?? match[2]).trim()
    if (!latex) continue
    if (match.index > last) parts.push({ math: false, text: text.slice(last, match.index) })
    parts.push({ math: true, text: latex })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ math: false, text: text.slice(last) })
  return parts
}

export const hasMath = (text: string) => splitMath(text).some((p) => p.math)
