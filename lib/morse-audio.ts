// Renders Morse pulses (lib/morse.ts) to an MP3 file, to download the message as audio. Everything
// runs in the browser: the samples are computed here and encoded with lamejs, loaded only on demand.

import { RAMP_S, TONE_HZ, type Pulse } from './morse'

// 16 kHz (an MPEG-2 rate) is well above twice the 600 Hz tone; a pure tone needs few bits, so
// 32 kbps (4 kB per second) is plenty
export const SAMPLE_RATE = 16000
const KBPS = 32
// Silence before and after the message, so that players that fade in or clip the edges do not
// cut the first or last signal
export const PAD_S = 0.25
// Below full scale, to leave headroom
const AMPLITUDE = 0.8 * 0x7fff

// Mono 16-bit PCM. The tone has the same shape as the one played live (morse-output.ts): linear
// ramps of RAMP_S at both ends of each signal, otherwise the abrupt edges click.
export function morseToSamples(pulses: Pulse[], unitMs: number, sampleRate = SAMPLE_RATE): Int16Array {
  const pad = Math.round(PAD_S * sampleRate)
  const unit = (unitMs / 1000) * sampleRate
  const signal = Math.round(pulses.reduce((sum, p) => sum + p.units, 0) * unit)
  const out = new Int16Array(pad + signal + pad)

  const ramp = RAMP_S * sampleRate
  const w = (2 * Math.PI * TONE_HZ) / sampleRate
  let units = 0
  for (const { on, units: length } of pulses) {
    // Pulse boundaries are rounded from the cumulated time, so that rounding errors do not add up
    const start = Math.round(units * unit)
    units += length
    if (!on) continue
    const n = Math.round(units * unit) - start
    for (let i = 0; i < n; i++) {
      const envelope = Math.min(1, i / ramp, (n - i) / ramp)
      // The phase runs on the absolute sample index, as the live oscillator never stops
      const s = start + i
      out[pad + s] = Math.round(AMPLITUDE * envelope * Math.sin(w * s))
    }
  }
  return out
}

// lamejs takes the samples in chunks of a multiple of 576 (an MPEG-2 frame)
const CHUNK = 576 * 20

export async function encodeMp3(samples: Int16Array, sampleRate = SAMPLE_RATE): Promise<Uint8Array<ArrayBuffer>> {
  const { Mp3Encoder } = await import('@breezystack/lamejs')
  const encoder = new Mp3Encoder(1, sampleRate, KBPS)
  const parts: Uint8Array[] = []
  for (let i = 0; i < samples.length; i += CHUNK) {
    parts.push(encoder.encodeBuffer(samples.subarray(i, i + CHUNK)))
  }
  parts.push(encoder.flush())
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

// A file name from the message: "SOS" → "morse-sos.mp3"
export function audioFileName(text: string): string {
  const slug = text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return `morse${slug ? `-${slug}` : ''}.mp3`
}
