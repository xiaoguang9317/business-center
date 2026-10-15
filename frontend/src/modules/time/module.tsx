import './time.css'

import { BarChart3, Plus, Tags, Timer } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { TimeTodayKpi } from './components/HomeWidgets'
import { CategoriesPage } from './pages/CategoriesPage'
import { ReportsPage } from './pages/ReportsPage'
import { TrackerPage } from './pages/TrackerPage'
import { t } from './i18n'
import { P } from './permissions'

export const timeModule: AppModule = {
  id: 'time',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: Timer,
  color: ['#B79CFF', '#6D4AE0'],
  path: '/time',
  perms: [P.Track],

  nav: [
    { to: '/time', label: () => t('nav.tracker'), icon: Timer, end: true, perms: [P.Track] },
    { to: '/time/reports', label: () => t('nav.reports'), icon: BarChart3, perms: [P.Track] },
    { to: '/time/categories', label: () => t('nav.categories'), icon: Tags, perms: [P.Track] },
  ],

  routes: [
    {
      path: 'time',
      handle: crumb(() => t('module.name')),
      children: [
        { index: true, element: <RequirePermission perms={[P.Track]}><TrackerPage /></RequirePermission> },
        { path: 'reports', handle: crumb(() => t('nav.reports')), element: <RequirePermission perms={[P.Track]}><ReportsPage /></RequirePermission> },
        { path: 'categories', handle: crumb(() => t('nav.categories')), element: <RequirePermission perms={[P.Track]}><CategoriesPage /></RequirePermission> },
      ],
    },
  ],

  widgets: [{ id: 'time-today', kind: 'stat', component: TimeTodayKpi, perms: [P.Track] }],

  commands: [
    { id: 'time-tracker', label: () => t('tracker.title'), icon: Timer, to: '/time', keywords: 'time timer tracker track clock study learning focus pomodoro 时间 计时 记录 学习 专注', perms: [P.Track] },
    { id: 'time-add', label: () => t('cmd.addTime'), icon: Plus, to: '/time?new=1', keywords: 'add time entry manual log hours 添加 时间 记录 手动 小时', perms: [P.Track], quick: true },
    { id: 'time-reports', label: () => t('reports.title'), icon: BarChart3, to: '/time/reports', keywords: 'time report reports hours chart week month 时间 报告 统计 小时 图表', perms: [P.Track] },
    { id: 'time-category-new', label: () => t('cmd.addCategory'), icon: Tags, to: '/time/categories?new=1', keywords: 'new add time category goal 新建 添加 时间 分类 目标', perms: [P.Track] },
  ],
}
