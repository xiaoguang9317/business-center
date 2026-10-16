import './tickets.css'

import { Plus, Ticket } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { TicketsTodayKpi } from './components/HomeWidgets'
import { TicketsPage } from './pages/TicketsPage'
import { t } from './i18n'
import { P } from './permissions'

export const ticketsModule: AppModule = {
  id: 'tickets',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: Ticket,
  color: ['#B79CFF', '#6D4AE0'],
  path: '/tickets',
  perms: [P.Manage],

  nav: [{ to: '/tickets', label: () => t('nav.board'), icon: Ticket, end: true, perms: [P.Manage] }],

  routes: [
    {
      path: 'tickets',
      handle: crumb(() => t('module.name')),
      children: [{ index: true, element: <RequirePermission perms={[P.Manage]}><TicketsPage /></RequirePermission> }],
    },
  ],

  widgets: [{ id: 'tickets-today', kind: 'stat', component: TicketsTodayKpi, perms: [P.Manage] }],

  commands: [
    { id: 'tickets-board', label: () => t('page.title'), icon: Ticket, to: '/tickets', keywords: 'ticket tickets task tasks todo goal goals plan daily weekly monthly yearly 任务 待办 目标 计划 每日 每周 每月 每年', perms: [P.Manage] },
    { id: 'tickets-new', label: () => t('cmd.new'), icon: Plus, to: '/tickets?new=1', keywords: 'new add create ticket task todo goal 新建 添加 任务 待办 目标', perms: [P.Manage], quick: true },
  ],
}
