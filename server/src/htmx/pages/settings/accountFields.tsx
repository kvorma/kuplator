import type { Kuplero, KupleroAll } from '@/db/types'
import { apiPost } from '@/htmx/ctrl/urls'
import { Password, Input, Toggle } from '@/htmx/lib/inputs'
import type { AccountEp } from '@/htmx/types'
import type { PropsWithChildren } from '@kitajs/html'

// id: the user an admin edits, sent with each POST (two tabs of one login share the session). Not for the own
// account (role 'user') or a new user (adduser), whose POSTs need no id.

export function ChPassword({ user, role, id }: { user: KupleroAll | Kuplero; role: AccountEp; id?: number }) {
  const isMe = role === 'user'
  return (
    <form
      hx-post={apiPost(role, 'account', 'passwd', id)}
      hx-on={`htmx:after:request delay:300ms -> if (ctx.response.status < 400) this.reset();`}
    >
      <fieldset class="small-round max-w" style="padding-bottom: 0px;">
        <legend>Password</legend>
        {isMe && <Password mode="current" role="user" />}
        <Password mode="new" role={role} username={isMe ? user.email : undefined} />
        <div class="right-align">
          <button class="transparent primary-text right-align" type="submit">
            {user.id ? 'Change' : 'Set'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function ChNames({ user, role, id }: { user: KupleroAll | Kuplero; role: AccountEp; id?: number }) {
  return (
    <form hx-post={apiPost(role, 'account', 'name', id)}>
      <fieldset class="small-round max-w" style="padding-bottom: 0px;">
        <legend>Username, Email</legend>
        <Input
          required
          label="Name"
          name="name"
          value={user.name}
          minlength={3}
          maxlength={32}
          placeholder={user.name}
          autocomplete="username"
        />
        <Input
          required
          type="email"
          label="Email"
          name="email"
          value={user.email}
          maxlength={50}
          placeholder={user.email}
          autocomplete="email"
        />
        <div class="right-align">
          <button class="transparent primary-text right-align" type="submit">
            {user.id ? 'Change' : 'Set'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function Properties({ user, act, id }: { user: KupleroAll | Kuplero; act: 'account' | 'adduser'; id?: number }) {
  const role = user.role
  const rpath = apiPost('admin', act, 'role', id)
  return (
    <fieldset class="small-round max-w">
      <legend>Status, Group</legend>
      <nav class="max around-align">
        <label class="radio">
          <input checked={role === 'kuplero'} type="radio" name="role" value="kuplero" hx-post={rpath} />
          <span>Kuplero</span>
        </label>
        <label class="radio">
          <input checked={role === 'staff'} type="radio" name="role" value="staff" hx-post={rpath} />
          <span>Toimari</span>
        </label>
        <label class="radio">
          <input checked={role === 'admin'} type="radio" name="role" value="admin" hx-post={rpath} />
          <span>Admin</span>
        </label>
      </nav>

      <nav class="max around-align">
        <Toggle
          label="Activated"
          name="activated"
          checked={user.activated}
          hx-post={apiPost('admin', act, 'activated', id)}
          hx-vals="js:{activated: this.checked ? 'true' : 'false'}"
        />
        <Toggle
          label="Disabled"
          name="disabled"
          checked={user.disabled}
          hx-post={apiPost('admin', act, 'disabled', id)}
          hx-vals="js:{disabled: this.checked ? 'true' : 'false'}"
        />
      </nav>
    </fieldset>
  )
}

interface NProps {
  role: 'user' | 'admin'
  legend?: JSX.Element
}

export function NameAndPw({ role, legend = <>Username, Email, Password</>, children }: PropsWithChildren<NProps>) {
  return (
    <fieldset class="small-round max-w">
      <legend class="left-align">{legend}</legend>
      <Input required label="Name" name="name" minlength={3} maxlength={32} />
      <Input required type="email" label="Email" name="email" maxlength={50} />
      <Password required mode="new" role={role} size="16" />
      {children}
    </fieldset>
  )
}
