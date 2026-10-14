import './calls.css'
import './views.css'

import { CalendarDays, CalendarPlus, Inbox, List, MailPlus, PhoneCall, Plug, UserPlus, Users } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { InterviewsKpi, UpcomingInterviewsPanel } from './components/HomeWidgets'
import { CalendarsPage } from './pages/CalendarsPage'
import { ConnectPage } from './pages/ConnectPage'
import { ConnectResultPage } from './pages/ConnectResultPage'
import { IntegrationsPage } from './pages/IntegrationsPage'
import { InterviewsPage } from './pages/InterviewsPage'
import { MailPage } from './pages/MailPage'
import { SchedulePage } from './pages/SchedulePage'
import { t } from './i18n'
import { P } from './permissions'

export const callsModule: AppModule = {
  id: 'calls',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: PhoneCall,
  color: ['#FF9A62', '#E2543A'],
  path: '/calls',
  perms: [P.View, P.Manage, P.Connections, P.Mail, P.Settings],

  nav: [
    { to: '/calls', label: () => t('nav.schedule'), icon: CalendarDays, end: true, perms: [P.View] },
    { to: '/calls/interviews', label: () => t('nav.interviews'), icon: List, perms: [P.View] },
    { to: '/calls/mail', label: () => t('nav.mail'), icon: Inbox, perms: [P.Mail] },
    { to: '/calls/calendars', label: () => t('nav.calendars'), icon: Users, perms: [P.Connections] },
    { to: '/calls/integrations', label: () => t('nav.integrations'), icon: Plug, perms: [P.Settings] },
  ],

  routes: [
    {
      path: 'calls',
      handle: crumb(() => t('module.name')),
      children: [
        { index: true, element: <RequirePermission perms={[P.View]}><SchedulePage /></RequirePermission> },
        { path: 'interviews', handle: crumb(() => t('nav.interviews')), element: <RequirePermission perms={[P.View]}><InterviewsPage /></RequirePermission> },
        { path: 'mail', handle: crumb(() => t('nav.mail')), element: <RequirePermission perms={[P.Mail]}><MailPage /></RequirePermission> },
        { path: 'calendars', handle: crumb(() => t('nav.calendars')), element: <RequirePermission perms={[P.Connections]}><CalendarsPage /></RequirePermission> },
        { path: 'integrations', handle: crumb(() => t('nav.integrations')), element: <RequirePermission perms={[P.Settings]}><IntegrationsPage /></RequirePermission> },
      ],
    },
  ],

  // the invite link opens without signing in to Business Center
  publicRoutes: [
    { path: '/connect/result', element: <ConnectResultPage /> },
    { path: '/connect/:token', element: <ConnectPage /> },
  ],

  widgets: [
    { id: 'calls-kpi', kind: 'stat', component: InterviewsKpi, perms: [P.View] },
    { id: 'calls-upcoming', kind: 'panel', component: UpcomingInterviewsPanel, perms: [P.View] },
  ],

  commands: [
    { id: 'interview-new', label: () => t('cmd.newInterview'), icon: CalendarPlus, to: '/calls/interviews?new=1', keywords: 'new call add candidate interview 新建 面试 安排 候选人 通话', perms: [P.Manage], quick: true },
    { id: 'calendar-invite', label: () => t('cmd.invite'), icon: UserPlus, to: '/calls/calendars?invite=1', keywords: 'google outlook microsoft gmail oauth connect invite calendar 邀请 连接 日历', perms: [P.Connections] },
    { id: 'mail', label: () => t('cmd.mail'), icon: Inbox, to: '/calls/mail', keywords: 'gmail outlook imap email inbox mail 邮件 收件箱 搜索', perms: [P.Mail] },
    { id: 'mailbox-add', label: () => t('cmd.addMailbox'), icon: MailPlus, to: '/calls/mail?add=1', keywords: 'add mailbox gmail outlook imap qq 163 126 email connect 添加 邮箱 连接 授权码', perms: [P.Connections] },
    { id: 'integrations', label: () => t('cmd.integrations'), icon: Plug, to: '/calls/integrations', keywords: 'integrations oauth client id secret google microsoft entra azure setup settings 集成 设置 客户端 密钥 配置 登录', perms: [P.Settings] },
  ],
}
