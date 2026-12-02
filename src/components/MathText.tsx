import { useEffect, useState } from 'react'
import { splitMath } from '../cards/mathText'

type Render = (latex: string) => string

// Loaded only once a card actually contains maths, so studying other subjects stays light.
let renderer: Promise<Render> | null = null
function loadRenderer(): Promise<Render> {
  renderer ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([katex]) => (latex: string) =>
    katex.default.renderToString(latex, { throwOnError: false }),
  )
  return renderer
}

// Text with any $…$ maths drawn as real equations. Until the maths renderer has loaded, shows the text as written.
export default function MathText({ text }: { text: string }) {
  const parts = splitMath(text)
  const needsMath = parts.some((p) => p.math)
  const [render, setRender] = useState<Render | null>(null)

  useEffect(() => {
    if (!needsMath || render) return
    let alive = true
    loadRenderer().then((r) => alive && setRender(() => r))
    return () => {
      alive = false
    }
  }, [needsMath, render])

  if (!needsMath || !render) return <>{text}</>
  return (
    <>
      {parts.map((p, i) =>
        p.math ? (
          // KaTeX escapes the text it's given and leaves out links and HTML by default, so this is safe to insert.
          <span key={i} dangerouslySetInnerHTML={{ __html: render(p.text) }} />
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}
