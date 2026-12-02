import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { ReactNodeViewRenderer } from '@tiptap/react'
import haskell from 'highlight.js/lib/languages/haskell'
import latex from 'highlight.js/lib/languages/latex'
import matlab from 'highlight.js/lib/languages/matlab'
import scala from 'highlight.js/lib/languages/scala'
import { common, createLowlight } from 'lowlight'
import CodeBlockView from './CodeBlockView'
import { normaliseLanguage } from './codeLanguages'

// Code blocks with syntax colouring and a language picker. Without a chosen language the
// colouring guesses; typing ```python at the start of a line picks one straight away.

const lowlight = createLowlight(common)
lowlight.register({ haskell, latex, matlab, scala })

export const NoteCodeBlock = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      // "```py" and friends become the language's proper name, so the picker shows it.
      language: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const cls = [...(el.firstElementChild?.classList ?? [])].find((c) => c.startsWith('language-'))
          return normaliseLanguage(cls?.slice('language-'.length))
        },
        rendered: false,
      },
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView)
  },
}).configure({ lowlight })
