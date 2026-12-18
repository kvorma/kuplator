// GUI related constants

import { PasswordLength } from '@/db/validation'

// break points - min widths

export const bp = {
  mobile: 350, // test device is 360
  tablet: 768, // "standard" from phones to tablets
  large: 1024, // "standard" from tablets to larger devices
}

// Tabs shown - depends on display size

export const HomePage = 'tanks' as const

export const MobilePages = ['tanks', 'fills', 'comps', 'logs', 'stats'] as const
export const LargeDevicePages = ['tanks', 'comps', 'logs', 'stats'] as const

// rows in the fills cache of a user, and how far back the long lists go by default (prefs.modes.history,
// the "1 year / All" switch of the palette): fewer elements to send and render

export const ListItemsMax = 1000
export const HistoryDays = 365

export const EveryItem = { name: 'All', id: 0 } as const
export const MyTanks = { name: 'My Tanks', id: 0 } as const
// last item of a header select that opens the add dialog (SelectStr `launch`, on mobile instead of the Add button)
export const NewItem = 'New'

export const ServiceNames = {
  filter: 'Filter change',
  oil: 'Oil change',
  service: 'Scheduled service',
  repair: 'Repair',
}

// the browser checks a new password with these, the server its length (PasswordLength in db/validation.ts)
const { min, max } = PasswordLength
export const PasswordPattern = `[\\wöäåÖÄÅ!"#€%&\\/\\(\\)=\\-\\?\\,\\.;:]{${min},${max}}`
export const PasswordRuleText = `${min}-${max} alpha numerics and !"#€%&/()=-_?,.;:`
