import type { Session } from '@/srvs/session'
// import { ErrorPage } from './error'
import { Logout } from './logout'
import { Modal } from './modal'
import { SideMenu } from './sidemenu'
import { Palette } from '@/htmx/pages/settings/user/palette'

// Dialogs anchored to <body> waiting to be activated

export function Dialogs({ ses }: { ses: Session }) {
  return (
    <>
      <SideMenu ses={ses} />
      <Logout />
      <Palette ses={ses} />
      <Modal DeviceClass={ses.dev.class} />
    </>
  )
}
