'use client'

import { useEffect, useRef, useState } from 'react'
import { DownloadSimpleIcon, PlayIcon, StopIcon } from '@phosphor-icons/react'
import { DEFAULT_WPM, MAX_WPM, MIN_WPM, WPM_STEP, morseToPulses, morseToText, textToMorse, unitMs } from '@/lib/morse'
import { playMorse, type MorseOutputs, type MorsePlayback } from '@/lib/morse-output'
import { audioFileName, encodeMp3, morseToSamples } from '@/lib/morse-audio'

export default function Morse() {
  const [mexText, setMexText] = useState('')
  const [mexMorse, setMexMorse] = useState('')
  const [wpm, setWpm] = useState(DEFAULT_WPM)
  const [outputs, setOutputs] = useState<MorseOutputs>({ sound: true, torch: false })
  const [playing, setPlaying] = useState(false)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [encoding, setEncoding] = useState(false)
  const playback = useRef<MorsePlayback | null>(null)

  const pulses = morseToPulses(mexMorse)
  const canPlay = pulses.length > 0 && (outputs.sound || outputs.torch)

  function text2morse(raw: string) {
    const { text, morse } = textToMorse(raw)
    setMexText(text)
    setMexMorse(morse)
  }

  function morse2text(raw: string) {
    const { text, morse } = morseToText(raw)
    setMexText(text)
    setMexMorse(morse)
  }

  function stop() {
    playback.current?.stop()
  }

  async function play() {
    if (playing || !canPlay) return
    setNotice('')
    setPlaying(true)
    try {
      const current = await playMorse(pulses, unitMs(wpm), outputs)
      playback.current = current
      if (current.warnings.length) setNotice(current.warnings.join(' '))
      await current.done
    } finally {
      playback.current = null
      setPlaying(false)
    }
  }

  // The message as an MP3 file at the chosen speed, encoded in the browser. The sound is always in
  // the file, whatever the outputs chosen for live playback.
  async function download() {
    if (!pulses.length || encoding) return
    setEncoding(true)
    try {
      const mp3 = await encodeMp3(morseToSamples(pulses, unitMs(wpm)))
      const url = URL.createObjectURL(new Blob([mp3], { type: 'audio/mpeg' }))
      const a = document.createElement('a')
      a.href = url
      a.download = audioFileName(mexText)
      a.click()
      // Revoked later: Safari may not have started the download when click() returns
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      console.error('MP3 encoding failed:', error)
      setNotice('Non è stato possibile creare il file audio.')
    } finally {
      setEncoding(false)
    }
  }

  // Leaving the page must not leave the torch or the camera on
  useEffect(() => () => playback.current?.stop(), [])

  const toggle = (key: keyof MorseOutputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setOutputs(o => ({ ...o, [key]: e.target.checked }))

  return (
    <div className="card not-prose lg:float-right my-5 lg:m-5 w-full lg:w-96 bg-neutral">
      <div className="card-body">
        <h2 className="card-title">Traduttore Morse</h2>
        <p>
          Scrivi un messaggio qui sotto per tradurlo! Puoi anche tradurre direttamente dal codice morse,
          separando le lettere con <strong>/</strong> e le parole con <strong>{'//'}</strong>.
        </p>
        <textarea
          className="textarea w-full bg-base-200 h-24 font-mono"
          placeholder="Messaggio (SOS)"
          value={mexText}
          onChange={e => text2morse(e.target.value)}
        />
        <textarea
          className="textarea w-full bg-base-200 h-24 font-mono"
          placeholder="Codice Morse (... / --- / ...)"
          value={mexMorse}
          onChange={e => morse2text(e.target.value)}
        />

        <div className="collapse collapse-arrow bg-base-200">
          <input type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} aria-label="Mostra le opzioni di riproduzione" />
          <div className="collapse-title font-bold">Riproduci (sperimentale)</div>
          <div className="collapse-content space-y-3">
            <p className="text-sm opacity-70">
              Trasmette il codice Morse con il suono
              {/* The torch exists only on phones: on a mouse device its text is hidden */}
              <span className="hidden pointer-coarse:inline">
                {' '}e, su Android con Chrome, con la torcia del telefono. Devi autorizzare l&apos;uso della fotocamera,
                che però serve solo ad accendere la torcia: non viene usata in nessun altro modo
              </span>
              .
            </p>
            {/* Only phones choose the outputs: on desktop it is always the sound, which is on by default */}
            <div className="hidden pointer-coarse:flex flex-wrap gap-x-4 gap-y-1">
              <label className="label cursor-pointer gap-2 text-black">
                <input type="checkbox" className="checkbox checkbox-sm" checked={outputs.sound} onChange={toggle('sound')} disabled={playing} />
                Suono
              </label>
              <label className="label cursor-pointer gap-2 text-black">
                <input type="checkbox" className="checkbox checkbox-sm" checked={outputs.torch} onChange={toggle('torch')} disabled={playing} />
                Torcia
              </label>
            </div>
            <label className="flex items-center gap-3 text-sm">
              <span className="shrink-0">Velocità</span>
              <input
                type="range"
                className="range range-xs range-primary"
                min={MIN_WPM}
                max={MAX_WPM}
                step={WPM_STEP}
                value={wpm}
                onChange={e => setWpm(Number(e.target.value))}
                disabled={playing}
              />
              <span className="w-16 shrink-0 text-end tabular-nums">{wpm} wpm</span>
            </label>
            <button
              type="button"
              className={`btn w-full ${playing ? 'btn-secondary' : 'btn-primary'}`}
              onClick={playing ? stop : play}
              disabled={!playing && !canPlay}
            >
              {playing ? <StopIcon size={20} weight="fill" aria-hidden /> : <PlayIcon size={20} weight="fill" aria-hidden />}
              {playing ? 'Ferma' : 'Riproduci'}
            </button>
            <button type="button" className="btn btn-outline btn-primary w-full" onClick={download} disabled={!pulses.length || encoding}>
              {encoding ? <span className="loading loading-spinner loading-sm" aria-hidden /> : <DownloadSimpleIcon size={20} weight="bold" aria-hidden />}
              Scarica audio (MP3)
            </button>
            {notice && (
              <p className="text-sm text-error" role="status">
                {notice}
              </p>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}
