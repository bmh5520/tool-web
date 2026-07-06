import React, { useMemo } from 'react'
import { cellState } from '../lib/state.js'
import { api } from '../lib/api.js'

function SectionLabel({ children }) {
  return <div className="mb-2 text-xs font-semibold tracking-wide muted-text">{children}</div>
}

function StatCard({ label, value, hint, tone, onClick }) {
  const color = tone === 'red' ? 'var(--geist-red-800)' : tone === 'amber' ? '#b45309' : 'var(--geist-primary)'
  return (
    <button onClick={onClick} className="panel flex flex-col p-4 text-left transition hover:border-[var(--geist-gray-500)]">
      <span className="text-sm muted-text">{label}</span>
      <span className="mt-2 text-3xl font-bold leading-none" style={{ color }}>{value}</span>
      {hint ? <span className="mt-2 text-xs faint-text">{hint}</span> : null}
    </button>
  )
}

function ActionButton({ label, onClick }) {
  return (
    <button onClick={onClick} className="panel px-3.5 py-2.5 text-sm font-medium text-[var(--geist-primary)] transition hover:border-[var(--geist-gray-500)] hover:bg-[var(--geist-background-2)]">
      {label}
    </button>
  )
}

function Badge({ tone, children }) {
  const map = {
    red: { bg: 'var(--geist-red-100)', fg: 'var(--geist-red-800)' },
    amber: { bg: 'var(--geist-amber-100)', fg: '#b45309' },
    gray: { bg: 'var(--geist-gray-100)', fg: 'var(--geist-gray-900)' }
  }
  const c = map[tone] || map.gray
  return <span style={{ background: c.bg, color: c.fg }} className="whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium">{children}</span>
}

function ListCard({ title, action, children }) {
  return (
    <section className="panel flex flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--geist-primary)]">{title}</h2>
        {action || null}
      </div>
      <div className="flex flex-col divide-y divide-[var(--geist-gray-200)]">{children}</div>
    </section>
  )
}

function Row({ left, right }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 text-sm">
      <div className="min-w-0 truncate text-[var(--geist-primary)]">{left}</div>
      <div className="shrink-0">{right}</div>
    </div>
  )
}

function Empty({ text }) {
  return <div className="py-4 text-center text-xs faint-text">{text}</div>
}

export default function Overview({ data, goTo, notify }) {
  const assemblies = data.assemblies || []
  const components = data.components || []
  const vendors = data.vendors || []
  const assignments = data.assignments || []
  const sendLog = data.sendLog || []
  const currentProject = data.currentProject
  const inventory = data.inventory

  const compById = useMemo(() => Object.fromEntries(components.map((c) => [c.id, c])), [components])

  const actions = useMemo(() => {
    const list = []
    for (const asm of assemblies) {
      for (const v of vendors) {
        const kind = cellState(asm, v.id, sendLog, assignments, compById).kind
        if (kind === 'stale' || kind === 'unsent') list.push({ asm: asm.code, vendor: v.name, kind })
      }
    }
    return list.sort((a, b) => (a.kind === 'stale' ? 0 : 1) - (b.kind === 'stale' ? 0 : 1))
  }, [assemblies, vendors, sendLog, assignments, compById])
  const staleCount = actions.filter((a) => a.kind === 'stale').length
  const unsentCount = actions.filter((a) => a.kind === 'unsent').length

  const deadlines = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const out = []
    for (const a of assignments) {
      if (!a.deadline) continue
      const due = new Date(a.deadline + 'T00:00:00')
      if (isNaN(due.getTime())) continue
      const days = Math.round((due.getTime() - today.getTime()) / 86400000)
      const asm = assemblies.find((x) => x.id === a.assemblyId)
      const v = vendors.find((x) => x.id === a.vendorId)
      out.push({ asm: asm ? asm.code : '(已删除)', vendor: v ? v.name : '(已删除)', deadline: a.deadline, days })
    }
    return out.sort((x, y) => x.days - y.days)
  }, [assignments, assemblies, vendors])
  const overdue = deadlines.filter((d) => d.days < 0).length
  const soon = deadlines.filter((d) => d.days >= 0 && d.days <= 3).length

  const projNeeds = (inventory && inventory.projectNeeds || []).find((p) => p.id === (currentProject && currentProject.id))
  const shortages = projNeeds ? projNeeds.needs.filter((n) => !n.enough) : []

  const catCount = (cat) => components.filter((c) => (c.category || 'part') === cat).length
  const recent = [...sendLog].slice(-6).reverse()
  const vName = (id) => { const v = vendors.find((x) => x.id === id); return v ? v.name : '(已删除厂商)' }
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString('zh-CN') } catch { return '' } }

  async function doBackup() {
    try {
      const r = await api.exportBackup()
      notify && notify('已备份到：' + ((r && r.path) || '备份文件夹'), 'success')
      if (r && r.path) api.reveal(r.path)
    } catch (e) {
      notify && notify('备份失败：' + e.message, 'error')
    }
  }
  function openDataDir() {
    if (data.dataDir) api.openPath(data.dataDir)
  }

  const moreBtn = (onClick) => <button onClick={onClick} className="text-xs font-medium text-[var(--accent)] hover:underline">查看全部</button>

  return (
    <div className="h-full overflow-auto pr-1">
      <div className="mb-5 flex items-baseline gap-3">
        <h1 className="text-xl font-semibold text-[var(--geist-primary)]">首页总览</h1>
        <span className="text-sm faint-text">{currentProject ? currentProject.name : '未选择项目'}</span>
      </div>

      <div className="flex flex-col gap-6">
        <section>
          <SectionLabel>快捷操作</SectionLabel>
          <div className="flex flex-wrap gap-3">
            <ActionButton label="新增物资" onClick={() => goTo('parts')} />
            <ActionButton label="状态矩阵 / 发货" onClick={() => goTo('dashboard')} />
            <ActionButton label="出入库" onClick={() => goTo('warehouse')} />
            <ActionButton label="厂商" onClick={() => goTo('vendors')} />
            <ActionButton label="一键备份" onClick={doBackup} />
            <ActionButton label="数据文件夹" onClick={openDataDir} />
          </div>
        </section>

        <section>
          <SectionLabel>状态概览</SectionLabel>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="需重发" value={staleCount} tone={staleCount ? 'red' : 'ok'} hint="图纸改了，需重发厂商" onClick={() => goTo('dashboard')} />
            <StatCard label="待发" value={unsentCount} tone={unsentCount ? 'amber' : 'ok'} hint="已指派、还没发出" onClick={() => goTo('dashboard')} />
            <StatCard label="缺料" value={shortages.length} tone={shortages.length ? 'amber' : 'ok'} hint="库存不够本项目用量" onClick={() => goTo('warehouse')} />
            <StatCard label="交期" value={overdue + soon} tone={overdue ? 'red' : soon ? 'amber' : 'ok'} hint={'逾期 ' + overdue + ' · 临近 ' + soon} onClick={() => goTo('dashboard')} />
          </div>
        </section>

        <section>
          <SectionLabel>物资统计</SectionLabel>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard label="组合件" value={assemblies.length} onClick={() => goTo('parts')} />
            <StatCard label="小零件" value={catCount('part')} onClick={() => goTo('parts')} />
            <StatCard label="研发" value={catCount('rnd')} onClick={() => goTo('parts')} />
            <StatCard label="采购" value={catCount('procurement')} onClick={() => goTo('parts')} />
            <StatCard label="固定资产" value={catCount('assets')} onClick={() => goTo('parts')} />
          </div>
        </section>

        <section>
          <SectionLabel>明细</SectionLabel>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <ListCard title={'待办事项 (' + actions.length + ')'} action={actions.length ? moreBtn(() => goTo('dashboard')) : null}>
              {actions.length === 0 ? <Empty text="没有待发或需重发，全部已处理" /> : actions.slice(0, 8).map((a, i) => (
                <Row key={i} left={<span><b>{a.asm}</b> → {a.vendor}</span>} right={<Badge tone={a.kind === 'stale' ? 'red' : 'amber'}>{a.kind === 'stale' ? '需重发' : '待发'}</Badge>} />
              ))}
            </ListCard>

            <ListCard title={'交期 (' + deadlines.length + ')'}>
              {deadlines.length === 0 ? <Empty text="没有设置交期的指派" /> : deadlines.slice(0, 8).map((d, i) => (
                <Row key={i} left={<span><b>{d.asm}</b> → {d.vendor}</span>} right={<Badge tone={d.days < 0 ? 'red' : d.days <= 3 ? 'amber' : 'gray'}>{d.deadline + (d.days < 0 ? ' 逾期' + (-d.days) + '天' : d.days === 0 ? ' 今天' : ' ' + d.days + '天')}</Badge>} />
              ))}
            </ListCard>

            <ListCard title={'缺料 (' + shortages.length + ')'} action={shortages.length ? moreBtn(() => goTo('warehouse')) : null}>
              {shortages.length === 0 ? <Empty text="本项目物料充足" /> : shortages.slice(0, 8).map((s, i) => (
                <Row key={i} left={<b>{s.code}</b>} right={<Badge tone="amber">缺 {s.gap}</Badge>} />
              ))}
            </ListCard>

            <ListCard title="最近发货">
              {recent.length === 0 ? <Empty text="还没有发货记录" /> : recent.map((s) => (
                <Row key={s.id} left={<span><b>{vName(s.vendorId)}</b> · {(s.items || []).length} 个组合件</span>} right={<span className="text-xs faint-text">{fmtDate(s.at)}</span>} />
              ))}
            </ListCard>
          </div>
        </section>
      </div>
    </div>
  )
}
