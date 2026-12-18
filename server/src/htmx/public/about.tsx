import { PubCard } from './components'

export function AboutPage() {
  return (
    <PubCard role="about">
      <fieldset class="small-round">
        <legend class="left-align">
          <b>About Kuplator</b>
        </legend>
        <img src="/public/images/kuplero_halo.webp" alt="Kuplero" width={200} height={200} />
        <div class="space" />
        App to log compressor and dive boat use. By Kai.Vorma@gmail.com
      </fieldset>
    </PubCard>
  )
}
