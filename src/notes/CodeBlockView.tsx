import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { LANGUAGES, normaliseLanguage } from './codeLanguages'

// A code block with a language picker and a copy button in its corner.
export default function CodeBlockView({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const language = normaliseLanguage(node.attrs.language)
  const known = LANGUAGES.some((l) => l.id === language)
  const [copied, setCopied] = useState(false)

  return (
    <NodeViewWrapper className="code-block group/code relative">
      <div contentEditable={false} className="code-block-bar">
        <select
          aria-label="Code language"
          value={language ?? ''}
          disabled={!editor.isEditable}
          onChange={(e) => updateAttributes({ language: e.target.value || null })}
        >
          <option value="">Auto-detect</option>
          {!known && language && <option value={language}>{language}</option>}
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Copy code"
          title="Copy code"
          onClick={() => {
            navigator.clipboard?.writeText(node.textContent).then(() => {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1200)
            })
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </div>
      <pre>
        <NodeViewContent<'code'> as="code" className={language ? `language-${language}` : undefined} />
      </pre>
    </NodeViewWrapper>
  )
}
