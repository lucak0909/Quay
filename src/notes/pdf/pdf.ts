import { mergeAttributes, Node, type Editor, type Range } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { db } from '../../db'
import { reportImageProblem } from '../image'
import type { Mark } from './marks'
import PdfRefView from './PdfRefView'
import PdfView from './PdfView'

// A PDF inside a note: a scrollable view of its pages in the line, and a full-screen reader for
// highlighting. The file is stored on this device only; highlights are saved with the note
// (in the PDF node), so they're part of undo and backups.

// Bigger files work, but are slow to open and make backups heavy.
const WARN_OVER = 50 * 1024 * 1024

export interface PdfRequest {
  pdfId: string
  page?: number
  markId?: string
  // Open straight into "Make cards from these pages".
  makeCards?: boolean
}

// Only one note is open at a time; its editor registers how to open the reader.
let openReader: ((request: PdfRequest) => void) | null = null
export function registerPdfReader(open: ((request: PdfRequest) => void) | null) {
  openReader = open
}
export function openPdf(request: PdfRequest) {
  openReader?.(request)
}

export const NotePdf = Node.create({
  name: 'pdf',
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      // Links in the note ("p. 3") point at this, so it survives the PDF moving around.
      id: { default: null, parseHTML: (el) => el.getAttribute('data-pdf-id'), renderHTML: (a) => ({ 'data-pdf-id': a.id }) },
      fileId: { default: null, parseHTML: (el) => el.getAttribute('data-file-id'), renderHTML: (a) => ({ 'data-file-id': a.fileId }) },
      name: { default: '' },
      pages: { default: 0 },
      // How tall the view in the note is, in pixels.
      height: { default: 520 },
      marks: { default: [], rendered: false },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-pdf-id]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)]
  },

  renderText({ node }) {
    return `[PDF: ${node.attrs.name}]`
  },

  addNodeView() {
    return ReactNodeViewRenderer(PdfView)
  },

  // PDFs pasted or dropped into a note are added to it.
  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: new PluginKey('notePdfInput'),
        props: {
          handlePaste: (_view, event) => {
            const files = [...(event.clipboardData?.files ?? [])].filter(isPdf)
            if (files.length === 0) return false
            event.preventDefault()
            insertPdfs(editor, files)
            return true
          },
          handleDrop: (view, event, _slice, moved) => {
            if (moved) return false
            const files = [...(event.dataTransfer?.files ?? [])].filter(isPdf)
            if (files.length === 0) return false
            event.preventDefault()
            insertPdfs(editor, files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
            return true
          },
        },
      }),
    ]
  },
})

// "p. 3" in a note: opens the PDF's reader at that page (and highlight).
export const PdfRef = Node.create({
  name: 'pdfRef',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      pdfId: { default: null },
      page: { default: 1 },
      markId: { default: null },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-pdf-ref]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-pdf-ref': '' })]
  },

  renderText({ node }) {
    return `(p. ${node.attrs.page})`
  },

  addNodeView() {
    return ReactNodeViewRenderer(PdfRefView)
  },
})

export function findPdf(doc: PMNode, pdfId: string): { node: PMNode; pos: number } | null {
  let found: { node: PMNode; pos: number } | null = null
  doc.descendants((node, pos) => {
    if (found) return false
    if (node.type.name === 'pdf' && node.attrs.id === pdfId) found = { node, pos }
  })
  return found
}

export function setMarks(editor: Editor, pdfId: string, marks: Mark[]) {
  const pdf = findPdf(editor.state.doc, pdfId)
  if (!pdf) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pdf.pos, undefined, { ...pdf.node.attrs, marks }))
}

export function setPdfHeight(editor: Editor, pdfId: string, height: number) {
  const pdf = findPdf(editor.state.doc, pdfId)
  if (!pdf) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pdf.pos, undefined, { ...pdf.node.attrs, height }))
}

// "Add to note": the quote goes on a new line under the PDF's line (after anything already
// there), one step in, ending with a link back to the page.
export function addQuoteToNote(editor: Editor, pdfId: string, mark: Mark, quote: string) {
  const { doc } = editor.state
  const pdf = findPdf(doc, pdfId)
  if (!pdf) return
  const blocks: { node: PMNode; pos: number }[] = []
  doc.forEach((node, pos) => blocks.push({ node, pos }))
  const at = blocks.findIndex((b) => pdf.pos >= b.pos && pdf.pos < b.pos + b.node.nodeSize)
  const indent = (blocks[at].node.attrs.indent as number | undefined) ?? 0
  let end = at + 1
  while (end < blocks.length && ((blocks[end].node.attrs.indent as number | undefined) ?? 0) > indent) end++
  const insertAt = end < blocks.length ? blocks[end].pos : doc.content.size
  editor
    .chain()
    .insertContentAt(insertAt, {
      type: 'paragraph',
      attrs: { indent: Math.min(indent + 1, 8) },
      content: [
        { type: 'text', text: `“${quote}” ` },
        { type: 'pdfRef', attrs: { pdfId, page: mark.page, markId: mark.id } },
      ],
    })
    .run()
}

// Saves PDFs the student dropped, pasted or picked, and puts them into the note.
export async function insertPdfs(editor: Editor, files: File[], at?: number) {
  const { inspectPdf } = await import('./pdfjs')
  const before = editor.state.doc
  const target = editor.state.selection
  const nodes = []
  for (const file of files) {
    const checked = await inspectPdf(file)
    if ('problem' in checked) {
      reportImageProblem(`"${file.name}" ${checked.problem}`)
      continue
    }
    if (file.size > WARN_OVER) reportImageProblem(`"${file.name}" is large (${Math.round(file.size / 1024 / 1024)} MB), so it may be slow to open.`)
    const fileId = crypto.randomUUID()
    await db.files.put({ id: fileId, type: 'application/pdf', name: file.name, size: file.size, data: file, createdAt: Date.now() })
    nodes.push({ type: 'pdf', attrs: { id: crypto.randomUUID(), fileId, name: file.name.replace(/\.pdf$/i, ''), pages: checked.pages } })
  }
  if (nodes.length === 0 || editor.isDestroyed) return
  const unchanged = editor.state.doc === before
  const place = at !== undefined && unchanged ? at : unchanged ? { from: target.from, to: target.to } : editor.state.selection.from
  editor.chain().focus().insertContentAt(place, nodes).run()
}

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

// "/PDF": removes what the student typed and asks for a PDF from the computer.
export function pickPdfs(editor: Editor, range: Range) {
  editor.chain().focus().deleteRange(range).run()
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,.pdf', multiple: true })
  input.addEventListener('change', () => insertPdfs(editor, [...(input.files ?? [])].filter(isPdf)))
  input.click()
}
