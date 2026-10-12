import './calls.css'
import './views.css'

import { CalendarDays, CalendarPlus, Inbox, List, PhoneCall, UserPlus, Users } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { InterviewsKpi, UpcomingInterviewsPanel } from './components/HomeWidgets'
import { CalendarsPage } from './pages/CalendarsPage'
import { ConnectPage } from './pages/ConnectPage'
import { ConnectResultPage } from './pages/ConnectResultPage'
import { InterviewsPage } from './pages/InterviewsPage'
import { MailPage } from './pages/MailPage'
import { SchedulePage } from './pages/SchedulePage'
import { P } from './permissions'

export const callsModule: AppModule = {
  id: 'calls',
  name: 'Call Manager',
  description: 'Google and Outlook calendars, Gmail and interview scheduling in one place.',
  icon: PhoneCall,
  color: ['#FF9A62', '#E2543A'],
  path: '/calls',
  perms: [P.View, P.Manage, P.Connections, P.Mail],

  nav: [
    { to: '/calls', label: 'Schedule', icon: CalendarDays, end: true, perms: [P.View] },
    { to: '/calls/interviews', label: 'Interviews', icon: List, perms: [P.View] },
    { to: '/calls/mail', label: 'Mail', icon: Inbox, perms: [P.Mail] },
    { to: '/calls/calendars', label: 'Calendars', icon: Users, perms: [P.Connections] },
  ],

  routes: [
    {
      path: 'calls',
      handle: crumb('Call Manager'),
      children: [
        { index: true, element: <RequirePermission perms={[P.View]}><SchedulePage /></RequirePermission> },
        { path: 'interviews', handle: crumb('Interviews'), element: <RequirePermission perms={[P.View]}><InterviewsPage /></RequirePermission> },
        { path: 'mail', handle: crumb('Mail'), element: <RequirePermission perms={[P.Mail]}><MailPage /></RequirePermission> },
        { path: 'calendars', handle: crumb('Calendars'), element: <RequirePermission perms={[P.Connections]}><CalendarsPage /></RequirePermission> },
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
    { id: 'interview-new', label: 'Schedule an interview', icon: CalendarPlus, to: '/calls/interviews?new=1', keywords: 'new call add candidate', perms: [P.Manage], quick: true },
    { id: 'calendar-invite', label: 'Invite someone to connect their calendar', icon: UserPlus, to: '/calls/calendars?invite=1', keywords: 'google outlook microsoft gmail oauth connect', perms: [P.Connections] },
    { id: 'mail', label: 'Search shared mail', icon: Inbox, to: '/calls/mail', keywords: 'gmail email inbox', perms: [P.Mail] },
  ],
}
