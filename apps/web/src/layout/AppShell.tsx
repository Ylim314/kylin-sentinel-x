import { useCallback, useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { FileText, Menu, PanelLeftClose, PanelLeftOpen, RefreshCcw, ShieldCheck } from 'lucide-react'
import { navItems } from '../data/catalog'
import type { HealthResponse, ModelStatus, Overview, PageKey } from '../types'
import { formatRuntimeMode, safeText } from '../utils/format'
import { IconButton } from '../components/ui'
import { displayRuntimeMode, displayWriteBoundary } from '../services/presentation'
import { StatusPill } from '../components/StatusPill'

const SIDEBAR_MIN = 72
const SIDEBAR_MAX = 260
const SIDEBAR_DEFAULT = 224
const SIDEBAR_ICON_MODE = 96

function readSidebarWidth() {
  const stored = Number(localStorage.getItem('ksx-sidebar-width'))
  if (!Number.isFinite(stored)) return SIDEBAR_DEFAULT
  return Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, stored))
}

export function AppShell({
  activePage,
  setActivePage,
  health,
  overview,
  modelStatus,
  apiConnected,
  status,
  onRefresh,
  onGenerateReport,
  children
}: {
  activePage: PageKey
  setActivePage: (page: PageKey) => void
  health: HealthResponse
  overview: Overview
  modelStatus: ModelStatus
  apiConnected: boolean
  status: string
  onRefresh: () => void
  onGenerateReport: () => void
  children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ksx-sidebar-collapsed') === 'true')
  const [sidebarWidth, setSidebarWidth] = useState(readSidebarWidth)
  const [resizing, setResizing] = useState(false)

  useEffect(() => {
    localStorage.setItem('ksx-sidebar-collapsed', String(collapsed))
    localStorage.setItem('ksx-sidebar-width', String(sidebarWidth))
  }, [collapsed, sidebarWidth])

  const beginResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    setResizing(true)
    document.body.classList.add('ksx-sidebar-resizing')

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const next = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, moveEvent.clientX))
      setSidebarWidth(next)
      setCollapsed(next < SIDEBAR_ICON_MODE)
    }

    const onUp = () => {
      setResizing(false)
      document.body.classList.remove('ksx-sidebar-resizing')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
  }, [])

  const toggleSidebar = useCallback(() => {
    setCollapsed((value) => {
      const next = !value
      if (next) {
        setSidebarWidth(SIDEBAR_MIN)
      } else {
        setSidebarWidth((width) => Math.max(width, SIDEBAR_DEFAULT))
      }
      return next
    })
  }, [])

  const effectiveSidebarWidth = collapsed ? SIDEBAR_MIN : sidebarWidth
  const sidebarWidthCss = `${effectiveSidebarWidth}px`
  const iconMode = effectiveSidebarWidth < SIDEBAR_ICON_MODE
  const runtimeMode = formatRuntimeMode(String(overview.host_info.mode || health.mode || overview.mode))

  return (
    <div className="min-h-screen bg-sentinel-canvas text-sentinel-ink">
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-sentinel-line bg-zinc-950 text-white shadow-xl lg:flex lg:flex-col ${resizing ? '' : 'transition-[width] duration-150 ease-out'}`}
        style={{ width: sidebarWidthCss }}
      >
        <div className={`flex h-[72px] items-center gap-3 px-4 py-4 ${iconMode ? 'justify-center px-2' : ''}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-zinc-950">
            <ShieldCheck size={22} />
          </div>
          {!iconMode ? (
            <div className="min-w-0">
              <div className="truncate text-base font-semibold">KylinSentinel X</div>
              <div className="truncate text-xs text-zinc-300">麒麟哨兵 X</div>
            </div>
          ) : null}
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {navItems.map((item) => {
            const Icon = item.icon
            const selected = activePage === item.key
            return (
              <button
                key={item.key}
                onClick={() => setActivePage(item.key)}
                className={`group flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
                  selected ? 'bg-white text-zinc-950 shadow-sm' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                } ${iconMode ? 'justify-center px-0' : ''}`}
                title={iconMode ? item.label : undefined}
                aria-label={item.label}
              >
                <Icon size={18} className="shrink-0" />
                {!iconMode ? <span className="truncate">{item.label}</span> : null}
              </button>
            )
          })}
        </nav>
        <div className="space-y-3 border-t border-zinc-800 p-3">
          {!iconMode ? (
            <div className="rounded-lg bg-zinc-900 p-3 text-xs leading-5 text-zinc-300">
              <div className="font-semibold text-white">安全边界</div>
              <div className="mt-1 truncate">真实只读 · 写操作禁用</div>
              <div className="truncate">MCP · Policy Guard · 审计链</div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-10 w-full items-center justify-center rounded-lg border border-zinc-700 text-zinc-200 transition hover:bg-zinc-800"
            title={collapsed ? '展开侧栏' : '折叠侧栏'}
            aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>
      </aside>
      <div
        className="fixed inset-y-0 z-40 hidden w-2 cursor-col-resize items-center justify-center lg:flex"
        style={{ left: `calc(${sidebarWidthCss} - 4px)` }}
        onPointerDown={beginResize}
        role="separator"
        aria-orientation="vertical"
        aria-label="调整侧栏宽度"
        title="拖拽调整侧栏宽度"
      >
        <span className={`h-14 w-[3px] rounded-full transition ${resizing ? 'bg-sentinel-cyan' : 'bg-transparent hover:bg-sentinel-cyan/70'}`} />
      </div>

      <div
        className={`lg:pl-[var(--sidebar-width)] ${resizing ? '' : 'transition-[padding] duration-150 ease-out'}`}
        style={{ '--sidebar-width': sidebarWidthCss } as CSSProperties}
      >
        <header className="sticky top-0 z-20 border-b border-sentinel-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[1480px] items-center justify-between gap-3 px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="hidden h-9 w-9 items-center justify-center rounded-lg border border-sentinel-line bg-white text-sentinel-ink lg:flex"
                onClick={toggleSidebar}
                title={collapsed ? '展开侧栏' : '折叠侧栏'}
                aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
              >
                {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              </button>
              <div className="lg:hidden">
                <Menu size={22} />
              </div>
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-sentinel-ink">{navItems.find((item) => item.key === activePage)?.label || '总览驾驶舱'}</div>
                <div className="truncate text-xs text-sentinel-muted">{safeText(status)}</div>
              </div>
            </div>
            <div className="hidden min-w-0 flex-1 items-center gap-2 xl:flex">
              <StatusPill tone={apiConnected ? 'green' : 'amber'}>{apiConnected ? 'API 已连接' : 'API 未连接'}</StatusPill>
              <StatusPill tone="cyan">运行模式：{displayRuntimeMode(runtimeMode)}</StatusPill>
              <StatusPill tone="green">写操作：{displayWriteBoundary(health.real_write_enabled)}</StatusPill>
              <StatusPill tone={modelStatus.configured ? 'green' : 'amber'}>{modelStatus.configured ? 'DeepSeek 已接入' : 'DeepSeek 待验证'}</StatusPill>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <IconButton label="刷新" icon={RefreshCcw} onClick={onRefresh} />
              <IconButton label="生成报告" icon={FileText} onClick={onGenerateReport} />
            </div>
          </div>
          <nav className="flex gap-2 overflow-x-auto border-t border-sentinel-line px-4 py-2 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon
              const mobileLabel = item.key === 'audit' ? '证据链' : item.label
              return (
                <button
                  key={item.key}
                  onClick={() => setActivePage(item.key)}
                  className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium ${
                    activePage === item.key ? 'border-sentinel-cyan bg-cyan-50 text-sentinel-cyan' : 'border-sentinel-line bg-white text-sentinel-muted'
                  }`}
                  aria-label={item.label}
                >
                  <Icon size={16} />
                  <span>{mobileLabel}</span>
                </button>
              )
            })}
          </nav>
        </header>
        <main className="mx-auto max-w-[1480px] px-4 py-3 lg:px-6">{children}</main>
      </div>
    </div>
  )
}
