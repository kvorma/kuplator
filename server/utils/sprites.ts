// Builds public/icons/sprites.svg from the icons in public/svg. Run with `bun run sprites` after adding or
// changing an icon. Exit code 1 if something is wrong (nothing is written then).
//
// Each public/svg/<name>.svg becomes <symbol id="ic-<name>">, used as /public/icons/sprites.svg#ic-<name>
// (SvgIcon / SvgButton in src/htmx/lib/svgicons.tsx, whose `svgs` map gives the names). The symbol gets the
// root's viewBox and its presentation attributes (fill, stroke, ...); the content is copied as it is, without
// comments. The rest of the root (xmlns, version, x/y, style, xml:space) is dropped.
//
// Checks: every icon has a viewBox, and every name of the `svgs` map has its file. An id inside an icon is
// reported: all symbols share one document, so ids (gradients, clip paths) must be unique across the files.
//
// No imports from src/ and no node_modules, so it runs with any bun (or the oven/bun image). The `svgs` map
// is therefore read from svgicons.tsx as text.

import { Glob } from 'bun'

const root = new URL('..', import.meta.url).pathname
const srcDir = 'public/svg'
const target = 'public/icons/sprites.svg'

// attributes of the root <svg> that the icon's content inherits: copied to the <symbol>
const inherited = /^(fill|fill-rule|fill-opacity|clip-rule|stroke|stroke-[a-z]+|color|opacity|transform)$/

const errors: string[] = []
const symbols: string[] = []
const names = [...new Glob('*.svg').scanSync(`${root}${srcDir}`)].map((f) => f.slice(0, -4)).sort()

// the `svgs` map of svgicons.tsx: icon name -> file name, as `name: 'file',`
const iconsFile = 'src/htmx/lib/svgicons.tsx'
const map = /const svgs = \{([^}]*)\}/.exec(await Bun.file(`${root}${iconsFile}`).text())?.[1]
if (!map) errors.push(`${iconsFile}: the svgs map was not found`)
const svgs = Object.fromEntries([...(map ?? '').matchAll(/(\w+):\s*'([^']+)'/g)].map(([, icon, file]) => [icon, file]))

for (const name of names) {
  const text = await Bun.file(`${root}${srcDir}/${name}.svg`).text()
  const svg = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(text)
  if (!svg) {
    errors.push(`${name}.svg: no <svg> element`)
    continue
  }
  const attrs = [...svg[1].matchAll(/([\w:-]+)="([^"]*)"/g)]
  const viewBox = attrs.find(([, a]) => a === 'viewBox')?.[2]
  if (!viewBox) errors.push(`${name}.svg: the <svg> has no viewBox`)
  const copied = attrs.filter(([, a]) => inherited.test(a)).map(([all]) => ` ${all}`)

  const content = svg[2].replace(/<!--[\s\S]*?-->/g, '')
  for (const [, id] of content.matchAll(/\sid="([^"]*)"/g)) {
    console.warn(`${name}.svg: has id="${id}": it must be unique across all icons`)
  }
  // the content one level deeper than the <symbol>: its own indentation removed, blank lines dropped
  const kept = content.split('\n').filter((l) => l.trim())
  const indent = Math.min(...kept.map((l) => /^\s*/.exec(l)![0].length))
  const lines = kept.map((l) => `    ${l.slice(indent).trimEnd()}`)
  symbols.push(`  <symbol id="ic-${name}" viewBox="${viewBox}"${copied.join('')}>\n${lines.join('\n')}\n  </symbol>`)
}

for (const [icon, file] of Object.entries(svgs)) {
  if (!names.includes(file)) errors.push(`svgs.${icon} in ${iconsFile}: no ${srcDir}/${file}.svg`)
}

if (errors.length) {
  for (const e of errors) console.error(e)
  console.error(`sprites: ${errors.length} error(s), ${target} not written`)
  process.exit(1)
}

const sprite = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">',
  ...symbols,
  '</svg>',
  '',
].join('\n')
await Bun.write(`${root}${target}`, sprite)
console.log(`sprites: ${symbols.length} icons from ${srcDir} -> ${target} (${sprite.length} bytes)`)
