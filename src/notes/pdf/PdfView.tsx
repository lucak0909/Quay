import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { BookOpen, FileText, Highlighter, Sparkles, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { db } from '../../db'
import type { Mark } from './marks'
import { openPdf, setPdfHeight } from './pdf'

// The pages are drawn by PDF.js, which only loads once a note actually has a PDF.
const PdfPages = lazy(() => import('./PdfPages'))

const MIN_HEIGHT = 220
const MAX_HEIGHT = 1400

// A PDF in a note: its name and size, Open (full-screen reader for highlighting) and Make cards,
// and a scrollable view of its pages showing the highlights. Drag the bottom edge to make it taller.
export default function PdfView({ node, selected, editor, deleteNode }: ReactNodeViewProps) {
  const { id, fileId, name, pages, height } = node.attrs as { id: string; fileId: string; name: string; pages: number; height: number }
  const marks = (node.attrs.marks ?? []) as Mark[]
  const [doc, setDoc] = useState<PDFDocumentProxy | null | undefined>(undefined)
  const [size, setSize] = useState<number | null>(null)
  const [dragHeight, setDragHeight] = useState<number | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    import('./pdfjs')
      .then(({ loadPdf }) => loadPdf(fileId))
      .then((d) => alive && setDoc(d))
      .catch(() => alive && setDoc(null))
    db.files.get(fileId).then((f) => alive && setSize(f?.size ?? null))
    return () => {
      alive = false
    }
  }, [fileId])

  function startResize(e: React.PointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    const startY = e.clientY
    const start = height
    let latest = start
    const move = (ev: PointerEvent) => {
      latest = Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, start + ev.clientY - startY)))
      setDragHeight(latest)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDragHeight(null)
      if (latest !== start) setPdfHeight(editor, id, latest)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const editable = editor.isEditable
  const button = 'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition'

  return (
    <NodeViewWrapper as="span" ref={wrapper} className={`note-pdf ${selected ? 'is-selected' : ''}`} data-drag-handle>
      <span className="note-pdf-bar" contentEditable={false}>
        <FileText className="h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-medium">{name || 'PDF'}</span>
        <span className="hidden shrink-0 text-xs text-slate-500 sm:inline dark:text-slate-400">
          {pages} {pages === 1 ? 'page' : 'pages'}
          {size ? ` · ${formatSize(size)}` : ''}
          {marks.length > 0 && (
            <>
              {' · '}
              <Highlighter className="mb-0.5 inline h-3 w-3" aria-hidden="true" /> {marks.length}
            </>
          )}
        </span>
        <button type="button" className={`${button} bg-indigo-600 text-white hover:bg-indigo-500`} onClick={() => openPdf({ pdfId: id })}>
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Open
        </button>
        <button
          type="button"
          className={`${button} text-slate-700 hover:bg-black/[.06] dark:text-slate-200 dark:hover:bg-white/10`}
          onClick={() => openPdf({ pdfId: id, makeCards: true })}
          title="Make flashcards from some of its pages"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
          <span className="hidden sm:inline">Make cards</span>
        </button>
        {selected && editable && (
          <button type="button" aria-label="Remove PDF" title="Remove PDF from the note" className={`${button} text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/15`} onClick={() => deleteNode()}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </span>
      <span className="note-pdf-body" contentEditable={false} style={{ height: dragHeight ?? height }} onDoubleClick={() => openPdf({ pdfId: id })}>
        {doc === null ? (
          <span className="flex h-full items-center justify-center text-sm text-slate-500">This PDF couldn't be found on this device.</span>
        ) : doc ? (
          <Suspense fallback={null}>
            <PdfPages doc={doc} marks={marks} />
          </Suspense>
        ) : null}
      </span>
      {editable && <span className="note-pdf-handle" contentEditable={false} onPointerDown={startResize} aria-hidden="true" title="Drag to resize" />}
    </NodeViewWrapper>
  )
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
