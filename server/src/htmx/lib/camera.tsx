import { ID, sel } from '@/dom'
import { fieldId } from './inputs'

// File input of the photo upload. The handler (pages/logs/photos.tsx) gets the field name in the url.

export type PhotoField = 'camera' | 'photos'
type Capture = 'user' | 'environment' // front or rear camera

export function CameraButton({ name, post, capture }: { name: PhotoField; post: string; capture?: Capture }) {
  return (
    <label for={fieldId(name)}>
      <input
        type="file"
        required={false}
        name={name}
        id={fieldId(name)}
        accept="image/*"
        capture={capture}
        hx-on="change prevent -> await resizeImage(this, event);"
        hx-trigger="resizedone"
        hx-post={`${post}&field=${name}`}
        hx-encoding="multipart/form-data"
        hx-target={sel(ID.thumbs)}
        hx-swap="beforeend"
        data-max-width="1600"
        data-max-height="1600"
        data-quality="80"
        data-format="webp"
      >
        <i class="extra primary-text">{capture ? 'photo_camera' : 'add_photo_alternate'}</i>
      </input>
    </label>
  )
}
