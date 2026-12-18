import { ID, sel } from '@/dom'

// project uses two types of icons: google material symbols as Woff2 and SVG icons found
// from internet. Full google font is 400KB so utils/iconfont.sh gets custom build (10kB) from google
// SVG icons: public/svg/<file>.svg, built into public/icons/sprites.svg (symbol ic-<file>) by `bun run sprites`,
// which also checks that each file named below exists. Icon name -> file:

const svgs = {
  boat: 'diveboat',
  calendar: 'calendar-clock',
  camera: 'camera',
  counter: 'counter',
  registry: 'database',
  dg: 'dg',
  doubles: 'doubles-outline-thick',
  editnotes: 'playlist-edit',
  engine: 'compressor-engine',
  fuel: 'gas-station',
  gasmix: 'atom',
  icc: 'icc26',
  inspect: 'calendar-check',
  kompura: 'kompura',
  kuplero: 'diving-scuba',
  notes: 'text',
  notice: 'alert-octagon-outline',
  off: 'off',
  route: 'math-compass',
  settings: 'cog-outline',
  single: 'single-outline-thick',
  sink: 'sail-boat-sink',
  stats: 'chart-box-multiple-outline',
  tool: 'hammer-screwdriver',
  urmas: 'urmas-filled',
  work: 'hard-hat',
} as const

export type IconName = keyof typeof svgs

type IconProps = {
  icon: IconName
  tip: JSX.Element
  popup?: string
  off?: boolean
} & JSX.IntrinsicElements['i']

export function SvgButton({ icon, tip, popup, off, ...rest }: IconProps) {
  return (
    <button
      class={`chip no-border no-margin no-padding`}
      data-dialog={popup ? sel(ID.popup) : undefined}
      hx-get={popup ? popup : undefined}
      hx-target={popup ? sel(ID.popupForm) : undefined}
      hx-swap={popup ? 'outerHTML' : undefined}
    >
      <i {...rest}>
        <svg class="responsive">
          <use href={`/public/icons/sprites.svg#ic-${svgs[icon]}`}></use>
          {off && <use href={`/public/icons/sprites.svg#ic-off`}></use>}
        </svg>
      </i>
      <span class="tooltip right medium-space">{tip}</span>
    </button>
  )
}

type SvgProps = {
  icon: IconName
  off?: boolean
} & JSX.IntrinsicElements['i']

export function SvgIcon({ icon, off, ...rest }: SvgProps) {
  return (
    <i {...rest}>
      <svg class="responsive">
        <use href={`/public/icons/sprites.svg#ic-${svgs[icon]}`}></use>
        {off && <use href={`/public/icons/sprites.svg#ic-off`}></use>}
      </svg>
    </i>
  )
}
