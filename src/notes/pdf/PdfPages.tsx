import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { MARK_COLORS, type Mark } from './marks'

// The pages of a PDF, one under another, fitted to the width available. Pages are drawn only as
// they come into view. With `selectable`, there's a text layer so text can be selected and marked.

export interface PdfPagesHandle {
  scrollToPage: (page: number, markId?: string) => void
}

interface Props {
  doc: PDFDocumentProxy
  marks: Mark[]
  // Extra zoom on top of "fit to width" (1 = fit).
  zoom?: number
  // At "fit", pages are never wider than this, so text stays comfortable to read on big screens.
  maxWidth?: number
  selectable?: boolean
  activeMarkId?: string | null
  onMarkClick?: (mark: Mark, rect: DOMRect) => void
  onPageChange?: (page: number) => void
}

const GAP = 12

const PdfPages = forwardRef<PdfPagesHandle, Props>(function PdfPages({ doc, marks, zoom = 1, maxWidth = Infinity, selectable = false, activeMarkId, onMarkClick, onPageChange }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const [sizes, setSizes] = useState<{ width: number; height: number }[] | null>(null)
  const [width, setWidth] = useState(0)

  // Page sizes at 100%, so the whole document can be laid out before anything is drawn.
  useEffect(() => {
    let alive = true
    Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1).then((p) => p.getViewport({ scale: 1 })))).then(
      (views) => alive && setSizes(views.map((v) => ({ width: v.width, height: v.height }))),
    )
    return () => {
      alive = false
    }
  }, [doc])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const widest = sizes ? Math.max(...sizes.map((s) => s.width)) : 1
  const scale = width ? (Math.min(width - 2 * GAP, maxWidth) / widest) * zoom : 0

  useImperativeHandle(ref, () => ({
    scrollToPage(page, markId) {
      const scroller = box.current
      const target = scroller?.querySelector<HTMLElement>(`[data-page="${page}"]`)
      if (!scroller || !target) return
      const mark = markId ? marks.find((m) => m.id === markId) : undefined
      const offset = mark?.boxes[0] ? mark.boxes[0][1] * scale - 80 : -GAP
      scroller.scrollTo({ top: target.offsetTop + offset, behavior: 'smooth' })
    },
  }))

  // Report the page nearest the top, for "Page 3 of 12".
  useEffect(() => {
    const scroller = box.current
    if (!scroller || !onPageChange || !sizes) return
    const onScroll = () => {
      const pages = [...scroller.querySelectorAll<HTMLElement>('[data-page]')]
      const mid = scroller.scrollTop + scroller.clientHeight / 3
      const current = pages.findLast((p) => p.offsetTop <= mid)
      onPageChange(Number(current?.dataset.page ?? 1))
    }
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [onPageChange, sizes, scale])

  return (
    <div ref={box} className="pdf-pages h-full overflow-auto">
      {sizes && scale > 0 && (
        <div className="flex flex-col items-center" style={{ gap: GAP, padding: GAP }}>
          {sizes.map((size, i) => (
            <Page
              key={i}
              doc={doc}
              number={i + 1}
              width={size.width * scale}
              height={size.height * scale}
              scale={scale}
              selectable={selectable}
              marks={marks.filter((m) => m.page === i + 1)}
              activeMarkId={activeMarkId}
              onMarkClick={onMarkClick}
              root={box}
            />
          ))}
        </div>
      )}
    </div>
  )
})

export default PdfPages

function Page({
  doc,
  number,
  width,
  height,
  scale,
  selectable,
  marks,
  activeMarkId,
  onMarkClick,
  root,
}: {
  doc: PDFDocumentProxy
  number: number
  width: number
  height: number
  scale: number
  selectable: boolean
  marks: Mark[]
  activeMarkId?: string | null
  onMarkClick?: (mark: Mark, rect: DOMRect) => void
  root: React.RefObject<HTMLDivElement | null>
}) {
  const el = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  // Draw only pages on (or near) the screen.
  useEffect(() => {
    const target = el.current
    if (!target) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { root: root.current, rootMargin: '600px 0px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [root])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let page: PDFPageProxy | null = null
    let task: { cancel: () => void } | null = null
    let textLayer: { cancel: () => void } | null = null
    ;(async () => {
      page = await doc.getPage(number)
      if (cancelled || !canvas.current) return
      const viewport = page.getViewport({ scale })
      const ratio = window.devicePixelRatio || 1
      const c = canvas.current
      c.width = Math.floor(viewport.width * ratio)
      c.height = Math.floor(viewport.height * ratio)
      const render = page.render({ canvas: c, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] })
      task = render
      await render.promise.catch(() => {})
      if (cancelled || !selectable || !text.current) return
      const { TextLayer } = await import('pdfjs-dist')
      // The page may have scrolled out of view (and its text layer gone) while that loaded.
      if (cancelled || !text.current) return
      text.current.replaceChildren()
      const layer = new TextLayer({ textContentSource: page.streamTextContent(), container: text.current, viewport })
      textLayer = layer
      await layer.render().catch(() => {})
    })()
    return () => {
      cancelled = true
      task?.cancel()
      textLayer?.cancel()
    }
  }, [visible, doc, number, scale, selectable])

  // The text layer sits above the marks (so text can be selected anywhere); a plain click finds the mark under it.
  function clickMark(e: React.MouseEvent) {
    if (!window.getSelection()?.isCollapsed) return
    const rect = el.current!.getBoundingClientRect()
    const x = (e.clientX - rect.left) / scale
    const y = (e.clientY - rect.top) / scale
    const hit = marks.findLast((m) => m.boxes.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t - 2 && y <= t + h + 2))
    if (!hit) return
    const first = el.current!.querySelector(`[data-mark="${hit.id}"]`)
    onMarkClick!(hit, (first ?? el.current!).getBoundingClientRect())
  }

  return (
    <div
      ref={el}
      data-page={number}
      className="pdf-page relative shrink-0 bg-white shadow-[0_1px_4px_rgb(15_23_42/0.18)]"
      style={{ width, height, ['--scale-factor' as string]: scale, ['--total-scale-factor' as string]: scale }}
      onClick={onMarkClick ? (e) => clickMark(e) : undefined}
    >
      {visible && <canvas ref={canvas} className="absolute inset-0 h-full w-full" />}
      <div className="pdf-marks pointer-events-none absolute inset-0">
        {marks.map((m) => {
          const color = MARK_COLORS.find((c) => c.id === m.color) ?? MARK_COLORS[0]
          return m.boxes.map((b, i) => (
            <span
              key={`${m.id}-${i}`}
              data-mark={m.id}
              className={`pdf-mark pdf-mark-${m.kind} ${activeMarkId === m.id ? 'is-active' : ''}`}
              style={{
                left: b[0] * scale,
                top: b[1] * scale,
                width: b[2] * scale,
                height: b[3] * scale,
                ['--mark-fill' as string]: color.fill,
                ['--mark-line' as string]: color.line,
              }}
            />
          ))
        })}
      </div>
      {selectable && visible && <div ref={text} className="textLayer" />}
      {marks.some((m) => m.comment) && (
        <div className="pointer-events-none absolute inset-0">
          {marks
            .filter((m) => m.comment && m.boxes[0])
            .map((m) => (
              <span key={m.id} className="pdf-comment-dot" style={{ left: width - 10, top: m.boxes[0][1] * scale }} title={m.comment} />
            ))}
        </div>
      )}
    </div>
  )
}
