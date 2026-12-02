import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { ImageOff, PenLine, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { editDrawing } from './drawing'
import { imageUrl } from './files'

const SIZES: { label: string; width: number | null }[] = [
  { label: 'Small', width: 33 },
  { label: 'Medium', width: 60 },
  { label: 'Full', width: 100 },
  { label: 'Original', width: null },
]

// An image or drawing in a note. Selected (click it), it shows sizes, Edit (drawings) or Draw on it (images),
// and Remove; the handle on its right edge resizes it. Double-click a drawing to edit it.
export default function ImageView({ node, selected, editor, getPos, deleteNode }: ReactNodeViewProps) {
  const fileId = node.attrs.fileId as string | null
  const isDrawing = node.type.name === 'drawing'
  const width = node.attrs.width as number | null
  const [loaded, setUrl] = useState<string | null | undefined>(undefined)
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  // Drawings are saved at twice their size for sharpness; shown at their real size unless resized.
  const [drawnWidth, setDrawnWidth] = useState<number | null>(null)
  const wrapper = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let alive = true
    if (fileId) imageUrl(fileId).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [fileId])

  const setWidth = (next: number | null) => {
    const pos = getPos()
    if (typeof pos === 'number') editor.chain().setImageWidth(pos, next).setNodeSelection(pos).run()
  }

  // Drag the handle: the width follows the pointer, as a share of the line it sits in.
  function startResize(e: React.PointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    const box = wrapper.current
    // Widths are a share of the line the image sits in: the nearest block around it.
    let line = box?.parentElement ?? null
    while (line && getComputedStyle(line).display.startsWith('inline')) line = line.parentElement
    if (!box || !line) return
    const style = getComputedStyle(line)
    const lineWidth = line.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const left = box.getBoundingClientRect().left
    let latest = width
    const move = (ev: PointerEvent) => {
      latest = Math.round(Math.min(100, Math.max(10, ((ev.clientX - left) / lineWidth) * 100)))
      setDragWidth(latest)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDragWidth(null)
      if (latest !== width) setWidth(latest)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // A drawing that hasn't been drawn yet has no picture.
  const url = fileId ? loaded : null
  const shown = dragWidth ?? width

  const draw = () => {
    const pos = getPos()
    if (typeof pos !== 'number') return
    editDrawing(isDrawing ? { pos } : { pos, background: { fileId: fileId! } })
  }
  const editable = editor.isEditable

  return (
    <NodeViewWrapper
      as="span"
      ref={wrapper}
      className={`note-image ${selected ? 'is-selected' : ''}`}
      style={shown ? { width: `${shown}%` } : undefined}
      data-drag-handle
    >
      {url ? (
        <img
          src={url}
          alt={isDrawing ? 'Drawing' : node.attrs.alt || ''}
          draggable={false}
          style={isDrawing && !shown && drawnWidth ? { width: drawnWidth } : undefined}
          onLoad={isDrawing ? (e) => setDrawnWidth(e.currentTarget.naturalWidth / 2) : undefined}
          onDoubleClick={isDrawing && editable ? draw : undefined}
        />
      ) : url === null && isDrawing ? (
        <button type="button" className="note-drawing-empty" onClick={editable ? draw : undefined}>
          <PenLine className="h-4 w-4" aria-hidden="true" />
          Empty drawing{editable ? ' – click to draw' : ''}
        </button>
      ) : url === null ? (
        <span className="note-image-missing">
          <ImageOff className="h-4 w-4" aria-hidden="true" />
          Image not found
        </span>
      ) : (
        <span className="note-image-loading" aria-label="Loading image" />
      )}
      {selected && editable && (
        <>
          <span className="note-image-bar" contentEditable={false}>
            <button type="button" className="note-image-draw" onMouseDown={(e) => e.preventDefault()} onClick={draw}>
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              {isDrawing ? 'Edit' : 'Draw on it'}
            </button>
            {SIZES.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={width === s.width}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setWidth(s.width)}
              >
                {s.label}
              </button>
            ))}
            <button type="button" aria-label={isDrawing ? 'Remove drawing' : 'Remove image'} title={isDrawing ? 'Remove drawing' : 'Remove image'} onMouseDown={(e) => e.preventDefault()} onClick={() => deleteNode()}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
          <span className="note-image-handle" contentEditable={false} aria-hidden="true" onPointerDown={startResize} />
        </>
      )}
    </NodeViewWrapper>
  )
}
