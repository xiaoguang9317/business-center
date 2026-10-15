import { t } from '@/modules/identity/i18n'

export type ParsedUserAgent = {
  /** browser or app name, null if unknown */
  browser: string | null
  /** operating system, null if unknown */
  os: string | null
  /** phone or tablet */
  mobile: boolean
}

// Order matters: many browsers also claim to be Chrome and Safari.
const BROWSERS: [RegExp, () => string][] = [
  [/MicroMessenger/i, () => t('device.wechat')],
  [/M?QQBrowser/i, () => t('device.qqBrowser')],
  [/\bQQ\//, () => 'QQ'],
  [/UCBrowser|UCWEB/i, () => t('device.uc')],
  [/DingTalk/i, () => t('device.dingtalk')],
  [/SamsungBrowser/i, () => 'Samsung Internet'],
  [/Edg(e|A|iOS)?\//, () => 'Edge'],
  [/OPR\/|Opera|OPT\//, () => 'Opera'],
  [/YaBrowser/, () => 'Yandex'],
  [/Firefox\/|FxiOS/, () => 'Firefox'],
  [/Chrome\/|CriOS|Chromium/, () => 'Chrome'],
  [/Version\/[\d.]+.*Safari|Mobile\/\w+ Safari|^Mozilla.*AppleWebKit.*Safari/, () => 'Safari'],
  [/MSIE|Trident\//, () => 'Internet Explorer'],
  [/^curl\//i, () => 'curl'],
  [/PostmanRuntime/i, () => 'Postman'],
  [/^Go-http-client/i, () => 'Go'],
  [/python-requests|^Python/i, () => 'Python'],
]

const SYSTEMS: [RegExp, string][] = [
  [/HarmonyOS|OpenHarmony/i, 'HarmonyOS'],
  [/Windows Phone/i, 'Windows Phone'],
  [/Windows/i, 'Windows'],
  [/iPhone|iPad|iPod/i, 'iOS'],
  [/Android/i, 'Android'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/i, 'macOS'],
  [/Linux|X11/i, 'Linux'],
]

/** Best-effort browser / OS / mobile detection from a User-Agent header. */
export function parseUserAgent(ua: string): ParsedUserAgent {
  const s = ua ?? ''
  const browser = BROWSERS.find(([re]) => re.test(s))?.[1]() ?? null
  const os = SYSTEMS.find(([re]) => re.test(s))?.[1] ?? null
  const mobile = /Mobi|iPhone|iPad|iPod|Android|HarmonyOS|Windows Phone/i.test(s)
  return { browser, os, mobile }
}

/** "Chrome on Windows" (Windows 上的 Chrome), or "Unknown device". */
export function deviceLabel({ browser, os }: ParsedUserAgent): string {
  if (browser && os) return t('device.on', { browser, os })
  return browser ?? os ?? t('device.unknown')
}
