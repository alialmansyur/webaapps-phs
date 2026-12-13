import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import * as LucideIcons from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { clearAuthSession, getAuthSession, getCurrentRole, mapMeResponse, subscribeAuthChange } from '../services/auth'
import { apiRequest } from '../services/api'
import { getRoleMenu } from '../modules/navigation/config'

function toRoleLabel(input) {
  const raw = String(input || '').trim()
  if (!raw) return 'User'
  return raw
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function initialsOf(name) {
  const raw = String(name || '').trim()
  if (!raw) return 'U'
  const words = raw.split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] || ''
  const second = words.length > 1 ? words[1]?.[0] || '' : words[0]?.[1] || ''
  return `${first}${second}`.toUpperCase() || 'U'
}

// Komponen Helper untuk render Icon Dinamis
const DynamicIcon = ({ name, className }) => {
  const IconComponent = LucideIcons[name] || LucideIcons['Circle']
  return <IconComponent className={className} />
}

const MENU_ICON_MAP = {
  'admin-dashboard': 'PanelsTopLeft',
  'kader-dashboard': 'PanelsTopLeft',
  'group-dashboard': 'PanelsTopLeft',
  'group-surveys': 'ClipboardList',
  'group-interventions': 'HeartPulse',
  'group-reports': 'Files',
  'group-master-data': 'Database',
  'group-users': 'Users',
  'group-profile': 'BadgeCheck',
  'group-settings': 'Settings2',
}

function decorateMenuItems(menuItems = []) {
  return menuItems.map((item) => ({
    ...item,
    icon: item.icon || MENU_ICON_MAP[item.code] || MENU_ICON_MAP[item.id] || 'Circle',
    children: Array.isArray(item.children) ? item.children : [],
  }))
}

export function Sidebar({ collapsed, isMobile = false, mobileOpen = false, onCloseMobile = null }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [activeGroupId, setActiveGroupId] = useState(null)
  const sidebarShellClass = 'bg-white/95 dark:bg-slate-900/95 border-r border-slate-200/80 dark:border-slate-800/80 backdrop-blur-md'
  const menuButtonBaseClass = collapsed
    ? 'w-12 h-12 aspect-square mx-auto flex items-center justify-center rounded-2xl transition-all duration-200 cursor-pointer active:scale-[0.92] select-none group text-base font-bold'
    : 'w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl transition-all duration-200 cursor-pointer active:scale-[0.97] select-none group text-base font-bold'
  const menuItemIdleClass = 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60 font-bold'
  const menuItemActiveClass = 'bg-[#115e59] text-white font-extrabold shadow-sm shadow-[#115e59]/25 dark:bg-[#115e59] dark:text-white'
  const subItemIdleClass = 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/50 font-semibold'
  const subItemActiveClass = 'bg-teal-50 text-[#115e59] dark:bg-[#115e59]/20 dark:text-teal-200 font-bold'
  
  useEffect(() => {
    setActiveGroupId(null)
  }, [location.pathname])
  
  const buildCurrentUser = () => {
    const session = getAuthSession()
    const user = mapMeResponse(session?.user || {})
    const roleRaw = user?.roles?.[0] || getCurrentRole()
    return {
      name: user?.name || 'User',
      roleRaw,
      role: toRoleLabel(roleRaw),
      avatar: initialsOf(user?.name),
    }
  }

  const [currentUser, setCurrentUser] = useState(buildCurrentUser)

  const [menuItems, setMenuItems] = useState(() => decorateMenuItems(getRoleMenu(currentUser.roleRaw)))

  useEffect(() => {
    const syncSidebar = () => {
      const nextUser = buildCurrentUser()
      setCurrentUser(nextUser)
      setMenuItems(decorateMenuItems(getRoleMenu(nextUser.roleRaw)))
    }

    syncSidebar()
    const unsubscribe = subscribeAuthChange(syncSidebar)
    return unsubscribe
  }, [])

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } catch {
      // Ignore API logout error and force local logout.
    } finally {
      clearAuthSession()
      navigate('/login', { replace: true })
    }
  }

  return (
    <aside
      id="sidebar"
      className={`admin-sidebar ${sidebarShellClass} flex flex-col flex-shrink-0 transition-all duration-300 ${collapsed ? 'w-20' : 'w-[304px] sm:w-[312px]'} ${isMobile ? `fixed inset-y-0 left-0 z-50 shadow-2xl ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}` : 'relative translate-x-0'}`}
    >
      {/* Brand Header - 28px (px-7) left & right margin - aligned seamlessly with Topbar h-[72px] */}
      <div className={`h-[72px] border-b border-slate-200/70 dark:border-slate-800 flex items-center ${collapsed ? 'justify-center px-2' : 'px-7'}`}>
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3.5'}`}>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#115e59] to-[#0f766e] text-white flex items-center justify-center text-xs font-black flex-shrink-0 shadow-sm shadow-[#115e59]/25">
            PHS
          </div>
          {!collapsed && (
            <div>
              <div className="font-black text-xl tracking-wide text-slate-900 dark:text-white leading-tight">SIS-PHS</div>
              <div className="mt-0.5 text-[11px] font-bold text-slate-400 dark:text-slate-500 truncate max-w-[200px]" title="Sistem Informasi Survei Perilaku Hidup Sehat">Sistem Informasi Survei Perilaku Hidup Sehat</div>
            </div>
          )}
        </div>
      </div>

      {/* Menu Navigation - 28px (px-7) left & right margin */}
      <nav className={`flex-1 overflow-y-auto custom-scroll ${collapsed ? 'px-3 py-5 space-y-2' : 'px-7 py-6 space-y-2'}`}>
        {!collapsed && (
          <div className="px-4 mb-3 text-xs font-black uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">
            Menu Utama
          </div>
        )}
        {menuItems.map((item, idx) => {
          const id = item.title || idx
          const hasChildren = Array.isArray(item.children) && item.children.length > 0
          const childActive = hasChildren && item.children.some((child) => location.pathname.startsWith(child.path))
          const groupOpen = activeGroupId !== null ? activeGroupId === id : childActive

          if (!hasChildren) {
            return (
              <NavLink
                key={id}
                to={item.path}
                onClick={() => {
                  if (isMobile && typeof onCloseMobile === 'function') onCloseMobile()
                }}
                className={({ isActive }) => `text-[15px] sm:text-base font-bold transition-all duration-200 cursor-pointer ${menuButtonBaseClass} ${isActive ? menuItemActiveClass : menuItemIdleClass}`}
              >
                {({ isActive }) => (
                  <>
                    <DynamicIcon name={item.icon} className="w-[22px] h-[22px] flex-shrink-0" />
                    {!collapsed && <span className="text-left flex-1 truncate">{item.title}</span>}
                    {!collapsed && item.badge ? (
                      <span className={`px-2 py-0.5 text-xs font-black rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-teal-50 text-[#115e59] dark:bg-[#115e59]/20 dark:text-teal-300'}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            )
          }

          return (
            <div key={id} className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  if (collapsed) {
                    navigate(item.children[0].path)
                    return
                  }
                  setActiveGroupId(groupOpen ? '' : id)
                }}
                className={`text-[15px] sm:text-base font-bold transition-all duration-200 cursor-pointer ${menuButtonBaseClass} ${childActive ? menuItemActiveClass : menuItemIdleClass}`}
              >
                <DynamicIcon name={item.icon} className="w-[22px] h-[22px] flex-shrink-0 transition-transform duration-200 group-hover:scale-110" />
                {!collapsed && <span className="text-left flex-1 truncate">{item.title}</span>}
                {!collapsed && (
                  <LucideIcons.ChevronDown
                    className={`w-4 h-4 transition-transform duration-300 ease-out ${groupOpen ? 'rotate-180 text-[#115e59] dark:text-teal-400' : 'text-slate-400'}`}
                  />
                )}
              </button>

              <AnimatePresence initial={false}>
                {!collapsed && groupOpen && (
                  <motion.div
                    key={`group-sub-${id}`}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden pl-5 pr-1 space-y-1 mt-1.5"
                  >
                    {item.children.map((child, cIdx) => (
                      <motion.div
                        key={child.title || cIdx}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: cIdx * 0.035 }}
                      >
                        <NavLink
                          to={child.path}
                          onClick={() => {
                            if (isMobile && typeof onCloseMobile === 'function') onCloseMobile()
                          }}
                          className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 cursor-pointer active:scale-[0.97] select-none ${isActive ? subItemActiveClass : subItemIdleClass}`}
                        >
                          {({ isActive }) => (
                            <>
                              <div className={`w-1.5 h-1.5 rounded-full transition-all duration-200 ${isActive ? 'bg-[#115e59] scale-125' : 'bg-slate-300 dark:bg-slate-600'}`} />
                              <span className="truncate">{child.title}</span>
                            </>
                          )}
                        </NavLink>
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </nav>

      {/* User Footer Profile Card - 28px (px-7) left & right margin */}
      <div className={`border-t border-slate-100 dark:border-slate-800/80 ${collapsed ? 'p-3' : 'px-7 py-5'}`}>
        <div className={`rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center transition-all ${collapsed ? 'w-12 h-12 aspect-square justify-center mx-auto' : 'gap-3 p-3'}`}>
          <div className="w-10 h-10 rounded-xl bg-[#115e59] text-white flex items-center justify-center text-sm font-black flex-shrink-0 shadow-xs">
            {currentUser.avatar}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <div className="truncate text-[15px] font-black text-slate-900 dark:text-white leading-tight">{currentUser.name}</div>
                <div className="text-xs font-bold text-slate-400 dark:text-slate-400 truncate mt-0.5">{currentUser.role}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
                title="Logout"
              >
                <LucideIcons.LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={handleLogout}
            className="w-10 h-10 aspect-square mx-auto mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            title="Logout"
          >
            <LucideIcons.LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  )
}
