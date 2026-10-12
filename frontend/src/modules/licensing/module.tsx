import { KeyRound, LayoutDashboard, List, Lock, Package, PackagePlus, ShieldCheck, Sparkles } from 'lucide-react'
import { CORE } from '@/core/auth/permissions'
import { RequirePermission } from '@/core/auth/RequirePermission'
import { crumb, type AppModule } from '@/core/module'
import { LicensingKpis, RecentVerificationsPanel } from './components/HomeWidgets'
import { GenerateLicensePage } from './pages/GenerateLicensePage'
import { LicensesPage } from './pages/LicensesPage'
import { OverviewPage } from './pages/OverviewPage'
import { ProductsPage } from './pages/ProductsPage'
import { SigningKeyPage } from './pages/SigningKeyPage'
import { VerifyPage } from './pages/VerifyPage'
import { P } from './permissions'

const OVERVIEW = [CORE.DashboardView, P.LicensesView]

export const licensingModule: AppModule = {
  id: 'licensing',
  name: 'Licensing',
  description: 'Issue, verify and revoke Ed25519-signed license keys.',
  icon: KeyRound,
  color: ['#8B7BFF', '#5B47E0'],
  path: '/licensing',
  perms: [...OVERVIEW, P.LicensesCreate, P.VerifyUse, P.ProductsView, P.ProductsManage, P.KeysView],

  nav: [
    { to: '/licensing', label: 'Overview', icon: LayoutDashboard, end: true, perms: OVERVIEW },
    { to: '/licensing/licenses', label: 'Licenses', icon: List, end: true, perms: [P.LicensesView] },
    { to: '/licensing/licenses/new', label: 'Generate', icon: Sparkles, perms: [P.LicensesCreate] },
    { to: '/licensing/verify', label: 'Verify', icon: ShieldCheck, perms: [P.VerifyUse] },
    { to: '/licensing/products', label: 'Products', icon: Package, perms: [P.ProductsView, P.ProductsManage] },
    { to: '/licensing/signing-key', label: 'Signing key', icon: Lock, perms: [P.KeysView] },
  ],

  routes: [
    {
      path: 'licensing',
      handle: crumb('Licensing'),
      children: [
        { index: true, element: <RequirePermission perms={OVERVIEW}><OverviewPage /></RequirePermission> },
        {
          path: 'licenses',
          handle: crumb('Licenses'),
          children: [
            { index: true, element: <RequirePermission perms={[P.LicensesView]}><LicensesPage /></RequirePermission> },
            { path: 'new', handle: crumb('Generate'), element: <RequirePermission perms={[P.LicensesCreate]}><GenerateLicensePage /></RequirePermission> },
          ],
        },
        { path: 'verify', handle: crumb('Verify'), element: <RequirePermission perms={[P.VerifyUse]}><VerifyPage /></RequirePermission> },
        { path: 'products', handle: crumb('Products'), element: <RequirePermission perms={[P.ProductsView, P.ProductsManage]}><ProductsPage /></RequirePermission> },
        { path: 'signing-key', handle: crumb('Signing key'), element: <RequirePermission perms={[P.KeysView]}><SigningKeyPage /></RequirePermission> },
      ],
    },
  ],

  widgets: [
    { id: 'licensing-kpis', kind: 'stat', component: LicensingKpis, perms: OVERVIEW },
    { id: 'licensing-verifications', kind: 'panel', component: RecentVerificationsPanel, perms: OVERVIEW },
  ],

  commands: [
    { id: 'license-new', label: 'Generate a license', icon: Sparkles, to: '/licensing/licenses/new', keywords: 'new create issue key', perms: [P.LicensesCreate], quick: true },
    { id: 'license-verify', label: 'Verify a license', icon: ShieldCheck, to: '/licensing/verify', keywords: 'check validate', perms: [P.VerifyUse], quick: true },
    { id: 'product-new', label: 'Add a product', icon: PackagePlus, to: '/licensing/products?new=1', keywords: 'create product', perms: [P.ProductsManage] },
  ],
}
