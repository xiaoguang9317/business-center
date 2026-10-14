import { KeyRound, ShieldHalf, UserPlus, UserRound, Users } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { TeamKpi } from './components/HomeWidgets'
import { t } from './i18n'
import { AccountPage } from './pages/AccountPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { RolesPage } from './pages/RolesPage'
import { UsersPage } from './pages/UsersPage'
import { P } from './permissions'

export const identityModule: AppModule = {
  id: 'identity',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: Users,
  color: ['#2DD4A8', '#0E9F7E'],
  path: '/admin/users',
  perms: [P.UsersManage, P.RolesManage],

  nav: [
    { to: '/admin/users', label: () => t('nav.users'), icon: Users, perms: [P.UsersManage] },
    { to: '/admin/roles', label: () => t('nav.roles'), icon: ShieldHalf, perms: [P.RolesManage] },
  ],

  routes: [
    { path: 'account', handle: crumb(() => t('nav.account')), element: <AccountPage /> },
    {
      path: 'admin',
      handle: crumb(() => t('nav.admin')),
      children: [
        { path: 'users', handle: crumb(() => t('nav.users')), element: <RequirePermission perms={[P.UsersManage]}><UsersPage /></RequirePermission> },
        { path: 'roles', handle: crumb(() => t('nav.roles')), element: <RequirePermission perms={[P.RolesManage]}><RolesPage /></RequirePermission> },
      ],
    },
  ],

  publicRoutes: [
    { path: '/login', element: <LoginPage /> },
    { path: '/register', element: <RegisterPage /> },
  ],

  widgets: [{ id: 'identity-team', kind: 'stat', component: TeamKpi, perms: [P.UsersManage] }],

  commands: [
    { id: 'user-new', label: () => t('cmd.newUser'), icon: UserPlus, to: '/admin/users?new=1', keywords: 'add user invite create member 添加 新建 用户 邀请 成员', perms: [P.UsersManage], quick: true },
    { id: 'role-new', label: () => t('cmd.newRole'), icon: ShieldHalf, to: '/admin/roles?new=1', keywords: 'create role permissions access 创建 新建 角色 权限', perms: [P.RolesManage] },
    { id: 'account', label: () => t('cmd.account'), icon: UserRound, to: '/account', keywords: 'account settings profile me 账户 设置 个人资料' },
    { id: 'password', label: () => t('cmd.password'), icon: KeyRound, to: '/account', keywords: 'change password security 修改 密码 安全' },
  ],
}
