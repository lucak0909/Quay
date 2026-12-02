import { convertToExcalidrawElements, Excalidraw, exportToBlob, getDataURL, getNonDeletedElements, MainMenu, serializeAsJSON } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { BinaryFileData, DataURL, ExcalidrawImperativeAPI, ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types'
import type { Editor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { db } from '../db'
import type { DrawingRequest } from './drawing'

// The full-screen drawing editor (Excalidraw: shapes, arrows, freehand pen, text). Loaded only when
// a drawing is opened, as it's large. Done saves the drawing and a picture of it into the note.

const dark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

// The drawing to start from: the saved one, or a picture to draw on (fitted to a comfortable size).
async function loadInitial(editor: Editor, request: DrawingRequest): Promise<ExcalidrawInitialDataState> {
  const node = editor.state.doc.nodeAt(request.pos)
  const sceneId = node?.type.name === 'drawing' ? (node.attrs.sceneId as string | null) : null
  if (sceneId) {
    const file = await db.files.get(sceneId)
    if (file) {
      const scene = JSON.parse(await file.data.text())
      return { elements: scene.elements, appState: { ...scene.appState, collaborators: undefined }, files: scene.files, scrollToContent: true }
    }
  }
  if (request.background) {
    const image = await db.files.get(request.background.fileId)
    if (image) {
      const id = request.background.fileId as BinaryFileData['id']
      const dataURL = (await getDataURL(image.data)) as DataURL
      const scale = Math.min(1, 1000 / Math.max(image.width ?? 1000, image.height ?? 1000))
      const width = (image.width ?? 1000) * scale
      const height = (image.height ?? 750) * scale
      return {
        // Locked, so drawing on top never moves the picture underneath.
        elements: convertToExcalidrawElements([{ type: 'image', fileId: id, x: 0, y: 0, width, height, locked: true }]),
        files: { [id]: { id, dataURL, mimeType: image.type as BinaryFileData['mimeType'], created: Date.now() } },
        appState: { currentItemStrokeColor: '#e03131', activeTool: { type: 'freedraw', customType: null, lastActiveTool: null, locked: false } },
        scrollToContent: true,
      }
    }
  }
  return { appState: {} }
}

export default function DrawingEditor({ editor, request, onClose }: { editor: Editor; request: DrawingRequest; onClose: () => void }) {
  const [initial, setInitial] = useState<ExcalidrawInitialDataState | null>(null)
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [startVersion, setStartVersion] = useState<number | null>(null)

  useEffect(() => {
    loadInitial(editor, request).then(setInitial)
  }, [editor, request])


  const node = editor.state.doc.nodeAt(request.pos)
  const isNewDrawing = node?.type.name === 'drawing' && !node.attrs.sceneId

  function leave() {
    // A new drawing that was never drawn in is removed again.
    const current = editor.state.doc.nodeAt(request.pos)
    if (current?.type.name === 'drawing' && !current.attrs.sceneId) editor.commands.deleteRange({ from: request.pos, to: request.pos + 1 })
    editor.view.focus()
    onClose()
  }

  function cancel() {
    if (api && startVersion !== null && sceneVersion(api) !== startVersion && !confirmDiscard) {
      setConfirmDiscard(true)
      return
    }
    leave()
  }

  async function done() {
    if (!api || saving) return
    const elements = getNonDeletedElements(api.getSceneElements())
    if (elements.length === 0) {
      leave()
      return
    }
    setSaving(true)
    const appState = api.getAppState()
    const files = api.getFiles()
    // The picture shown in the note: always on white, so it reads the same in light and dark mode. It's a
    // PNG drawn at twice the size (sharp on high-resolution screens) using the fonts already on screen;
    // an SVG would have to pack in every font the drawing might need.
    let size = { width: 0, height: 0 }
    const picture = await exportToBlob({
      elements,
      appState: { ...appState, exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: '#ffffff' },
      files,
      exportPadding: 16,
      mimeType: 'image/png',
      getDimensions: (width: number, height: number) => {
        const scale = Math.min(2, 4096 / Math.max(width, height))
        size = { width: Math.round(width), height: Math.round(height) }
        return { width: width * scale, height: height * scale, scale }
      },
    })
    const now = Date.now()
    const fileId = crypto.randomUUID()
    const sceneId = crypto.randomUUID()
    const scene = new Blob([serializeAsJSON(elements, appState, files, 'local')], { type: 'application/json' })
    await db.files.bulkPut([
      { id: fileId, type: 'image/png', name: 'drawing.png', size: picture.size, width: size.width, height: size.height, data: picture, createdAt: now },
      { id: sceneId, type: scene.type, name: 'drawing.excalidraw', size: scene.size, data: scene, createdAt: now },
    ])
    const current = editor.state.doc.nodeAt(request.pos)
    if (current?.type.name === 'drawing') {
      editor.chain().command(({ tr }) => {
        tr.setNodeMarkup(request.pos, undefined, { ...current.attrs, fileId, sceneId })
        return true
      }).setNodeSelection(request.pos).run()
    } else if (current?.type.name === 'image') {
      // Drawing on a picture turns it into a drawing (the picture is kept inside it, underneath).
      editor.chain().command(({ tr }) => {
        tr.replaceWith(request.pos, request.pos + 1, editor.schema.nodes.drawing.create({ fileId, sceneId, width: current.attrs.width }))
        return true
      }).setNodeSelection(request.pos).run()
    }
    editor.view.focus()
    onClose()
  }

  return (
    <div role="dialog" aria-label="Drawing" className="fixed inset-0 z-[70] flex flex-col bg-white dark:bg-[#121212]">
      <div className="flex items-center justify-between gap-3 border-b border-black/[.06] px-4 py-2.5 dark:border-white/10">
        <p className="text-sm font-semibold">{isNewDrawing ? 'New drawing' : request.background ? 'Draw on the picture' : 'Drawing'}</p>
        <div className="flex items-center gap-2">
          {confirmDiscard && <span className="text-sm text-slate-600 dark:text-slate-300">Throw away your changes?</span>}
          <button
            type="button"
            onClick={cancel}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${confirmDiscard ? 'bg-red-600 text-white hover:bg-red-500' : 'text-slate-700 hover:bg-black/[.05] dark:text-slate-200 dark:hover:bg-white/10'}`}
          >
            {confirmDiscard ? 'Discard' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={done}
            disabled={!api || saving}
            className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Done'}
          </button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        {initial && (
          <Excalidraw
            initialData={initial}
            excalidrawAPI={setApi}
            // The first change is the drawing being loaded: remember it, to know whether Cancel would throw anything away.
            onChange={(elements) => {
              if (startVersion === null) setStartVersion(elements.reduce((sum, el) => sum + el.version, 0))
            }}
            theme={dark() ? 'dark' : 'light'}
            UIOptions={{
              canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false },
              tools: { image: true },
            }}
          >
            {/* Only the menu items that make sense inside a note. */}
            <MainMenu>
              <MainMenu.DefaultItems.ClearCanvas />
              <MainMenu.DefaultItems.ChangeCanvasBackground />
              <MainMenu.DefaultItems.Help />
            </MainMenu>
          </Excalidraw>
        )}
      </div>
    </div>
  )
}

function sceneVersion(api: ExcalidrawImperativeAPI) {
  return api.getSceneElementsIncludingDeleted().reduce((sum, el) => sum + el.version, 0)
}
