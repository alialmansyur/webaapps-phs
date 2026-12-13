import { useEffect, useState } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function AdminLayout({ title, children }) {
  const [collapsed, setCollapsed] = useState(false)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)')
    const onChange = (event) => {
      setIsMobile(event.matches)
      if (!event.matches) {
        setMobileSidebarOpen(false)
      }
    }

    setIsMobile(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const handleToggleSidebar = () => {
    if (isMobile) {
      setMobileSidebarOpen((value) => !value)
      return
    }
    setCollapsed((value) => !value)
  }

  return (
    <div className="admin-ui-root flex h-[100dvh] bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden relative">
      <Sidebar
        collapsed={isMobile ? false : collapsed}
        isMobile={isMobile}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />
      {isMobile && mobileSidebarOpen ? <div className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileSidebarOpen(false)} /> : null}
      <div className="flex-1 flex flex-col overflow-hidden">
        <Topbar title={title} onToggleSidebar={handleToggleSidebar} />
        <main className="flex-1 overflow-y-auto bg-[#F8FAFC] dark:bg-slate-950 custom-scroll p-6 sm:p-8 lg:p-10 transition-colors">
          <div className="max-w-7xl mx-auto w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
