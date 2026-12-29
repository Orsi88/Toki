// Validar: documentos brasileiros (Pessoais) e formatos de rede e produto (Estruturados).
import { TITULO_UF, cnsValid, domainValid, ipv4Valid, ipv6Valid, isbnValid, macValid, pisDigit, renavamDigit, tituloDigits, urlValid } from '../more-types.ts'
import { bad, ok, warn, type Check } from './verdict.ts'

const only = (value: string) => value.replace(/\D/g, '')
const size = (value: string, n: number, name: string): Check | null => {
  if (/[^\d\s./-]/.test(value)) return bad('Caracteres', 'Tem caracteres além de dígitos, espaço, ponto e hífen.')
  const length = only(value).length
  return length === n ? null : bad('Tamanho', `${length} dígitos; o ${name} tem ${n}.`)
}

export function pisChecks(value: string): Check[] {
  const wrong = size(value, 11, 'PIS/PASEP/NIS')
  if (wrong) return [wrong]
  const d = only(value)
  const dv = pisDigit(d.slice(0, 10))
  return [dv === Number(d[10]) ? ok('Dígitos verificadores', 'Confere (pesos 3, 2, 9, 8, 7, 6, 5, 4, 3, 2).') : bad('Dígitos verificadores', `O certo seria ${dv}.`)]
}

export function tituloChecks(value: string): Check[] {
  const wrong = size(value, 12, 'título de eleitor')
  if (wrong) return [wrong]
  const d = only(value)
  const code = Number(d.slice(8, 10))
  const uf = TITULO_UF[code - 1]
  if (!uf) return [bad('UF', `Código ${d.slice(8, 10)} não existe (vai de 01 a 28).`)]
  const dv = tituloDigits(d.slice(0, 8), d.slice(8, 10))
  return [
    ok('UF', uf === 'ZZ' ? 'Exterior (28).' : `${uf} (${d.slice(8, 10)}).`),
    dv === d.slice(10) ? ok('Dígitos verificadores', 'Conferem (módulo 11; pesos dos validadores públicos).') : bad('Dígitos verificadores', `Seriam ${dv}.`),
  ]
}

export function cnsChecks(value: string): Check[] {
  const wrong = size(value, 15, 'CNS')
  if (wrong) return [wrong]
  const d = only(value)
  if (!/^[12789]/.test(d)) return [bad('Início', `Começa com ${d[0]}; o CNS começa com 1, 2 (definitivo) ou 7, 8, 9 (provisório).`)]
  return [
    ok('Tipo', /^[12]/.test(d) ? 'Definitivo (começa com 1 ou 2).' : 'Provisório (começa com 7, 8 ou 9).'),
    cnsValid(d) ? ok('Soma ponderada', 'Divisível por 11.') : bad('Soma ponderada', 'Não é divisível por 11.'),
  ]
}

export function renavamChecks(value: string): Check[] {
  const wrong = size(value, 11, 'RENAVAM')
  if (wrong) return [wrong]
  const d = only(value)
  const dv = renavamDigit(d.slice(0, 10))
  return [dv === Number(d[10]) ? ok('Dígitos verificadores', 'Confere (pesos 3, 2, 9, 8, 7, 6, 5, 4, 3, 2; regra dos validadores públicos).') : bad('Dígitos verificadores', `O certo seria ${dv}.`)]
}

export function placaChecks(value: string): Check[] {
  const clean = value.trim().toUpperCase()
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(clean)) return [ok('Padrão', 'Mercosul (AAA9A99).')]
  if (/^[A-Z]{3}-?\d{4}$/.test(clean)) return [ok('Padrão', 'Antigo (AAA-9999).'), warn('Conversão', `No Mercosul seria ${clean.replace('-', '').replace(/^([A-Z]{3}\d)(\d)/, (_, a, b) => a + 'ABCDEFGHIJ'[Number(b)])}.`)]
  return [bad('Padrão', 'Nem Mercosul (AAA9A99) nem antigo (AAA-9999).')]
}

export function passaporteChecks(value: string): Check[] {
  return /^[A-Z]{2}\d{6}$/.test(value.trim().toUpperCase())
    ? [ok('Formato', '2 letras e 6 dígitos (passaporte brasileiro). Não há dígito verificador público.')]
    : [bad('Formato', 'O passaporte brasileiro tem 2 letras e 6 dígitos, como AB123456.')]
}

export function webChecks(value: string, kind: string): Check[] {
  const v = value.trim()
  if (kind === 'URL') return urlValid(v) ? [ok('Esquema', new URL(v).protocol.replace(':', '')), ok('Host', new URL(v).hostname)] : [bad('URL', 'Precisa de http:// ou https://, um domínio válido e nenhum espaço.')]
  if (kind === 'Domínio') return domainValid(v) ? [ok('Domínio', `${v.split('.').length} partes; termina em .${v.split('.').pop()}.`)] : [bad('Domínio', 'Partes de letras, números e hífen (sem hífen nas pontas), separadas por ponto, com terminação de 2 letras ou mais.')]
  if (kind === 'IP') {
    if (ipv4Valid(v)) return [ok('Versão', 'IPv4'), /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(v) ? ok('Faixa', 'Privada (RFC 1918).') : /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(v) ? ok('Faixa', 'Documentação (RFC 5737).') : ok('Faixa', 'Pública.')]
    if (ipv6Valid(v)) return [ok('Versão', 'IPv6'), /^2001:0?db8:/i.test(v) ? ok('Faixa', 'Documentação (RFC 3849).') : ok('Faixa', v.includes('::') ? 'Forma abreviada (::).' : 'Forma completa.')]
    return [bad('IP', 'Não é IPv4 (4 partes de 0 a 255) nem IPv6 (8 grupos hexadecimais, ou abreviado com ::).')]
  }
  if (kind === 'MAC') return macValid(v) ? [ok('Formato', `6 pares hexadecimais separados por "${v[2]}".`), Number.parseInt(v.slice(0, 2), 16) & 2 ? ok('Origem', 'Administrado localmente.') : ok('Origem', 'Do fabricante (OUI).')] : [bad('Formato', '6 pares hexadecimais separados por ":" ou "-".')]
  if (kind === 'ISBN') return isbnValid(v) ? [ok('ISBN', `${v.replace(/[-\s]/g, '').length === 13 ? 'ISBN-13' : 'ISBN-10'} com dígito verificador certo.`)] : [bad('ISBN', 'Tamanho ou dígito verificador errado.')]
  return []
}

export function detectWeb(value: string) {
  const v = value.trim()
  if (/^https?:\/\//i.test(v)) return 'URL'
  if (/^[\d.]+$/.test(v) && v.split('.').length === 4) return 'IP'
  if (/^[0-9a-f]{2}([:-][0-9a-f]{2}){5}$/i.test(v)) return 'MAC'
  if (/^[0-9a-f:]+$/i.test(v) && v.includes(':')) return 'IP'
  if (/^97[89][\d-]{10,14}$/.test(v)) return 'ISBN'
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v)) return 'Domínio'
  return null
}
