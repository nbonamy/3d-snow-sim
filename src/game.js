import './style.css'
import { configureResort } from './config.js'

// Both pages share Passport modules. Initialize data before the browser
// evaluates those modules, regardless of how the bundler splits chunks.
export function startGame(resort) {
  configureResort(resort)
  return import('./main.js')
}
