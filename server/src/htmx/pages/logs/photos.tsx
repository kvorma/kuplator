import { Config } from '@/config'
import { photos } from '@/db/schemas/schema'
import { hxErr, hxOk } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import { getError } from '@/lib/error'
import { logger, db, views } from '@/main'
import type { Session } from '@/srvs/session'
import type { PhotoSave } from '@/srvs/types'

const fullPath = (fn: string) => `${Config.baseDir}/www/photos/${fn.slice(0, 2)}/${fn}`

export async function storePhotos(ses: Session, logId: number) {
  logger.debug('storing photos:', ses.eph.photos.length)
  if (ses.eph.photos.length === 0) return

  const entries: (typeof photos.$inferInsert)[] = []
  for (const file of ses.eph.photos) {
    const name = crypto.randomUUID() + '.webp'
    const filepath = fullPath(name)
    try {
      const bytes = await Bun.write(filepath, file.image)
      logger.debug('Storing ', filepath, bytes, 'bytes')
      entries.push({ logId, name, width: file.width, height: file.height, thumbnail: file.thumb })
    } catch (err) {
      void getError(err)
    }
  }
  if (entries.length > 0) {
    await db.insert(photos).values(entries)
    await views.reload('photos')
  }
}

export async function deletePhotos(names: string[]) {
  for (const name of names) {
    const file = fullPath(name)
    logger.debug('deleting photo:', file)
    try {
      await Bun.file(file).delete()
    } catch (err) {
      // a file that is already gone must not fail the delete of the log entry
      logger.warn('could not delete photo', file, err)
    }
  }
}

// ?field= tells which file input sent the photo (CameraButton)

export async function receivePhoto({ form, params, ses }: PostProps) {
  const field = params.get('field')
  if (field !== 'camera' && field !== 'photos') return hxErr('form', 'field')
  const file = form.get(field)
  if (!(file instanceof File)) return hxErr('missing', field)
  if (ses.eph.photos.length > 9) return hxErr('full', 'photos')

  try {
    // const img = new Bun.Image(file).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    const img = new Bun.Image(file)
    const { width, height, format } = await img.metadata()
    logger.debug(`received image: ${file.name} (${format}, ${width} x ${height}), ${file.size} bytes`)
    if (width > 1600 || height > 1600) {
      img.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      logger.debug('scaled image to', img.width, img.height)
    }
    const save: PhotoSave = {
      thumb: await new Bun.Image(file).resize(64, 64, { fit: 'inside' }).webp({ quality: 80 }).dataurl(),
      image: await img.webp({ quality: 80 }).blob(),
      width: img.width,
      height: img.height,
      name: file.name,
      ts: Date.now(),
    }
    logger.debug('generated thumbnail:', save.thumb.length, 'bytes')

    ses.eph.photos.push(save)
    const html = (
      <span class="border square large">
        <img class="thumbnail responsive" src={save.thumb} data-filename={file.name} alt="thumbnail" />
      </span>
    ) as string
    return hxOk(html)
  } catch (err) {
    return hxErr('io', err)
  }
}
