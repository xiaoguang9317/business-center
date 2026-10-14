import { createElement, Fragment, useMemo, type ReactNode } from 'react'
import { getLocale, useLocale, type Locale } from './locale'

/**
 * Per-module message catalogs.
 *
 *   // modules/foo/i18n.ts
 *   export const { t, useT } = defineMessages({
 *     'title': 'Licenses',
 *     'count': '{count} license|{count} licenses',
 *     'help': 'Open <b>Settings</b> to change it.',
 *   }, {
 *     'title': '许可证',
 *     'count': '{count} 个许可证',
 *     'help': '打开<b>设置</b>进行修改。',
 *   })
 *
 * English is the source: the Chinese catalog must have exactly the same keys
 * (a missing key is a type error). In text:
 *   {name}         is replaced by vars.name
 *   one|other      picks the first form when vars.count === 1 (English plurals)
 *   <b>…</b>       tags are rendered by t.rich(key, { b: (s) => <b>{s}</b> })
 */
export type Vars = Record<string, string | number>
export type RichTags = Record<string, (chunk: ReactNode) => ReactNode>

export type Translate<K extends string> = {
  (key: K, vars?: Vars): string
  /** Like t(), but renders <tag>…</tag> markup with the given components. */
  rich: (key: K, tags: RichTags, vars?: Vars) => ReactNode
  locale: Locale
}

function format(text: string, vars?: Vars) {
  let s = text
  if (s.includes('|') && vars && 'count' in vars) {
    const [one, other] = s.split('|')
    s = Number(vars.count) === 1 ? one : (other ?? one)
  }
  if (!vars) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

const TAG = /<(\w+)>(.*?)<\/\1>/gs

function richFormat(text: string, tags: RichTags): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(TAG)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const render = tags[m[1]]
    out.push(createElement(Fragment, { key: out.length }, render ? render(m[2]) : m[2]))
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out.length === 1 ? out[0] : out
}

export function defineMessages<const E extends Record<string, string>>(en: E, zh: { [K in keyof E]: string }) {
  type K = Extract<keyof E, string>
  const dicts: Record<Locale, Record<string, string>> = { en, zh }

  const make = (locale: Locale): Translate<K> => {
    const raw = (key: K) => dicts[locale][key] ?? en[key] ?? key
    const t = ((key: K, vars?: Vars) => format(raw(key), vars)) as Translate<K>
    t.rich = (key, tags, vars) => richFormat(format(raw(key), vars), tags)
    t.locale = locale
    return t
  }
  const cache: Partial<Record<Locale, Translate<K>>> = {}
  const forLocale = (l: Locale) => (cache[l] ??= make(l))

  return {
    /** Translate in the current language. Call it at render/run time, never at module top level. */
    t: ((key: K, vars?: Vars) => forLocale(getLocale())(key, vars)) as (key: K, vars?: Vars) => string,
    /** Hook form: re-renders when the language changes. */
    useT: (): Translate<K> => {
      const locale = useLocale()
      return useMemo(() => forLocale(locale), [locale])
    },
  }
}

/** Text for module metadata (names, nav labels, crumbs): a string or a lazy translation. */
export type Text = string | (() => string)

export const text = (x: Text) => (typeof x === 'function' ? x() : x)
