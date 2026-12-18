// Checks the DOM id rules of src/dom.ts. Run with `bun run check:dom`. Exit code 1 if something is found.
//
// tsc cannot see ids inside hx-on / hx-live strings, local.js or css, so this reads the files as text:
//
//   1. a `#id` reference must be an id of the registry (src/dom.ts), or an id set in the same file
//   2. an id="..." written as text must be referenced in the same file (no id without a reference),
//      and must not be an id of the registry (use ID.<key> for those)
//   3. an id of the registry must be used at least twice: where it is set, and where it is referenced
//
// Ids with a variable part are compared by their fixed start: `#tab-${page}` matches id={`tab-${page.path}`}.
// Not seen: ids built some other way ('#' + id), and ids given as a prop or variable (id={name}).

import { Glob } from 'bun'
import { ID } from '../src/dom'

const root = new URL('..', import.meta.url).pathname
const registry = new Map<string, string>(Object.entries(ID).map(([key, id]) => [id, key]))

const sources = [...new Glob('src/**/*.{ts,tsx}').scanSync(root)].filter(
  (f) => f !== 'src/dom.ts' && !f.startsWith('src/db/')
)
const assets = [
  'public/js/local.js',
  ...[...new Glob('public/css/*.css').scanSync(root)].filter((f) => !/\/(beer|colors)[^/]*\.css$/.test(f)),
]

// comments are blanked (not removed), so that line numbers stay right
const blank = (s: string) => s.replace(/[^\n]/g, ' ')
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/[^\n]*/g, blank)

interface Hit {
  file: string
  line: number
  id: string // 'main', or 'tab-*' for an id with a variable part
}

const lineOf = (text: string, index: number) => text.slice(0, index).split('\n').length
const isHexColor = (s: string) => /^[0-9a-fA-F]{3,8}$/.test(s)

// 'tab-*' matches 'tab-tanks' and 'tab-*'
const same = (a: string, b: string) => {
  if (a === b) return true
  const [x, y] = [a.replace('*', ''), b.replace('*', '')]
  return (a.endsWith('*') && y.startsWith(x)) || (b.endsWith('*') && x.startsWith(y))
}

// file -> its text without comments
const texts = new Map<string, string>()
for (const f of [...sources, ...assets]) texts.set(f, noComments(await Bun.file(root + f).text()))

function scan(file: string, re: RegExp): Hit[] {
  const text = texts.get(file)!
  return [...text.matchAll(re)].map((m) => ({ file, line: lineOf(text, m.index), id: m[1]! + (m[2] ? '*' : '') }))
}

// #id, not after a word character or a dot (sprites.svg#ic-off, this.#field)
const refRe = /(?<![\w.&])#([A-Za-z][\w-]*)(\$\{)?/g
// id="x"  id='x'  id={`x${...}`}
const defRe = /\bid=(?:"|'|\{`)([A-Za-z][\w-]*)(\$\{)?/g
// attributes that take an id without the #
const bareRe = /\b(?:for|form|popovertarget|list)=(?:"|'|\{`)([A-Za-z][\w-]*)(\$\{)?/g

const errors: string[] = []
const err = (h: { file: string; line: number }, msg: string) => errors.push(`${h.file}:${h.line}  ${msg}`)
const inRegistry = (id: string) => [...registry.keys()].some((r) => same(id, r))

const used = new Map<string, number>() // registry id -> number of uses
const use = (id: string) => {
  for (const r of registry.keys()) if (same(id, r)) used.set(r, (used.get(r) ?? 0) + 1)
}

for (const file of [...sources, ...assets]) {
  const isSource = file.startsWith('src/')
  const refs = scan(file, refRe).filter((h) => inRegistry(h.id) || !isHexColor(h.id))
  const defs = isSource ? scan(file, defRe) : []
  const bare = isSource ? scan(file, bareRe) : []

  for (const r of refs) {
    if (inRegistry(r.id)) use(r.id)
    else if (!defs.some((d) => same(d.id, r.id))) err(r, `#${r.id} is not in src/dom.ts and not set in this file`)
  }
  for (const d of defs) {
    const key = registry.get(d.id)
    if (key) err(d, `id="${d.id}" is in src/dom.ts: write id={ID.${key}}`)
    else if (![...refs, ...bare].some((r) => same(r.id, d.id))) err(d, `id="${d.id}" is not referenced: remove it`)
  }

  // ID.key in the sources
  if (isSource) {
    for (const m of texts.get(file)!.matchAll(/\bID\.(\w+)\b/g)) {
      const id = (ID as Record<string, string>)[m[1]!]
      if (id) used.set(id, (used.get(id) ?? 0) + 1)
    }
  }
}

// ids of local.js given without # (getElementById)
{
  const file = 'public/js/local.js'
  for (const h of scan(file, /getElementById\(\s*['"`]([A-Za-z][\w-]*)(\$\{)?/g)) {
    if (inRegistry(h.id)) use(h.id)
    else err(h, `getElementById('${h.id}'): not in src/dom.ts`)
  }
}

for (const [id, key] of registry) {
  const n = used.get(id) ?? 0
  if (n < 2)
    errors.push(
      `src/dom.ts  ID.${key} ('${id}') is ${n === 0 ? 'not used' : 'used only once: set but not referenced, or the other way round'}`
    )
}

if (errors.length > 0) {
  console.log(errors.sort().join('\n'))
  console.log(`\ncheck:dom: ${errors.length} problem${errors.length > 1 ? 's' : ''}`)
  process.exit(1)
}
console.log(`check:dom: ok (${registry.size} ids in src/dom.ts, ${sources.length + assets.length} files)`)
