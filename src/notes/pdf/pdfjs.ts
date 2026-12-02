import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { db } from '../../db'
import { joinTextItems } from './text'

// PDF.js (Mozilla, Apache-2.0) reads and draws PDFs. Its helper files are served from Quay's own
// folder (see scripts/copy-assets.mjs), so PDFs open offline and nothing is fetched from elsewhere.

GlobalWorkerOptions.workerSrc = workerUrl

const base = new URL('/pdfjs/', window.location.origin).href
const options = {
  cMapUrl: `${base}cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${base}standard_fonts/`,
  wasmUrl: `${base}wasm/`,
  iccUrl: `${base}iccs/`,
  // Never show XFA forms that come inside a PDF (scripts in PDFs are never run either).
  enableXfa: false,
}

// Each PDF is opened once per session and shared by the note and the reader.
const open = new Map<string, Promise<PDFDocumentProxy>>()

export function loadPdf(fileId: string): Promise<PDFDocumentProxy> {
  if (!open.has(fileId)) {
    const task = db.files.get(fileId).then(async (file) => {
      if (!file) throw new Error('missing')
      const data = new Uint8Array(await file.data.arrayBuffer())
      return getDocument({ ...options, data }).promise
    })
    task.catch(() => open.delete(fileId))
    open.set(fileId, task)
  }
  return open.get(fileId)!
}

// Reads a PDF the student is adding: its page count, or a plain reason it can't be used.
export async function inspectPdf(data: Blob): Promise<{ pages: number } | { problem: string }> {
  try {
    const task = getDocument({ ...options, data: new Uint8Array(await data.arrayBuffer()) })
    const pages = (await task.promise).numPages
    await task.destroy()
    return { pages }
  } catch (e) {
    const name = (e as { name?: string })?.name
    if (name === 'PasswordException') return { problem: 'is protected with a password. Remove the password and try again.' }
    return { problem: "can't be opened. It may be damaged, or not really a PDF." }
  }
}

// The text of some pages, in reading order, for making cards.
export async function pagesText(doc: PDFDocumentProxy, from: number, to: number): Promise<string> {
  const parts: string[] = []
  for (let n = from; n <= to; n++) {
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    parts.push(joinTextItems(content.items.filter((item) => 'str' in item)))
  }
  return parts.filter(Boolean).join('\n\n')
}
