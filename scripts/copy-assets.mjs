// Libraries that normally fetch extra files from the internet get them from Quay's own folder
// instead, so everything works offline and the desktop app never reaches out:
// - the drawing editor's handwriting fonts (Excalidraw). The large Chinese font is left out to keep
//   the download small (Chinese text in drawings falls back to a system font).
// - the PDF reader's built-in fonts, character maps, colour profile and image decoders (PDF.js).
import { cpSync, existsSync, rmSync } from 'node:fs'

const copies = [
  { from: 'node_modules/@excalidraw/excalidraw/dist/prod/fonts', to: 'public/excalidraw/fonts', skip: /[\\/]Xiaolai/ },
  { from: 'node_modules/pdfjs-dist/standard_fonts', to: 'public/pdfjs/standard_fonts' },
  { from: 'node_modules/pdfjs-dist/cmaps', to: 'public/pdfjs/cmaps' },
  { from: 'node_modules/pdfjs-dist/iccs', to: 'public/pdfjs/iccs' },
  // Image decoders only; PDF scripts (quickjs) are never run.
  { from: 'node_modules/pdfjs-dist/wasm', to: 'public/pdfjs/wasm', skip: /quickjs/i },
]

for (const { from, to, skip } of copies) {
  if (!existsSync(from)) throw new Error(`Missing ${from}. Run npm install first.`)
  rmSync(to, { recursive: true, force: true })
  cpSync(from, to, { recursive: true, filter: (path) => !skip?.test(path) })
}
