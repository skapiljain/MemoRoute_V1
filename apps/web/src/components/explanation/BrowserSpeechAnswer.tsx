import { useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'

type SpeechAlternativeLike = { transcript: string }
type SpeechResultLike = ArrayLike<SpeechAlternativeLike>
type SpeechEventLike = Event & { resultIndex: number; results: ArrayLike<SpeechResultLike> }
type SpeechRecognitionLike = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechEventLike) => void) | null
  onerror: ((event: Event & { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike
type SpeechWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor }

export function BrowserSpeechAnswer({ onTranscriptChange, onFallback }: { onTranscriptChange: (text: string) => void; onFallback?: () => void }) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState('')
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  const start = () => {
    const speechWindow = window as SpeechWindow
    const Constructor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!Constructor) {
      setError('Speech recognition is not supported in this browser. Use the audio recording option below.')
      return
    }
    setError('')
    const recognition = new Constructor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = navigator.language || 'en-US'
    recognition.onresult = (event) => {
      const parts: string[] = []
      for (let index = 0; index < event.results.length; index += 1) parts.push(event.results[index]?.[0]?.transcript ?? '')
      const next = parts.join(' ').trim()
      setTranscript(next)
      onTranscriptChange(next)
    }
    recognition.onerror = (event) => {
      setListening(false)
      setError(event.error === 'not-allowed' ? 'Microphone permission was denied. Allow access or use audio recording.' : 'Speech recognition stopped. You can edit the transcript or try again.')
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    try { recognition.start(); setListening(true) } catch { setError('Could not start speech recognition. Try again or use audio recording.') }
  }

  const stop = () => { recognitionRef.current?.stop(); setListening(false) }

  return <div className="space-y-3 rounded-lg border border-white/10 bg-black/15 p-4">
    <button type="button" onClick={listening ? stop : start} className="inline-flex items-center gap-2 rounded-md border border-[#e8c89b]/30 px-4 py-2 text-xs font-semibold text-[#e8c89b]">
      {listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}{listening ? 'Stop listening' : 'Start speaking'}
    </button>
    <label className="block text-xs text-white/60">Live transcript (you can edit it)<textarea rows={5} value={transcript} onChange={(event) => { setTranscript(event.target.value); onTranscriptChange(event.target.value) }} className="mt-2 w-full rounded-md border border-white/10 bg-black/20 p-3 text-sm text-white" /></label>
    {listening && <p className="text-xs text-emerald-300">Listening…</p>}
    {error && <p role="status" className="text-xs text-rose-300">{error}</p>}
    {error && onFallback && <button type="button" onClick={onFallback} className="text-xs font-semibold text-[#e8c89b] underline underline-offset-2">Use audio recording instead</button>}
  </div>
}
