import test from 'node:test'
import assert from 'node:assert/strict'
import { morseToPulses, unitMs } from './morse'
import { PAD_S, SAMPLE_RATE, audioFileName, encodeMp3, morseToSamples } from './morse-audio'

const PAD = PAD_S * SAMPLE_RATE
// One unit at 10 wpm: 120 ms
const UNIT = 0.12 * SAMPLE_RATE

const peak = (s: Int16Array, from: number, to: number) => s.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0)

test('duration: units × unit length, plus the padding', () => {
  // "S" = 5 units
  assert.equal(morseToSamples(morseToPulses('...'), unitMs(10)).length, 2 * PAD + 5 * UNIT)
  assert.equal(morseToSamples([], unitMs(10)).length, 2 * PAD)
})

test('signal where the key is down, silence elsewhere', () => {
  const s = morseToSamples(morseToPulses('.-'), unitMs(10))
  assert.equal(peak(s, 0, PAD), 0, 'leading pad is silent')
  assert.ok(peak(s, PAD, PAD + UNIT) > 20000, 'dot sounds')
  assert.equal(peak(s, PAD + UNIT, PAD + 2 * UNIT), 0, 'gap is silent')
  assert.ok(peak(s, PAD + 2 * UNIT, PAD + 5 * UNIT) > 20000, 'dash sounds')
  assert.equal(peak(s, PAD + 5 * UNIT, s.length), 0, 'trailing pad is silent')
  // The ramps: a signal starts from 0, not with a step
  assert.equal(s[PAD], 0)
})

test('encodeMp3 gives MPEG audio frames of about the expected size', async () => {
  const samples = morseToSamples(morseToPulses('... / --- / ...'), unitMs(10))
  const mp3 = await encodeMp3(samples)
  // Frame sync: 11 bits set
  assert.equal(mp3[0], 0xff)
  assert.equal(mp3[1] & 0xe0, 0xe0)
  // 32 kbps = 4000 bytes per second, within a frame or two of padding
  const expected = (samples.length / SAMPLE_RATE) * 4000
  assert.ok(Math.abs(mp3.length - expected) < 1000, `${mp3.length} bytes, expected ~${expected}`)
})

test('file name from the message', () => {
  assert.equal(audioFileName('SOS'), 'morse-sos.mp3')
  assert.equal(audioFileName('CIAO A TUTTI'), 'morse-ciao-a-tutti.mp3')
  assert.equal(audioFileName(''), 'morse.mp3')
})
