// Packs ../extension into public/downloads/tianxia-job-tracker.zip so the
// app can offer it for download (Profiles → Browser extension). No deps:
// a minimal ZIP writer (deflate + CRC-32).
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, '..', '..', 'extension')
const out = join(here, '..', 'public', 'downloads', 'tianxia-job-tracker.zip')

if (!existsSync(src)) {
  console.warn('zip-extension: ../extension not found, skipping')
  process.exit(0)
}

const table = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else files.push(p)
  }
}
walk(src)

const local = []
const central = []
let offset = 0
// fixed timestamp keeps the zip identical between builds (2026-01-01)
const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1
for (const file of files) {
  const name = Buffer.from('tianxia-job-tracker/' + relative(src, file).split(sep).join('/'))
  const data = readFileSync(file)
  const deflated = deflateRawSync(data, { level: 9 })
  const crc = crc32(data)
  const head = Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(8, 8)
  head.writeUInt16LE(dosTime, 10); head.writeUInt16LE(dosDate, 12); head.writeUInt32LE(crc, 14)
  head.writeUInt32LE(deflated.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(name.length, 26)
  local.push(head, name, deflated)
  const cen = Buffer.alloc(46)
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10)
  cen.writeUInt16LE(dosTime, 12); cen.writeUInt16LE(dosDate, 14); cen.writeUInt32LE(crc, 16)
  cen.writeUInt32LE(deflated.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(name.length, 28)
  cen.writeUInt32LE(offset, 42)
  central.push(cen, name)
  offset += head.length + name.length + deflated.length
}
const cenSize = central.reduce((n, b) => n + b.length, 0)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16)

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, Buffer.concat([...local, ...central, end]))
console.log(`zip-extension: ${files.length} files → public/downloads/tianxia-job-tracker.zip`)
