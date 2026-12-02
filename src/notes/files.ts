import type { JSONContent } from '@tiptap/react'
import { db } from '../db'

// Images in notes are kept in the app's own database on this device, never uploaded.
// The note only stores the image's id, so notes stay small and quick to search.

// Photos straight from a phone are huge; this is plenty for reading on any screen.
const MAX_SIDE = 2400
// Above this, even a correctly sized image gets re-saved more compactly.
const RECOMPRESS_OVER = 1.5 * 1024 * 1024
// Animated GIFs and SVGs are kept exactly as they are, so they get a plain limit instead.
const KEEP_AS_IS_LIMIT = 15 * 1024 * 1024
// Images that were removed from every note are deleted after this long.
const CLEAN_UP_AFTER = 60 * 60 * 1000

export class ImageError extends Error {}

export const isImage = (file: File) => file.type.startsWith('image/')

async function shrink(file: File): Promise<{ data: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageError(`"${file.name || 'This image'}" can't be opened. Try saving it as a PNG or JPEG first.`)
  }
  const { width, height } = bitmap
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  if (scale === 1 && file.size <= RECOMPRESS_OVER) {
    bitmap.close()
    return { data: file, width, height }
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // PNGs may be transparent or crisp diagrams, so they stay PNG; everything else becomes a JPEG.
  const type = file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg'
  const data = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  if (!data) throw new ImageError(`"${file.name || 'This image'}" couldn't be saved.`)
  // Re-saving can occasionally make a small PNG bigger; keep whichever is smaller.
  return data.size < file.size ? { data, width: canvas.width, height: canvas.height } : { data: file, width, height }
}

// Saves an image for a note and returns its id.
export async function saveImage(file: File): Promise<string> {
  if (!isImage(file)) throw new ImageError(`"${file.name}" isn't an image.`)
  let stored: { data: Blob; width?: number; height?: number }
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    if (file.size > KEEP_AS_IS_LIMIT) throw new ImageError(`"${file.name}" is too big (over 15 MB).`)
    stored = { data: file }
  } else {
    stored = await shrink(file)
  }
  const id = crypto.randomUUID()
  await db.files.put({
    id,
    type: stored.data.type || file.type,
    name: file.name,
    size: stored.data.size,
    width: stored.width,
    height: stored.height,
    data: stored.data,
    createdAt: Date.now(),
  })
  return id
}

// Every file a note's content refers to (images, drawings with their pictures, PDFs).
export function fileIdsIn(content: JSONContent | undefined, into = new Set<string>()): Set<string> {
  if (!content) return into
  if (content.type === 'image' || content.type === 'drawing' || content.type === 'pdf') {
    for (const key of ['fileId', 'sceneId']) if (typeof content.attrs?.[key] === 'string') into.add(content.attrs[key])
  }
  for (const child of content.content ?? []) fileIdsIn(child, into)
  return into
}

// Deletes images no note uses any more (removed from a note, or their note was deleted).
// Runs when the app starts, when no note is open, and leaves recent ones alone in case of undo.
export async function cleanUpFiles(now = Date.now()): Promise<number> {
  return db.transaction('rw', db.notes, db.files, async () => {
    const used = new Set<string>()
    await db.notes.each((note) => fileIdsIn(note.content, used))
    const unused = await db.files
      .where('createdAt')
      .below(now - CLEAN_UP_AFTER)
      .filter((f) => !used.has(f.id))
      .primaryKeys()
    await db.files.bulkDelete(unused)
    return unused.length
  })
}

// Object URLs for stored images, made once per session so an image doesn't flicker when its line moves.
const urls = new Map<string, Promise<string | null>>()
export function imageUrl(fileId: string): Promise<string | null> {
  if (!urls.has(fileId)) {
    urls.set(
      fileId,
      db.files.get(fileId).then((f) => {
        // Not found (yet): try again next time, e.g. after a backup is restored.
        if (!f) urls.delete(fileId)
        return f ? URL.createObjectURL(f.data) : null
      }),
    )
  }
  return urls.get(fileId)!
}
