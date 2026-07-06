import React, { useCallback, useEffect, useState } from 'react'
import { Boxes, Factory, LayoutDashboard, LayoutGrid, Settings as SettingsIcon, Warehouse } from 'lucide-react'
import { DndContext, DragOverlay, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { api } from './lib/api.js'
import { Toasts } from './ui.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Parts from './pages/Parts.jsx'
import Vendors from './pages/Vendors.jsx'
import WarehousePage from './pages/Warehouse.jsx'
import Settings from './pages/Settings.jsx'
import PackageDialog from './components/PackageDialog.jsx'
import Overview from './pages/Overview.jsx'

const TABS = [
  { key: 'home', label: '首页', icon: LayoutDashboard },
  { key: 'parts', label: '物资', icon: Boxes },
  { key: 'vendors', label: '厂商', icon: Factory },
  { key: 'dashboard', label: '状态矩阵', icon: LayoutGrid },
  { key: 'warehouse', label: '仓库', icon: Warehouse },
  { key: 'settings', label: '设置', icon: SettingsIcon }
]

function loadOrder(storageKey, allKeys) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (Array.isArray(saved)) {
      const o = saved.filter((k) => allKeys.includes(k))
      for (const k of allKeys) if (!o.includes(k)) o.push(k)
      return o
    }
  } catch { /* ignore */ }
  return allKeys.slice()
}

function SortableNavTab({ item, active, onSelect }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key })
  const Icon = item.icon
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1
  }
  return (
    <button
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      className={'nav-tab' + (active ? ' nav-tab-active' : '')}
      aria-current={active ? 'page' : undefined}
      title="拖动可排序，最前面的开机默认显示"
    >
      <Icon size={16} />
      {item.label}
    </button>
  )
}

export default function App() {
  const [order, setOrder] = useState(() => loadOrder('nav-order-top', TABS.map((t) => t.key)))
  const [tab, setTab] = useState(() => loadOrder('nav-order-top', TABS.map((t) => t.key))[0])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [activeKey, setActiveKey] = useState(null)
  const [data, setData] = useState(null)
  const [toasts, setToasts] = useState([])
  const [pkgVendorId, setPkgVendorId] = useState(null)

  const notify = useCallback((msg, type = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((items) => [...items, { id, msg, type }])
    setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4200)
  }, [])

  const refresh = useCallback(async () => {
    try {
      setData(await api.getState())
    } catch (error) {
      notify(`读取数据失败。${error.message}`, 'error')
    }
  }, [notify])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (!data) {
    return <div className="flex h-full items-center justify-center text-sm muted-text">加载中...</div>
  }

  const projectReadOnly = data.currentProject?.status === 'archived'
  const pageProps = { data, refresh, notify, openPackage: setPkgVendorId, goTo: setTab, projectReadOnly }

  function onNavDragEnd(event) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setOrder((prev) => {
      const next = arrayMove(prev, prev.indexOf(active.id), prev.indexOf(over.id))
      localStorage.setItem('nav-order-top', JSON.stringify(next))
      return next
    })
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title">加工件采购分发</div>
        <nav className="flex gap-1" aria-label="主导航">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => setActiveKey(e.active.id)} onDragEnd={(e) => { onNavDragEnd(e); setActiveKey(null) }} onDragCancel={() => setActiveKey(null)}>
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
              {order.map((key) => {
                const item = TABS.find((t) => t.key === key)
                if (!item) return null
                return <SortableNavTab key={item.key} item={item} active={tab === item.key} onSelect={() => setTab(item.key)} />
              })}
            </SortableContext>
            <DragOverlay>
              {activeKey ? (() => {
                const it = TABS.find((t) => t.key === activeKey)
                const Ic = it.icon
                return (
                  <div className={'nav-tab' + (tab === activeKey ? ' nav-tab-active' : '')} style={{ cursor: 'grabbing', boxShadow: '0 8px 20px -4px rgba(15,23,42,0.28)' }}>
                    <Ic size={16} />
                    {it.label}
                  </div>
                )
              })() : null}
            </DragOverlay>
          </DndContext>
        </nav>
      </header>

      <main className="min-h-0 flex-1 overflow-hidden p-4">
        {tab === 'home' && <Overview {...pageProps} />}
        {tab === 'dashboard' && <Dashboard {...pageProps} />}
        {tab === 'parts' && <Parts {...pageProps} />}
        {tab === 'vendors' && <Vendors {...pageProps} />}
        {tab === 'warehouse' && <WarehousePage {...pageProps} />}
        {tab === 'settings' && <Settings {...pageProps} />}
      </main>

      <PackageDialog
        vendorId={pkgVendorId}
        onClose={() => setPkgVendorId(null)}
        notify={notify}
        refresh={refresh}
      />
      <Toasts items={toasts} onDismiss={(id) => setToasts((items) => items.filter((item) => item.id !== id))} />
    </div>
  )
}
