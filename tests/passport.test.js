import { area } from './area.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { badges, passport } from '../src/explore/adventure/passport.js'
import { remainingFor } from '../src/explore/adventure/remaining.js'
import { exportFile, importFile, snapshot } from '../src/explore/adventure/backup.js'
import { passportKey } from '../src/explore/adventure/storage.js'
import { rides } from '../src/rides.js'

test('resort inventory controls the goals and only enabled activities have a badge', () => {
  const goals = Object.fromEntries(badges.map(b => [b.id, b.goal]))
  assert.equal(goals.pistes, 123)
  assert.equal(goals.lifts, 3)
  assert.equal(goals.tour, 2)
  assert.equal(goals.postcards, 2)
  for (const id of ['first', 'hideouts', 'lunch', 'quarter', 'blacks', 'bumps', 'sprint', 'air', 'constellation'])
    assert.ok(!(id in goals), id)
  const book = passport()
  const tour = badges.find(b => b.id === 'tour')
  assert.doesNotMatch(tour.clue, /hike/i)
  assert.doesNotMatch(remainingFor(tour, book).note, /hike/i)
  book.shoot('south', false)
  assert.deepEqual(remainingFor({ id: 'postcards' }, book).groups[0].items.map(v => v.name), ['North'])
  book.shoot('north', true)
  assert.ok(book.earned('postcards'))
})

test('the inventory fits in the book and its backup, including piste 123', async () => {
  const pistes = Array.from({ length: 123 }, (_, i) => 'north/piste-' + (i + 1))
  const book = passport({ saved: JSON.stringify({ pistes }) })
  assert.ok(book.earned('pistes'))
  const copy = await importFile(exportFile(await snapshot(book.save(), [])))
  assert.deepEqual([...copy.book.data.pistes], pistes)
  assert.ok(copy.book.earned('pistes'))
  assert.equal(passportKey, area.id + '.passport.v1')
  const other = JSON.parse(await exportFile(copy).text())
  assert.equal(other.format, area.id + '-passport-and-photos/v1')
  other.format = 'another-resort-passport-and-photos/v1'
  await assert.rejects(importFile(new Blob([JSON.stringify(other)])), /Passport backup/)
})

test('all resort games allow two rides and reward five kilometres on each', () => {
  assert.deepEqual(rides, ['skis', 'board'])
  const almost = passport({ saved: '{"rideMetres":{"skis":5000,"board":4999}}' })
  assert.ok(!almost.earned('rides'))
  almost.merge('{"rideMetres":{"board":5000}}')
  assert.ok(almost.earned('rides'))
})

test('a resort badge can combine existing stamps and show its missing items', () => {
  const events = []
  const book = passport({ saved: '{"pistes":["north/piste-1"]}', notify: e => events.push(e) })
  const badge = badges.find(b => b.id === 'circuit')
  assert.equal(badge.goal, 2)
  assert.equal(badge.value(book.data), 1)
  assert.deepEqual(remainingFor(badge, book).groups[0].items.map(row => row.name), ['South'])
  book.shoot('south', false)
  assert.deepEqual(events.filter(e => e.id === 'circuit').map(e => e.name), ['Local legend'])
  assert.ok(passport({ saved: book.save() }).earned('circuit'))
})
