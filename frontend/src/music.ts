// Música de fondo generada en el navegador con Web Audio: sin archivos de audio.
// Dos piezas originales en loop: una marimba tranquila para el menú y un
// chiptune con ritmo de calipso para la partida. Se puede apagar y la
// preferencia queda guardada.

export type TrackName = 'menu' | 'game'

type Lead = 'marimba' | 'pulse'

interface Track {
  bpm: number
  lead: Lead
  chords: string[]
  melody: string[]
  bass: string
  kick: string
  snare: string
  shaker: string
  clave: string
  stab: string
}

const TRACKS: Record<TrackName, Track> = {
  // "Atardecer en el potrero": marimba con clave 3-2 y bajo de calipso.
  menu: {
    bpm: 100,
    lead: 'marimba',
    chords: ['C', 'F', 'G7', 'C', 'Am', 'F', 'G7', 'C'],
    melody: [
      'E5 - G5 - . C6 - - A5 - G5 - E5 - - -',
      'F5 - A5 - . C6 - - A5 - F5 - C5 - - -',
      'D5 - G5 - . B5 - - D6 - B5 - G5 - F5 -',
      'E5 - - - C5 - - - . . G4 - C5 - - -',
      'A5 - C6 - . E6 - - C6 - A5 - E5 - - -',
      'F5 - A5 - C6 - A5 - G5 - F5 - E5 - D5 -',
      'D5 - - B4 D5 - G5 - F5 - - D5 B4 - G4 -',
      'C5 - - - - - - - . . . . . . . .',
    ],
    bass: 'R..5..R.R..5..8.',
    kick: 'x.......x.......',
    snare: '................',
    shaker: '..x...x...x...x.',
    clave: 'x..x..x...x.x...',
    stab: '..x...x...x...x.',
  },
  // "Fauna brava": pulso chiptune más rápido para sobrevivir.
  game: {
    bpm: 136,
    lead: 'pulse',
    chords: ['Am', 'F', 'G', 'E7', 'Am', 'F', 'G', 'E7'],
    melody: [
      'A4 - C5 - E5 - A5 - . G5 - E5 - - C5 -',
      'F5 - - E5 - - C5 - A4 - C5 - F5 - - -',
      'G5 - - F5 - - D5 - B4 - D5 - G5 - A5 -',
      'B5 - - - G#5 - - - E5 - - - D5 - B4 -',
      'C6 - B5 - A5 - E5 - . A5 - C6 - - E6 -',
      'F6 - E6 - C6 - A5 - . C6 - A5 - - F5 -',
      'G5 - A5 - B5 - D6 - . B5 - G5 - - D5 -',
      'E5 - G#5 - B5 - D6 - E6 - - - . . . .',
    ],
    bass: 'R.R.R.5.R.R.8.5.',
    kick: 'x...x...x...x...',
    snare: '....x.......x..x',
    shaker: 'x.xxx.xxx.xxx.xx',
    clave: '................',
    stab: '..x...x...x...x.',
  },
}

const CHORDS: Record<string, number[]> = {
  C: [0, 4, 7],
  F: [0, 4, 7],
  G: [0, 4, 7],
  G7: [0, 4, 7, 10],
  E7: [0, 4, 7, 10],
  Am: [0, 3, 7],
  Dm: [0, 3, 7],
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function midi(note: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(note)
  if (!m) throw new Error(`Nota inválida: ${note}`)
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0
  return 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + acc
}

const freq = (m: number) => 440 * 2 ** ((m - 69) / 12)

function chordRoot(name: string) {
  return midi(`${name.replace(/m|7/g, '')}2`)
}

interface Step {
  note: number
  steps: number
}

function parseBar(bar: string): (Step | null)[] {
  const tokens = bar.trim().split(/\s+/)
  if (tokens.length !== 16) throw new Error(`Compás con ${tokens.length} pasos: ${bar}`)
  return tokens.map((t, i) => {
    if (t === '.' || t === '-') return null
    let steps = 1
    while (tokens[i + steps] === '-') steps++
    return { note: midi(t), steps }
  })
}

const PARSED = Object.fromEntries(
  Object.entries(TRACKS).map(([k, t]) => [k, t.melody.map(parseBar)]),
) as Record<TrackName, (Step | null)[][]>

const STORAGE_KEY = 'selva:music'
const VOLUME = 0.2

class Music {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private bus: GainNode | null = null
  private noise: AudioBuffer | null = null
  private timer: number | null = null
  private track: TrackName = 'menu'
  private step = 0
  private nextTime = 0
  private enabled = localStorage.getItem(STORAGE_KEY) !== 'off'
  private unlocked = false
  private listeners = new Set<() => void>()

  constructor() {
    const unlock = () => {
      this.unlocked = true
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      if (this.enabled) this.play()
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'm' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return
      this.toggle()
    })
  }

  isEnabled = () => this.enabled

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  toggle() {
    this.setEnabled(!this.enabled)
  }

  setEnabled(on: boolean) {
    if (on === this.enabled) return
    this.enabled = on
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
    this.listeners.forEach((fn) => fn())
    if (on) {
      this.unlocked = true
      this.play()
    } else this.stop()
  }

  setTrack(name: TrackName) {
    if (name === this.track) return
    this.track = name
    if (!this.ctx || this.timer === null) return
    this.newBus()
    this.step = 0
    this.nextTime = this.ctx.currentTime + 0.35
  }

  private play() {
    if (!this.unlocked) return
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0
      this.master.connect(this.ctx.destination)
      const len = this.ctx.sampleRate
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    }
    const ctx = this.ctx
    ctx.resume().catch(() => {})
    const g = this.master!.gain
    g.cancelScheduledValues(ctx.currentTime)
    g.setValueAtTime(g.value, ctx.currentTime)
    g.linearRampToValueAtTime(VOLUME, ctx.currentTime + 0.6)
    if (this.timer !== null) return
    this.newBus()
    this.step = 0
    this.nextTime = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.tick(), 50)
    this.tick()
  }

  private stop() {
    const ctx = this.ctx
    if (!ctx || !this.master) return
    const g = this.master.gain
    g.cancelScheduledValues(ctx.currentTime)
    g.setValueAtTime(g.value, ctx.currentTime)
    g.linearRampToValueAtTime(0, ctx.currentTime + 0.3)
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    window.setTimeout(() => {
      if (!this.enabled) ctx.suspend().catch(() => {})
    }, 400)
  }

  private newBus() {
    const ctx = this.ctx!
    const old = this.bus
    if (old) {
      old.gain.setValueAtTime(old.gain.value, ctx.currentTime)
      old.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3)
      window.setTimeout(() => old.disconnect(), 3000)
    }
    this.bus = ctx.createGain()
    this.bus.gain.setValueAtTime(0, ctx.currentTime)
    this.bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.5)
    this.bus.connect(this.master!)
  }

  private tick() {
    const ctx = this.ctx
    if (!ctx) return
    // En segundo plano los temporizadores corren cada ~1 s: agendamos más adelante.
    const ahead = document.hidden ? 1.5 : 0.2
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05
    const t = TRACKS[this.track]
    const stepDur = 60 / t.bpm / 4
    while (this.nextTime < ctx.currentTime + ahead) {
      this.playStep(t, this.step, this.nextTime, stepDur)
      this.nextTime += stepDur
      this.step = (this.step + 1) % (t.chords.length * 16)
    }
  }

  private playStep(t: Track, step: number, at: number, stepDur: number) {
    const bar = Math.floor(step / 16)
    const i = step % 16
    const chord = t.chords[bar]
    const root = chordRoot(chord)
    const shape = CHORDS[chord]

    const m = PARSED[this.track][bar][i]
    if (m) this.lead(t.lead, at, freq(m.note), m.steps * stepDur)

    const b = t.bass[i]
    if (b !== '.') {
      const off = b === '5' ? 7 : b === '8' ? 12 : 0
      this.bassNote(at, freq(root + off), stepDur * 1.8)
    }
    if (t.kick[i] === 'x') this.kick(at)
    if (t.snare[i] === 'x') this.snare(at)
    if (t.shaker[i] === 'x') this.shaker(at, i % 4 === 2 ? 1 : 0.55)
    if (t.clave[i] === 'x') this.clave(at)
    if (t.stab[i] === 'x') for (const iv of shape) this.stab(at, freq(root + 24 + iv), stepDur * 1.2)
  }

  private env(at: number, peak: number, attack: number, decay: number) {
    const g = this.ctx!.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(peak, at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
    g.connect(this.bus!)
    return g
  }

  private osc(type: OscillatorType, f: number, at: number, end: number, out: AudioNode) {
    const o = this.ctx!.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f, at)
    o.connect(out)
    o.start(at)
    o.stop(end)
    return o
  }

  private lead(kind: Lead, at: number, f: number, dur: number) {
    if (kind === 'marimba') {
      const decay = Math.min(1.2, 0.35 + dur)
      this.osc('sine', f, at, at + decay + 0.05, this.env(at, 0.42, 0.004, decay))
      this.osc('sine', f * 4, at, at + 0.15, this.env(at, 0.09, 0.002, 0.1))
      // trémolo de marimba en las notas largas
      if (dur > 0.5) {
        for (let r = at + 0.14; r < at + dur - 0.05; r += 0.14)
          this.osc('sine', f, r, r + 0.3, this.env(r, 0.16, 0.004, 0.25))
      }
    } else {
      const ctx = this.ctx!
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2600
      const g = this.env(at, 0.11, 0.006, Math.max(0.12, dur * 0.9))
      lp.connect(g)
      const o = this.osc('square', f, at, at + dur + 0.05, lp)
      // pequeño vibrato chiptune
      const lfo = ctx.createOscillator()
      const depth = ctx.createGain()
      lfo.frequency.value = 6
      depth.gain.value = f * 0.006
      lfo.connect(depth).connect(o.frequency)
      lfo.start(at + 0.08)
      lfo.stop(at + dur + 0.05)
    }
  }

  private bassNote(at: number, f: number, dur: number) {
    this.osc('triangle', f, at, at + dur + 0.05, this.env(at, 0.5, 0.005, dur))
  }

  private stab(at: number, f: number, dur: number) {
    const lp = this.ctx!.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1400
    lp.connect(this.env(at, 0.035, 0.004, dur))
    this.osc('square', f, at, at + dur + 0.05, lp)
  }

  private kick(at: number) {
    const o = this.osc('sine', 130, at, at + 0.2, this.env(at, 0.7, 0.003, 0.16))
    o.frequency.exponentialRampToValueAtTime(42, at + 0.14)
  }

  private noiseHit(at: number, type: BiquadFilterType, f: number, peak: number, decay: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = f
    src.connect(filter).connect(this.env(at, peak, 0.002, decay))
    src.start(at, Math.random() * 0.5)
    src.stop(at + decay + 0.05)
  }

  private snare(at: number) {
    this.noiseHit(at, 'bandpass', 1800, 0.22, 0.12)
  }

  private shaker(at: number, vel: number) {
    this.noiseHit(at, 'highpass', 7000, 0.07 * vel, 0.05)
  }

  private clave(at: number) {
    this.osc('sine', 2200, at, at + 0.08, this.env(at, 0.12, 0.001, 0.05))
  }
}

export const music = new Music()
