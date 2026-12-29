// Faz um arquivo real crescer até o tamanho pedido sem deixar de abrir: cada formato ganha bytes pelo caminho que ele
// mesmo prevê (bloco ancilar no PNG, comentário no JPEG e no GIF, comentário antes de um novo trailer no PDF, bloco
// JUNK no RIFF, uma entrada "stored" a mais no ZIP). Nunca encolhe: abaixo do tamanho natural, devolve o original.
import { crc32 } from './media.ts'

const ascii = (text: string) => new TextEncoder().encode(text)
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
/** Espaços com uma quebra de linha a cada 100: preenchimento legível em qualquer editor. */
function filler(size: number, lineStart = '') {
  const out = new Uint8Array(size).fill(0x20)
  const start = ascii(lineStart)
  for (let i = 0; i < size; i += 100) { out.set(start.subarray(0, Math.min(start.length, size - i)), i); if (i + 99 < size) out[i + 99] = 0x0a }
  if (size) out[size - 1] = 0x0a
  return out
}
const ZIP_KINDS = new Set(['ZIP', 'DOCX', 'XLSX', 'PPTX', 'ODT', 'ODS', 'ODP'])

/** Devolve o arquivo com `target` bytes (ou o mais perto possível acima do natural, quando o formato não permite o exato). */
export function padToSize(bytes: Uint8Array, extension: string, target: number): Uint8Array {
  const extra = target - bytes.length
  if (extra <= 0) return bytes
  const ext = extension.toUpperCase()
  if (ext === 'PNG') return padPng(bytes, extra)
  if (ext === 'JPG' || ext === 'JPEG') return padJpeg(bytes, extra)
  if (ext === 'GIF') return padGif(bytes, extra)
  if (ext === 'PDF') return padPdf(bytes, extra)
  if (ext === 'WAV' || ext === 'AVI') return padRiff(bytes, extra)
  if (ZIP_KINDS.has(ext)) return padZip(bytes, ext, extra)
  // CNAB: cada linha tem 240 posições; o tamanho vem da quantidade de títulos (files.ts), não de enchimento.
  if (ext === 'REM' || ext === 'RET') return bytes
  // Texto (TXT, CSV, EML...) e os simulados: bytes a mais no fim não mudam o que eles são.
  return join([bytes, filler(extra)])
}

function padPng(bytes: Uint8Array, extra: number) {
  if (extra < 12) return bytes
  // Bloco "tkPd": minúscula na 1ª letra = ancilar (o leitor ignora), na 4ª = seguro de copiar. Entra antes do IEND.
  const chunk = new Uint8Array(extra)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, extra - 12)
  chunk.set(ascii('tkPd'), 4)
  view.setUint32(extra - 4, crc32(chunk.subarray(4, extra - 4)))
  return join([bytes.subarray(0, bytes.length - 12), chunk, bytes.subarray(bytes.length - 12)])
}

function padJpeg(bytes: Uint8Array, extra: number) {
  // Segmentos de comentário (FFFE) logo depois do SOI; cada um leva até 65.533 bytes mais 4 de cabeçalho.
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  let left = extra
  while (left >= 4) {
    let size = Math.min(left, 65537)
    if (left - size > 0 && left - size < 4) size -= 4
    const segment = new Uint8Array(size).fill(0x20)
    segment[0] = 0xff; segment[1] = 0xfe; segment[2] = (size - 2) >> 8; segment[3] = (size - 2) & 255
    parts.push(segment)
    left -= size
  }
  parts.push(bytes.subarray(2))
  return join(parts)
}

function padGif(bytes: Uint8Array, extra: number) {
  if (extra < 5) return bytes
  // Extensão de comentário (21 FE) antes do trailer (3B): k sub-blocos de 1 a 255 bytes e o terminador 00.
  const body = extra - 3
  const blocks = Math.ceil(body / 256)
  const data = body - blocks
  const ext = new Uint8Array(extra).fill(0x20)
  ext[0] = 0x21; ext[1] = 0xfe
  let at = 2
  for (let i = 0; i < blocks; i++) {
    const size = Math.floor(data / blocks) + (i < data % blocks ? 1 : 0)
    ext[at] = size
    at += 1 + size
  }
  ext[at] = 0
  return join([bytes.subarray(0, bytes.length - 1), ext, bytes.subarray(bytes.length - 1)])
}

function padPdf(bytes: Uint8Array, extra: number) {
  // Linhas de comentário depois do fim, e de novo startxref + %%EOF apontando para a mesma tabela: o leitor procura o
  // último %%EOF nos últimos bytes, então o arquivo continua íntegro.
  const text = new TextDecoder('latin1').decode(bytes.subarray(Math.max(0, bytes.length - 2048)))
  const offset = [...text.matchAll(/startxref\s+(\d+)/g)].pop()?.[1]
  if (!offset) return join([bytes, filler(extra)])
  const tail = ascii(`startxref\n${offset}\n%%EOF\n`)
  const lead = bytes[bytes.length - 1] === 0x0a ? 0 : 1
  const size = extra - tail.length - lead
  if (size < 2) return bytes
  return join([bytes, lead ? ascii('\n') : new Uint8Array(), filler(size, '%'), tail])
}

function padRiff(bytes: Uint8Array, extra: number) {
  // Bloco JUNK no fim do RIFF (o padrão manda ignorar). Blocos têm tamanho par: um pedido ímpar fica 1 byte abaixo.
  const size = (extra - 8) & ~1
  if (size < 0) return bytes
  const junk = new Uint8Array(8 + size)
  junk.set(ascii('JUNK'))
  new DataView(junk.buffer).setUint32(4, size, true)
  const out = join([bytes, junk])
  new DataView(out.buffer).setUint32(4, out.length - 8, true)
  return out
}

function padZip(bytes: Uint8Array, ext: string, extra: number) {
  // Uma entrada "stored" a mais, antes do diretório central. No Office ela é um XML que ninguém referencia (a extensão
  // xml já tem tipo no [Content_Types].xml); no ODF e no ZIP, um texto.
  const end = bytes.length - 22
  const eocd = new DataView(bytes.buffer, bytes.byteOffset + end, 22)
  if (eocd.getUint32(0, true) !== 0x06054b50) return bytes
  const entries = eocd.getUint16(10, true)
  const cdSize = eocd.getUint32(12, true)
  const cdOffset = eocd.getUint32(16, true)
  const name = ascii(ext === 'DOCX' || ext === 'XLSX' || ext === 'PPTX' ? 'docProps/toki-preenchimento.xml' : 'toki-preenchimento.txt')
  const overhead = 30 + 46 + 2 * name.length
  const size = extra - overhead
  const open = ext === 'DOCX' || ext === 'XLSX' || ext === 'PPTX' ? ascii('<?xml version="1.0" encoding="UTF-8"?><toki>') : new Uint8Array()
  const close = open.length ? ascii('</toki>') : new Uint8Array()
  if (size < open.length + close.length + 1) return bytes
  const payload = join([open, filler(size - open.length - close.length), close])
  const crc = crc32(payload)
  const header = (central: boolean) => {
    const out = new Uint8Array((central ? 46 : 30) + name.length)
    const v = new DataView(out.buffer)
    let at = 0
    const u32 = (n: number) => { v.setUint32(at, n, true); at += 4 }
    const u16 = (n: number) => { v.setUint16(at, n, true); at += 2 }
    u32(central ? 0x02014b50 : 0x04034b50)
    if (central) u16(20)
    u16(10); u16(0); u16(0); u16(0); u16(0x21) // versão, flags, método stored, hora, data (01/01/1980)
    u32(crc); u32(payload.length); u32(payload.length); u16(name.length); u16(0)
    if (central) { u16(0); u16(0); u16(0); u32(0); u32(cdOffset) }
    out.set(name, at)
    return out
  }
  const tail = new Uint8Array(22)
  tail.set(bytes.subarray(end))
  const t = new DataView(tail.buffer)
  t.setUint16(8, entries + 1, true); t.setUint16(10, entries + 1, true)
  t.setUint32(12, cdSize + 46 + name.length, true)
  t.setUint32(16, cdOffset + 30 + name.length + payload.length, true)
  return join([bytes.subarray(0, cdOffset), header(false), payload, bytes.subarray(cdOffset, end), header(true), tail])
}
