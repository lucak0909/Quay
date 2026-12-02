// The "show/hide sidebar" icon: a window with a left panel.
export function SidebarIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth="1.5">
      <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2.5" />
      <path d="M7.75 4v12" />
    </svg>
  )
}

export function NoteIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`${className} shrink-0 text-slate-400`}>
      <path d="M5.5 2.75h6l3.75 3.75v10a.75.75 0 0 1-.75.75h-9a.75.75 0 0 1-.75-.75V3.5a.75.75 0 0 1 .75-.75z" className="fill-none stroke-current" strokeWidth="1.5" />
      <path d="M7.5 10h5M7.5 13h5" className="fill-none stroke-current" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function DeckIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`${className} shrink-0 text-slate-400`}>
      <rect x="5" y="3" width="11" height="13" rx="1.5" className="fill-none stroke-current" strokeWidth="1.5" />
      <path d="M3.5 6v10.5A1.5 1.5 0 0 0 5 18h8" className="fill-none stroke-current" strokeWidth="1.5" />
    </svg>
  )
}
