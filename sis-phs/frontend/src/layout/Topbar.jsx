import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCircle2, Database, Menu, Moon, Sun } from 'lucide-react'
import { apiRequest } from '../services/api'

const swal = { fire: () => Promise.resolve() };
const resolveAdminNotificationRoute = () => '/';

function fmtRelative(iso) {
  if (!iso) return '-'
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.max(1, Math.floor(diffMs / 60000))
  if (mins < 60) return `${mins} menit lalu`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.floor(hours / 24)} hari lalu`
}

export function Topbar({ onToggleSidebar }) {
  const navigate = useNavigate()
  const [now, setNow] = useState(() => new Date())
  const [openNotif, setOpenNotif] = useState(false)
  const [theme, setTheme] = useState(() => localStorage.getItem('tapg-theme') || 'light')
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const notifRef = useRef(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('tapg-theme', theme)
  }, [theme])

  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) setOpenNotif(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    let alive = true

    const loadNotifications = async () => {
      try {
        const response = await apiRequest('/notifications?per_page=10')
        if (!alive) return
        const rows = response?.notifications?.data || []
        setNotifications(rows)
        setUnreadCount(Number(response?.unread_count || 0))
      } catch {
        if (!alive) return
      }
    }

    loadNotifications()
    const id = setInterval(() => {
      loadNotifications().catch(() => {})
    }, document.hidden ? 45000 : 15000)

    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  const markAllNotificationsRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' })
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
      setUnreadCount(0)
    } catch {
      // no-op
    }
  }

  const openNotification = async (notif) => {
    await swal.fire({
      icon: 'info',
      title: notif?.title || 'Notifikasi',
      text: notif?.body || notif?.message || '-',
      confirmButtonText: 'Tutup',
    })
    if (!notif?.is_read) {
      try {
        await apiRequest(`/notifications/${notif.id}/read`, { method: 'PATCH' })
        setNotifications((prev) => prev.map((item) => (
          String(item.id) === String(notif.id)
            ? { ...item, is_read: true }
            : item
        )))
        setUnreadCount((prev) => Math.max(0, prev - 1))
      } catch {
        // no-op
      }
    }
    const route = resolveAdminNotificationRoute(notif?.data)
    setOpenNotif(false)
    navigate(route)
  }

  const formattedDate = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  const formattedTime = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  return (
    <header id="topbar" className="admin-topbar relative z-40 overflow-visible h-[72px] bg-white/85 dark:bg-slate-900/85 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between px-6 lg:px-8 flex-shrink-0 backdrop-blur-md transition-colors">
      {/* Left: Simple Hamburger Toggle */}
      <div className="flex items-center">
        <button
          onClick={onToggleSidebar}
          className="w-10 h-10 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 transition-colors flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
          title="Toggle Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Right: Clean Unboxed Date & Compact Action Icons */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Date & Time without Card Wrapper - Perfectly Sized & Symmetrical with 40px Icon Buttons */}
        <div className="hidden sm:flex flex-col text-right justify-center h-10 leading-tight">
          <div className="flex items-center justify-end gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#115e59] animate-pulse flex-shrink-0" />
            <span className="capitalize">{formattedDate}</span>
          </div>
          <div className="text-sm sm:text-base font-black text-slate-800 dark:text-white tabular-nums tracking-wide mt-0.5">
            {formattedTime} <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">WIB</span>
          </div>
        </div>

        {/* Subtle Vertical Divider */}
        <div className="h-6 w-px bg-slate-200/80 dark:bg-slate-800 hidden sm:block mx-1" />

        {/* Minimalist Icon Button for Database Survei */}
        <button
          onClick={() => navigate('/admin/surveys/database')}
          className="w-10 h-10 rounded-2xl border border-[#115e59]/30 dark:border-teal-800/60 bg-teal-50/80 dark:bg-[#115e59]/20 hover:bg-teal-100 dark:hover:bg-[#115e59]/30 text-[#115e59] dark:text-teal-300 transition-colors flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
          title="Database Survei"
        >
          <Database className="w-4 h-4" />
        </button>

        {/* Theme Switcher Button */}
        <button
          onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          className="w-10 h-10 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
          title={theme === 'dark' ? 'Switch ke light mode' : 'Switch ke dark mode'}
        >
          {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
        </button>

        {/* Notification Bell Dropdown */}
        <div ref={notifRef} className="relative">
          <button
            onClick={() => setOpenNotif((v) => !v)}
            className="w-10 h-10 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors flex items-center justify-center relative cursor-pointer shadow-xs active:scale-95"
            title="Notifikasi"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {unreadCount}
              </span>
            )}
          </button>

          {openNotif && (
            <div className="absolute right-0 mt-3 w-84 max-w-[90vw] rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden z-[100] shadow-xl animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-white">Notifikasi</div>
                  <div className="text-xs text-slate-400">{unreadCount} belum dibaca</div>
                </div>
                <button type="button" onClick={markAllNotificationsRead} className="text-xs font-semibold text-[#115e59] hover:text-[#134e4a] dark:text-teal-400">
                  Tandai semua
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto custom-scroll divide-y divide-slate-100 dark:divide-slate-800/60">
                {notifications.length === 0 ? (
                  <div className="px-5 py-8 text-center text-sm text-slate-400">Belum ada notifikasi baru.</div>
                ) : notifications.map((notif) => (
                  <button key={notif.id} type="button" onClick={() => openNotification(notif)} className="w-full text-left px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-start gap-2.5">
                      <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${!notif.is_read ? 'bg-[#115e59]' : 'bg-slate-300 dark:bg-slate-600'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-slate-800 dark:text-white font-semibold leading-snug">{notif.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{notif.body || notif.message || '-'}</div>
                        <div className="text-[10px] text-slate-400 mt-1">{fmtRelative(notif.created_at)}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
