import type { Plugin } from 'vite'
import { APP_TITLE, CONTACT_EMAIL, LANGS, UPDATED, type PageId } from './src/app/legal/content.ts'

/**
 * Renders the public pages (/about, /privacy, /terms) to plain HTML files at
 * build time, and serves the same HTML in dev. They have to work without
 * JavaScript: Google's OAuth verification reads them as static pages, and the
 * React app is an empty <div id="root"> until its script runs. Both languages
 * are in the page; /static-pages.js shows the chosen one (bc.lang, like the app).
 */
const PAGES: PageId[] = ['about', 'privacy', 'terms']

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function body(page: PageId, code: keyof typeof LANGS) {
  const { docs, ui } = LANGS[code]
  const doc = docs[page]
  const lang = code === 'zh' ? 'zh-CN' : 'en'
  const sections = doc.sections
    .map((s) => `<section><h2>${esc(s.h)}</h2>${(s.p ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}${s.li ? `<ul>${s.li.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>` : ''}</section>`)
    .join('\n')
  const head = page === 'about'
    ? `<p class="sp-kicker">天下</p><h1>${esc(doc.title)}</h1><p class="sp-tagline">${esc(ui.tagline)}</p>
<p class="sp-cta"><a class="sp-btn" href="/login">${esc(ui.signIn)}</a><a class="sp-btn sp-ghost" href="/register">${esc(ui.register)}</a></p>
<p class="sp-intro">${esc(doc.intro)}</p>`
    : `<h1>${esc(doc.title)}</h1><p class="sp-date">${esc(ui.updated)}: ${UPDATED}</p><p class="sp-intro">${esc(doc.intro)}</p>`
  const contact = `<section><h2>${esc(ui.contact)}</h2><p>${esc(ui.contactText)} <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p></section>`
  const nav = PAGES.map((p) => `<a href="/${p}"${p === page ? ' aria-current="page"' : ''}>${esc(ui.nav[p])}</a>`).join('<span aria-hidden="true">·</span>')
  return `<div class="sp-lang l-${code}" lang="${lang}">
<article>${head}
${sections}
${contact}</article>
<footer class="sp-foot"><nav>${nav}</nav><p>© ${UPDATED.slice(0, 4)} ${APP_TITLE} · 天下</p></footer>
</div>`
}

function render(page: PageId) {
  const title = page === 'about' ? `${APP_TITLE} · 天下` : `${LANGS.en.docs[page].title} · ${APP_TITLE}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light dark" />
<meta name="google-site-verification" content="laba0Ec-EpM6N806gNPgytnsLVJQGz18vMMtR9d9Kdc" />
<meta name="description" content="${esc(LANGS.en.ui.tagline)}" />
<link rel="icon" type="image/png" href="/favicon.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<title>${esc(title)}</title>
<script src="/theme-init.js"></script>
<script src="/static-pages.js" defer></script>
<style>${CSS}</style>
</head>
<body>
<header class="sp-top">
<a class="sp-brand" href="/about"><img src="/favicon.png" alt="" width="30" height="30" /><b>${APP_TITLE}</b><span>天下</span></a>
<div class="sp-switch" role="group" aria-label="Language"><button type="button" data-lang="en">EN</button><button type="button" data-lang="zh">中文</button></div>
</header>
<main>
${body(page, 'en')}
${body(page, 'zh')}
</main>
</body>
</html>
`
}

const CSS = `
:root{--bg:#F6F8FC;--surface:#fff;--text:#0F172A;--text-2:#334155;--muted:#64748B;--border:#E2E8F0;--accent:#2563EB}
:root[data-theme="dark"]{--bg:#0B0D12;--surface:#12151C;--text:#E9EEF6;--text-2:#B6C0CF;--muted:#7D8796;--border:#232833;--accent:#60A5FA}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text-2);font:15px/1.7 Inter,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
a{color:var(--accent)}
.sp-top{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;background:color-mix(in srgb,var(--bg) 85%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.sp-brand{display:flex;align-items:center;gap:10px;color:var(--text);text-decoration:none}
.sp-brand img{border-radius:8px}
.sp-brand span{color:var(--muted);font-size:13px;padding-left:10px;border-left:1px solid var(--border)}
.sp-switch{display:flex;gap:2px;padding:3px;border:1px solid var(--border);border-radius:999px;background:var(--surface)}
.sp-switch button{border:0;background:none;color:var(--muted);font:inherit;font-size:12.5px;padding:2px 12px;border-radius:999px;cursor:pointer}
html[data-lang="en"] .sp-switch [data-lang="en"],html[data-lang="zh"] .sp-switch [data-lang="zh"]{background:var(--accent);color:#fff}
html[data-lang="en"] .l-zh,html[data-lang="zh"] .l-en{display:none}
article{max-width:760px;margin:0 auto;padding:44px 20px 8px}
h1{color:var(--text);font-size:36px;line-height:1.2;letter-spacing:-.02em;margin:0 0 6px}
h2{color:var(--text);font-size:18px;margin:34px 0 8px}
p{margin:0 0 10px}
ul{margin:8px 0 0;padding-left:20px;display:grid;gap:6px}
.sp-kicker{color:var(--muted);letter-spacing:.3em;font-size:12px;margin:0 0 6px}
.sp-tagline{font-size:18px;color:var(--text-2)}
.sp-date{color:var(--muted);font-size:13px;margin-bottom:20px}
.sp-intro{margin-top:16px}
.sp-cta{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0 8px}
.sp-btn{display:inline-block;padding:9px 18px;border-radius:10px;background:linear-gradient(90deg,#2563EB,#0891B2);color:#fff;text-decoration:none;font-weight:600}
.sp-ghost{background:var(--surface);color:var(--text);border:1px solid var(--border)}
.sp-foot{max-width:760px;margin:40px auto 0;padding:20px 20px 40px;border-top:1px solid var(--border);color:var(--muted);font-size:13px;text-align:center}
.sp-foot nav{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.sp-foot a{color:var(--muted)}
.sp-foot a[aria-current]{color:var(--text)}
`

/*
 * The app's own page (/) is an empty <div id="root"> until React starts, and
 * reviewers often open the bare domain. So the root also carries the about
 * text, for anyone reading it without JavaScript; theme-init.js marks the page
 * as scripted before first paint, which hides it, and React replaces it.
 */
const ROOT_FALLBACK = `<style>.js .seo-about{display:none}.seo-about{max-width:760px;margin:0 auto;padding:40px 20px;font:15px/1.7 system-ui,sans-serif}.seo-about .l-en{display:block}</style>
<div class="seo-about">${body('about', 'en')}</div>`

export function staticPages(): Plugin {
  return {
    name: 'static-pages',
    transformIndexHtml(html) {
      return html.replace('<div id="root"></div>', `<div id="root">${ROOT_FALLBACK}</div>`)
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const page = PAGES.find((p) => req.url?.split('?')[0] === `/${p}`)
        if (!page) return next()
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(render(page))
      })
    },
    generateBundle() {
      for (const page of PAGES) this.emitFile({ type: 'asset', fileName: `${page}.html`, source: render(page) })
    },
  }
}
