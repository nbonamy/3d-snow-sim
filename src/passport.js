import './backup.css'
import { configureResort } from './config.js'

export function openBackup(resort) {
  configureResort(resort)
  return import('./backup.js')
}
