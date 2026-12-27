import test from 'node:test'
import assert from 'node:assert/strict'
import { publicLink } from '../src/lib/publicLink.ts'

test('links públicos usam o site publicado mesmo sem origem do navegador', () => {
  for (const section of ['ficharios', 'decks', 'desejos', 'u']) {
    assert.equal(publicLink(section, 'abc-123'), 'https://pokedex20-two.vercel.app/' + section + '/abc-123')
  }
})
