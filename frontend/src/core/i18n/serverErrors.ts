import { getLocale } from './locale'

/**
 * Chinese for the English error messages the Go API returns as {"error": "…"}.
 * Exact messages are looked up first, then the patterns (messages built with a
 * prefix, e.g. httpx.StoreError's "<what> not found / already exists / is
 * still in use"). Anything unknown is shown as the server sent it.
 *
 * Keep in sync with backend/internal (grep for httpx.Error / httpx.StoreError).
 */
const EXACT: Record<string, string> = {
  // platform
  'internal error': '服务器内部错误',
  'no such endpoint': '接口不存在',
  'authentication required': '需要登录',
  'session expired': '会话已过期',
  "you don't have permission to do this": '您没有执行此操作的权限',
  'too many requests': '请求过于频繁，请稍后再试',

  // identity / auth
  'invalid username or password': '用户名或密码错误',
  'too many login attempts, try again in a minute': '登录尝试次数过多，请一分钟后再试',
  'too many attempts, try again in a minute': '尝试次数过多，请一分钟后再试',
  'the image must be at most 1 MB': '图片不能超过 1 MB',
  'the image must be a PNG, JPEG, WebP or GIF': '图片必须是 PNG、JPEG、WebP 或 GIF',
  'no image was sent': '没有收到图片',
  "couldn't read the image": '无法读取图片',
  'too many uploads, try again in a minute': '上传次数过多，请一分钟后再试',
  'a ticket can have at most 8 images': '每个任务最多 8 张图片',
  'this account has been disabled — contact an administrator': '此账户已被停用，请联系管理员',
  'registration is disabled — ask an administrator for an account': '注册已关闭，请联系管理员为您创建账户',
  'that username is taken': '该用户名已被占用',
  "username must be 3-32 characters: lowercase letters, digits, '.', '_' or '-'": '用户名须为 3–32 个字符：小写字母、数字、“.”、“_”或“-”',
  'password must be at least 8 characters': '密码至少需要 8 个字符',
  'password must be at most 72 bytes': '密码最多 72 字节',
  'could not hash password': '无法处理密码',
  'could not issue token': '无法签发登录令牌',
  'name must be at most 120 characters': '名称最多 120 个字符',
  'current password is incorrect': '当前密码不正确',
  'wrong password': '密码错误',
  'new password must be different from the current one': '新密码不能与当前密码相同',
  'use Account → Change password for your own password': '请在“账户 → 修改密码”中修改您自己的密码',
  "you can't disable your own account": '您不能停用自己的账户',
  "you can't delete your own account": '您不能删除自己的账户',
  'a user needs at least one role': '用户至少需要一个角色',
  'unknown role': '未知角色',
  'at least one active admin must remain': '必须至少保留一个已启用的管理员',
  'role name must be 2-40 characters': '角色名称须为 2–40 个字符',
  'description must be at most 300 characters': '描述最多 300 个字符',
  "the admin role always has every permission and can't be edited": '管理员角色始终拥有全部权限，无法编辑',
  "built-in roles can't be renamed": '内置角色不能重命名',
  "built-in roles can't be deleted": '内置角色不能删除',

  // identity / two-factor authentication
  'sign-in expired — enter your password again': '登录已过期，请重新输入密码',
  "that code isn't right — check the time on your phone or use a recovery code": '验证码不正确，请检查手机时间或使用恢复码',
  "that code isn't right — check the time on your phone and try the newest code": '验证码不正确，请检查手机时间并输入最新的验证码',
  'two-factor authentication is already on': '两步验证已开启',
  'two-factor authentication is off': '两步验证未开启',
  'start the setup first': '请先开始设置',
  'start the setup again': '请重新开始设置',
  'could not start setup': '无法开始设置',
  'use Account settings to turn off your own two-factor authentication': '请在“账户设置”中关闭您自己的两步验证',

  // licensing
  "code must be 2-32 characters: A-Z, 0-9, '-' or '_'": '代码须为 2–32 个字符：A-Z、0-9、“-”或“_”',
  'name is required (max 120 characters)': '名称为必填项（最多 120 个字符）',
  'this product has licenses; revoke them instead of deleting the product': '该产品已有许可证，请吊销许可证而不是删除产品',
  'choose a product': '请选择产品',
  'product must be a UUID': '产品必须是有效的 UUID',
  'email looks invalid': '邮箱地址格式不正确',
  'at most 32 features': '最多 32 个功能项',
  'expires_at must be a date (YYYY-MM-DD) or RFC 3339 timestamp': '到期时间必须是日期（YYYY-MM-DD）或 RFC 3339 时间戳',
  'expiry must be in the future': '到期时间必须晚于当前时间',
  'could not generate payload': '无法生成载荷',
  'could not generate id': '无法生成 ID',
  'signing failed': '签名失败',
  'state must be active, revoked or expired': '状态必须为有效、已吊销或已过期',
  'search is too long': '搜索内容过长',
  'too many verification requests': '验证请求过于频繁，请稍后再试',
  'code must be 16 characters: letters and digits, e.g. ABCD-1234-EFGH-5678': '代码须为 16 个字符（字母和数字），例如 ABCD-1234-EFGH-5678',
  "token must have two parts separated by '.'": '令牌必须由“.”分隔的两部分组成',
  'token claims are not valid base64url': '令牌声明不是有效的 base64url',
  'token signature is not valid base64url': '令牌签名不是有效的 base64url',
  'token claims are not valid JSON': '令牌声明不是有效的 JSON',

  // calls
  'calendar not found': '日历不存在',
  'interview not found': '面试不存在',
  'invite not found': '邀请不存在',
  'mailbox not found': '邮箱不存在',
  'message not found': '邮件不存在',
  'connection must be a UUID': '连接必须是有效的 UUID',
  'unknown color': '未知颜色',
  'unknown status': '未知状态',
  "couldn't reach the mail server, try again": '无法连接邮件服务器，请重试',
  'invalid page': '无效的页码',
  'choose calendar, mail or both': '请选择日历、邮件或两者',
  'calendar access was revoked or expired — ask the person to reconnect': '日历访问权限已被撤销或已过期，请让对方重新连接',
  'connected through a previous Google or Microsoft app (the client ID was changed or deleted) — reconnect': '该连接使用的是之前的 Google 或 Microsoft 应用（客户端 ID 已更改或删除），请重新连接',
  "stored credentials can't be decrypted (was the secret key changed?) — reconnect this calendar": '无法解密已保存的凭据（密钥是否已更改？），请重新连接此日历',
  'start and end must be RFC 3339 timestamps less than a day apart': '开始和结束时间必须是相差不超过一天的 RFC 3339 时间戳',
  'unknown interviewer calendar': '未知的面试官日历',
  'candidate name is required (max 120 characters)': '候选人姓名为必填项（最多 120 个字符）',
  'candidate email looks invalid': '候选人邮箱格式不正确',
  'a field is too long': '某个字段过长',
  'start and end time are required': '开始和结束时间为必填项',
  'the interview must end after it starts': '面试结束时间必须晚于开始时间',
  'an interview can be at most 12 hours long': '面试时长最多 12 小时',
  'from and to must be RFC 3339 timestamps': '起止时间必须是 RFC 3339 时间戳',
  'to must be after from': '结束时间必须晚于开始时间',
  'range is limited to about a year': '时间范围最多约一年',
  'google did not return an account id': 'Google 未返回账户 ID',
  'microsoft did not return an account id': 'Microsoft 未返回账户 ID',

  // calls: integrations (OAuth app settings)
  'client ID is required': '客户端 ID 为必填项',
  'client secret is required': '客户端密钥为必填项',
  'client secret is too long': '客户端密钥过长',
  'tenant must be common, organizations, consumers, a domain or a tenant ID': '租户必须为 common、organizations、consumers、域名或租户 ID',
  'unknown provider': '未知的服务提供方',
  "settings were saved but couldn't be applied": '设置已保存，但未能生效',
  "settings were removed but couldn't be applied": '设置已移除，但未能生效',
  "stored settings can't be decrypted (was the secret key changed?)": '无法解密已保存的设置（密钥是否已更改？）',

  // calls: IMAP mailboxes
  'enter the IMAP server, e.g. imap.qq.com': '请输入 IMAP 服务器，例如 imap.qq.com',
  'security must be SSL/TLS or STARTTLS': '加密方式必须为 SSL/TLS 或 STARTTLS',
  'port must be between 1 and 65535': '端口必须在 1 到 65535 之间',
  'enter the username (usually the email address)': '请输入用户名（通常为邮箱地址）',
  'enter the password or authorization code': '请输入密码或授权码',
  'this link is no longer valid — ask for a new one': '此链接已失效，请索取新链接',
  'this link is for sharing a calendar, not a mailbox': '此链接用于共享日历，而不是邮箱',
  "stored credentials can't be decrypted (was the secret key changed?) — add this mailbox again": '无法解密已保存的凭据（密钥是否已更改？），请重新添加此邮箱',

  // jobs (job applications)
  'full name is required (max 120 characters)': '姓名为必填项（最多 120 个字符）',
  'choose the location: US, EU, Asia or LATAM': '请选择所在地区：美国、欧洲、亚洲或拉美',
  'role is limited to 120 characters': '目标职位最多 120 个字符',
  'notes are limited to 2000 characters': '备注最多 2000 个字符',
  'unknown mailbox': '未知邮箱',
  'that mailbox already belongs to another profile': '该邮箱已关联到其他档案',
  'profile not found': '档案不存在',
  'unknown profile': '未知档案',
  'unknown region': '未知地区',
  'from must be a date (YYYY-MM-DD)': '开始日期必须是日期（YYYY-MM-DD）',
  'to must be a date (YYYY-MM-DD)': '结束日期必须是日期（YYYY-MM-DD）',
  'the end date is before the start date': '结束日期早于开始日期',
  'the date range is limited to a year': '日期范围最长为一年',
  'unknown time zone': '未知时区',
  'unknown stage': '未知的投递阶段',
  'choose a profile': '请选择档案',
  'enter the company or the job title': '请输入公司或职位名称',
  'company, title or source is too long': '公司、职位或来源过长',
  'application not found': '投递记录不存在',
  'invalid extension key — create one on the profile in Business Center': '扩展密钥无效，请在 Business Center 的档案中创建密钥',
  "url must be the job page's http(s) address": 'url 必须是职位页面的 http(s) 地址',
  'invalid generation id': '无效的 generation id',
}

/** The `what` of httpx.StoreError, in Chinese. */
const NOUNS: Record<string, string> = {
  user: '用户',
  users: '用户',
  role: '角色',
  roles: '角色',
  'default role': '默认角色',
  'recovery codes': '恢复码',
  product: '产品',
  products: '产品',
  license: '许可证',
  licenses: '许可证',
  stats: '统计数据',
  calendar: '日历',
  connections: '连接',
  interview: '面试',
  interviews: '面试',
  invite: '邀请',
  invites: '邀请',
  mailbox: '邮箱',
  settings: '设置',
  session: '会话',
  sessions: '会话',
  profile: '档案',
  profiles: '档案',
  application: '投递记录',
  applications: '投递记录',
  mailboxes: '邮箱',
}

/** Names a thing: a known noun, "a role named X", "a product with code X". */
function noun(what: string): string {
  let m: RegExpMatchArray | null
  if ((m = what.match(/^a role named (.+)$/))) return `名为“${m[1]}”的角色`
  if ((m = what.match(/^a product with code (.+)$/))) return `代码为“${m[1]}”的产品`
  return NOUNS[what] ?? what
}

const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^(.+) not found$/, (w) => `${noun(w)}不存在`],
  [/^(.+) already exists$/, (w) => `${noun(w)}已存在`],
  [/^(.+) is still in use$/, (w) => `${noun(w)}仍在使用中，无法删除`],
  [/^invalid JSON body: (.*)$/s, () => '请求内容不是有效的 JSON'],
  [/^payload: (.+)$/s, (rest) => `载荷：${translate(rest)}`],
  [/^(.+) must be an RFC 3339 timestamp$/, (key) => `${key} 必须是 RFC 3339 时间戳`],
  [/^(Google|Microsoft|IMAP) sign-in is not configured on the server(?: yet)?$/, (p) => `服务器尚未配置 ${p} 登录`],
  [/^(Google|Microsoft|IMAP) refused mail access for (.+) — ask them to reconnect with mail access$/s, (p, name) => `${p} 拒绝了对 ${name} 邮箱的访问，请让对方重新连接并授予邮件访问权限`],
  [/^(.+) hasn't shared their mailbox — send them a new link with mail access$/s, (name) => `${name} 尚未共享其邮箱，请向其发送包含邮件访问权限的新链接`],
  [/^the mail server rejected the login for (.+) — update the password or authorization code$/s, (name) => `邮件服务器拒绝了 ${name} 的登录，请更新密码或授权码`],
  [
    /^the mail server rejected the login: (.*) — for QQ, 163, 126 and Yahoo mail use the authorization code \(app password\), not your normal password, and make sure IMAP is turned on in the mailbox settings$/s,
    (why) => `邮件服务器拒绝了登录：${why}。QQ、163、126 和 Yahoo 邮箱请使用授权码（应用专用密码）而非常规密码，并确认已在邮箱设置中开启 IMAP 服务`,
  ],
  [/^can't find the server (.+) — check the address$/s, (host) => `找不到服务器 ${host}，请检查地址`],
  [/^(.+) points to an address that isn't allowed$/s, (host) => `${host} 指向的地址不被允许`],
  [/^can't connect to (\S+): (.*)$/s, (server, why) => `无法连接到 ${server}：${why}`],
  [/^can't open the inbox: (.*)$/s, (why) => `无法打开收件箱：${why}`],
]

function translate(msg: string): string {
  const exact = EXACT[msg]
  if (exact) return exact
  for (const [re, fn] of PATTERNS) {
    const m = msg.match(re)
    if (m) return fn(...m.slice(1))
  }
  return msg
}

/** Server error text in the current language (unknown messages pass through unchanged). */
export function localizeServerError(msg: string): string {
  return getLocale() === 'zh' ? translate(msg) : msg
}
