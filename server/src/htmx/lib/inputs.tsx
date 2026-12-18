import { ID, sel } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'
import { NewItem, PasswordPattern, PasswordRuleText } from '../config'
import { apiPost } from '@/htmx/ctrl/urls'
import type { BeerSizes, PasswordMode, SelectItem } from '@/htmx/types'
import { e, fmtDate } from '@/lib/utils'

// Various input components for forms. Keeps UI more consistent.

// Ids of form fields are local: made from the field name, only used for <label for>.
// A form field never gets a registry id (src/dom.ts), so it cannot collide with the page behind the dialog.

export const fieldId = (name: string) => `f-${name}`

export function DateTime({ value, name, label }: { value: Date; name?: string; label?: string }) {
  const named = name ? `${name}Date` : 'date'
  const namet = name ? `${name}Time` : 'time'
  const id1 = fieldId(named)
  const id2 = fieldId(namet)
  const labeld = label ? `${label} date` : 'Date'
  const labelt = label ? `${label} time` : 'Time'
  return (
    <>
      <div class="field max label border small-round small">
        <input
          id={id1}
          required
          class="small-padding"
          type="date"
          name={named}
          min="2000-01-01"
          max="2099-12-31"
          value={fmtDate(value, 'YYYY-MM-DD')}
        />
        <label for={id1}>{labeld}</label>
      </div>
      <div class="field max label border small-round small">
        <input required id={id2} class="small-padding" type="time" name={namet} value={fmtDate(value, 'hh:mm')} />
        <label for={id2}>{labelt}</label>
      </div>
    </>
  )
}

type RadioProps = {
  name: string
  options: readonly string[]
  selected: string
  size?: BeerSizes
} & JSX.IntrinsicElements['input']

export function Radio({ name, options, selected, size = 'large', ...rest }: RadioProps) {
  return (
    <nav class={`${size}-space`}>
      {options.map((item) => (
        <label class={`max vertical primary-text center-align ${size}`}>
          <input type="radio" required name={name} value={item} checked={selected === item} {...rest} />
          <span>{e`${item}`}</span>
        </label>
      ))}
    </nav>
  )
}

interface RadioIdProps {
  name: string
  options: SelectItem[]
  selected: number
  size?: BeerSizes
  data?: (item: SelectItem) => string | number // optional data-value on each option
  onchange?: string // optional hx-on handler for the change event of the options
}

export function RadioId({ name, options, selected, size, data, onchange }: RadioIdProps) {
  return (
    <nav class={`${size}-space`} hx-on={onchange && `change -> ${onchange}`}>
      {options.map((item) => (
        <label class={`max vertical center-align ${size}`}>
          <input
            type="radio"
            required
            name={name}
            value={String(item.id)}
            checked={selected === item.id}
            data-value={data && String(data(item))}
          />
          <span>{e`${item.name}`}</span>
        </label>
      ))}
    </nav>
  )
}

type InputProps = {
  label: JSX.Element
  name: string
  id?: string
  width?: string
  submit?: boolean
} & JSX.IntrinsicElements['input']

export function Input({ label, name, id = fieldId(name), width = 'max', submit, ...rest }: InputProps) {
  return (
    <div class={`field ${width} border small small-round label`}>
      <input id={id} name={name} hx-on={submit ? undefined : "keydown[key === 'Enter'] prevent -> {}"} {...rest} />
      <label for={id}>{label}</label>
    </div>
  )
}

// differentiates user from admin (setting password when adding/editing user)
// so that browser would not offer autocompletion for admin forms

type PasswordProps =
  | {
      role: 'user'
      mode: PasswordMode
      username?: string
    }
  | {
      role: 'admin'
      mode: 'new'
      username?: string
    }

export function Password({ mode, role, username, ...rest }: PasswordProps & JSX.IntrinsicElements['input']) {
  const name = mode + '-password'
  const id = fieldId(name)
  const isOld = mode === 'current'
  const isAdmin = role === 'admin'
  return (
    <>
      {username && <input class="noshow" hidden autocomplete="username" type="email" name="hidden" />}
      <div class={`field border small small-round label suffix`}>
        <input
          id={id}
          type="password"
          pattern={isOld ? undefined : PasswordPattern}
          title={isOld ? '' : PasswordRuleText}
          name={name}
          autocomplete={isAdmin ? undefined : name}
          {...rest}
        />
        <label for={id}>
          {isAdmin ? 'user ' : isOld ? '' : 'new '}
          password
        </label>
        <i class="front">visibility</i>
      </div>
    </>
  )
}

type NumberProps = {
  label: JSX.Element
  name: string
  val?: number
  width?: string
  min?: number
  max?: number
  submit?: boolean
} & JSX.IntrinsicElements['input']

export function Num({ label, name, val, width = 'max', min = 1, max = 99999, submit, ...rest }: NumberProps) {
  const id = fieldId(name)
  const value = val ? val.toString() : undefined // 0 -> undefined
  return (
    <div class={`field ${width} border small small-round label`}>
      <input
        id={id}
        class={rest.placeholder ? 'active' : undefined}
        name={name}
        type="number"
        min={min}
        max={max}
        value={value}
        hx-on={submit ? undefined : "keydown[key === 'Enter'] prevent -> {}"}
        {...rest}
      />
      <label for={id} class={rest.placeholder ? 'active' : undefined}>
        {label}
      </label>
    </div>
  )
}

type SliderProps = {
  label: JSX.Element
  name: string
  min: string
  id?: string
  icon?: JSX.Element
} & JSX.IntrinsicElements['input']

export function Slider({ label, name, min, id = fieldId(name), icon, ...rest }: SliderProps) {
  return (
    <div class="field responsive middle-align prefix suffix">
      <output class="no-padding left-margin" style="margin-bottom: -1rem;">
        {label}
      </output>
      <nav>
        {icon ? icon : <span>{min}</span>}
        <div class="slider">
          <input id={id} name={name} type="range" min={min} {...rest} />
          <span></span>
        </div>
        <output for={id} hx-live:value="q('previous input').value"></output>
      </nav>
    </div>
  )
}

interface SelectIdProps {
  label: JSX.Element
  list: readonly SelectItem[]
  selected: number
  post?: 'stats' | 'comps' | 'tanks' | 'logs'
  hidden?: boolean
  include?: string // selector of other inputs the post sends along (hx-include)
}

// The select in the header of a page (#select1): cards, table rows and buttons follow its value.
// In a form use SelectField.
// @scope myselect - using more compact styling for mobiles, see css

export function SelectId({ label, list, selected, post, include, hidden = false }: SelectIdProps) {
  return (
    <span class={`vertical left-align myselect ${hidden ? 'noshow' : ''}`}>
      <label for={ID.select1}>{label}</label>
      <select
        required
        id={ID.select1}
        name="select1"
        // the post stores the selection. Only the stats page answers with html (its table); the other
        // pages filter in the browser and have no swap target (the mobile fills page has no #column1)
        hx-target={post === 'stats' ? sel(ID.column1) : undefined}
        hx-swap={post === 'stats' ? 'outerHTML' : post ? 'none' : undefined}
        hx-post={post ? apiPost(post, 'select1') : undefined}
        hx-include={include}
      >
        {list.map((i) => (
          <option value={String(i.id)} selected={selected === i.id}>
            {e`${i.name}`}
          </option>
        ))}
      </select>
    </span>
  )
}

// The same select as a form field: a local id, no request of its own

interface SelectFieldProps {
  label: JSX.Element
  name: string
  list: readonly SelectItem[]
  selected: number
  disabled?: boolean
}

export function SelectField({ disabled, label, name, list, selected }: SelectFieldProps) {
  const id = fieldId(name)
  return (
    <span class="vertical left-align myselect">
      <label for={id}>{label}</label>
      <select required disabled={disabled} id={id} name={name}>
        {list.map((i) => (
          <option value={String(i.id)} selected={selected === i.id}>
            {e`${i.name}`}
          </option>
        ))}
      </select>
    </span>
  )
}

// The second select in the header (#select2), typically controls the right column
// - an item '---' becomes a separator line
// - launch: GET path of an add dialog. Adds a separator and a "New" item that opens the dialog (the
//   Add button of the header takes too much room on mobile), see launchFromOptions in local.js

type SelectStrProps = {
  label: JSX.Element
  list: string[]
  selected: string
  launch?: string
} & JSX.IntrinsicElements['select']

export function SelectStr({ label, list, selected, launch, ...rest }: SelectStrProps) {
  const items = launch ? [...list, '---', NewItem] : list
  return (
    <span class="vertical left-align myselect">
      <label for={ID.select2}>{label}</label>
      <select
        required
        id={ID.select2}
        name="select2"
        // a select with hx-post (ship's log) does not post "New"
        hx-trigger={launch ? `change[target.value !== '${NewItem}']` : undefined}
        hx-on:change={
          launch
            ? `launchFromOptions(event.target, '${NewItem}', '${launch}', '${sel(ID.modal)}', '${sel(ID.modalForm)}')`
            : undefined
        }
        {...rest}
      >
        {items.map((item) =>
          item === '---' ? (
            <hr class="secondary medium" />
          ) : (
            <option value={item} selected={selected === item}>
              {e`${item}`}
            </option>
          )
        )}
      </select>
    </span>
  )
}

// the value is a child of <textarea>, so it is escaped here. Pass the plain text.

type AreaProps = {
  label: JSX.Element
  name: string
  value: string | null | undefined
} & JSX.IntrinsicElements['textarea']

export function TextArea({ label, name, value, ...rest }: AreaProps) {
  const id = fieldId(name)
  return (
    <div class="field min label border small-round">
      <textarea id={id} name={name} maxlength="1000" wrap="soft" rows="3" {...rest}>
        {e`${value}`}
      </textarea>
      <label for={id}>{label}</label>
    </div>
  )
}

// store extra data - typically db id - into form

export function Store({ name = 'id', data }: { name?: string; data: number | string }) {
  return <input type="hidden" name={name} value={String(data)} />
}

type ToggleProps = {
  label: JSX.Element
  on?: string
  off?: string
} & JSX.IntrinsicElements['input']

export function Toggle({ label, on, off, ...rest }: ToggleProps) {
  const icon = on && off ? 'icon' : ''
  return (
    <label class={`switch ${icon} primary-background`}>
      <input type="checkbox" {...rest} />
      <span class="small-margin">
        {icon ? (
          <>
            <i>{off}</i>
            <i>{on}</i>
          </>
        ) : null}
      </span>
      {label}
    </label>
  )
}

// fieldset gives nice border around tables or widgets but takes unnecessary space on narrow mobile displays:
// flat drops its frame on mobile (app.css, .mobile-flat)

type FieldSetProps = {
  flat?: boolean
  label?: JSX.Element
} & JSX.IntrinsicElements['fieldset']

export function FieldSet({ flat = false, label, class: cls, children, ...rest }: PropsWithChildren<FieldSetProps>) {
  return (
    <fieldset class={[cls, flat && 'mobile-flat'].filter(Boolean).join(' ') || undefined} {...rest}>
      {label && <legend>{label}</legend>}
      {children}
    </fieldset>
  )
}
