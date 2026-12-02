import type { Editor } from '@tiptap/react'
import katex from 'katex'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// A small panel under an equation for writing it. Students don't need to know LaTeX:
// buttons insert fractions, powers, roots and symbols, and the equation updates in the
// note as they type.

interface Helper {
  // What to insert. "|" is where the cursor goes (and where any selected text is placed).
  insert: string
  // A sample drawn on the button.
  sample: string
  title: string
}

const GROUPS: { name: string; helpers: Helper[] }[] = [
  {
    name: 'Structure',
    helpers: [
      { insert: '\\frac{|}{}', sample: '\\frac{a}{b}', title: 'Fraction' },
      { insert: '^{|}', sample: 'x^2', title: 'Power' },
      { insert: '_{|}', sample: 'x_1', title: 'Subscript' },
      { insert: '\\sqrt{|}', sample: '\\sqrt{x}', title: 'Square root' },
      { insert: '\\sqrt[|]{}', sample: '\\sqrt[n]{x}', title: 'Root' },
      { insert: '\\left( | \\right)', sample: '\\left(x\\right)', title: 'Brackets that grow' },
      { insert: '\\sum_{i=1}^{n} |', sample: '\\sum', title: 'Sum' },
      { insert: '\\int_{|}^{} \\, dx', sample: '\\int', title: 'Integral' },
      { insert: '\\lim_{x \\to |}', sample: '\\lim', title: 'Limit' },
      { insert: '\\vec{|}', sample: '\\vec{v}', title: 'Vector' },
      { insert: '\\overline{|}', sample: '\\bar{x}', title: 'Bar (mean)' },
      { insert: '\\text{|}', sample: '\\text{ab}', title: 'Words inside an equation' },
    ],
  },
  {
    name: 'Symbols',
    helpers: [
      ['\\times', 'Times'],
      ['\\div', 'Divide'],
      ['\\pm', 'Plus or minus'],
      ['\\cdot', 'Dot'],
      ['\\ne', 'Not equal'],
      ['\\le', 'Less than or equal'],
      ['\\ge', 'Greater than or equal'],
      ['\\approx', 'Approximately'],
      ['\\propto', 'Proportional to'],
      ['\\infty', 'Infinity'],
      ['\\rightarrow', 'Arrow'],
      ['\\rightleftharpoons', 'Equilibrium'],
      ['^{\\circ}', 'Degrees'],
      ['\\partial', 'Partial'],
    ].map(([cmd, title]) => ({ insert: cmd.startsWith('^') ? cmd : `${cmd} `, sample: cmd.startsWith('^') ? `x${cmd}` : cmd, title })),
  },
  {
    name: 'Greek',
    helpers: ['alpha', 'beta', 'gamma', 'delta', 'Delta', 'theta', 'lambda', 'mu', 'pi', 'rho', 'sigma', 'Sigma', 'phi', 'omega', 'Omega'].map(
      (name) => ({ insert: `\\${name} `, sample: `\\${name}`, title: name }),
    ),
  },
]

const drawn = new Map<string, string>()
const draw = (latex: string) => {
  if (!drawn.has(latex)) drawn.set(latex, katex.renderToString(latex, { throwOnError: false }))
  return drawn.get(latex)!
}

function isValid(latex: string) {
  try {
    katex.renderToString(latex, { throwOnError: true })
    return true
  } catch {
    return false
  }
}

export default function EquationEditor({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const [latex, setLatex] = useState(() => (editor.state.doc.nodeAt(pos)?.attrs.latex as string) ?? '')
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null)
  const done = useRef(false)

  // Sit just under the equation, and follow it when the page scrolls or the equation grows.
  useLayoutEffect(() => {
    const measure = () => {
      const dom = editor.view.nodeDOM(pos)
      if (!(dom instanceof HTMLElement)) return
      const r = dom.getBoundingClientRect()
      const width = panel.current?.offsetWidth ?? 400
      const height = panel.current?.offsetHeight ?? 260
      const below = r.bottom + 8 + height < window.innerHeight
      setPlace({
        top: below ? r.bottom + 8 : Math.max(8, r.top - 8 - height),
        left: Math.max(8, Math.min(r.left - 12, window.innerWidth - width - 8)),
      })
    }
    measure()
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
    }
  }, [editor, pos, latex])

  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  // Put the cursor where a helper wants it, after React has updated the text.
  useLayoutEffect(() => {
    if (caret.current === null || !field.current) return
    field.current.focus()
    field.current.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [latex])

  function change(next: string) {
    setLatex(next)
    editor.commands.updateInlineMath({ latex: next, pos })
  }

  // Leaves the editor with the cursor just after the equation. An empty equation is removed.
  function finish(remove = false) {
    if (done.current) return
    done.current = true
    if (remove || latex.trim() === '') editor.commands.deleteInlineMath({ pos })
    else editor.commands.setTextSelection(pos + 1)
    // Focus straight away (Tiptap's focus command waits a frame, so fast typing would be lost).
    editor.view.focus()
    onClose()
  }

  // Clicking anywhere else finishes, as with any other text.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) finish()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  })

  function insert(helper: Helper) {
    const el = field.current
    const start = el?.selectionStart ?? latex.length
    const end = el?.selectionEnd ?? latex.length
    const selected = latex.slice(start, end)
    const [before, after] = helper.insert.split('|')
    const piece = before + selected + (after ?? '')
    caret.current = start + before.length + selected.length
    change(latex.slice(0, start) + piece + latex.slice(end))
  }

  const valid = latex.trim() === '' || isValid(latex)

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label="Equation"
      className="glass-thick fixed z-50 w-[25rem] max-w-[calc(100vw-1rem)] space-y-2.5 rounded-2xl !bg-white/95 p-3 text-sm shadow-xl dark:!bg-slate-800/95"
      style={place ?? { visibility: 'hidden', top: 0, left: 0 }}
    >
      <textarea
        ref={field}
        aria-label="Equation"
        rows={2}
        value={latex}
        placeholder="Type an equation, like x^2 + 1, or use the buttons"
        spellCheck={false}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
            e.preventDefault()
            finish()
          }
        }}
        className="w-full resize-none rounded-xl border border-black/10 bg-white/80 px-3 py-2 font-mono text-[13px] outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-400/20 dark:border-white/10 dark:bg-white/5"
      />
      {!valid && <p className="text-xs text-amber-700 dark:text-amber-300">Something isn't quite right yet, like a missing bracket.</p>}
      {GROUPS.map((group) => (
        <div key={group.name} role="group" aria-label={group.name} className="flex flex-wrap gap-1">
          {group.helpers.map((h) => (
            <button
              key={h.title}
              type="button"
              title={h.title}
              aria-label={h.title}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(h)}
              className="flex h-8 min-w-8 items-center justify-center rounded-lg border border-black/[.06] bg-white/70 px-1.5 text-[13px] text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-indigo-400/15"
            >
              <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: draw(h.sample) }} />
            </button>
          ))}
        </div>
      ))}
      <div className="flex items-center justify-between pt-0.5">
        <button type="button" onClick={() => finish(true)} className="rounded-full px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/15">
          Remove
        </button>
        <span className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Enter</span>
          <button type="button" onClick={() => finish()} className="rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500">
            Done
          </button>
        </span>
      </div>
    </div>
  )
}
