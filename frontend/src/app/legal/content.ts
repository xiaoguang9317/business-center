import type { Locale } from '@/core/i18n/locale'

/**
 * The public privacy policy and terms of service (/privacy, /terms). Google
 * reviews these when verifying the OAuth app, so the Google section must say
 * exactly which data is read and that it follows the Limited Use rules.
 * Keep both languages in step, and bump UPDATED when the text changes.
 */
export const CONTACT_EMAIL = 'fang.lie.2916@gmail.com'
export const UPDATED = '2026-10-29'

export type LegalDoc = {
  title: string
  intro: string
  sections: { h: string; p?: string[]; li?: string[] }[]
}

type Docs = { privacy: LegalDoc; terms: LegalDoc }

const en: Docs = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'Business Center (“the app”, “we”) is a workspace for managing licenses, tickets, job applications and interview schedules. This policy explains what information the app collects, how it is used, and the choices you have.',
    sections: [
      {
        h: 'Information you give us',
        li: [
          'Account details: username, display name and password (stored only as a secure hash), and your two-factor settings if you turn them on.',
          'Content you create in the app: licenses, tickets, job applications, notes, schedule entries and images you upload.',
          'Sign-in sessions: device and browser name, IP address and time, so you can see and sign out your devices.',
        ],
      },
      {
        h: 'Google and Microsoft account data',
        p: ['You can choose to connect a Google or Microsoft account. The app only asks for read-only access, and only for what you tick on the consent screen:'],
        li: [
          'Your basic profile (name and email address), to show which account is connected.',
          'Calendar (read-only: Google calendar.readonly, Microsoft Calendars.Read): to show your events and busy times on the app’s schedule.',
          'Email (read-only: Google gmail.readonly, Microsoft Mail.Read): to show your messages inside the app, and to recognise job-application emails (for example “application received”, interview invitations or rejections) so the Jobs dashboard can count them. From those emails the app saves only the company, job title, the job platform and the date.',
        ],
      },
      {
        h: 'How we use Google user data',
        p: [
          'Business Center’s use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.',
          'Google user data is used only to provide the features described above to you. We do not sell it, use it for advertising, use it to train AI or machine-learning models, or transfer it to anyone else, except where needed to run the app (our hosting provider), to comply with the law, or with your explicit permission. No person reads your email or calendar data unless you ask us to for support, or the law requires it.',
          'The app never sends, deletes or changes your email or calendar events.',
        ],
      },
      {
        h: 'Storage and security',
        li: [
          'Connections are stored as an encrypted refresh token; passwords are stored only as hashes.',
          'Email and calendar contents are read from Google or Microsoft when you open them and are not kept in our database, apart from the job-application details listed above.',
          'All traffic uses HTTPS. Access inside the app is limited by roles and permissions.',
        ],
      },
      {
        h: 'Keeping and deleting your data',
        li: [
          'You can disconnect a Google or Microsoft account at any time in the app (Call Manager → Calendars). The stored token is deleted at once. You can also remove access from your Google Account (myaccount.google.com/permissions) or Microsoft account.',
          'To delete your account and everything linked to it, email us at the address below. We delete it within 30 days.',
        ],
      },
      {
        h: 'Cookies and local storage',
        p: ['The app stores your sign-in session, language and light/dark preference in your browser. It uses no advertising or tracking cookies.'],
      },
      {
        h: 'Children',
        p: ['The app is not meant for children under 16 and we do not knowingly collect their data.'],
      },
      {
        h: 'Changes',
        p: ['If this policy changes, we update the date at the top of this page. Important changes are announced in the app.'],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    intro: 'These terms apply when you use Business Center (“the app”). By creating an account or signing in you agree to them.',
    sections: [
      {
        h: 'Your account',
        li: [
          'Keep your password and two-factor codes private. You are responsible for what happens under your account.',
          'Give accurate details and tell us if you think someone else has accessed your account.',
        ],
      },
      {
        h: 'Acceptable use',
        li: [
          'Use the app only for lawful purposes and only with data you are allowed to use.',
          'Do not try to break, overload or get around the app’s security, or access other people’s data.',
          'Connect only Google or Microsoft accounts that you own or are authorised to connect.',
        ],
      },
      {
        h: 'Your content',
        p: ['You keep ownership of everything you put in the app. You give us permission to store and process it only to run the app for you. How we handle personal data is described in the Privacy Policy.'],
      },
      {
        h: 'Licenses',
        p: ['License keys issued through the app are valid for the period and terms shown when they are issued, and can be revoked by their issuer.'],
      },
      {
        h: 'Availability',
        p: ['We work to keep the app running and your data safe, but it is provided “as is”, without guarantees that it will always be available or error-free. Keep your own copies of anything important.'],
      },
      {
        h: 'Limitation of liability',
        p: ['As far as the law allows, we are not liable for indirect or consequential losses, or for loss of data or profit, arising from use of the app.'],
      },
      {
        h: 'Ending use',
        p: ['You can stop using the app and ask us to delete your account at any time. We may suspend accounts that break these terms.'],
      },
      {
        h: 'Changes',
        p: ['We may update these terms. The date at the top shows the latest version; continuing to use the app means you accept it.'],
      },
    ],
  },
}

const zh: Docs = {
  privacy: {
    title: '隐私政策',
    intro: '天下 Business Center（“本应用”“我们”）是一个用于管理许可证、工单、求职申请和面试日程的工作平台。本政策说明本应用收集哪些信息、如何使用，以及你拥有的选择。',
    sections: [
      {
        h: '你提供的信息',
        li: [
          '账户信息：用户名、显示名称和密码（仅以安全哈希形式保存），以及你开启的两步验证设置。',
          '你在应用中创建的内容：许可证、工单、求职申请、备注、日程和上传的图片。',
          '登录会话：设备与浏览器名称、IP 地址和时间，便于你查看并退出各设备。',
        ],
      },
      {
        h: 'Google 与 Microsoft 账户数据',
        p: ['你可以选择连接 Google 或 Microsoft 账户。本应用只申请只读权限，并且只限于你在授权页面勾选的内容：'],
        li: [
          '基本资料（姓名和邮箱地址）：用于显示已连接的账户。',
          '日历（只读：Google calendar.readonly、Microsoft Calendars.Read）：用于在应用的日程中显示你的事件和忙碌时间。',
          '邮件（只读：Google gmail.readonly、Microsoft Mail.Read）：用于在应用内显示你的邮件，并识别求职相关邮件（如“已收到申请”、面试邀请或拒信），以便求职看板统计。应用仅从这些邮件中保存公司、职位、招聘平台和日期。',
        ],
      },
      {
        h: '我们如何使用 Google 用户数据',
        p: [
          'Business Center 对通过 Google API 获得的信息的使用和传输遵守《Google API 服务用户数据政策》（Google API Services User Data Policy），包括其中的“有限使用”（Limited Use）要求。',
          'Google 用户数据仅用于向你提供上述功能。我们不会出售这些数据，不会将其用于广告或训练人工智能 / 机器学习模型，也不会转交给任何第三方——运行应用所必需的托管服务商、法律要求或获得你明确同意的情况除外。除非你为获得支持而要求，或法律要求，否则不会有任何人阅读你的邮件或日历数据。',
          '本应用从不发送、删除或修改你的邮件和日历事件。',
        ],
      },
      {
        h: '存储与安全',
        li: [
          '账户连接以加密的刷新令牌保存；密码仅保存哈希值。',
          '邮件和日历内容在你打开时从 Google 或 Microsoft 读取，不保存在我们的数据库中（上述求职信息除外）。',
          '所有通信均使用 HTTPS，应用内的访问受角色和权限限制。',
        ],
      },
      {
        h: '数据保留与删除',
        li: [
          '你可以随时在应用中（通话管理 → 日历）断开 Google 或 Microsoft 账户，已保存的令牌会立即删除。你也可以在 Google 账户（myaccount.google.com/permissions）或 Microsoft 账户中撤销访问权限。',
          '如需删除你的账户及所有相关数据，请发邮件至下方地址，我们会在 30 天内删除。',
        ],
      },
      {
        h: 'Cookie 与本地存储',
        p: ['本应用在浏览器中保存你的登录会话、语言和浅色 / 深色偏好，不使用任何广告或跟踪 Cookie。'],
      },
      {
        h: '儿童',
        p: ['本应用不面向 16 岁以下儿童，我们不会有意收集其数据。'],
      },
      {
        h: '变更',
        p: ['本政策如有变更，我们会更新本页顶部的日期；重要变更会在应用内通知。'],
      },
    ],
  },
  terms: {
    title: '服务条款',
    intro: '你使用天下 Business Center（“本应用”）时适用本条款。创建账户或登录即表示你同意本条款。',
    sections: [
      {
        h: '你的账户',
        li: [
          '请妥善保管密码和两步验证码；你需对自己账户下的行为负责。',
          '请提供真实信息；如怀疑他人访问了你的账户，请告知我们。',
        ],
      },
      {
        h: '合理使用',
        li: [
          '仅将本应用用于合法目的，并仅使用你有权使用的数据。',
          '不得试图破坏、过载或绕过本应用的安全措施，或访问他人的数据。',
          '只连接你本人拥有或获授权连接的 Google 或 Microsoft 账户。',
        ],
      },
      {
        h: '你的内容',
        p: ['你放入本应用的所有内容归你所有。你仅授权我们为向你提供服务而存储和处理这些内容。个人数据的处理方式见《隐私政策》。'],
      },
      {
        h: '许可证',
        p: ['通过本应用签发的许可证密钥在签发时显示的期限和条件内有效，签发方可随时撤销。'],
      },
      {
        h: '可用性',
        p: ['我们会尽力保持应用正常运行并保护你的数据，但本应用按“现状”提供，不保证始终可用或没有错误。请自行保留重要内容的副本。'],
      },
      {
        h: '责任限制',
        p: ['在法律允许的范围内，我们不对因使用本应用造成的间接或后果性损失，或数据、利润的损失承担责任。'],
      },
      {
        h: '终止使用',
        p: ['你可以随时停止使用本应用并要求删除账户。对于违反本条款的账户，我们可能暂停其使用。'],
      },
      {
        h: '变更',
        p: ['我们可能更新本条款。页面顶部的日期表示最新版本；继续使用本应用即表示你接受该版本。'],
      },
    ],
  },
}

export const legal = (locale: Locale): Docs => (locale === 'zh' ? zh : en)
