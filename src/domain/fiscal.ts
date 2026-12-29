// Identificadores fiscais, comerciais e do PIX com regra publicada (lote B1).
// Inscrição Estadual: páginas do Sintegra por UF (sintegra.gov.br/Cad_Estados/cad_XX.html).
// Chave de acesso: Manual de Orientação do Contribuinte NF-e/NFC-e e MDF-e (moc.sped.fazenda.pr.gov.br).
// GS1: pesos 3 e 1 de check-digits.ts. PIX: padrões da API Pix do Banco Central (github.com/bacen/pix-api).
import { gs1Digit } from './check-digits.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
const int = (r: Random, a: number, b: number) => a + Math.floor(r() * (b - a + 1))
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const digits = (r: Random, n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('')
const bump = (d: string) => String((Number(d) + 1) % 10)
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** Soma com os pesos da esquerda para a direita. */
const sum = (s: string, w: number[]) => s.split('').reduce((t, d, i) => t + Number(d) * w[i], 0)
/** O módulo 11 mais comum do Sintegra: resto 0 ou 1 → 0; senão 11 − resto. */
const dv11 = (s: string, w: number[]) => { const r = sum(s, w) % 11; return r < 2 ? 0 : 11 - r }
const down = (from: number, n: number) => Array.from({ length: n }, (_, i) => from - i)
const W9 = down(9, 8) // 9 8 7 6 5 4 3 2

// ---------- Inscrição Estadual ----------

type IeRule = {
  /** Base aleatória (sem os dígitos verificadores) que respeita os prefixos da UF. */
  base: (r: Random) => string
  /** Dígitos verificadores da base, ou null quando a base cai num caso que a página não define. */
  dvs: (base: string) => string | null
  /** Tamanhos aceitos na validação e, por tamanho, quantos dígitos são verificadores. */
  sizes: Record<number, number>
  /** Validação de formatos antigos ou alternativos da UF (o gerador usa só o atual). */
  alt?: (ie: string) => boolean
  note?: string
}

const two = (w1: number[], w2: number[]) => (base: string) => { const a = dv11(base, w1); return `${a}${dv11(base + a, w2)}` }
const nine8 = (prefix: (r: Random) => string) => ({ base: (r: Random) => { const p = prefix(r); return p + digits(r, 8 - p.length) }, dvs: (b: string) => String(dv11(b, W9)), sizes: { 9: 1 } })

function baDigits(base: string) {
  // O módulo depende do 1º dígito (8 posições) ou do 2º (9 posições): 0,1,2,3,4,5,8 → 10; 6,7,9 → 11.
  const key = base.length === 6 ? base[0] : base[1]
  const mod = '0123458'.includes(key) ? 10 : 11
  const n = base.length
  const calc = (s: string, from: number) => {
    const r = sum(s, down(from, s.length)) % mod
    return mod === 10 ? (r === 0 ? 0 : 10 - r) : r < 2 ? 0 : 11 - r
  }
  const last = calc(base, n + 1)
  const r2 = sum(base + last, down(n + 2, n + 1)) % mod
  // A página não diz o que fazer com o penúltimo quando o resto é 0 (ou 1 no módulo 11): o gerador evita esse caso.
  if (mod === 10 ? r2 === 0 : r2 < 2) return null
  return `${mod === 10 ? 10 - r2 : 11 - r2}${last}`
}

function mgDigits(base: string) {
  // base = município (3) + ordem (6) + estabelecimento (2).
  const withZero = `${base.slice(0, 3)}0${base.slice(3)}`
  const s = withZero.split('').reduce((t, d, i) => { const p = Number(d) * (i % 2 === 0 ? 1 : 2); return t + Math.floor(p / 10) + (p % 10) }, 0)
  // A página não diz o caso da soma já múltipla de 10: o gerador evita, a validação usa 0.
  const d1 = (10 - (s % 10)) % 10
  const d2 = dv11(base + d1, [3, 2, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return { dvs: `${d1}${d2}`, exact: s % 10 !== 0 }
}

function spDigits(base11: string) {
  const d1 = (sum(base11.slice(0, 8), [1, 3, 4, 5, 6, 7, 8, 10]) % 11) % 10
  const first11 = base11.slice(0, 8) + d1 + base11.slice(8, 10)
  const d2 = (sum(first11, [3, 2, 10, 9, 8, 7, 6, 5, 4, 3, 2]) % 11) % 10
  return first11 + d2
}

function apDigit(base: string) {
  const n = Number(base)
  const [p, d] = n <= 3017000 ? [5, 0] : n <= 3019022 ? [9, 1] : [0, 0]
  const r = (p + sum(base, W9)) % 11
  const dv = 11 - r
  return dv === 10 ? 0 : dv === 11 ? d : dv
}

const rnDigit = (base: string) => ((sum(base, down(base.length + 1, base.length)) * 10) % 11) % 10

export const IE_RULES: Record<string, IeRule> = {
  AC: { base: (r) => `01${digits(r, 9)}`, dvs: two([4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]), sizes: { 13: 2 } },
  AL: { base: (r) => `24${pick(r, ['0', '3', '5', '7', '8'])}${digits(r, 5)}`, dvs: (b) => String(((sum(b, W9) * 10) % 11) % 10), sizes: { 9: 1 } },
  AP: { base: (r) => `03${digits(r, 6)}`, dvs: (b) => String(apDigit(b)), sizes: { 9: 1 } },
  AM: {
    base: (r) => digits(r, 8),
    dvs: (b) => { const s = sum(b, W9); if (s < 11) return null; const r = s % 11; return String(r <= 1 ? 0 : 11 - r) },
    sizes: { 9: 1 },
  },
  BA: { base: (r) => digits(r, 7), dvs: baDigits, sizes: { 8: 2, 9: 2 }, note: 'O Sintegra não define o penúltimo dígito quando o resto é 0 (ou 1 no módulo 11); aqui vale 0.' },
  CE: nine8(() => '06'),
  DF: { base: (r) => `07${digits(r, 6)}${pick(r, ['001', '001', '002', '003'])}`, dvs: two([4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]), sizes: { 13: 2 } },
  ES: nine8(() => '08'),
  GO: nine8((r) => pick(r, ['10', '11', String(int(r, 20, 29))])),
  MA: nine8(() => '12'),
  MT: { base: (r) => digits(r, 10), dvs: (b) => String(dv11(b, [3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), sizes: { 11: 1 } },
  MS: nine8((r) => pick(r, ['28', '50'])),
  MG: {
    base: (r) => `${digits(r, 3)}${digits(r, 6)}${pick(r, ['00', '01', '02'])}`,
    dvs: (b) => { const { dvs, exact } = mgDigits(b); return exact ? dvs : null },
    sizes: { 13: 2 },
    note: 'O Sintegra não define o 1º dígito quando a soma já é múltipla de 10; aqui vale 0.',
  },
  PA: nine8((r) => pick(r, ['15', '75', '76', '77', '78', '79'])),
  PB: nine8(() => '16'),
  PR: { base: (r) => digits(r, 8), dvs: two([3, 2, 7, 6, 5, 4, 3, 2], [4, 3, 2, 7, 6, 5, 4, 3, 2]), sizes: { 10: 2 } },
  PE: {
    base: (r) => digits(r, 7),
    dvs: two(down(8, 7), W9),
    sizes: { 9: 2 },
    // CACEPE (antigo): 13 dígitos + 1; 11 − resto, e acima de 9 tira 10.
    alt: (ie) => ie.length === 14 && (() => { const dv = 11 - (sum(ie.slice(0, 13), [5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3, 2]) % 11); return (dv > 9 ? dv - 10 : dv) === Number(ie[13]) })(),
    note: 'O formato eFisco (9 dígitos) é o gerado; o antigo CACEPE (14 dígitos) também é aceito na validação.',
  },
  PI: nine8(() => '19'),
  RJ: { base: (r) => digits(r, 7), dvs: (b) => String(dv11(b, [2, 7, 6, 5, 4, 3, 2])), sizes: { 8: 1 } },
  RN: { base: (r) => `20${digits(r, r() < 0.5 ? 6 : 7)}`, dvs: (b) => String(rnDigit(b)), sizes: { 9: 1, 10: 1 } },
  RS: { base: (r) => `${String(int(r, 1, 467)).padStart(3, '0')}${digits(r, 6)}`, dvs: (b) => String(dv11(b, [2, 9, 8, 7, 6, 5, 4, 3, 2])), sizes: { 10: 1 } },
  RO: {
    base: (r) => `${'0'.repeat(5)}${digits(r, 8)}`,
    dvs: (b) => { const dv = 11 - (sum(b, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) % 11); return String(dv >= 10 ? dv - 10 : dv) },
    sizes: { 14: 1 },
    // Antes de 01/08/2000: município (3) + empresa (5) + dígito, com pesos 6 a 2 só na empresa.
    alt: (ie) => ie.length === 9 && (() => { const dv = 11 - (sum(ie.slice(3, 8), [6, 5, 4, 3, 2]) % 11); return (dv >= 10 ? dv - 10 : dv) === Number(ie[8]) })(),
  },
  RR: { base: (r) => `24${digits(r, 6)}`, dvs: (b) => String(sum(b, [1, 2, 3, 4, 5, 6, 7, 8]) % 9), sizes: { 9: 1 } },
  SC: nine8(() => '25'),
  SP: { base: (r) => digits(r, 10), dvs: (b) => spDigits(b).slice(8, 9) + spDigits(b).slice(-1), sizes: { 12: 2 }, note: 'Produtor rural (P + 12 dígitos) também é aceito na validação.' },
  SE: nine8(() => '27'),
  TO: {
    base: (r) => `${digits(r, 2)}${pick(r, ['01', '02', '03'])}${digits(r, 6)}`,
    dvs: (b) => String(dv11(b.slice(0, 2) + b.slice(4), W9)),
    sizes: { 11: 1 },
  },
}
export const IE_UFS = Object.keys(IE_RULES).sort()

/** Inscrição completa (só algarismos) a partir da base: SP intercala o 1º dígito na 9ª posição. */
function assemble(uf: string, base: string, dvs: string) {
  if (uf === 'SP') return base.slice(0, 8) + dvs[0] + base.slice(8) + dvs[1]
  return base + dvs
}

export function ieValue(r: Random, uf: string, invalid = false) {
  const rule = IE_RULES[uf] ?? IE_RULES.SP
  for (;;) {
    const base = rule.base(r)
    const dvs = rule.dvs(base)
    if (dvs === null) continue
    const ie = assemble(uf, base, dvs)
    return invalid ? ie.slice(0, -1) + bump(ie.slice(-1)) : ie
  }
}

/** Confere a inscrição numa UF: 'ok', 'dv' (dígito errado) ou 'formato' (tamanho ou prefixo não batem). */
export function ieCheck(uf: string, value: string): 'ok' | 'dv' | 'formato' {
  const rule = IE_RULES[uf]
  if (!rule) return 'formato'
  if (uf === 'SP' && /^P/i.test(value.trim())) {
    const ie = value.replace(/\D/g, '')
    if (ie.length !== 12) return 'formato'
    return (sum(ie.slice(0, 8), [1, 3, 4, 5, 6, 7, 8, 10]) % 11) % 10 === Number(ie[8]) ? 'ok' : 'dv'
  }
  const ie = value.replace(/\D/g, '')
  if (rule.alt?.(ie)) return 'ok'
  const size = rule.sizes[ie.length]
  if (!size) return 'formato'
  if (uf === 'SP') return spDigits(ie.slice(0, 8) + ie.slice(9, 11)) === ie ? 'ok' : 'dv'
  const base = ie.slice(0, -size)
  const dvs = uf === 'MG' ? mgDigits(base).dvs : uf === 'AM' ? amLenient(base) : rule.dvs(base) ?? baLenient(base)
  return dvs === ie.slice(-size) ? 'ok' : 'dv'
}
// Validação dos casos que a página não define: segue a regra usual (zero).
const amLenient = (b: string) => { const s = sum(b, W9); if (s < 11) return String((11 - s) % 10); const r = s % 11; return String(r <= 1 ? 0 : 11 - r) }
function baLenient(base: string) {
  const key = base.length === 6 ? base[0] : base[1]
  const mod = '0123458'.includes(key) ? 10 : 11
  const n = base.length
  const calc = (s: string, from: number) => { const r = sum(s, down(from, s.length)) % mod; return mod === 10 ? (r === 0 ? 0 : 10 - r) : r < 2 ? 0 : 11 - r }
  const last = calc(base, n + 1)
  return `${calc(base + last, n + 2)}${last}`
}

export function ieChecks(value: string, uf?: string): Check[] {
  const ufs = uf ? [uf] : IE_UFS
  const results = ufs.map((u) => [u, ieCheck(u, value)] as const)
  const passing = results.filter(([, result]) => result === 'ok').map(([u]) => u)
  if (passing.length) {
    const notes = passing.map((u) => IE_RULES[u].note).filter(Boolean) as string[]
    return [
      ok('Dígitos verificadores', `Conferem pela regra ${passing.length === 1 ? `de ${passing[0]}` : `de ${passing.join(', ')}`} (Sintegra).`),
      ...(uf ? [] : [ok('UF', passing.length === 1 ? passing[0] : `${passing.join(', ')}: informe a UF para decidir.`)]),
      ...notes.map((note) => warn('Ressalva', note)),
    ]
  }
  const wrongDigit = results.filter(([, result]) => result === 'dv').map(([u]) => u)
  if (wrongDigit.length) return [bad('Dígitos verificadores', `O formato bate com ${wrongDigit.join(', ')}, mas os dígitos não conferem.`)]
  return [bad('Formato', uf ? `Não tem o tamanho ou o prefixo de uma inscrição de ${uf}.` : 'Não tem o tamanho de nenhuma inscrição estadual.')]
}

// ---------- Chave de acesso (NF-e, NFC-e, CT-e, MDF-e) ----------

/** Códigos IBGE das UFs usados no cUF (MOC, tabela de UFs). */
export const UF_IBGE: Record<string, string> = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17', MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27',
  SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41', SC: '42', RS: '43', MS: '50', MT: '51', GO: '52', DF: '53',
}
export const DFE_MODELS: Record<string, string> = { 'NF-e': '55', 'NFC-e': '65', 'CT-e': '57', 'MDF-e': '58' }

/** DV da chave: valor ASCII − 48 (vale para o CNPJ alfanumérico), pesos 2 a 9 da direita; resto 0 ou 1 → 0. */
export function accessKeyDigit(base43: string) {
  const s = base43.toUpperCase().split('').reverse().reduce((t, c, i) => t + (c.charCodeAt(0) - 48) * (2 + (i % 8)), 0)
  const r = s % 11
  return r < 2 ? 0 : 11 - r
}

export function accessKey(r: Random, o: { uf: string; model: string; cnpj: string; today: Date; invalid?: boolean }) {
  const mod = DFE_MODELS[o.model] ?? '55'
  const back = int(r, 0, 11)
  const when = new Date(o.today.getFullYear(), o.today.getMonth() - back, 1)
  const aamm = `${String(when.getFullYear()).slice(2)}${String(when.getMonth() + 1).padStart(2, '0')}`
  const serie = String(int(r, 1, 99)).padStart(3, '0')
  const numero = String(int(r, 1, 999999)).padStart(9, '0')
  const tpEmis = mod === '65' ? pick(r, ['1', '1', '9']) : '1'
  let code = digits(r, 8)
  while (code === numero.slice(1)) code = digits(r, 8)
  const base = `${UF_IBGE[o.uf] ?? '35'}${aamm}${o.cnpj}${mod}${serie}${numero}${tpEmis}${code}`
  const dv = accessKeyDigit(base)
  return `${base}${o.invalid ? (dv + 1) % 10 : dv}`
}

export function accessKeyChecks(value: string): Check[] {
  const key = value.replace(/\s/g, '').toUpperCase()
  if (!/^\d{6}[A-Z0-9]{12}\d{26}$/.test(key)) return [bad('Formato', 'A chave tem 44 posições: só algarismos, exceto as 12 primeiras do CNPJ alfanumérico.')]
  const expected = accessKeyDigit(key.slice(0, 43))
  const uf = Object.entries(UF_IBGE).find(([, code]) => code === key.slice(0, 2))?.[0]
  const model = Object.entries(DFE_MODELS).find(([, code]) => code === key.slice(20, 22))?.[0]
  const month = Number(key.slice(4, 6))
  return [
    Number(key[43]) === expected ? ok('Dígitos verificadores', `Confere (${expected}).`) : bad('Dígitos verificadores', `Informado ${key[43]}, o certo é ${expected}.`),
    uf ? ok('UF', `${uf} (${key.slice(0, 2)})`) : warn('UF', `${key.slice(0, 2)} não é um código de UF do IBGE.`),
    month >= 1 && month <= 12 ? ok('Emissão', `${key.slice(4, 6)}/20${key.slice(2, 4)}`) : warn('Emissão', `Mês ${key.slice(4, 6)} não existe.`),
    ok('CNPJ/CPF', key.slice(6, 20)),
    model ? ok('Modelo', `${model} (${key.slice(20, 22)})`) : warn('Modelo', `${key.slice(20, 22)} não é NF-e, NFC-e, CT-e nem MDF-e.`),
    ok('Série e número', `${key.slice(22, 25)} · ${key.slice(25, 34)}`),
    ok('Tipo de emissão', key[34]),
  ]
}

// ---------- GS1 ----------

export const GTIN_SIZES = [8, 12, 13, 14]
/** Prefixo 789 da GS1 Brasil (não conferido em fonte oficial nesta rodada) nos códigos de 13 posições ou mais. */
export function gs1Value(r: Random, kind: 'GTIN' | 'SSCC' | 'GLN', size = 13, invalid = false) {
  const body = kind === 'SSCC' ? `${int(r, 0, 9)}789${digits(r, 13)}`
    : kind === 'GLN' ? `789${digits(r, 9)}`
      : size === 14 ? `${int(r, 1, 8)}789${digits(r, 9)}` : size === 13 ? `789${digits(r, 9)}` : digits(r, size - 1)
  const dv = gs1Digit(body)
  return `${body}${invalid ? (dv + 1) % 10 : dv}`
}

export function gs1Checks(value: string): Check[] {
  const code = value.replace(/[\s-]/g, '')
  const kind = code.length === 18 ? 'SSCC' : code.length === 8 ? 'GTIN-8' : code.length === 12 ? 'GTIN-12 (UPC-A)' : code.length === 13 ? 'GTIN-13 ou GLN' : code.length === 14 ? 'GTIN-14' : ''
  if (!/^\d+$/.test(code) || !kind) return [bad('Formato', 'GS1 usa 8, 12, 13 ou 14 algarismos (GTIN e GLN) ou 18 (SSCC).')]
  const expected = gs1Digit(code.slice(0, -1))
  return [
    ok('Tipo', kind),
    Number(code.slice(-1)) === expected ? ok('Dígito verificador', `Confere (${expected}).`) : bad('Dígito verificador', `Informado ${code.slice(-1)}, o certo é ${expected}.`),
  ]
}

// ---------- PIX ----------

const alnum = (r: Random, n: number) => Array.from({ length: n }, () => pick(r, [...ALNUM])).join('')

/** EndToEndId: E + ISPB (8) + data e hora UTC AAAAMMDDHHMM + 11 caracteres. A divisão das partes vem do exemplo da API Pix. */
export function endToEndId(r: Random, today: Date, invalid = false) {
  const when = new Date(today.getTime() - int(r, 0, 30 * 24 * 60) * 60000)
  const stamp = `${when.getUTCFullYear()}${String(when.getUTCMonth() + 1).padStart(2, '0')}${String(when.getUTCDate()).padStart(2, '0')}${String(when.getUTCHours()).padStart(2, '0')}${String(when.getUTCMinutes()).padStart(2, '0')}`
  const id = `E${digits(r, 8)}${stamp}${alnum(r, 11)}`
  if (!invalid) return id
  return pick(r, [id.slice(0, 31), `${id.slice(0, 13)}13${id.slice(15)}`, `${id.slice(0, 20)}-${id.slice(21)}`])
}

export function txid(r: Random, invalid = false) {
  if (!invalid) return alnum(r, int(r, 26, 35))
  return pick(r, [alnum(r, 25), alnum(r, 36), `${alnum(r, 20)}-${alnum(r, 9)}`])
}

export function pixIdChecks(value: string): Check[] {
  const id = value.trim()
  if (/^[ED]/.test(id) && id.length >= 30 && id.length <= 34) {
    const kind = id[0] === 'E' ? 'EndToEndId' : 'Id de devolução (rtrId)'
    if (!/^[a-zA-Z0-9]{32}$/.test(id)) return [ok('Tipo', kind), bad('Formato', 'Precisa de 32 caracteres, só letras e algarismos.')]
    const [y, m, d, h, mi] = [id.slice(9, 13), id.slice(13, 15), id.slice(15, 17), id.slice(17, 19), id.slice(19, 21)].map(Number)
    const date = new Date(Date.UTC(y, m - 1, d, h, mi))
    const real = /^\d{12}$/.test(id.slice(9, 21)) && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && h < 24 && mi < 60
    return [
      ok('Tipo', kind),
      /^\d{8}$/.test(id.slice(1, 9)) ? ok('ISPB', id.slice(1, 9)) : warn('ISPB', 'As 8 posições depois da letra deveriam ser algarismos.'),
      real ? ok('Data e hora (UTC)', `${id.slice(15, 17)}/${id.slice(13, 15)}/${id.slice(9, 13)} ${id.slice(17, 19)}:${id.slice(19, 21)}`) : warn('Data e hora (UTC)', `${id.slice(9, 21)} não é uma data e hora que existe.`),
    ]
  }
  if (!/^[a-zA-Z0-9]+$/.test(id)) return [ok('Tipo', 'txid'), bad('Formato', 'O txid aceita só letras e algarismos.')]
  return [ok('Tipo', 'txid'), id.length >= 26 && id.length <= 35 ? ok('Tamanho', `${id.length} caracteres (cobrança: 26 a 35).`) : warn('Tamanho', `${id.length} caracteres: a cobrança pede de 26 a 35.`)]
}
