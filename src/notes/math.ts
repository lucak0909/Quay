import { InlineMath } from '@tiptap/extension-mathematics'
import type { Editor, Range } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'

// Equations live inside a line (so they can be bulleted, indented, collapsed and moved like
// any other text). Type $$x^2$$, use "/Equation", or turn selected text into one.
// Clicking an equation, or pressing Enter on a selected one, opens the equation editor.

// Only one note is open at a time; its editor registers how to open the equation editor.
let openEquation: ((pos: number) => void) | null = null
export function registerEquationEditor(open: ((pos: number) => void) | null) {
  openEquation = open
}

export const NoteMath = InlineMath.extend({
  // In the note's plain text (used for search and for making cards), equations keep their LaTeX.
  renderText({ node }) {
    return `$${node.attrs.latex}$`
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== this.name || !openEquation) return false
        openEquation(selection.from)
        return true
      },
    }
  },
}).configure({
  katexOptions: { throwOnError: false },
  onClick: (_node, pos) => openEquation?.(pos),
})

// Adds an equation and opens the equation editor for it. Without a range, any selected text
// becomes the equation's starting LaTeX; with one (the "/equation" the student typed), it's removed.
export function insertEquation(editor: Editor, range?: Range) {
  const { from, to } = range ?? editor.state.selection
  const latex = range ? '' : editor.state.doc.textBetween(from, to, ' ').trim()
  // No editor focus here: the equation editor takes the focus next.
  editor.commands.insertContentAt({ from, to }, { type: 'inlineMath', attrs: { latex } })
  openEquation?.(from)
}
