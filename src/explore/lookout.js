import { panorama as mountainPanorama } from '@nbonamy/3d-engine-snow/lookout.js'
import '@nbonamy/3d-engine-snow/lookout.css'
import { selfie, caption } from './adventure/lens.js'
import { shutter } from './adventure/photos.js'

export function panorama(rider, reset, passport) {
  return mountainPanorama(rider, reset, {
    capture: shutter(passport),
    hasTargets: !!passport.book.data.photoTargets,
    selfie,
    title(r) {
      const { area, piste, altitude } = caption(passport.book, r)
      return [area, piste, altitude.toLocaleString('en-US') + ' m'].join(' · ')
    },
    openAlbum: () => passport.open('photos'),
  })
}
