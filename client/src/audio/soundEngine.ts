// Small synthesized sound engine for Splendor — no audio files, everything is
// generated with the Web Audio API so the game stays a single static bundle.

export type SoundName =
  | 'chipSelect'
  | 'chipDeselect'
  | 'chipConfirm'
  | 'cardReveal'
  | 'cardReserve'
  | 'cardBuy'
  | 'nobleClaim'
  | 'turnStart'
  | 'win'

interface AudioPrefs {
  muted: boolean
  volume: number
}

const STORAGE_KEY = 'splendor:audioPrefs'
const DEFAULT_PREFS: AudioPrefs = { muted: false, volume: 0.5 }

function loadPrefs(): AudioPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) }
  } catch {
    // localStorage unavailable — fall back to defaults
  }
  return { ...DEFAULT_PREFS }
}

let prefs = loadPrefs()
let ctx: AudioContext | null = null
let masterGain: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null

// Reverb send bus: every voice can route a small copy of itself through a
// generated impulse response so the table has a sense of room/wood instead
// of each sound landing bone-dry. Built lazily (impulse generation is cheap
// but pointless before the first sound actually plays).
let convolver: ConvolverNode | null = null
let reverbReturn: GainNode | null = null

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    ctx = new Ctor()
    masterGain = ctx.createGain()
    masterGain.gain.value = prefs.muted ? 0 : prefs.volume
    masterGain.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function buildImpulseResponse(context: AudioContext, duration: number, decay: number): AudioBuffer {
  const rate = context.sampleRate
  const length = Math.floor(rate * duration)
  const impulse = context.createBuffer(2, length, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay)
    }
  }
  return impulse
}

function ensureReverb(context: AudioContext): ConvolverNode | null {
  if (!masterGain) return null
  if (!convolver) {
    convolver = context.createConvolver()
    convolver.buffer = buildImpulseResponse(context, 1.5, 2.3)
    reverbReturn = context.createGain()
    reverbReturn.gain.value = 1
    convolver.connect(reverbReturn)
    reverbReturn.connect(masterGain)
  }
  return convolver
}

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== context.sampleRate) {
    const length = context.sampleRate
    noiseBuffer = context.createBuffer(1, length, context.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  }
  return noiseBuffer
}

// +/- a small random percentage, so repeated plays of the same sound
// (chip taps especially) never land on the exact same pitch twice.
function jitterFreq(freq: number, pct = 0.025): number {
  return freq * (1 + (Math.random() * 2 - 1) * pct)
}

function jitterTime(t: number, abs = 0.008): number {
  return Math.max(0, t + (Math.random() * 2 - 1) * abs)
}

// Routes a voice's gain to the dry master bus and, if requested, a send to
// the shared reverb convolver.
function connectVoice(context: AudioContext, gain: GainNode, send: number) {
  if (!masterGain) return
  gain.connect(masterGain)
  if (send > 0) {
    const conv = ensureReverb(context)
    if (!conv) return
    const sendGain = context.createGain()
    sendGain.gain.value = send
    gain.connect(sendGain)
    sendGain.connect(conv)
  }
}

function tone(
  context: AudioContext,
  opts: {
    freq: number
    type?: OscillatorType
    start?: number
    duration: number
    peak?: number
    attack?: number
    send?: number
    /** Optional lowpass to tame a bright waveform (sawtooth/square) into something warmer. */
    lowpass?: number
    detune?: number
  }
) {
  if (!masterGain) return
  const { freq, type = 'sine', start = 0, duration, peak = 0.3, attack = 0.005, send = 0.12, lowpass, detune = 0 } = opts
  const t0 = context.currentTime + start
  const osc = context.createOscillator()
  osc.type = type
  osc.frequency.value = freq
  if (detune) osc.detune.value = detune
  const gain = context.createGain()
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(peak, t0 + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)

  let outNode: AudioNode = osc
  if (lowpass) {
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = lowpass
    outNode.connect(filter)
    outNode = filter
  }
  outNode.connect(gain)
  connectVoice(context, gain, send)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

function noiseBurst(
  context: AudioContext,
  opts: { start?: number; duration: number; filterType?: BiquadFilterType; filterFreq: number; q?: number; peak?: number; send?: number }
) {
  if (!masterGain) return
  const { start = 0, duration, filterType = 'bandpass', filterFreq, q = 1, peak = 0.3, send = 0.12 } = opts
  const t0 = context.currentTime + start
  const src = context.createBufferSource()
  src.buffer = getNoiseBuffer(context)
  const filter = context.createBiquadFilter()
  filter.type = filterType
  filter.frequency.value = filterFreq
  filter.Q.value = q
  const gain = context.createGain()
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  src.connect(filter)
  filter.connect(gain)
  connectVoice(context, gain, send)
  src.start(t0)
  src.stop(t0 + duration + 0.02)
}

// A note built from a sine fundamental plus a quieter detuned, lowpassed
// sawtooth layered underneath — gives the fanfares some body/warmth instead
// of sounding like a single bare oscillator, without reaching for a filter
// sweep or anything that'd read as synthetic "chiptune".
function warmNote(context: AudioContext, freq: number, start: number, duration: number, peak: number, send: number) {
  tone(context, { freq: jitterFreq(freq, 0.01), type: 'triangle', duration, peak, start, attack: 0.012, send })
  tone(context, {
    freq: jitterFreq(freq, 0.01),
    type: 'sawtooth',
    duration: duration * 0.85,
    peak: peak * 0.35,
    start,
    attack: 0.015,
    detune: -6,
    lowpass: freq * 2.2,
    send,
  })
  tone(context, { freq: freq * 2, type: 'sine', duration: duration * 0.7, peak: peak * 0.22, start: start + 0.015, send })
}

const EFFECTS: Record<SoundName, (c: AudioContext) => void> = {
  // Picking up a chip: a light plastic-on-felt tap
  chipSelect: (c) => {
    tone(c, { freq: jitterFreq(720), type: 'triangle', duration: 0.09, peak: 0.18, attack: 0.002, send: 0.08 })
    noiseBurst(c, { duration: 0.04, filterFreq: jitterFreq(3200), q: 2, peak: 0.08, send: 0.08 })
  },
  // Putting a chip back
  chipDeselect: (c) => {
    tone(c, { freq: jitterFreq(400), type: 'triangle', duration: 0.08, peak: 0.13, attack: 0.002, send: 0.06 })
  },
  // Gems land in hand: a few quick clinks of decreasing/varying pitch
  chipConfirm: (c) => {
    ;[0, 0.07, 0.14].forEach((start, i) => {
      const t = jitterTime(start)
      tone(c, { freq: jitterFreq(950 + i * 160), type: 'sine', duration: 0.13, peak: 0.16, attack: 0.001, start: t, send: 0.15 })
      noiseBurst(c, { start: t, duration: 0.05, filterFreq: jitterFreq(4200), q: 3, peak: 0.06, send: 0.1 })
    })
  },
  // A fresh card slides into the row
  cardReveal: (c) => {
    noiseBurst(c, { duration: 0.18, filterFreq: jitterFreq(1400, 0.08), q: 0.7, peak: 0.11, send: 0.18 })
  },
  // Card tucked into a reserve slot
  cardReserve: (c) => {
    noiseBurst(c, { duration: 0.2, filterFreq: jitterFreq(900, 0.08), q: 0.6, peak: 0.13, send: 0.16 })
    tone(c, { freq: jitterFreq(260), type: 'sine', duration: 0.15, peak: 0.1, start: 0.02, send: 0.16 })
  },
  // Purchase: a solid thud followed by a bright two-note chime
  cardBuy: (c) => {
    tone(c, { freq: jitterFreq(170, 0.015), type: 'sine', duration: 0.12, peak: 0.32, attack: 0.001, send: 0.14 })
    noiseBurst(c, { duration: 0.05, filterFreq: 600, q: 0.8, peak: 0.12, send: 0.1 })
    tone(c, { freq: jitterFreq(700), type: 'triangle', duration: 0.18, peak: 0.14, start: 0.05, send: 0.18 })
    tone(c, { freq: jitterFreq(1050), type: 'triangle', duration: 0.22, peak: 0.14, start: 0.11, send: 0.2 })
  },
  // Noble arrives: a short rising arpeggio, each note with a bit of body
  nobleClaim: (c) => {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      warmNote(c, freq, jitterTime(i * 0.09), 0.5, 0.13, 0.28)
    })
  },
  // Your turn begins: a single soft bell
  turnStart: (c) => {
    tone(c, { freq: jitterFreq(880, 0.01), type: 'sine', duration: 0.22, peak: 0.11, attack: 0.01, send: 0.2 })
  },
  // Game over, you won: a longer fanfare chord, warmer and wetter than the rest
  win: (c) => {
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      warmNote(c, freq, jitterTime(i * 0.12), 0.9, 0.11, 0.4)
    })
  },
}

export function playSound(name: SoundName) {
  if (prefs.muted) return
  const context = ensureContext()
  if (!context) return
  EFFECTS[name](context)
}

export function isMuted() {
  return prefs.muted
}

export function getVolume() {
  return prefs.volume
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // ignore — sound prefs just won't persist this session
  }
}

export function setMuted(muted: boolean) {
  prefs = { ...prefs, muted }
  persist()
  if (masterGain && ctx) masterGain.gain.setTargetAtTime(muted ? 0 : prefs.volume, ctx.currentTime, 0.01)
}

export function toggleMute(): boolean {
  setMuted(!prefs.muted)
  return prefs.muted
}
