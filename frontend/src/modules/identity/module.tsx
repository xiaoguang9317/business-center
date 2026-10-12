import { KeyRound, ShieldHalf, UserPlus, UserRound, Users } from 'lucide-react'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { TeamKpi } from './components/HomeWidgets'
import { AccountPage } from './pages/AccountPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { RolesPage } from './pages/RolesPage'
import { UsersPage } from './pages/UsersPage'
import { P } from './permissions'

export const identityModule: AppModule = {
  id: 'identity',
  name: 'Users & Access',
  description: 'Invite people, assign roles and control what they can do.',
  icon: Users,
  color: ['#2DD4A8', '#0E9F7E'],
  path: '/admin/users',
  perms: [P.UsersManage, P.RolesManage],

  nav: [
    { to: '/admin/users', label: 'Users', icon: Users, perms: [P.UsersManage] },
    { to: '/admin/roles', label: 'Roles', icon: ShieldHalf, perms: [P.RolesManage] },
  ],

  routes: [
    { path: 'account', handle: crumb('Account'), element: <AccountPage /> },
    {
      path: 'admin',
      handle: crumb('Administration'),
      children: [
        { path: 'users', handle: crumb('Users'), element: <RequirePermission perms={[P.UsersManage]}><UsersPage /></RequirePermission> },
        { path: 'roles', handle: crumb('Roles'), element: <RequirePermission perms={[P.RolesManage]}><RolesPage /></RequirePermission> },
      ],
    },
  ],

  publicRoutes: [
    { path: '/login', element: <LoginPage /> },
    { path: '/register', element: <RegisterPage /> },
  ],

  widgets: [{ id: 'identity-team', kind: 'stat', component: TeamKpi, perms: [P.UsersManage] }],

  commands: [
    { id: 'user-new', label: 'Add a user', icon: UserPlus, to: '/admin/users?new=1', keywords: 'invite create member', perms: [P.UsersManage], quick: true },
    { id: 'role-new', label: 'Create a role', icon: ShieldHalf, to: '/admin/roles?new=1', keywords: 'permissions access', perms: [P.RolesManage] },
    { id: 'account', label: 'Account settings', icon: UserRound, to: '/account', keywords: 'profile me' },
    { id: 'password', label: 'Change password', icon: KeyRound, to: '/account', keywords: 'security' },
  ],
}
