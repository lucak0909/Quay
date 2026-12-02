import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import ExampleDemo from '../components/ExampleDemo'
import { HowItWorks, WhatIsAKey } from '../components/Explainer'
import { DeckIcon, NoteIcon } from '../components/icons'
import { db } from '../db'
import { createNote } from '../folders/actions'
import { endOfDay, readiness, totalDue } from '../srs/queue'
import { toStudyCard, useDeckSummaries } from '../srs/store'
import { useActiveProvider } from '../settings'
import { btn, btnSecondary, link, muted, panel, title } from '../ui'

export default function Home() {
  const active = useActiveProvider()
  const deckCount = useLiveQuery(() => db.decks.count())
  if (active === undefined || deckCount === undefined) return null
  return active || deckCount > 0 ? <Dashboard /> : <Welcome />
}

function Welcome() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Turn your notes into flashcards for a few cents</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Paste your class notes and Quay's AI writes the flashcards for you. No subscription: you pay the AI
          company directly for what you use.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/setup" className={btn}>
            Get started (about 5 minutes)
          </Link>
          <a href="#example" className={btnSecondary}>
            See an example first
          </a>
        </div>
      </div>
      <HowItWorks />
      <div id="example">
        <ExampleDemo />
      </div>
      <WhatIsAKey />
      <p className={muted}>
        Questions? Read the <Link to="/help" className={link}>FAQ</Link>.
      </p>
    </div>
  )
}

function Dashboard() {
  const navigate = useNavigate()
  const decks = useDeckSummaries()
  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().limit(6).toArray())
  const tests = useLiveQuery(async () => {
    const now = Date.now()
    const upcoming = (await db.decks.toArray()).filter((d) => d.testDate !== undefined && d.testDate > now)
    return Promise.all(
      upcoming
        .sort((a, b) => a.testDate! - b.testDate!)
        .map(async (deck) => {
          const cards = (await db.cards.where('deckId').equals(deck.id).toArray()).map(toStudyCard)
          return { deck, days: Math.ceil((deck.testDate! - endOfDay(now)) / DAY), ready: Math.round(readiness(cards, now) * 100) }
        }),
    )
  })
  if (!decks || !notes || !tests) return null
  const dueDecks = decks.filter((d) => totalDue(d.due) > 0)
  const dueTotal = dueDecks.reduce((sum, d) => sum + totalDue(d.due), 0)
  const firstDue = dueDecks[0]

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className={title}>Welcome back</h1>
        <p className="text-slate-600 dark:text-slate-400">
          {dueTotal > 0
            ? `You have ${dueTotal} ${dueTotal === 1 ? 'card' : 'cards'} to study today.`
            : decks.length > 0
              ? "You're all caught up for today."
              : 'Make your first cards to get started.'}
        </p>
        <div className="flex flex-wrap gap-3">
          {firstDue ? (
            <>
              <Link to={`/decks/${firstDue.id}/study`} className={btn}>
                Study {firstDue.name}
              </Link>
              <Link to="/generate" className={btnSecondary}>
                Make cards
              </Link>
            </>
          ) : (
            <Link to="/generate" className={btn}>
              Make cards from your notes
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <section className={`${panel} space-y-3`}>
          <h2 className="font-semibold">To study today</h2>
          {dueDecks.length === 0 ? (
            <p className={muted}>
              {decks.length > 0 ? 'Nothing due. Come back tomorrow, or cram a deck before a test.' : 'No decks yet. Make some cards to create your first deck.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {dueDecks.slice(0, 6).map((d) => (
                <li key={d.id} className={row}>
                  <DeckIcon />
                  <Link to={`/decks/${d.id}`} className={`${link} min-w-0 flex-1 truncate`}>
                    {d.name}
                  </Link>
                  <Link to={`/decks/${d.id}/study`} className={smallBtn}>
                    Study {totalDue(d.due)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {decks.length > 0 && (
            <Link to="/decks" className={`${link} inline-block text-sm`}>
              All decks →
            </Link>
          )}
        </section>

        <section className={`${panel} space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Recent notes</h2>
            <button type="button" className={`${link} text-sm`} onClick={async () => navigate(`/notes/${await createNote()}`)}>
              + New note
            </button>
          </div>
          {notes.length === 0 ? (
            <p className={muted}>Write notes here, then turn them into flashcards with one click.</p>
          ) : (
            <ul className="space-y-1">
              {notes.map((n) => (
                <li key={n.id} className={row}>
                  <NoteIcon />
                  <Link to={`/notes/${n.id}`} className={`${link} min-w-0 flex-1 truncate ${n.name ? '' : 'italic'}`}>
                    {n.name || 'Untitled note'}
                  </Link>
                  <span className={`${muted} shrink-0`}>{ago(n.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${panel} space-y-3`}>
          <h2 className="font-semibold">Upcoming tests</h2>
          {tests.length === 0 ? (
            <p className={muted}>Add a test date to a deck and Quay makes sure you've seen every card in time.</p>
          ) : (
            <ul className="space-y-3">
              {tests.slice(0, 5).map(({ deck, days, ready }) => (
                <li key={deck.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <Link to={`/decks/${deck.id}`} className={`${link} min-w-0 truncate`}>
                      {deck.name}
                    </Link>
                    <span className={`${muted} shrink-0`}>{days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[.06] dark:bg-white/10">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${ready}%` }} />
                    </div>
                    <span className="w-24 shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">{ready}% ready</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <details className={panel}>
        <summary className="cursor-pointer font-semibold">See the example again</summary>
        <div className="mt-4">
          <ExampleDemo />
        </div>
      </details>
    </div>
  )
}

const DAY = 24 * 60 * 60 * 1000
const row = '-mx-2 flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition hover:bg-white/50 dark:hover:bg-white/[.05]'
const smallBtn = btn.replace('px-5 py-2.5', 'px-3 py-1').replace('text-sm', 'text-xs')

function ago(at: number) {
  const mins = Math.round((Date.now() - at) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
