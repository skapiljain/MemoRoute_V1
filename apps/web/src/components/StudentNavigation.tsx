import { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { BookOpen, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
const links = [['/student', 'Home'], ['/revisions', 'Revisions'], ['/calendar', 'Calendar'], ['/subjects', 'Subjects'], ['/resources', 'Resources'], ['/analytics', 'Analytics'], ['/topics/new', 'Add topic']]
export function StudentNavigation() {
  const [open, setOpen] = useState(false)
  const { logout } = useAuth()
  const items = links.map(([to, label]) => <NavLink key={to} to={to!} onClick={() => setOpen(false)} className={({ isActive }) => `rounded-md px-2 py-2 text-sm ${isActive ? 'bg-[#e8c89b]/10 text-[#e8c89b]' : 'text-white/65 hover:text-white'}`}>{label}</NavLink>)
  return <header className="border-b border-white/10 bg-[#151719] text-white">
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
      <Link to="/student" className="flex items-center gap-2 font-semibold"><BookOpen className="h-5 w-5 text-[#e8c89b]" />MemoRoute</Link>
      <nav aria-label="Student navigation" className="hidden items-center gap-2 lg:flex">{items}<button onClick={() => void logout()} className="px-3 text-sm text-white/60">Sign out</button></nav>
      <button className="p-2 lg:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div>
    {open && <nav aria-label="Mobile navigation" className="flex flex-col border-t border-white/10 p-4 lg:hidden">{items}<button onClick={() => void logout()} className="p-2 text-left text-sm">Sign out</button></nav>}
  </header>
}
