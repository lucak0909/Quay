import { mergeAttributes, Node, type Editor, type Range } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import ImageView from './ImageView'

// A sketch inside a line of a note. The note shows a picture of it (fileId, an SVG); editing opens
// the full drawing editor with the drawing itself (sceneId, Excalidraw's JSON). Each save makes new
// files, so undo in the note brings back the previous version; unused files are tidied away later.

export interface DrawingRequest {
  // Where the drawing is in the note.
  pos: number
  // A picture to draw on, when annotating an image.
  background?: { fileId: string }
}

// Only one note is open at a time; its editor registers how to open the drawing editor.
let openDrawing: ((request: DrawingRequest) => void) | null = null
export function registerDrawingEditor(open: ((request: DrawingRequest) => void) | null) {
  openDrawing = open
}
export function editDrawing(request: DrawingRequest) {
  openDrawing?.(request)
}

export const NoteDrawing = Node.create({
  name: 'drawing',
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      sceneId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-scene-id'),
        renderHTML: (attrs) => ({ 'data-scene-id': attrs.sceneId }),
      },
      fileId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-file-id'),
        renderHTML: (attrs) => ({ 'data-file-id': attrs.fileId }),
      },
      width: {
        default: null,
        parseHTML: (el) => Number(el.getAttribute('data-width')) || null,
        renderHTML: (attrs) => (attrs.width ? { 'data-width': attrs.width } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'img[data-scene-id]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)]
  },

  renderText() {
    return ''
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView)
  },
})

// "/Drawing": a new, empty drawing, opened straight away.
export function insertDrawing(editor: Editor, range: Range) {
  editor.chain().focus().deleteRange(range).insertContent({ type: 'drawing' }).run()
  editDrawing({ pos: range.from })
}
