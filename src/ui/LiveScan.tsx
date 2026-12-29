import { useEffect, useRef, useState } from 'react'
import { decodePixels, type Decoded } from '../domain/scanDecode.ts'

// Leitor pela câmera ao vivo, no próprio aparelho (celular ou webcam). Não precisa de servidor:
// a câmera só abre em HTTPS ou localhost, e o site hospedado é HTTPS.
// Usa o BarcodeDetector nativo quando o navegador tem; senão, o mesmo decodificador da leitura de foto.

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string; format: string }[]> }
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> }

const NATIVE: Record<string, string> = { qr_code: 'QR Code', itf: 'Código de barras ITF', ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', code_128: 'Code 128' }
// Quadro reduzido antes da leitura: rápido o bastante para ler várias vezes por segundo.
const MAX_SIDE = 960
// O mesmo código só é lido de novo depois de ficar fora do quadro por esse tempo.
const REPEAT_MS = 2500

async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (!Native) return null
  try {
    const formats = (await Native.getSupportedFormats()).filter((format) => format in NATIVE)
    return formats.length ? new Native({ formats }) : null
  } catch {
    return null
  }
}

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  if (!window.isSecureContext) return 'A câmera só abre em páginas HTTPS (ou em localhost).'
  if (name === 'NotAllowedError') return 'O acesso à câmera foi negado. Libere nas permissões do site e tente de novo.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Nenhuma câmera encontrada neste aparelho.'
  if (name === 'NotReadableError') return 'A câmera está em uso por outro programa.'
  return 'Não foi possível abrir a câmera.'
}

export function LiveScan({ onCode, onClose }: { onCode: (value: string, format: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [camera, setCamera] = useState('')
  const [reads, setReads] = useState<Decoded[]>([])
  const [flash, setFlash] = useState(false)
  const handler = useRef(onCode)
  const unsupported = !navigator.mediaDevices?.getUserMedia
  useEffect(() => { handler.current = onCode }, [onCode])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let stream: MediaStream | null = null
    let stopped = false
    let timer = 0
    const last = new Map<string, number>()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })

    async function read(detector: Detector | null): Promise<Decoded | null> {
      const element = video.current
      if (!element || !context || element.readyState < 2 || !element.videoWidth) return null
      const scale = Math.min(1, MAX_SIDE / Math.max(element.videoWidth, element.videoHeight))
      canvas.width = Math.round(element.videoWidth * scale)
      canvas.height = Math.round(element.videoHeight * scale)
      context.drawImage(element, 0, 0, canvas.width, canvas.height)
      if (detector) {
        const [hit] = await detector.detect(canvas).catch(() => [])
        if (hit) return { text: hit.rawValue, format: NATIVE[hit.format] ?? 'Código' }
      }
      return decodePixels(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: camera ? { deviceId: { exact: camera } } : { facingMode: { ideal: 'environment' } }, audio: false })
      } catch (caught) {
        setError(cameraError(caught))
        return
      }
      if (stopped) { stream.getTracks().forEach((track) => track.stop()); return }
      const element = video.current
      if (!element) return
      element.srcObject = stream
      await element.play().catch(() => {})
      // Os nomes das câmeras só aparecem depois da permissão.
      navigator.mediaDevices.enumerateDevices().then((list) => setCameras(list.filter((item) => item.kind === 'videoinput')), () => {})
      const detector = await nativeDetector()
      // Um quadro por vez: o próximo só é lido quando a leitura anterior termina.
      const loop = async () => {
        if (stopped) return
        const found = await read(detector).catch(() => null)
        const seen = found ? last.get(found.text) : undefined
        if (found) last.set(found.text, Date.now())
        if (found && (seen === undefined || Date.now() - seen > REPEAT_MS)) {
          setReads((current) => [found, ...current].slice(0, 20))
          setFlash(true)
          window.setTimeout(() => setFlash(false), 250)
          navigator.vibrate?.(60)
          handler.current(found.text, found.format)
        }
        timer = window.setTimeout(loop, 120)
      }
      loop()
    }

    if (!unsupported) start()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [camera, unsupported])

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Ler pela câmera" onClick={onClose}>
      <div className="viewer-card scan-dialog live-scan" onClick={(event) => event.stopPropagation()}>
        <header className="preview-head">
          <h2>Ler pela câmera</h2>
          <button type="button" className="ghost" aria-label="Fechar" onClick={onClose}>✕</button>
        </header>
        {error || unsupported ? <p className="banner bad" role="alert">{error || cameraError(null)}</p> : (
          <div className={flash ? 'live-frame hit' : 'live-frame'}>
            <video ref={video} muted playsInline aria-label="Imagem da câmera" />
            <span className="live-aim" aria-hidden="true" />
          </div>
        )}
        {cameras.length > 1 ? (
          <label className="field">
            <span>Câmera</span>
            <select value={camera} onChange={(event) => setCamera(event.target.value)}>
              <option value="">Traseira (padrão)</option>
              {cameras.map((item, index) => <option key={item.deviceId} value={item.deviceId}>{item.label || `Câmera ${index + 1}`}</option>)}
            </select>
          </label>
        ) : null}
        <p className="muted">{reads.length ? `${reads.length} ${reads.length === 1 ? 'código lido' : 'códigos lidos'}; cada um entra na caixa do validador.` : 'Aponte para um QR Code, boleto ou código de barras. A leitura é contínua.'}</p>
        {reads.length ? (
          <ul className="scan-reads live-reads">
            {reads.map((item, index) => <li key={`${index}-${item.text}`} className="verdict"><header><small>{item.format}</small></header><code>{item.text}</code></li>)}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
