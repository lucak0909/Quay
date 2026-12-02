import { mergeAttributes, Node, type Editor, type Range } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { ImageError, isImage, saveImage } from './files'
import ImageView from './ImageView'

// Images sit inside a line, like equations, so they get a bullet and can be indented,
// collapsed and moved with the rest of the outline. Paste or drop them in, or use "/Image".

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    noteImage: {
      setImageWidth: (pos: number, width: number | null) => ReturnType
    }
  }
}

export const NoteImage = Node.create({
  name: 'image',
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      fileId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-file-id'),
        renderHTML: (attrs) => ({ 'data-file-id': attrs.fileId }),
      },
      alt: { default: '' },
      // Percent of the line's width; null shows the image at its own size (never wider than the line).
      width: {
        default: null,
        parseHTML: (el) => Number(el.getAttribute('data-width')) || null,
        renderHTML: (attrs) => (attrs.width ? { 'data-width': attrs.width } : {}),
      },
    }
  },

  // Only Quay's own images: pictures pasted along with text from websites point at other
  // servers, which the app doesn't load from.
  parseHTML() {
    return [{ tag: 'img[data-file-id]:not([data-scene-id])' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)]
  },

  renderText() {
    return ''
  },

  addCommands() {
    return {
      setImageWidth:
        (pos, width) =>
        ({ tr, state }) => {
          const node = state.doc.nodeAt(pos)
          if (node?.type.name !== this.name && node?.type.name !== 'drawing') return false
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, width })
          return true
        },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView)
  },

  // Pictures pasted or dropped from outside become images in the note.
  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: new PluginKey('noteImageInput'),
        props: {
          handlePaste: (_view, event) => {
            const files = pastedImages(event.clipboardData)
            if (files.length === 0) return false
            event.preventDefault()
            insertImages(editor, files)
            return true
          },
          handleDrop: (view, event, _slice, moved) => {
            if (moved) return false
            const files = [...(event.dataTransfer?.files ?? [])].filter(isImage)
            if (files.length === 0) return false
            event.preventDefault()
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
            insertImages(editor, files, at)
            return true
          },
        },
      }),
    ]
  },
})

// Problems adding an image are shown by the note page (see NoteEditor).
export function reportImageProblem(message: string) {
  window.dispatchEvent(new CustomEvent('quay:notice', { detail: message }))
}

// Saves the images and puts them into the note: where they were dropped, or at the cursor.
export async function insertImages(editor: Editor, files: File[], at?: number) {
  const images = files.filter(isImage)
  if (images.length === 0) return
  const before = editor.state.doc
  const target = editor.state.selection
  const ids: string[] = []
  for (const file of images) {
    try {
      ids.push(await saveImage(file))
    } catch (e) {
      reportImageProblem(e instanceof ImageError ? e.message : "An image couldn't be added.")
    }
  }
  if (ids.length === 0 || editor.isDestroyed) return
  const content = ids.map((fileId) => ({ type: 'image', attrs: { fileId } }))
  // If the note changed while the images were saving, use wherever the cursor is now.
  const unchanged = editor.state.doc === before
  const place = at !== undefined && unchanged ? at : unchanged ? { from: target.from, to: target.to } : editor.state.selection.from
  editor.chain().focus().insertContentAt(place, content).run()
}

// "/Image": removes what the student typed and asks for pictures from the computer.
export function pickImages(editor: Editor, range: Range) {
  editor.chain().focus().deleteRange(range).run()
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true })
  input.addEventListener('change', () => insertImages(editor, [...(input.files ?? [])]))
  input.click()
}

// A paste is treated as pictures only when it has nothing else in it (a screenshot, or "Copy image"
// in a browser). Copying from Word or a spreadsheet also includes a picture of the text; there the
// text is what's wanted.
export function pastedImages(data: DataTransfer | null): File[] {
  if (!data) return []
  const files = [...data.files].filter(isImage)
  if (files.length === 0) return []
  const html = data.getData('text/html')
  const htmlText = html ? new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() : ''
  const plain = data.getData('text/plain').trim()
  return htmlText || (plain && !html) ? [] : files
}
