import { resort as area } from '../../config.js'
import { rideNames } from '../../rides.js'
import { badges, passport, rideGoal } from './passport.js'
import { places, stars } from './trail.js'
import { album } from './photos.js'
import { passportKey as key } from './storage.js'
import { emblem, glyph } from './emblems.js'
import { grades } from '../atlas.js'
import { stadiumById } from '../stadium.js'
import { inventory, remainingFor, remainingLabel } from './remaining.js'
import './collection.css'

const $ = s => document.querySelector(s)
const number = n => Math.floor(n).toLocaleString('en-US')

function rewardText(event) {
  const { type, name, icon, jump, count, total } = event
  if (type === 'badge') return [icon, 'Badge earned', name]
  if (type === 'bump') return ['bank', name, count + ' / ' + total + ' side hits']
  const stadium = stadiumById(type)
  if (stadium) return ['gates', stadium.name, count + ' / ' + total + ' gates']
  return [jump ? 'jump' : 'star', jump ? 'Jump star' : 'Star collected', number(count) + ' / ' + stars.length + ' stars']
}

export function collection(reset, chime) {
  const view = $('#passport'), pages = $('#pages'), content = $('#pages-content')
  const toast = $('#reward'), cue = $('#jump-star'), messages = []
  $('#star-tally').hidden = !stars.length
  $('[data-page="secrets"]').hidden = !stars.length && !places.length
  let secondsLeft = 0
  let saved, pending, page = 'badges', filter = 'All'
  try { saved = localStorage.getItem(key) } catch { $('#passport-storage').hidden = false }
  const book = passport({ saved, changed, notify })
  const { data } = book
  let written = book.save()
  const photos = album()
  const welcome = $('#passport-welcome')
  function introduce() {
    const intro = key + '.welcome'
    try { if (localStorage.getItem(intro)) return } catch { /* Session only */ }
    welcome.querySelector('img').src = area.data + '/welcome.webp'
    $('#welcome-badges').textContent = badges.length
    welcome.querySelector('.patches').innerHTML = ['star', 'yeti', 'camera'].map(emblem).join('')
    $('#dismiss-passport').onclick = $('#welcome-map').onclick = () => welcome.close()
    $('#discover-passport').onclick = () => open()
    welcome.showModal()
    try { localStorage.setItem(intro, 'seen') } catch {
      $('#welcome-save').textContent = 'Progress lasts until you close this page.'
    }
  }

  function flush() {
    clearTimeout(pending)
    pending = null
    if (book.save() === written) return
    try {
      // Another tab can finish a run while this one is in the background.
      // Merge its pickups before a final pagehide write, even if its storage
      // event hasn't arrived yet.
      const current = localStorage.getItem(key)
      if (current && current !== written) book.merge(current)
      const next = book.save()
      if (next !== current) localStorage.setItem(key, next)
      written = next
    } catch { $('#passport-storage').hidden = false }
  }
  function changed() {
    pending ??= setTimeout(flush, 180)
  }
  addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
  addEventListener('storage', e => {
    if (e.key !== key || !e.newValue) return
    book.merge(e.newValue)
    written = e.newValue
    if (view.open && page !== 'photos' && !$('#remaining-back')) render()
  })

  function notify(event) {
    if (event.type === 'jump') {
      if (event.metres === undefined) {
        cue.hidden = true
        return
      }
      if (!cue.firstChild) {
        const action = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Space'
        cue.innerHTML = emblem('jump') + `<div><small>Blue star · ${action}</small><strong></strong></div>`
      }
      cue.querySelector('strong').textContent = event.metres ? 'Jump in ' + event.metres + ' m' : 'Jump now!'
      cue.hidden = false
      return
    }
    messages.push(event)
  }
  // Only spend the announcement's time while the rider can see it.
  // Opening a menu or approaching a jump star leaves the current badge in place.
  function showRewards(delta) {
    if (!messages.length || !cue.hidden || document.hidden || document.body.classList.contains('cinematic')) return
    if (!toast.hidden) {
      secondsLeft -= delta
      if (secondsLeft > 0) return
      toast.hidden = true
      messages.shift()
      if (!messages.length) return
    }
    const event = messages[0]
    const [icon, label, title] = rewardText(event)
    toast.innerHTML = emblem(icon) + `<div><small>${label}</small><strong>${title}</strong></div>`
    toast.hidden = false
    secondsLeft = event.type === 'badge' ? 4 : 1.6
    chime()
  }

  async function remaining(badge, button) {
    const scroll = content.scrollTop
    const list = [...content.children]
    const header = document.createElement('div')
    header.id = 'remaining-head'
    header.innerHTML = '<button id="remaining-back" aria-describedby="remaining-title">‹ Badges</button><b id="remaining-title"></b>'
    const current = badge.id === 'tour' ? book.outing?.tour.size ?? 0 : badge.value(data)
    const count = badge.goal > 1 && !badge.unit && !stadiumById(badge.id)
    header.lastElementChild.textContent = badge.name + (count ? ' · ' + (badge.goal - current) + ' left' : '')
    const back = header.firstElementChild
    back.onclick = () => {
      content.replaceChildren(...list)
      content.scrollTop = scroll
      button.focus({ preventScroll: true })
    }
    const grid = document.createElement('div')
    grid.id = 'remaining-list'
    content.replaceChildren(header, grid)
    content.scrollTop = 0
    back.focus({ preventScroll: true })
    let catalog = book.outing?.r.course.network.catalog
    if (inventory[badge.id] && !catalog) {
      grid.textContent = 'Loading…'
      try { catalog = await (await fetch(area.data + '/catalog.json')).json() }
      catch { grid.textContent = 'Couldn’t load the resort map.'; return }
      if (!grid.isConnected) return
      grid.textContent = ''
    }
    const { groups, note } = remainingFor(badge, book, catalog)
    if (note) {
      const tip = document.createElement('p')
      tip.textContent = note
      grid.before(tip)
    }
    for (const { title, items } of groups) {
      const panel = document.createElement('article')
      panel.innerHTML = '<h3></h3><ul></ul>'
      panel.firstElementChild.textContent = title
      for (const { id, name, colour, detail, jump, icon } of items) {
        const row = document.createElement('li')
        row.dataset.id = id
        if (colour) {
          row.style.setProperty('--grade', grades[colour])
          row.setAttribute('aria-label', [name, colour, detail].filter(Boolean).join(' · '))
        } else if (jump != null) {
          row.className = jump ? 'jump star' : 'star'
          row.innerHTML = glyph('star')
        } else if (icon) {
          row.className = 'patch'
          row.innerHTML = emblem(icon)
        }
        const label = document.createElement('div')
        label.textContent = name
        if (detail) {
          const clue = document.createElement('span')
          clue.textContent = detail
          label.append(clue)
        }
        row.append(label)
        panel.lastElementChild.append(row)
      }
      grid.append(panel)
    }
  }

  function rideProgress() {
    return Object.entries(rideNames).map(([id, name]) => {
      const done = data.rides.has(id)
      const metres = done ? rideGoal : Math.floor(data.rideMetres[id])
      const distance = metres < 1000 ? metres + ' m' : (Math.floor(metres / 10) / 100).toFixed(2) + ' km'
      const status = done ? 'Done' : distance
      return `<div class="goal ride-goal${done ? ' complete' : ''}">
        <span>${name}</span>
        <progress max="${rideGoal}" value="${metres}" aria-label="${name}" aria-valuetext="${status}"></progress>
        <span>${status}</span>
      </div>`
    }).join('')
  }

  function cards() {
    const box = document.createElement('div')
    box.id = 'badge-list'
    const visible = badges.filter(b => filter === 'All' || book.earned(b.id) === (filter === 'Earned'))
    for (const b of visible) {
      const have = Math.min(b.goal, b.value(data)), earned = book.earned(b.id)
      const row = document.createElement('article')
      row.dataset.badge = b.id
      row.className = earned ? 'earned' : 'missing'
      const status = earned ? 'Earned' : 'Missing'
      const best = !earned && (b.id === 'tour' || b.id === 'vertical' || stadiumById(b.id))
      const progress = b.id === 'rides' ? rideProgress() :
        b.goal > 1 ? `<div class="goal"><progress max="${b.goal}" value="${have}" aria-label="${b.name}"></progress>
        <span>${best ? 'Best ' : ''}${number(have)} / ${number(b.goal)} ${b.unit}</span></div>` : ''
      row.innerHTML = `<div class="medal">${emblem(b.icon)}<span aria-label="${status}" role="img">${earned ? '✓' :
        '<svg viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>'}</span></div>
        <div><h3 id="badge-${b.id}">${b.name}</h3><p>${b.clue}</p>${progress}</div>`
      if (!earned) {
        const button = document.createElement('button')
        button.setAttribute('aria-describedby', 'badge-' + b.id)
        button.textContent = remainingLabel(b.id) + ' ›'
        button.onclick = () => remaining(b, button)
        row.lastElementChild.append(button)
      }
      box.append(row)
    }
    if (!visible.length) box.innerHTML = `<div class="passport-empty">${emblem('star')}<h3>${filter === 'Earned' ? 'Your first badge awaits' : 'Every badge earned'}</h3>
      <p>${filter === 'Earned' ? area.firstBadge ?? 'Try taking a selfie in Photo mode.' : 'You’ve explored every corner of ' + area.name + '.'}</p></div>`
    return box
  }

  function secrets() {
    const intro = document.createElement('div')
    intro.className = 'secret-intro'
    const tips = []
    if (stars.length) tips.push('Ski through gold stars and jump through blue ones.')
    if (places.length) tips.push('Follow the clues to discover the hidden places.')
    intro.innerHTML = glyph('star') + '<p>' + tips.join(' ') + '</p>'
    content.append(intro)
    const grid = document.createElement('div')
    grid.id = 'secret-list'
    for (const [sector, name] of Object.entries(area.sectors)) {
      const place = places.find(p => p.sector === sector)
      const found = data.secrets.has(sector)
      const local = stars.filter(p => p.sector === sector)
      if (!place && !local.length) continue
      const count = local.filter(p => data.stars.has(p.id)).length
      const panel = document.createElement('article')
      panel.dataset.area = sector
      const tally = local.length ? `<b>${glyph('star')} ${count} / ${local.length}</b>` : ''
      const hideout = place ? `<div class="clue ${found ? 'earned' : 'missing'}">${emblem(place.model)}<div>
          <strong>${found ? place.spot + ' ✓' : 'Secret place'}</strong><p>${place.clue}</p></div>
        </div>` : ''
      panel.innerHTML = `<header><h3>${name}</h3>${tally}</header>${hideout}<div class="star-row"></div>`
      for (const p of local) {
        const star = document.createElement('span')
        if (data.stars.has(p.id)) star.classList.add('found')
        if (p.point[3]) star.classList.add('jump')
        star.innerHTML = glyph('star')
        panel.lastElementChild.append(star)
      }
      const next = local.find(p => !data.stars.has(p.id))
      const edge = next && book.outing?.r.course.network.edges.get(next.id)
      if (edge) {
        const hint = document.createElement('p')
        const side = Math.abs(next.point[2]) < 3 ? 'centre' : next.point[2] > 0 ? 'right' : 'left'
        hint.textContent = 'Try ' + edge.sign[1] + ' · ' + side + (next.point[3] ? ' · jump' : '')
        panel.append(hint)
      }
      grid.append(panel)
    }
    content.append(grid)
  }

  function render() {
    const count = badges.filter(b => book.earned(b.id)).length
    $('#star-tally').innerHTML = glyph('star') + `<b>${data.stars.size}</b> / ${stars.length}`
    $('[data-page="badges"] span').textContent = count + ' / ' + badges.length
    $('[data-page="secrets"] span').textContent = places.length ? data.secrets.size + ' / ' + places.length : ''
    for (const button of pages.children) button.setAttribute('aria-pressed', button.dataset.page === page)
    photos.clear()
    content.replaceChildren()
    if (page === 'badges') {
      const filters = document.createElement('div')
      filters.id = 'badge-filter'
      for (const name of ['All', 'Earned', 'Missing']) {
        const button = document.createElement('button')
        button.setAttribute('aria-pressed', name === filter)
        button.textContent = name
        button.onclick = () => {
          filter = name
          for (const option of filters.children) option.setAttribute('aria-pressed', button === option)
          $('#badge-list').replaceWith(cards())
          content.scrollTop = 0
        }
        filters.append(button)
      }
      content.append(filters, cards())
    } else if (page === 'photos') photos.render(content)
    else secrets()
    content.scrollTop = 0
  }

  function open(tab = 'badges') {
    welcome.close()
    if (view.open) return
    reset()
    page = tab
    filter = 'All'
    render()
    view.showModal()
  }
  function close() {
    $('#photo-detail').close()
    view.close()
  }
  $('#open-passport').onclick = $('#passport-button').onclick = () => open()
  $('#close-passport').onclick = close
  pages.onclick = e => {
    const button = e.target.closest('button')
    if (!button) return
    page = button.dataset.page
    render()
  }
  view.onkeydown = e => {
    if (!view.open) return
    e.stopPropagation()
    if (e.key === 'Escape' && $('#remaining-back')) {
      e.preventDefault()
      $('#remaining-back').click()
    }
    if (e.code === 'KeyB' && !e.repeat) close()
  }
  view.onclose = () => {
    if (view.open) return
    photos.clear()
    content.replaceChildren()
  }
  return { book, album: photos, introduce, open, close, showRewards, isOpen: () => view.open }
}
