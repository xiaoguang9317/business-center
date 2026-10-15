import { defineMessages } from './messages'
import { getLocale } from './locale'

/** Core catalog: app shell, lock screen, shared UI components, errors and formatting. */
export const { t, useT } = defineMessages({
  // generic
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.close': 'Close',
  'common.copy': 'Copy',
  'common.copied': 'Copied',
  'common.retry': 'Retry',
  'common.goHome': 'Go home',
  'common.unknownError': 'Unknown error',

  // shell
  'shell.home': 'Home',
  'shell.openMenu': 'Open menu',
  'shell.searchJump': 'Search or jump to…',
  'shell.search': 'Search…',
  'shell.searchTitle': 'Search (Ctrl K)',
  'shell.mainNav': 'Main navigation',
  'shell.breadcrumb': 'Breadcrumb',
  'shell.expand': 'Expand sidebar',
  'shell.collapse': 'Collapse sidebar',
  'shell.collapseShort': 'Collapse',
  'crumb.notFound': 'Not found',

  // user menu / preferences
  'menu.account': 'Account settings',
  'menu.light': 'Light mode',
  'menu.dark': 'Dark mode',
  'menu.lock': 'Lock screen',
  'menu.signOut': 'Sign out',
  'menu.noRole': 'no role',

  // command palette
  'cmd.label': 'Command palette',
  'cmd.placeholder': 'Search pages and actions…',
  'cmd.empty': 'No results for “{query}”',
  'cmd.pages': 'Pages',
  'cmd.actions': 'Actions',
  'cmd.preferences': 'Preferences',
  'cmd.toLight': 'Switch to light mode',
  'cmd.toDark': 'Switch to dark mode',
  'cmd.navigate': 'navigate',
  'cmd.open': 'open',
  'cmd.close': 'close',

  // idle lock
  'lock.warn': 'Locking in {seconds}s due to inactivity — move the mouse or press a key to stay.',
  'lock.label': 'Screen locked',
  'lock.locked': '{app} is locked',
  'lock.password': 'Password',
  'lock.unlock': 'Unlock',
  'lock.wrong': 'Wrong password.',
  'lock.2fa': 'Enter the 6-digit code from your authenticator app.',
  'lock.2faRecovery': 'Enter one of your recovery codes.',
  'lock.code': 'Verification code',
  'lock.recoveryCode': 'Recovery code',
  'lock.useRecovery': 'Use a recovery code',
  'lock.useApp': 'Use the authenticator app',
  'lock.back': 'Back',
  'lock.notYou': 'Not {user}? Sign out',
  'lock.foot': 'Locked after {minutes} minutes of inactivity. Unsaved work is kept.',

  // access
  'noAccess.title': 'No access',
  'noAccess.heading': "You don't have access to this page",
  'noAccess.body': "Your role doesn't include this permission. Ask an administrator if you need it.",

  // session / network
  'session.ended': 'Your session ended — please sign in again.',
  'session.expired': 'Your session expired — please sign in again.',
  'net.unreachable': 'Cannot reach the server. Is the backend running?',
  'net.failed': 'Request failed ({status})',

  // toasts / copy
  'copy.value': 'Value',
  'copy.done': '{what} copied to clipboard',
  'copy.aria': 'Copy {label}',
  'tag.remove': 'Remove {tag}',

  // password rule
  'pw.min': 'At least 8 characters',
  'pw.max': 'At most 72 bytes',

  // relative time
  'time.justNow': 'just now',
  'time.minutes': '{n}m ago',
  'time.hours': '{n}h ago',
  'time.days': '{n}d ago',

  // built-in roles
  'role.admin': 'admin',
  'role.user': 'user',
  'role.admin.desc': 'Full access to everything, including users and roles.',
  'role.user.desc': 'Default role for new accounts.',

  // error pages
  'error.title': 'Something went wrong',
  'error.body': 'This page hit an unexpected error. If you just updated the app, make sure the backend server was restarted too.',
  'error.reload': 'Reload',
  'notFound.title': 'Page not found',
  'notFound.heading': 'Nothing here',
  'notFound.body': "The page you were looking for doesn't exist or has moved.",
  'notFound.action': 'Go to dashboard',
}, {
  'common.cancel': '取消',
  'common.confirm': '确认',
  'common.close': '关闭',
  'common.copy': '复制',
  'common.copied': '已复制',
  'common.retry': '重试',
  'common.goHome': '返回首页',
  'common.unknownError': '未知错误',

  'shell.home': '首页',
  'shell.openMenu': '打开菜单',
  'shell.searchJump': '搜索或跳转到…',
  'shell.search': '搜索…',
  'shell.searchTitle': '搜索（Ctrl K）',
  'shell.mainNav': '主导航',
  'shell.breadcrumb': '面包屑导航',
  'shell.expand': '展开侧边栏',
  'shell.collapse': '收起侧边栏',
  'shell.collapseShort': '收起',
  'crumb.notFound': '未找到',

  'menu.account': '账户设置',
  'menu.light': '浅色模式',
  'menu.dark': '深色模式',
  'menu.lock': '锁屏',
  'menu.signOut': '退出登录',
  'menu.noRole': '无角色',

  'cmd.label': '命令面板',
  'cmd.placeholder': '搜索页面和操作…',
  'cmd.empty': '没有与“{query}”匹配的结果',
  'cmd.pages': '页面',
  'cmd.actions': '操作',
  'cmd.preferences': '偏好设置',
  'cmd.toLight': '切换到浅色模式',
  'cmd.toDark': '切换到深色模式',
  'cmd.navigate': '选择',
  'cmd.open': '打开',
  'cmd.close': '关闭',

  'lock.warn': '由于长时间未操作，将在 {seconds} 秒后锁屏——移动鼠标或按任意键即可保持登录。',
  'lock.label': '屏幕已锁定',
  'lock.locked': '{app}已锁定',
  'lock.password': '密码',
  'lock.unlock': '解锁',
  'lock.wrong': '密码错误。',
  'lock.2fa': '请输入身份验证器应用中的 6 位验证码。',
  'lock.2faRecovery': '请输入一个恢复码。',
  'lock.code': '验证码',
  'lock.recoveryCode': '恢复码',
  'lock.useRecovery': '使用恢复码',
  'lock.useApp': '使用身份验证器应用',
  'lock.back': '返回',
  'lock.notYou': '不是 {user}？退出登录',
  'lock.foot': '{minutes} 分钟未操作后自动锁屏。未保存的工作不会丢失。',

  'noAccess.title': '无权访问',
  'noAccess.heading': '您无权访问此页面',
  'noAccess.body': '您的角色不包含此权限。如有需要，请联系管理员。',

  'session.ended': '您的会话已结束，请重新登录。',
  'session.expired': '您的会话已过期，请重新登录。',
  'net.unreachable': '无法连接到服务器。后端服务是否已启动？',
  'net.failed': '请求失败（{status}）',

  'copy.value': '内容',
  'copy.done': '{what}已复制到剪贴板',
  'copy.aria': '复制{label}',
  'tag.remove': '移除 {tag}',

  'pw.min': '至少 8 个字符',
  'pw.max': '最多 72 字节',

  'time.justNow': '刚刚',
  'time.minutes': '{n} 分钟前',
  'time.hours': '{n} 小时前',
  'time.days': '{n} 天前',

  'role.admin': '管理员',
  'role.user': '普通用户',
  'role.admin.desc': '拥有全部访问权限，包括用户和角色管理。',
  'role.user.desc': '新账户的默认角色。',

  'error.title': '出错了',
  'error.body': '此页面发生了意外错误。如果您刚刚更新了应用，请确认后端服务也已重启。',
  'error.reload': '重新加载',
  'notFound.title': '页面不存在',
  'notFound.heading': '这里什么都没有',
  'notFound.body': '您要查找的页面不存在或已被移动。',
  'notFound.action': '返回工作台',
})

const BUILT_IN_ROLES = ['admin', 'user'] as const
const SEEDED_DESC: Record<string, string> = {
  admin: 'Full access to everything, including users and roles.',
  user: 'Default role for new accounts.',
}

/** Display name of a role: built-in roles (admin, user) are translated, custom roles shown as named. */
export function roleLabel(name: string) {
  return (BUILT_IN_ROLES as readonly string[]).includes(name) ? t(`role.${name as 'admin' | 'user'}`) : name
}

/** Role description: the seeded descriptions of built-in roles are translated; edited ones are kept. */
export function roleDescription(name: string, description: string) {
  if (getLocale() === 'zh' && SEEDED_DESC[name] === description) return t(`role.${name as 'admin' | 'user'}.desc`)
  return description
}
