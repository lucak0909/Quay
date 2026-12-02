import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { formatUsd } from '../cost/pricing'
import { db, type Folder } from '../db'
import { createNote } from '../folders/actions'
import { colorInfo } from '../folders/colors'
import { childFolders, decksIn, folderPath, folderTotals } from '../folders/tree'
import { totalDue } from '../srs/queue'
import { useDeckSummaries } from '../srs/store'
import { FolderIcon } from './MoveDialog'
import { DeckIcon, NoteIcon, SidebarIcon } from './icons'
import { navItems } from './nav'

const OPEN_KEY = 'quay:sidebarFolders'
const row =
  'group flex w-full min-w-0 items-center gap-2 rounded-xl py-1 pr-2 text-left text-[13.5px] transition hover:bg-white/60 dark:hover:bg-white/[.07]'
const activeRow = 'bg-white/85 font-medium text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.08)] dark:bg-white/[.12] dark:text-white dark:shadow-none'

function readOpen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]')
  } catch {
    return []
  }
}

// Wide windows: navigation and the whole library stay one click away, like RemNote.
export default function Sidebar({ spent, onHide }: { spent: number | undefined; onHide: () => void }) {
  return (
    <aside
      aria-label="Sidebar"
      className="glass fixed bottom-3 left-3 top-3 z-30 hidden w-[264px] flex-col rounded-[28px] p-2.5 lg:flex"
    >
      <div className="flex items-center justify-between pb-2 pl-1.5 pt-0.5">
        <Link to="/" className="flex items-center gap-2 rounded-full py-1 pr-2 text-[15px] font-bold tracking-tight">
          <img src="/favicon.svg" alt="" className="h-7 w-7 drop-shadow-sm" />
          Quay
        </Link>
        <button
          type="button"
          onClick={onHide}
          aria-label="Hide sidebar"
          title="Hide sidebar (Ctrl+\)"
          className="rounded-full p-2 text-slate-500 transition hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <SidebarIcon />
        </button>
      </div>

      <nav aria-label="Main" className="space-y-0.5">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm transition ${
                isActive
                  ? `${activeRow} [&>svg]:text-indigo-600 dark:[&>svg]:text-indigo-300`
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[.07] dark:hover:text-white'
              }`
            }
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>

      <LibraryTree />

      {spent !== undefined && (
        <Link
          to="/settings"
          title="What you've spent with your AI account this month, through Quay"
          className="mt-2 rounded-xl px-2.5 py-2 text-xs tabular-nums text-slate-500 transition hover:bg-white/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[.07] dark:hover:text-white"
        >
          {formatUsd(spent)} spent this month
        </Link>
      )}
    </aside>
  )
}

function LibraryTree() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const folders = useLiveQuery(() => db.folders.toArray())
  const notes = useLiveQuery(() => db.notes.toArray())
  const decks = useDeckSummaries()
  const [open, setOpen] = useState<Set<string>>(() => new Set(readOpen()))

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify([...open]))
    } catch {
      // Not critical.
    }
  }, [open])

  // What's open on the page, so the tree can highlight it and open its folders.
  const [, kind, activeId] = pathname.match(/^\/(notes|decks)\/([^/]+)/) ?? []
  const activeFolderId =
    kind === 'notes' ? notes?.find((n) => n.id === activeId)?.folderId : decks?.find((d) => d.id === activeId)?.folderId
  const [shownFolder, setShownFolder] = useState<string | undefined>()
  if (folders && activeFolderId !== shownFolder) {
    setShownFolder(activeFolderId)
    const path = folderPath(folders, activeFolderId).map((f) => f.id)
    if (!path.every((id) => open.has(id))) setOpen(new Set([...open, ...path]))
  }

  if (!folders || !notes || !decks) return <div className="flex-1" />

  const withDue = decks.map((d) => ({ ...d, dueCount: totalDue(d.due) }))
  const totals = folderTotals(folders, withDue, notes)
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const newNote = async (folderId?: string) => navigate(`/notes/${await createNote(folderId)}`)
  const pad = (depth: number) => ({ paddingLeft: `${0.5 + depth * 0.875}rem` })

  function level(parentId: string | undefined, depth: number) {
    return (
      <>
        {childFolders(folders!, parentId).map((folder: Folder) => {
          const isOpen = open.has(folder.id)
          const due = totals.get(folder.id)?.due ?? 0
          return (
            <li key={folder.id}>
              <div className={`${row} text-slate-700 dark:text-slate-200`} style={pad(depth)}>
                <button
                  type="button"
                  onClick={() => toggle(folder.id)}
                  aria-expanded={isOpen}
                  className="flex min-w-0 flex-1 items-center gap-1.5"
                >
                  <svg
                    viewBox="0 0 12 12"
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                  >
                    <path d="M4 2.5 7.5 6 4 9.5" className="fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <FolderIcon size="h-4 w-4" className={colorInfo(folder.color).icon} />
                  <span className="truncate">{folder.name}</span>
                </button>
                {due > 0 && !isOpen && <DueBadge count={due} />}
                <button
                  type="button"
                  onClick={() => newNote(folder.id)}
                  aria-label={`New note in ${folder.name}`}
                  title="New note here"
                  className="hidden rounded-md p-0.5 text-slate-400 hover:bg-white/80 hover:text-slate-800 group-hover:block dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {isOpen && <ul>{level(folder.id, depth + 1)}</ul>}
            </li>
          )
        })}
        {decksIn(folders!, notes!, parentId).map((note) => (
          <li key={note.id}>
            <Link
              to={`/notes/${note.id}`}
              style={pad(depth)}
              className={`${row} ${kind === 'notes' && activeId === note.id ? activeRow : 'text-slate-600 dark:text-slate-300'}`}
            >
              <span className="w-2.5 shrink-0" />
              <NoteIcon className="h-4 w-4" />
              <span className={`truncate ${note.name ? '' : 'italic'}`}>{note.name || 'Untitled note'}</span>
            </Link>
          </li>
        ))}
        {decksIn(folders!, withDue, parentId).map((deck) => (
          <li key={deck.id}>
            <Link
              to={`/decks/${deck.id}`}
              style={pad(depth)}
              className={`${row} ${kind === 'decks' && activeId === deck.id ? activeRow : 'text-slate-600 dark:text-slate-300'}`}
            >
              <span className="w-2.5 shrink-0" />
              <DeckIcon className="h-4 w-4" />
              <span className="min-w-0 flex-1 truncate">{deck.name}</span>
              {deck.dueCount > 0 && <DueBadge count={deck.dueCount} />}
            </Link>
          </li>
        ))}
      </>
    )
  }

  const empty = folders.length === 0 && notes.length === 0 && decks.length === 0

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-black/[.06] pt-3 dark:border-white/[.08]">
      <div className="flex items-center justify-between px-2.5 pb-1">
        <Link to="/decks" className="text-xs font-semibold uppercase tracking-wide text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
          Library
        </Link>
        <button
          type="button"
          onClick={() => newNote()}
          aria-label="New note"
          title="New note"
          className="rounded-full p-1 text-slate-500 transition hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {empty ? (
        <p className="px-2.5 py-1 text-xs text-slate-500 dark:text-slate-400">Your notes and decks will appear here.</p>
      ) : (
        <ul aria-label="Library" className="no-scrollbar -mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
          {level(undefined, 0)}
        </ul>
      )}
    </div>
  )
}

function DueBadge({ count }: { count: number }) {
  return (
    <span
      title={`${count} to study today`}
      className="shrink-0 rounded-full bg-indigo-500/12 px-1.5 text-[11px] font-semibold tabular-nums text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300"
    >
      {count}
    </span>
  )
}
