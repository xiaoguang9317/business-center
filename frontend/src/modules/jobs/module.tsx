import './jobs.css'

import { BriefcaseBusiness, LayoutDashboard, List, Plus, UserPlus, Users } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { ApplicationsKpi, RecentApplicationsPanel } from './components/HomeWidgets'
import { ApplicationsPage } from './pages/ApplicationsPage'
import { DashboardPage } from './pages/DashboardPage'
import { ProfilesPage } from './pages/ProfilesPage'
import { t } from './i18n'
import { P } from './permissions'

export const jobsModule: AppModule = {
  id: 'jobs',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: BriefcaseBusiness,
  color: ['#5EC8B8', '#16877A'],
  path: '/jobs',
  perms: [P.View, P.Manage],

  nav: [
    { to: '/jobs', label: () => t('nav.dashboard'), icon: LayoutDashboard, end: true, perms: [P.View] },
    { to: '/jobs/applications', label: () => t('nav.applications'), icon: List, perms: [P.View] },
    { to: '/jobs/profiles', label: () => t('nav.profiles'), icon: Users, perms: [P.View] },
  ],

  routes: [
    {
      path: 'jobs',
      handle: crumb(() => t('module.name')),
      children: [
        { index: true, element: <RequirePermission perms={[P.View]}><DashboardPage /></RequirePermission> },
        { path: 'applications', handle: crumb(() => t('nav.applications')), element: <RequirePermission perms={[P.View]}><ApplicationsPage /></RequirePermission> },
        { path: 'profiles', handle: crumb(() => t('nav.profiles')), element: <RequirePermission perms={[P.View]}><ProfilesPage /></RequirePermission> },
      ],
    },
  ],

  widgets: [
    { id: 'jobs-kpi', kind: 'stat', component: ApplicationsKpi, perms: [P.View] },
    { id: 'jobs-recent', kind: 'panel', component: RecentApplicationsPanel, perms: [P.View] },
  ],

  commands: [
    { id: 'jobs-dashboard', label: () => t('dash.title'), icon: BriefcaseBusiness, to: '/jobs', keywords: 'job jobs apply application applications monitoring dashboard resume cv 求职 投递 监控 简历 统计', perms: [P.View] },
    { id: 'jobs-application-new', label: () => t('cmd.addApplication'), icon: Plus, to: '/jobs/applications?new=1', keywords: 'new add job application apply company 新建 添加 求职 投递 记录 公司 职位', perms: [P.Manage] },
    { id: 'jobs-profile-new', label: () => t('cmd.newProfile'), icon: UserPlus, to: '/jobs/profiles?new=1', keywords: 'new create candidate profile resume mailbox extension key 新建 创建 求职 档案 候选人 简历 邮箱 扩展 密钥', perms: [P.Manage] },
  ],
}
