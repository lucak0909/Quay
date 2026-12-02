import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { cleanUpFiles, fileIdsIn } from './files'

const HOUR = 60 * 60 * 1000
const now = 1_795_000_000_000
const image = (fileId: string) => ({ type: 'image', attrs: { fileId } })
const file = (id: string, createdAt: number) => ({ id, type: 'image/png', name: `${id}.png`, size: 3, data: new Blob(['png']), createdAt })

describe('images in notes', () => {
  beforeEach(async () => {
    await Promise.all([db.notes.clear(), db.files.clear()])
  })

  it('finds every image a note uses, however deep', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Cell' }, image('a')] },
        { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph', content: [image('b')] }] }] }] },
      ],
    }
    expect([...fileIdsIn(doc)].sort()).toEqual(['a', 'b'])
    expect(fileIdsIn(undefined).size).toBe(0)
  })

  it('deletes only old images that no note uses', async () => {
    await db.notes.put({ id: 'n1', name: 'Cells', text: '', content: { type: 'doc', content: [{ type: 'paragraph', content: [image('used')] }] }, createdAt: now, updatedAt: now })
    await db.files.bulkPut([file('used', now - 2 * HOUR), file('unused-old', now - 2 * HOUR), file('unused-new', now - 5 * 60_000)])
    expect(await cleanUpFiles(now)).toBe(1)
    expect((await db.files.toCollection().primaryKeys()).sort()).toEqual(['unused-new', 'used'])
  })

  it('deletes the images of a deleted note', async () => {
    await db.files.put(file('orphan', now - 2 * HOUR))
    await cleanUpFiles(now)
    expect(await db.files.count()).toBe(0)
  })
})
