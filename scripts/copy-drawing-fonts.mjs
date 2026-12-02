// The drawing editor (Excalidraw) loads its handwriting fonts from a web address by default.
// Quay works offline and the desktop app only loads its own files, so copy the fonts in instead.
// The large Chinese font is left out to keep the download small (Chinese text falls back to a system font).
import { cpSync, existsSync, rmSync } from 'node:fs'

const from = 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'
const to = 'public/excalidraw/fonts'
if (!existsSync(from)) throw new Error(`Missing ${from}. Run npm install first.`)
rmSync(to, { recursive: true, force: true })
cpSync(from, to, { recursive: true, filter: (path) => !/[\\/]Xiaolai/.test(path) })
