// Shared by the setup and offline pages: English or 中文 (from the system language).
const STRINGS = {
  en: {
    title: 'Connect to Business Center',
    sub: 'Enter the address of your Business Center — the same one you open in the browser.',
    label: 'Server address',
    hint: 'You can change it later from File → Change server…',
    connect: 'Connect',
    checking: 'Checking…',
    invalid: 'That doesn’t look like a web address.',
    unreachable: 'Couldn’t reach that server. Check the address and your connection.',
    offTitle: 'Can’t reach Business Center',
    offSub: 'The desktop app couldn’t open',
    retry: 'Retry',
    change: 'Change server',
  },
  zh: {
    title: '连接 Business Center',
    sub: '输入您的 Business Center 地址——与在浏览器中打开的地址相同。',
    label: '服务器地址',
    hint: '之后可以在 文件 → 更改服务器… 中修改。',
    connect: '连接',
    checking: '正在检查…',
    invalid: '这看起来不是有效的网址。',
    unreachable: '无法连接该服务器，请检查地址和网络。',
    offTitle: '无法连接 Business Center',
    offSub: '桌面应用无法打开',
    retry: '重试',
    change: '更改服务器',
  },
}
const LANG = navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
const tr = (k) => STRINGS[LANG][k]
const query = new URLSearchParams(location.search)
document.documentElement.lang = LANG
for (const el of document.querySelectorAll('[data-t]')) el.textContent = tr(el.dataset.t)
