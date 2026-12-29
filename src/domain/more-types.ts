// Tipos de rede, documentos brasileiros, cartão, tempo, pessoa jurídica e produto da Massa Personalizada.
// Regras de dígito: PIS (pesos 3298765432), título de eleitor (módulo 11, Res. TSE 20.132/1998), CNS (soma
// ponderada 15..1 divisível por 11), RENAVAM (pesos 3298765432), EAN-13/ISBN-13 (GS1). Onde não há regra
// oficial publicada, o comentário da função diz de onde veio.
import { ACTIVITY, PREFIX } from './company.ts'
import { mod11LeftDigit } from './check-digits.ts'
import { eanCheck } from './symbols.ts'

type Random = () => number
const int = (r: Random, a: number, b: number) => a + Math.floor(r() * (b - a + 1))
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const digits = (r: Random, n: number) => Array.from({ length: n }, () => int(r, 0, 9)).join('')
const pad = (n: number) => String(n).padStart(2, '0')
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const letters = (r: Random, n: number) => Array.from({ length: n }, () => pick(r, [...LETTERS])).join('')
const hex = (r: Random, n: number) => Array.from({ length: n }, () => pick(r, [...'0123456789abcdef'])).join('')
const bump = (d: string) => String((Number(d) + 1) % 10)

export const pisDigit = (base: string) => mod11LeftDigit(base, [3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
export const renavamDigit = (base: string) => mod11LeftDigit(base, [3, 2, 9, 8, 7, 6, 5, 4, 3, 2])

/** Códigos de UF do título de eleitor (TSE): 01 SP ... 28 exterior. */
export const TITULO_UF = ['SP', 'MG', 'RJ', 'RS', 'BA', 'PR', 'CE', 'PE', 'SC', 'GO', 'MA', 'PB', 'PA', 'ES', 'PI', 'RN', 'AL', 'MT', 'MS', 'DF', 'SE', 'AM', 'RO', 'AC', 'AP', 'RR', 'TO', 'ZZ']

/**
 * Título de eleitor: 8 dígitos sequenciais, 2 de UF e 2 verificadores em módulo 11 (Res. TSE 20.132/1998).
 * Os pesos (2 a 9; depois 7, 8, 9) e a exceção de SP e MG (resto 0 vira 1) vêm dos validadores públicos.
 */
export function tituloDigits(seq: string, uf: string) {
  const fix = (rest: number) => (rest === 10 ? 0 : rest === 0 && (uf === '01' || uf === '02') ? 1 : rest)
  const first = fix(seq.split('').reduce((sum, d, i) => sum + Number(d) * (i + 2), 0) % 11)
  const second = fix((Number(uf[0]) * 7 + Number(uf[1]) * 8 + first * 9) % 11)
  return `${first}${second}`
}

/** CNS: 15 dígitos, começa com 1, 2, 7, 8 ou 9, soma dos dígitos com pesos 15 a 1 divisível por 11. */
export const cnsValid = (value: string) =>
  /^[12789]\d{14}$/.test(value) && value.split('').reduce((sum, d, i) => sum + Number(d) * (15 - i), 0) % 11 === 0

export const isbnValid = (value: string) => {
  const clean = value.replace(/[-\s]/g, '').toUpperCase()
  if (/^97[89]\d{10}$/.test(clean)) return eanCheck(clean.slice(0, 12)) === Number(clean[12])
  if (/^\d{9}[\dX]$/.test(clean)) {
    const sum = clean.split('').reduce((total, d, i) => total + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
    return sum % 11 === 0
  }
  return false
}

export const ipv4Valid = (value: string) => /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(value)
export function ipv6Valid(value: string) {
  const parts = value.split('::')
  if (parts.length > 2) return false
  const groups = parts.flatMap((part) => (part ? part.split(':') : []))
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))) return false
  return parts.length === 2 ? groups.length < 8 : groups.length === 8
}
export const macValid = (value: string) => /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(value)
export const domainValid = (value: string) => value.length <= 253 && /^(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,}$/i.test(value)
export function urlValid(value: string) {
  try {
    const url = new URL(value)
    return /^https?:$/.test(url.protocol) && domainValid(url.hostname) && !/\s/.test(value)
  } catch {
    return false
  }
}

const CARGOS = ['Analista de Sistemas', 'Gerente de Projetos', 'Assistente Administrativo', 'Engenheira de Software', 'Coordenador de Vendas', 'Analista de Qualidade', 'Auxiliar Financeiro', 'Diretora Comercial', 'Técnico de Suporte', 'Designer de Produto']
export const GENEROS = ['Feminino', 'Masculino', 'Não binário', 'Prefiro não informar']
export const ESTADOS_CIVIS = ['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União estável', 'Separado(a)']
const SUFFIX = ['Ltda', 'S.A.', 'ME', 'EIRELI']
const WORDS = ['produto', 'novidade', 'oferta', 'pedido', 'cliente', 'catalogo', 'contato', 'servico', 'ajuda', 'blog']

export const MORE_TYPES = [
  'URL', 'Domínio', 'IPv4', 'IPv6', 'Endereço MAC', 'Porta', 'Slug',
  'PIS/PASEP/NIS', 'Título de eleitor', 'CNS (Cartão SUS)', 'RENAVAM', 'Placa', 'Passaporte',
  'CVV', 'Validade (MM/AA)', 'Hora',
  'Razão social', 'Nome fantasia', 'Cargo', 'Gênero', 'Estado civil',
  'EAN-13', 'ISBN',
] as const

/** Valor de um tipo deste arquivo; `null` quando o tipo é de outro lugar. */
export function moreCell(type: string, bad: boolean, r: Random, index: number, today: Date): string | null {
  const domain = () => `${fold(pick(r, PREFIX)).replace(/[^a-z0-9]+/g, '')}${fold(pick(r, ACTIVITY)[1])}.com.br`
  switch (type) {
    case 'URL':
      return bad ? pick(r, [`www.${domain()}`, `https//${domain()}`, `https://${domain()} /${pick(r, WORDS)}`, 'https://']) : `https://www.${domain()}/${pick(r, WORDS)}`
    case 'Domínio':
      return bad ? pick(r, [`-${domain()}`, domain().replace('.com.br', ''), `${pick(r, WORDS)} ${domain()}`]) : domain()
    case 'IPv4': {
      // Faixas privadas e de documentação (RFC 1918 e RFC 5737): nunca aponta para um servidor real.
      if (bad) return pick(r, [`256.${int(r, 0, 255)}.${int(r, 0, 255)}.${int(r, 0, 255)}`, `192.168.${int(r, 0, 255)}`, `10.0.0.${int(r, 300, 999)}`])
      return pick(r, [`192.0.2.${int(r, 1, 254)}`, `198.51.100.${int(r, 1, 254)}`, `203.0.113.${int(r, 1, 254)}`, `10.${int(r, 0, 255)}.${int(r, 0, 255)}.${int(r, 1, 254)}`, `192.168.${int(r, 0, 255)}.${int(r, 1, 254)}`])
    }
    case 'IPv6': {
      // Prefixo de documentação 2001:db8::/32 (RFC 3849).
      const groups = ['2001', 'db8', ...Array.from({ length: 6 }, () => hex(r, 4))]
      if (bad) return index % 2 ? [...groups, hex(r, 4)].join(':') : groups.join(':').replace(/.$/, 'g')
      return groups.join(':')
    }
    case 'Endereço MAC': {
      // Primeiro octeto 02: endereço administrado localmente, sem fabricante real.
      const octets = ['02', ...Array.from({ length: 5 }, () => hex(r, 2))]
      return bad ? (index % 2 ? octets.slice(0, 5).join(':') : `${octets.slice(0, 5).join(':')}:zz`) : octets.join(':').toUpperCase()
    }
    case 'Porta':
      return String(bad ? pick(r, [0, 65536, 70000, -1]) : int(r, 1024, 65535))
    case 'Slug': {
      const words = [pick(r, WORDS), pick(r, WORDS), String(int(r, 1, 999))]
      return bad ? pick(r, [`${words[0]} ${words[1]}`, `Promoção-${words[1]}`, `${words[0]}--${words[1]}-`]) : words.join('-')
    }
    case 'PIS/PASEP/NIS': {
      const base = digits(r, 10)
      const dv = bad ? (pisDigit(base) + 1) % 10 : pisDigit(base)
      return `${base.slice(0, 3)}.${base.slice(3, 8)}.${base.slice(8)}-${dv}`
    }
    case 'Título de eleitor': {
      const seq = digits(r, 8)
      const uf = pad(int(r, 1, 28))
      const dv = tituloDigits(seq, uf)
      return `${seq.slice(0, 4)} ${seq.slice(4)} ${uf}${bad ? dv[0] + bump(dv[1]) : dv}`
    }
    case 'CNS (Cartão SUS)': {
      for (;;) {
        const head = String(int(r, 7, 9)) + digits(r, 13)
        const sum = head.split('').reduce((total, d, i) => total + Number(d) * (15 - i), 0)
        const last = (11 - (sum % 11)) % 11
        if (last === 10) continue
        const cns = head + (bad ? bump(String(last)) : last)
        return `${cns.slice(0, 3)} ${cns.slice(3, 7)} ${cns.slice(7, 11)} ${cns.slice(11)}`
      }
    }
    case 'RENAVAM': {
      const base = digits(r, 10)
      return base + (bad ? (renavamDigit(base) + 1) % 10 : renavamDigit(base))
    }
    case 'Placa':
      if (bad) return pick(r, [`${letters(r, 2)}${digits(r, 1)}${letters(r, 1)}${digits(r, 3)}`, `${digits(r, 4)}-${letters(r, 3)}`, `${letters(r, 3)}-${digits(r, 3)}`])
      return index % 3 === 2 ? `${letters(r, 3)}-${digits(r, 4)}` : `${letters(r, 3)}${digits(r, 1)}${letters(r, 1)}${digits(r, 2)}`
    case 'Passaporte':
      // Passaporte brasileiro: 2 letras e 6 dígitos. Sem dígito verificador público: só o formato.
      return bad ? pick(r, [`${letters(r, 1)}${digits(r, 6)}`, `${letters(r, 2)}${digits(r, 4)}`, digits(r, 8)]) : `${letters(r, 2)}${digits(r, 6)}`
    case 'CVV':
      return bad ? pick(r, [digits(r, 2), `${digits(r, 2)}A`, digits(r, 5)]) : digits(r, 3)
    case 'Validade (MM/AA)': {
      const year = today.getFullYear() % 100
      if (bad) return index % 2 ? `13/${pad(year + 2)}` : `${pad(int(r, 1, 12))}/${pad(year - int(r, 1, 3))}`
      return `${pad(int(r, 1, 12))}/${pad(year + int(r, 1, 6))}`
    }
    case 'Hora':
      return bad ? pick(r, ['25:00', `${pad(int(r, 0, 23))}:61`, '7h30']) : `${pad(int(r, 0, 23))}:${pad(int(r, 0, 59))}`
    case 'Razão social': {
      if (bad) return ''
      const [activity] = pick(r, ACTIVITY)
      return `${pick(r, PREFIX)} ${activity} ${pick(r, SUFFIX)}`
    }
    case 'Nome fantasia':
      return bad ? '' : `${pick(r, PREFIX)} ${pick(r, ACTIVITY)[1]}`
    case 'Cargo':
      return bad ? '' : pick(r, CARGOS)
    case 'Gênero':
      return bad ? pick(r, ['', 'Outro valor']) : pick(r, GENEROS)
    case 'Estado civil':
      return bad ? pick(r, ['', 'Noivo(a)']) : pick(r, ESTADOS_CIVIS)
    case 'EAN-13': {
      // Prefixo 789: GS1 Brasil.
      const base = `789${digits(r, 9)}`
      const dv = eanCheck(base)
      return base + (bad ? (dv + 1) % 10 : dv)
    }
    case 'ISBN': {
      // 978-65: prefixo do Brasil na agência ISBN.
      const base = `97865${digits(r, 7)}`
      const dv = eanCheck(base)
      return base + (bad ? (dv + 1) % 10 : dv)
    }
    default:
      return null
  }
}
