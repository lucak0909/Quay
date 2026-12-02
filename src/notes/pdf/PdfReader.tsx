import type { Editor } from '@tiptap/react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import 'pdfjs-dist/web/pdf_viewer.css'
import { Copy, Highlighter, ListTree, MessageSquare, Minus, NotebookPen, Plus, Sparkles, Strikethrough, Trash2, Underline, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../../db'
import { boxesFromSelection, cleanQuote, MARK_COLORS, type Mark, type MarkColor, type MarkKind } from './marks'
import { PDF_HANDOFF_KEY } from './handoff'
import { addQuoteToNote, findPdf, setMarks, type PdfRequest } from './pdf'
import PdfPages, { type PdfPagesHandle } from './PdfPages'
import { loadPdf, pagesText } from './pdfjs'

const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]

interface Selected {
  page: number
  boxes: Mark['boxes']
  text: string
  // Where to show the toolbar.
  at: { x: number; y: number }
}

// The full-screen PDF reader: select text to highlight, underline or strike it, add it to the note
// as a quote, or copy it. Click a highlight to change its colour, comment on it or delete it.
export default function PdfReader({ editor, request, onClose }: { editor: Editor; request: PdfRequest; onClose: () => void }) {
  const navigate = useNavigate()
  const found = findPdf(editor.state.doc, request.pdfId)
  const fileId = found?.node.attrs.fileId as string | undefined
  const name = (found?.node.attrs.name as string | undefined) || 'PDF'
  const [doc, setDoc] = useState<PDFDocumentProxy | null | undefined>(undefined)
  const [marks, setLocalMarks] = useState<Mark[]>(() => (found?.node.attrs.marks as Mark[] | undefined) ?? [])
  const [zoom, setZoom] = useState(1)
  const [page, setPage] = useState(request.page ?? 1)
  const [list, setList] = useState(() => window.innerWidth >= 1024 && marks.length > 0)
  const [selected, setSelected] = useState<Selected | null>(null)
  const [active, setActive] = useState<{ mark: Mark; at: { x: number; y: number } } | null>(null)
  const [makeCards, setMakeCards] = useState(Boolean(request.makeCards))
  const [notice, setNotice] = useState<string | null>(null)
  const pages = useRef<PdfPagesHandle>(null)
  const area = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!fileId) return
    let alive = true
    loadPdf(fileId).then(
      (d) => alive && setDoc(d),
      () => alive && setDoc(null),
    )
    return () => {
      alive = false
    }
  }, [fileId])

  // Open at the page (and highlight) asked for, once the pages are laid out.
  useEffect(() => {
    if (!doc || (!request.page && !request.markId)) return
    const timer = window.setTimeout(() => pages.current?.scrollToPage(request.page ?? 1, request.markId), 350)
    if (request.markId) setActiveById(request.markId)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc])

  function setActiveById(markId: string) {
    const mark = marks.find((m) => m.id === markId)
    if (mark) setActive({ mark, at: { x: window.innerWidth / 2, y: 120 } })
  }

  const save = useCallback(
    (next: Mark[]) => {
      setLocalMarks(next)
      setMarks(editor, request.pdfId, next)
    },
    [editor, request.pdfId],
  )

  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(null), 2500)
  }

  // After selecting text in the PDF, show the toolbar above it.
  function onMouseUp() {
    window.setTimeout(() => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || !sel.rangeCount) return setSelected(null)
      const range = sel.getRangeAt(0)
      const pageEl = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>('[data-page]')
      if (!pageEl || !area.current?.contains(pageEl)) return setSelected(null)
      const pageRect = pageEl.getBoundingClientRect()
      const scale = Number(getComputedStyle(pageEl).getPropertyValue('--scale-factor')) || 1
      // Only the part of the selection on the page where it started.
      const rects = [...range.getClientRects()].filter((r) => r.top >= pageRect.top - 2 && r.bottom <= pageRect.bottom + 2)
      const boxes = boxesFromSelection(rects, pageRect, scale)
      const text = cleanQuote(sel.toString())
      if (!boxes.length || !text) return setSelected(null)
      const first = rects[0]
      setActive(null)
      setSelected({ page: Number(pageEl.dataset.page), boxes, text, at: { x: first.left + first.width / 2, y: first.top } })
    }, 0)
  }

  function addMark(kind: MarkKind, color: MarkColor): Mark | null {
    if (!selected) return null
    const mark: Mark = { id: crypto.randomUUID(), page: selected.page, kind, color, boxes: selected.boxes, text: selected.text, createdAt: Date.now() }
    save([...marks, mark])
    window.getSelection()?.removeAllRanges()
    setSelected(null)
    return mark
  }

  function quote(mark: Mark) {
    addQuoteToNote(editor, request.pdfId, mark, mark.text)
    flash('Added to your note')
  }

  function updateMark(id: string, changes: Partial<Mark>) {
    const next = marks.map((m) => (m.id === id ? { ...m, ...changes } : m))
    save(next)
    setActive((a) => (a && a.mark.id === id ? { ...a, mark: { ...a.mark, ...changes } } : a))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selected || active || makeCards) {
        setSelected(null)
        setActive(null)
        setMakeCards(false)
        window.getSelection()?.removeAllRanges()
      } else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, active, makeCards, onClose])

  const zoomBy = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.001)
    setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))])
  }

  const bar = 'flex items-center gap-1 rounded-xl bg-white p-1 shadow-xl ring-1 ring-black/5 dark:bg-slate-800 dark:ring-white/10'
  const iconButton = 'flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-lg px-2 text-sm text-slate-700 hover:bg-black/[.06] dark:text-slate-200 dark:hover:bg-white/10'
  const byPage = [...marks].sort((a, b) => a.page - b.page || (a.boxes[0]?.[1] ?? 0) - (b.boxes[0]?.[1] ?? 0))

  return (
    <div role="dialog" aria-label="PDF reader" className="pdf-reader fixed inset-0 z-[70] flex flex-col bg-slate-100 dark:bg-slate-950">
      <div className="flex items-center gap-2 border-b border-black/[.06] bg-white/90 px-3 py-2 dark:border-white/10 dark:bg-slate-900/90">
        <button type="button" className={iconButton} onClick={onClose} aria-label="Close the PDF" title="Close (Esc)">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</p>
        {doc && (
          <span className="hidden text-xs tabular-nums text-slate-500 sm:inline dark:text-slate-400">
            Page {page} of {doc.numPages}
          </span>
        )}
        <div className="flex items-center">
          <button type="button" className={iconButton} onClick={() => zoomBy(-1)} aria-label="Zoom out">
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={`${iconButton} w-14 text-xs tabular-nums`} onClick={() => setZoom(1)} title="Fit to width" aria-label={`Fit to width (now ${Math.round(zoom * 100)}%)`}>
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className={iconButton} onClick={() => zoomBy(1)} aria-label="Zoom in">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <button type="button" className={`${iconButton} ${list ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-200' : ''}`} aria-pressed={list} onClick={() => setList((v) => !v)}>
          <ListTree className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Highlights</span>
          {marks.length > 0 && <span className="text-xs tabular-nums">{marks.length}</span>}
        </button>
        <button type="button" className="flex items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500" onClick={() => setMakeCards(true)}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Make cards</span>
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div ref={area} className="relative min-w-0 flex-1" onMouseUp={onMouseUp}>
          {doc === null || !fileId ? (
            <p className="p-8 text-center text-sm text-slate-500">This PDF couldn't be opened.</p>
          ) : doc ? (
            <PdfPages
              ref={pages}
              doc={doc}
              marks={marks}
              zoom={zoom}
              maxWidth={920}
              selectable
              activeMarkId={active?.mark.id}
              onPageChange={setPage}
              onMarkClick={(mark, rect) => {
                setSelected(null)
                setActive({ mark, at: { x: rect.left + rect.width / 2, y: rect.top } })
              }}
            />
          ) : (
            <p className="p-8 text-center text-sm text-slate-500">Opening…</p>
          )}
        </div>

        {list && (
          <aside aria-label="Highlights" className="w-80 shrink-0 overflow-y-auto border-l border-black/[.06] bg-white/80 p-3 dark:border-white/10 dark:bg-slate-900/80">
            <h2 className="px-1 pb-2 text-sm font-semibold">Highlights</h2>
            {byPage.length === 0 ? (
              <p className="px-1 text-sm text-slate-500 dark:text-slate-400">Select text in the PDF to highlight it. Your highlights will be listed here.</p>
            ) : (
              <ul className="space-y-1.5">
                {byPage.map((m) => {
                  const color = MARK_COLORS.find((c) => c.id === m.color) ?? MARK_COLORS[0]
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => {
                          pages.current?.scrollToPage(m.page, m.id)
                          setActive({ mark: m, at: { x: window.innerWidth / 2, y: 140 } })
                        }}
                        className={`w-full rounded-xl border-l-4 px-3 py-2 text-left text-sm hover:bg-black/[.04] dark:hover:bg-white/[.06] ${active?.mark.id === m.id ? 'bg-indigo-500/10' : ''}`}
                        style={{ borderColor: color.line }}
                      >
                        <span className="line-clamp-3">{m.text}</span>
                        {m.comment && (
                          <span className="mt-1 flex items-start gap-1 text-xs text-slate-600 dark:text-slate-300">
                            <MessageSquare className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                            {m.comment}
                          </span>
                        )}
                        <span className="mt-1 block text-xs text-slate-400">Page {m.page}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>
        )}
      </div>

      {selected && (
        <div role="toolbar" aria-label="Mark the selected text" className={`${bar} fixed z-[80] -translate-x-1/2 -translate-y-full`} style={{ left: clampX(selected.at.x), top: Math.min(window.innerHeight - 16, Math.max(64, selected.at.y - 8)) }} onMouseDown={(e) => e.preventDefault()}>
          {MARK_COLORS.map((c) => (
            <button key={c.id} type="button" aria-label={`Highlight ${c.label.toLowerCase()}`} title={`Highlight (${c.label.toLowerCase()})`} className={iconButton} onClick={() => addMark('highlight', c.id)}>
              <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: c.line }} />
            </button>
          ))}
          <span className="mx-0.5 h-5 w-px bg-black/10 dark:bg-white/15" />
          <button type="button" aria-label="Underline" title="Underline" className={iconButton} onClick={() => addMark('underline', 'blue')}>
            <Underline className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Strike through" title="Strike through" className={iconButton} onClick={() => addMark('strike', 'pink')}>
            <Strikethrough className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-5 w-px bg-black/10 dark:bg-white/15" />
          <button
            type="button"
            title="Highlight it and add it to your note as a quote"
            className={iconButton}
            onClick={() => {
              const mark = addMark('highlight', 'yellow')
              if (mark) quote(mark)
            }}
          >
            <NotebookPen className="h-4 w-4" aria-hidden="true" />
            Add to note
          </button>
          <button
            type="button"
            aria-label="Copy"
            title="Copy"
            className={iconButton}
            onClick={() => {
              navigator.clipboard?.writeText(selected.text)
              flash('Copied')
            }}
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {active && (
        <MarkPanel
          key={active.mark.id}
          mark={active.mark}
          at={active.at}
          onColor={(color) => updateMark(active.mark.id, { color })}
          onKind={(kind) => updateMark(active.mark.id, { kind })}
          onComment={(comment) => updateMark(active.mark.id, { comment: comment.trim() || undefined })}
          onQuote={() => quote(active.mark)}
          onDelete={() => {
            save(marks.filter((m) => m.id !== active.mark.id))
            setActive(null)
          }}
          onClose={() => setActive(null)}
        />
      )}

      {makeCards && doc && (
        <MakeCardsPanel
          doc={doc}
          page={page}
          name={name}
          onCancel={() => setMakeCards(false)}
          onGo={async (from, to) => {
            const text = await pagesText(doc, from, to)
            if (!text.trim()) {
              flash("Those pages don't have any text to read (they may be scanned images).")
              return
            }
            const title = from === to ? `${name} (page ${from})` : `${name} (pages ${from}–${to})`
            await db.appSettings.put({ key: PDF_HANDOFF_KEY, value: JSON.stringify({ text, name: title }) })
            onClose()
            navigate('/generate?from=pdf')
          }}
        />
      )}

      {notice && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl dark:bg-white dark:text-slate-900">
          {notice}
        </div>
      )}
    </div>
  )
}

const clampX = (x: number) => Math.min(window.innerWidth - 200, Math.max(200, x))

function MarkPanel({
  mark,
  at,
  onColor,
  onKind,
  onComment,
  onQuote,
  onDelete,
  onClose,
}: {
  mark: Mark
  at: { x: number; y: number }
  onColor: (c: MarkColor) => void
  onKind: (k: MarkKind) => void
  onComment: (text: string) => void
  onQuote: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const [comment, setComment] = useState(mark.comment ?? '')
  const ref = useRef<HTMLDivElement>(null)
  const below = at.y < 260

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return
      if ((e.target as HTMLElement).closest?.('aside[aria-label="Highlights"]')) return
      onClose()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [onClose])

  const kinds: { id: MarkKind; label: string; Icon: typeof Highlighter }[] = [
    { id: 'highlight', label: 'Highlight', Icon: Highlighter },
    { id: 'underline', label: 'Underline', Icon: Underline },
    { id: 'strike', label: 'Strike through', Icon: Strikethrough },
  ]
  const button = 'flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-lg px-2 text-sm text-slate-700 hover:bg-black/[.06] dark:text-slate-200 dark:hover:bg-white/10'

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Highlight"
      className={`fixed z-[80] w-80 -translate-x-1/2 space-y-2 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-black/5 dark:bg-slate-800 dark:ring-white/10 ${below ? '' : '-translate-y-full'}`}
      style={{ left: clampX(at.x), top: below ? at.y + 28 : at.y - 8 }}
    >
      <div className="flex items-center gap-1">
        {MARK_COLORS.map((c) => (
          <button key={c.id} type="button" aria-label={c.label} aria-pressed={mark.color === c.id} className={`${button} ${mark.color === c.id ? 'bg-black/[.06] dark:bg-white/10' : ''}`} onClick={() => onColor(c.id)}>
            <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: c.line }} />
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px bg-black/10 dark:bg-white/15" />
        {kinds.map((k) => (
          <button key={k.id} type="button" aria-label={k.label} title={k.label} aria-pressed={mark.kind === k.id} className={`${button} ${mark.kind === k.id ? 'bg-black/[.06] dark:bg-white/10' : ''}`} onClick={() => onKind(k.id)}>
            <k.Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
      </div>
      <textarea
        aria-label="Comment"
        rows={2}
        value={comment}
        placeholder="Add a comment…"
        onChange={(e) => setComment(e.target.value)}
        onBlur={() => comment !== (mark.comment ?? '') && onComment(comment)}
        className="w-full resize-none rounded-xl border border-black/10 bg-white/80 px-3 py-2 text-sm outline-none focus:border-indigo-300 dark:border-white/10 dark:bg-white/5"
      />
      <div className="flex items-center justify-between">
        <button
          type="button"
          className={`${button} text-red-600 dark:text-red-300`}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={button}
            onClick={() => {
              if (comment !== (mark.comment ?? '')) onComment(comment)
              onQuote()
            }}
          >
            <NotebookPen className="h-4 w-4" aria-hidden="true" />
            Add to note
          </button>
          <button
            type="button"
            className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
            onClick={() => {
              if (comment !== (mark.comment ?? '')) onComment(comment)
              onClose()
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function MakeCardsPanel({ doc, page, name, onCancel, onGo }: { doc: PDFDocumentProxy; page: number; name: string; onCancel: () => void; onGo: (from: number, to: number) => Promise<void> }) {
  const n = doc.numPages
  const [from, setFrom] = useState(n <= 20 ? 1 : page)
  const [to, setTo] = useState(n <= 20 ? n : Math.min(n, page + 9))
  const [busy, setBusy] = useState(false)
  const valid = from >= 1 && to <= n && from <= to
  const field = 'w-20 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-sm tabular-nums outline-none focus:border-indigo-300 dark:border-white/10 dark:bg-white/5'
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div role="dialog" aria-label="Make cards from this PDF" className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-800">
        <div>
          <h2 className="font-semibold">Make cards from {name}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Choose the pages. You'll see the cost before anything is sent.</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            Pages
            <input type="number" aria-label="From page" min={1} max={n} value={from} onChange={(e) => setFrom(Number(e.target.value))} className={field} />
          </label>
          <label className="flex items-center gap-2">
            to
            <input type="number" aria-label="To page" min={1} max={n} value={to} onChange={(e) => setTo(Number(e.target.value))} className={field} />
          </label>
          <span className="text-slate-500 dark:text-slate-400">of {n}</span>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded-full px-4 py-1.5 text-sm font-medium hover:bg-black/[.05] dark:hover:bg-white/10" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!valid || busy}
            className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            onClick={async () => {
              setBusy(true)
              await onGo(from, to)
              setBusy(false)
            }}
          >
            {busy ? 'Reading…' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  )
}
