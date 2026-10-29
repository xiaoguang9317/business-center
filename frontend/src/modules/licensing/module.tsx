import { KeyRound, LayoutDashboard, List, Lock, Package, PackagePlus, ShieldCheck, Sparkles } from 'lucide-react'
import { CORE } from '@/core/auth/permissions'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { ActiveLicensesKpi, IssuedKpi, VerificationsKpi, RecentVerificationsPanel } from './components/HomeWidgets'
import { GenerateLicensePage } from './pages/GenerateLicensePage'
import { LicensesPage } from './pages/LicensesPage'
import { OverviewPage } from './pages/OverviewPage'
import { ProductsPage } from './pages/ProductsPage'
import { SigningKeyPage } from './pages/SigningKeyPage'
import { VerifyPage } from './pages/VerifyPage'
import { t } from './i18n'
import { P } from './permissions'

const OVERVIEW = [CORE.DashboardView, P.LicensesView]

export const licensingModule: AppModule = {
  id: 'licensing',
  name: () => t('module.name'),
  description: () => t('module.description'),
  icon: KeyRound,
  color: ['#6EA8FF', '#2563C9'],
  path: '/licensing',
  perms: [...OVERVIEW, P.LicensesCreate, P.VerifyUse, P.ProductsView, P.ProductsManage, P.KeysView],

  nav: [
    { to: '/licensing', label: () => t('nav.overview'), icon: LayoutDashboard, end: true, perms: OVERVIEW },
    { to: '/licensing/licenses', label: () => t('nav.licenses'), icon: List, end: true, perms: [P.LicensesView] },
    { to: '/licensing/licenses/new', label: () => t('nav.generate'), icon: Sparkles, perms: [P.LicensesCreate] },
    { to: '/licensing/verify', label: () => t('nav.verify'), icon: ShieldCheck, perms: [P.VerifyUse] },
    { to: '/licensing/products', label: () => t('nav.products'), icon: Package, perms: [P.ProductsView, P.ProductsManage] },
    { to: '/licensing/signing-key', label: () => t('nav.signingKey'), icon: Lock, perms: [P.KeysView] },
  ],

  routes: [
    {
      path: 'licensing',
      handle: crumb(() => t('module.name')),
      children: [
        { index: true, element: <RequirePermission perms={OVERVIEW}><OverviewPage /></RequirePermission> },
        {
          path: 'licenses',
          handle: crumb(() => t('nav.licenses')),
          children: [
            { index: true, element: <RequirePermission perms={[P.LicensesView]}><LicensesPage /></RequirePermission> },
            { path: 'new', handle: crumb(() => t('nav.generate')), element: <RequirePermission perms={[P.LicensesCreate]}><GenerateLicensePage /></RequirePermission> },
          ],
        },
        { path: 'verify', handle: crumb(() => t('nav.verify')), element: <RequirePermission perms={[P.VerifyUse]}><VerifyPage /></RequirePermission> },
        { path: 'products', handle: crumb(() => t('nav.products')), element: <RequirePermission perms={[P.ProductsView, P.ProductsManage]}><ProductsPage /></RequirePermission> },
        { path: 'signing-key', handle: crumb(() => t('nav.signingKey')), element: <RequirePermission perms={[P.KeysView]}><SigningKeyPage /></RequirePermission> },
      ],
    },
  ],

  widgets: [
    { id: 'licensing-active', kind: 'stat', component: ActiveLicensesKpi, perms: OVERVIEW },
    { id: 'licensing-issued', kind: 'stat', component: IssuedKpi, perms: OVERVIEW },
    { id: 'licensing-verifications-kpi', kind: 'stat', component: VerificationsKpi, perms: OVERVIEW },
    { id: 'licensing-verifications', kind: 'panel', component: RecentVerificationsPanel, perms: OVERVIEW },
  ],

  commands: [
    { id: 'license-new', label: () => t('cmd.generate'), icon: Sparkles, to: '/licensing/licenses/new', keywords: 'new create issue key license 新建 创建 签发 生成 许可证 密钥', perms: [P.LicensesCreate], quick: true },
    { id: 'license-verify', label: () => t('cmd.verify'), icon: ShieldCheck, to: '/licensing/verify', keywords: 'check validate license 验证 校验 检查 许可证', perms: [P.VerifyUse], quick: true },
    { id: 'product-new', label: () => t('cmd.addProduct'), icon: PackagePlus, to: '/licensing/products?new=1', keywords: 'create new product 新建 创建 添加 产品', perms: [P.ProductsManage] },
  ],
}
