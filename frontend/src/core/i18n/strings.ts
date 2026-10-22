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

  // screen lock
  'lock.label': 'Screen locked',
  'lock.locked': '{app} is locked',
  'lock.password': 'Password',
  'lock.unlock': 'Unlock',
  'lock.wrong': 'Wrong password.',
  'lock.notYou': 'Not {user}? Sign out',
  'lock.foot': 'Unsaved work is kept while the screen is locked.',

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

  // pagination (ui/Pager)
  'pager.label': 'Pagination',
  'pager.range': '{from}–{to} of {total}',
  'pager.perPage': 'Rows per page',
  'pager.first': 'First page',
  'pager.prev': 'Previous page',
  'pager.next': 'Next page',
  'pager.last': 'Last page',
  'pager.page': 'Page {n}',
  'pager.goTo': 'Go to',
  'pager.goToAria': 'Go to page (1–{pages})',

  // images (ui/PhotoPicker, ui/ImageViewer)
  'image.upload': 'Upload photo',
  'image.change': 'Change photo',
  'image.remove': 'Remove',
  'image.hint': 'PNG, JPEG, WebP or GIF, up to 1 MB',
  'image.tooBig': 'This image is {size} MB — the limit is 1 MB.',
  'image.badType': 'Use a PNG, JPEG, WebP or GIF image.',
  'image.viewer': 'Image',
  'image.prev': 'Previous image',
  'image.next': 'Next image',

  'live.label': 'Live',
  'live.updated': 'Updated {when}',
  'live.refreshing': 'Updating…',
  'live.aria': 'Live data, refreshed automatically. {status}',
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

  'lock.label': '屏幕已锁定',
  'lock.locked': '{app}已锁定',
  'lock.password': '密码',
  'lock.unlock': '解锁',
  'lock.wrong': '密码错误。',
  'lock.notYou': '不是 {user}？退出登录',
  'lock.foot': '锁屏期间，未保存的工作不会丢失。',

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

  'pager.label': '分页',
  'pager.range': '第 {from}–{to} 条，共 {total} 条',
  'pager.perPage': '每页行数',
  'pager.first': '第一页',
  'pager.prev': '上一页',
  'pager.next': '下一页',
  'pager.last': '最后一页',
  'pager.page': '第 {n} 页',
  'pager.goTo': '跳至',
  'pager.goToAria': '跳到第几页（1–{pages}）',

  'image.upload': '上传照片',
  'image.change': '更换照片',
  'image.remove': '移除',
  'image.hint': 'PNG、JPEG、WebP 或 GIF，最大 1 MB',
  'image.tooBig': '这张图片有 {size} MB——上限为 1 MB。',
  'image.badType': '请使用 PNG、JPEG、WebP 或 GIF 图片。',
  'image.viewer': '图片',
  'image.prev': '上一张',
  'image.next': '下一张',

  'live.label': '实时',
  'live.updated': '{when}更新',
  'live.refreshing': '正在更新…',
  'live.aria': '实时数据，自动刷新。{status}',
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
