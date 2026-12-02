import { useEffect, useState } from 'react'
import { Link, matchPath, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useMonthSpend } from './cost/ledger'
import { SidebarIcon } from './components/icons'
import { navItems } from './components/nav'
import Sidebar from './components/Sidebar'
import UpdateBanner from './components/UpdateBanner'
import { formatUsd } from './cost/pricing'

const SIDEBAR_KEY = 'quay:sidebar'
// Pages that use the extra room on wide windows. Forms and studying stay a comfortable reading width.
const WIDE_PAGES = ['/', '/decks', '/decks/:id', '/notes/:id']

function readSidebar() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'hidden'
  } catch {
    return true
  }
}

export default function App() {
  const spent = useMonthSpend()
  const { pathname } = useLocation()
  const wide = WIDE_PAGES.some((pattern) => matchPath(pattern, pathname))
  const [sidebar, setSidebar] = useState(readSidebar)

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, sidebar ? 'shown' : 'hidden')
    } catch {
      // Not critical.
    }
  }, [sidebar])

  // Ctrl+\ shows or hides the sidebar, as in many note apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault()
        setSidebar((s) => !s)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="min-h-screen">
      {sidebar && <Sidebar spent={spent} onHide={() => setSidebar(false)} />}

      <header className={`scroll-edge-top sticky top-0 z-30 px-3 pt-3 ${sidebar ? 'lg:hidden' : ''}`}>
        <nav className={`glass glass-blur mx-auto flex items-center gap-1 rounded-full py-1.5 pl-2 pr-1.5 ${wide ? 'max-w-4xl lg:max-w-7xl' : 'max-w-4xl'}`}>
          <button
            type="button"
            onClick={() => setSidebar(true)}
            aria-label="Show sidebar"
            title="Show sidebar (Ctrl+\)"
            className="hidden rounded-full p-2 text-slate-500 transition hover:bg-white/60 hover:text-slate-900 lg:block dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <SidebarIcon />
          </button>
          <Link to="/" className="mr-2 flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-[15px] font-bold tracking-tight">
            <img src="/favicon.svg" alt="" className="h-7 w-7 drop-shadow-sm" />
            Quay
          </Link>
          <div className="hidden items-center gap-0.5 sm:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-1.5 text-sm transition ${
                    isActive
                      ? 'bg-white/90 font-semibold text-slate-900 shadow-[0_1px_3px_rgb(15_23_42/0.12),inset_0_1px_0_white] dark:bg-white/15 dark:text-white dark:shadow-none'
                      : 'text-slate-600 hover:bg-white/50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          {spent !== undefined && (
            <Link
              to="/settings"
              title="What you've spent with your AI account this month, through Quay"
              className="ml-auto rounded-full bg-white/50 px-3 py-1.5 text-xs font-medium tabular-nums text-slate-600 hover:bg-white/80 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
            >
              {formatUsd(spent)} this month
            </Link>
          )}
        </nav>
      </header>

      <UpdateBanner />

      <div className={sidebar ? 'lg:pl-[276px]' : ''}>
        <main
          className={`mx-auto px-4 pb-32 pt-8 sm:pb-16 lg:px-8 ${sidebar ? 'lg:pt-6' : ''} ${wide ? 'max-w-4xl lg:max-w-7xl' : 'max-w-4xl'}`}
        >
          <Outlet />
        </main>
      </div>

      {/* Phones: a floating tab bar at the bottom, like iOS. */}
      <div className="scroll-edge-bottom fixed inset-x-0 bottom-0 z-30 px-3 pb-3 sm:hidden">
      <nav className="glass glass-blur no-scrollbar flex justify-between gap-1 overflow-x-auto rounded-full p-1.5">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex min-w-14 flex-1 flex-col items-center gap-0.5 rounded-full px-2 py-1.5 text-[11px] font-medium transition ${
                isActive
                  ? 'bg-white/90 text-indigo-600 shadow-[0_1px_3px_rgb(15_23_42/0.12)] dark:bg-white/15 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`
            }
          >
            {item.icon}
            {item.short}
          </NavLink>
        ))}
      </nav>
      </div>
    </div>
  )
}
