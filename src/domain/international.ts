// Tipos internacionais (lote C). Tabelas em src/data (npm run tabelas); idioma e fuso vêm do próprio navegador (Intl/CLDR).
// Regras de dígito conferidas recalculando o exemplo publicado de cada formato (ver tests/international.test.ts).
import iban from '../data/iban.json'
import moedas from '../data/moedas.json'
import paises from '../data/paises.json'
import telefones from '../data/telefones.json'
import { luhnDigit, mod97, mod97Digits } from './check-digits.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const DIGITS = '0123456789'
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const chars = (r: Random, set: string, n: number) => Array.from({ length: n }, () => set[Math.floor(r() * set.length)]).join('')
/** Troca o caractere da posição i por outro do mesmo tipo (dígito por dígito), para quebrar o verificador. */
const bump = (text: string, i: number) => text.slice(0, i) + (/\d/.test(text[i]) ? String((Number(text[i]) + 1) % 10) : text[i] === 'Z' ? 'A' : String.fromCharCode(text.charCodeAt(i) + 1)) + text.slice(i + 1)
const letterValue = (c: string) => (/\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55)

export const INTL_TYPES = ['IBAN', 'BIC/SWIFT', 'LEI', 'ISIN', 'CUSIP', 'SEDOL', 'VIN', 'Contêiner (ISO 6346)', 'ABA (EUA)', 'CLABE (México)',
  'Rastreio postal (UPU S10)', 'País (ISO 3166)', 'Moeda (ISO 4217)', 'Idioma (ISO 639)', 'Fuso horário', 'Telefone internacional'] as const

// ---------- Tabelas ----------
const IBAN = new Map(iban.itens as [string, string][])
export const IBAN_COUNTRIES = [...IBAN.keys()]
const COUNTRIES = paises.itens as [string, string, string][]
const ALPHA2 = new Map(COUNTRIES.map((c) => [c[0], c]))
const ALPHA3 = new Map(COUNTRIES.map((c) => [c[1], c]))
const NUMERIC = new Map(COUNTRIES.map((c) => [c[2], c]))
const CURRENCIES = moedas.itens as [string, string, number | null, string][]
const CURRENCY = new Map(CURRENCIES.map((c) => [c[0], c]))
const CURRENCY_NUM = new Map(CURRENCIES.map((c) => [c[1], c]))
const PHONES = telefones.itens as [string, string, number[], string][]
export const PHONE_COUNTRIES = PHONES.map(([id]) => id)
const PHONE_BY_CODE = new Map<string, [string, string, number[], string][]>()
for (const phone of PHONES) PHONE_BY_CODE.set(phone[1], [...(PHONE_BY_CODE.get(phone[1]) ?? []), phone])

const regionName = new Intl.DisplayNames(['pt-BR'], { type: 'region', fallback: 'none' })
const languageName = new Intl.DisplayNames(['pt-BR'], { type: 'language', fallback: 'none' })
const currencyName = new Intl.DisplayNames(['pt-BR'], { type: 'currency', fallback: 'none' })
export const countryName = (alpha2: string) => regionName.of(alpha2) ?? alpha2

/** Países que a coluna pode fixar, por tipo, em ordem alfabética do nome; e as formas do código para País, Moeda e Idioma. */
export function countriesFor(type: string) {
  const codes = type === 'IBAN' ? IBAN_COUNTRIES : type === 'Telefone internacional' ? PHONE_COUNTRIES : COUNTRIES.map(([a2]) => a2)
  return codes.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
export const ISO_FORMATS: Record<string, string[]> = { 'País (ISO 3166)': ['Alfa-2', 'Alfa-3', 'Numérico', 'Nome'], 'Moeda (ISO 4217)': ['Alfa-3', 'Numérico'], 'Idioma (ISO 639)': ['Código', 'Com país'] }

let languages: string[] | undefined
/** Códigos ISO 639-1 que o navegador conhece (CLDR): as 676 combinações de duas letras, menos as que ele não nomeia ou troca por outra. */
export function languageCodes() {
  if (!languages) {
    languages = []
    for (const a of 'abcdefghijklmnopqrstuvwxyz') for (const b of 'abcdefghijklmnopqrstuvwxyz') {
      const code = a + b
      try { if (languageName.of(code) && new Intl.Locale(code).language === code) languages.push(code) } catch { /* código malformado */ }
    }
  }
  return languages
}
let zones: string[] | undefined
const timeZones = () => (zones ??= Intl.supportedValuesOf('timeZone'))
const zoneExists = (zone: string) => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false } }

export const INTL_TABLES = { iban: `${iban.registro} (SWIFT), ${iban.baixado}`, paises: `ONU M49, ${paises.baixado}`, moedas: `SIX, publicada em ${moedas.publicado}`, telefones: `libphonenumber, ${telefones.baixado}` }

// ---------- Algoritmos ----------
/** IBAN: BBAN gerado pela notação do registro (4!n, 3!a, 12!c...). */
function bbanOf(r: Random, spec: string) {
  return [...spec.matchAll(/(\d+)!([nace])/g)].map(([, size, kind]) => chars(r, kind === 'n' ? DIGITS : kind === 'a' ? LETTERS : kind === 'c' ? DIGITS + LETTERS : ' ', Number(size))).join('')
}
const bbanPattern = (spec: string) => new RegExp(`^${[...spec.matchAll(/(\d+)!([nace])/g)].map(([, size, kind]) => `${kind === 'n' ? '\\d' : kind === 'a' ? '[A-Z]' : kind === 'c' ? '[A-Za-z0-9]' : ' '}{${size}}`).join('')}$`)
export const ibanCheck = (country: string, bban: string) => mod97Digits(`${bban}${country}`)
/** ISIN: letras viram 10 a 35 e o resultado passa pelo Luhn. */
export const isinDigit = (base11: string) => luhnDigit(base11.split('').map(letterValue).join(''))
/** CUSIP: "Double Add Double" sobre 8 caracteres (A=10, * = 36, @ = 37, # = 38). */
export function cusipDigit(base8: string) {
  const sum = base8.split('').reduce((total, c, i) => {
    let v = c === '*' ? 36 : c === '@' ? 37 : c === '#' ? 38 : letterValue(c)
    if (i % 2 === 1) v *= 2
    return total + Math.floor(v / 10) + (v % 10)
  }, 0)
  return (10 - (sum % 10)) % 10
}
/** SEDOL: pesos 1, 3, 1, 7, 3, 9; letra vale 9 + posição no alfabeto (B = 11). */
export const sedolDigit = (base6: string) => (10 - (base6.split('').reduce((sum, c, i) => sum + letterValue(c) * [1, 3, 1, 7, 3, 9][i], 0) % 10)) % 10
const VIN_VALUES: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]
/** VIN (ISO 3779 / 49 CFR 565): o 9º caractere; resto 10 vira X. */
export function vinDigit(vin: string) {
  const rest = vin.toUpperCase().split('').reduce((sum, c, i) => sum + (/\d/.test(c) ? Number(c) : VIN_VALUES[c] ?? 0) * VIN_WEIGHTS[i], 0) % 11
  return rest === 10 ? 'X' : String(rest)
}
/** ISO 6346: letras de 10 em diante pulando múltiplos de 11; valor × 2^posição; soma mod 11 (10 vira 0). */
const containerValue = (c: string) => { if (/\d/.test(c)) return Number(c); let v = 10 + (c.charCodeAt(0) - 65); v += Math.floor((v - 1) / 10); return v }
export const containerDigit = (base10: string) => (base10.split('').reduce((sum, c, i) => sum + containerValue(c) * 2 ** i, 0) % 11) % 10
/** ABA: 3(d1+d4+d7) + 7(d2+d5+d8) + (d3+d6+d9) múltiplo de 10. */
const abaSum = (digits: string) => digits.split('').reduce((sum, d, i) => sum + Number(d) * [3, 7, 1][i % 3], 0)
export const abaDigit = (base8: string) => (10 - (abaSum(base8) % 10)) % 10
/** CLABE: pesos 3, 7, 1; cada produto mod 10; (10 − soma mod 10) mod 10. */
export const clabeDigit = (base17: string) => (10 - (base17.split('').reduce((sum, d, i) => sum + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0) % 10)) % 10
/** UPU S10: pesos 8 6 4 2 3 5 9 7; 11 − resto (10 vira 0, 11 vira 5). Regra usual, sem fonte oficial lida. */
export function s10Digit(serial8: string) {
  const dv = 11 - (serial8.split('').reduce((sum, d, i) => sum + Number(d) * [8, 6, 4, 2, 3, 5, 9, 7][i], 0) % 11)
  return dv === 10 ? 0 : dv === 11 ? 5 : dv
}

// ---------- Geração ----------
export type IntlOptions = { country?: string; isoFormat?: string }
const ABA_PREFIXES = [...Array.from({ length: 13 }, (_, i) => i), ...Array.from({ length: 12 }, (_, i) => 21 + i), ...Array.from({ length: 12 }, (_, i) => 61 + i), 80]
const VIN_CHARS = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ'
const VIN_YEARS = 'ABCDEFGHJKLMNPRSTVWXY123456789'

/** Valor de um tipo deste arquivo; `null` quando o tipo é de outro lugar. index escolhe a forma do inválido. */
export function intlCell(type: string, invalid: boolean, r: Random, index: number, options: IntlOptions = {}): string | null {
  const wrongOf = <T,>(list: T[]) => list[index % list.length]
  switch (type) {
    case 'IBAN': {
      const country = options.country && IBAN.has(options.country) ? options.country : pick(r, IBAN_COUNTRIES)
      const bban = bbanOf(r, IBAN.get(country)!)
      const value = `${country}${ibanCheck(country, bban)}${bban}`
      return invalid ? wrongOf([bump(value, 3), value.slice(0, -1), `ZZ${value.slice(2)}`]) : value
    }
    case 'BIC/SWIFT': {
      const country = options.country && ALPHA2.has(options.country) ? options.country : pick(r, COUNTRIES)[0]
      const value = `${chars(r, LETTERS, 4)}${country}${chars(r, LETTERS + '23456789', 1)}${chars(r, 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789', 1)}${r() < 0.5 ? '' : r() < 0.5 ? 'XXX' : chars(r, LETTERS + DIGITS, 3)}`
      return invalid ? wrongOf([value.slice(0, 7), `${value.slice(0, 4)}ZZ${value.slice(6)}`, `${value}1`]) : value
    }
    case 'LEI': {
      const base = chars(r, DIGITS + LETTERS, 4) + chars(r, DIGITS + LETTERS, 14)
      const value = base + mod97Digits(base)
      return invalid ? wrongOf([bump(value, 19), value.slice(0, 19)]) : value
    }
    case 'ISIN': {
      const base = `${pick(r, ['BR', 'US', 'GB', 'DE', 'FR', 'JP', 'LU', 'IE'])}${chars(r, DIGITS + LETTERS, 9)}`
      const value = base + isinDigit(base)
      return invalid ? wrongOf([bump(value, 11), value.slice(0, 11)]) : value
    }
    case 'CUSIP': {
      const base = chars(r, DIGITS, 3) + chars(r, DIGITS + LETTERS, 3) + chars(r, DIGITS, 2)
      const value = base + cusipDigit(base)
      return invalid ? wrongOf([bump(value, 8), value.slice(0, 8)]) : value
    }
    case 'SEDOL': {
      const base = chars(r, DIGITS + 'BCDFGHJKLMNPQRSTVWXYZ', 6)
      const value = base + sedolDigit(base)
      return invalid ? wrongOf([bump(value, 6), `${value.slice(0, 2)}A${value.slice(3, 6)}${sedolDigit(`${value.slice(0, 2)}A${value.slice(3, 6)}`)}`]) : value
    }
    case 'VIN': {
      const raw = chars(r, VIN_CHARS, 8) + '0' + pick(r, [...VIN_YEARS]) + chars(r, VIN_CHARS, 1) + chars(r, DIGITS, 6)
      const value = raw.slice(0, 8) + vinDigit(raw) + raw.slice(9)
      const other = value[8] === 'X' ? '0' : value[8] === '9' ? 'X' : String(Number(value[8]) + 1)
      return invalid ? wrongOf([value.slice(0, 8) + other + value.slice(9), `${value.slice(0, 3)}O${value.slice(4)}`, value.slice(0, 16)]) : value
    }
    case 'Contêiner (ISO 6346)': {
      const base = chars(r, LETTERS, 3) + pick(r, ['U', 'U', 'U', 'J', 'Z']) + chars(r, DIGITS, 6)
      const value = base + containerDigit(base)
      return invalid ? wrongOf([bump(value, 10), `${value.slice(0, 3)}X${value.slice(4)}`]) : value
    }
    case 'ABA (EUA)': {
      const base = String(pick(r, ABA_PREFIXES)).padStart(2, '0') + chars(r, DIGITS, 6)
      const value = base + abaDigit(base)
      return invalid ? wrongOf([bump(value, 8), `9${value.slice(1, 8)}${abaDigit(`9${value.slice(1, 8)}`)}`]) : value
    }
    case 'CLABE (México)': {
      const base = chars(r, DIGITS, 17)
      const value = base + clabeDigit(base)
      return invalid ? wrongOf([bump(value, 17), value.slice(0, 17)]) : value
    }
    case 'Rastreio postal (UPU S10)': {
      const serial = chars(r, DIGITS, 8)
      const value = `${pick(r, ['RR', 'RB', 'CP', 'EE', 'LB', 'LX', 'UA', 'RA'])}${serial}${s10Digit(serial)}${options.country && ALPHA2.has(options.country) ? options.country : 'BR'}`
      return invalid ? wrongOf([value.slice(0, 10) + value.slice(11), `${value.slice(0, 11)}ZZ`, `12${value.slice(2)}`]) : value
    }
    case 'País (ISO 3166)': {
      const [a2, a3, num] = pick(r, COUNTRIES)
      const format = options.isoFormat ?? 'Alfa-2'
      if (invalid) return format === 'Alfa-3' ? wrongOf(['BRZ', 'XYZ', 'ZZZ']) : format === 'Numérico' ? wrongOf(['000', '999', '1000']) : format === 'Nome' ? wrongOf(['Brasilia', 'Estados Unidos da Europa', '']) : wrongOf(['ZZ', 'XX', 'B1', 'B'])
      return format === 'Alfa-3' ? a3 : format === 'Numérico' ? num : format === 'Nome' ? countryName(a2) : a2
    }
    case 'Moeda (ISO 4217)': {
      const [code, num] = pick(r, CURRENCIES)
      if (invalid) return wrongOf(options.isoFormat === 'Numérico' ? ['000', '999', '9860'] : ['BRR', 'EUD', 'RS$', 'US'])
      return options.isoFormat === 'Numérico' ? num : code
    }
    case 'Idioma (ISO 639)': {
      const code = pick(r, languageCodes())
      if (invalid) return wrongOf(['xx', 'zz', 'pt-BRA', 'p'])
      if (options.isoFormat !== 'Com país') return code
      // Com país: só pares que o CLDR reconhece de fato (pt-BR, en-US...); senão, o idioma sozinho.
      const regions = ['BR', 'PT', 'US', 'GB', 'ES', 'MX', 'AR', 'FR', 'CA', 'DE', 'IT', 'JP', 'CN']
      const region = pick(r, regions)
      return new Intl.Locale(`${code}-${region}`).maximize().language === code ? `${code}-${region}` : code
    }
    case 'Fuso horário':
      return invalid ? wrongOf(['America/Brasilia', 'GMT-3', 'Europe/Paris2', 'UTC-03:00']) : pick(r, timeZones())
    case 'Telefone internacional': {
      const [, code, lengths, example] = (options.country && PHONES.find(([id]) => id === options.country)) || pick(r, PHONES)
      // Mantém o começo do exemplo (o prefixo que faz dele um celular ou fixo daquele país) e sorteia o resto.
      const keep = Math.min(example.length - 2, Math.max(2, Math.ceil(example.length / 2)))
      const value = `+${code}${example.slice(0, keep)}${chars(r, DIGITS, example.length - keep)}`
      const longest = Math.max(...lengths)
      return invalid ? wrongOf([value + chars(r, DIGITS, Math.max(1, 16 - value.length + 1)), value.slice(1), `+${code}${chars(r, DIGITS, longest + 2)}`, `+999${example}`]) : value
    }
    default:
      return null
  }
}

// ---------- Validação ----------
const dv = (right: boolean, detail: string) => (right ? ok('Dígito verificador', 'Confere.') : bad('Dígito verificador', detail))
const shape = (right: boolean, detail: string) => (right ? null : [bad('Formato', detail)])

/** Confere um valor de um dos tipos internacionais. Só os com dígito ou tabela dão veredito; os outros mostram propriedades. */
export function intlChecks(kind: string, value: string): Check[] {
  const raw = value.trim()
  const compact = raw.replace(/[\s-]/g, '').toUpperCase()
  switch (kind) {
    case 'IBAN': {
      const country = compact.slice(0, 2)
      const spec = IBAN.get(country)
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) return [bad('Formato', 'IBAN: 2 letras do país, 2 dígitos de controle e o número da conta (BBAN).')]
      if (!spec) return [bad('Na tabela vigente', `${country} não usa IBAN (${iban.registro}).`)]
      const bban = compact.slice(4)
      const checks = [ok('País', `${countryName(country)} (${country})`), ok('Na tabela vigente', 'Sim')]
      checks.push(bbanPattern(spec).test(bban) ? ok('Formato do país', `${compact.length} caracteres (${spec}).`) : bad('Formato do país', `Em ${country} o BBAN segue ${spec} (${4 + [...spec.matchAll(/(\d+)!/g)].reduce((s, [, n]) => s + Number(n), 0)} caracteres no total); veio ${compact.length}.`))
      checks.push(dv(mod97(`${bban}${country}${compact.slice(2, 4)}`) === 1, `Pelo módulo 97, o controle seria ${ibanCheck(country, bban)}.`))
      return checks
    }
    case 'BIC/SWIFT': {
      const fail = shape(/^[A-Z0-9]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compact), 'O BIC tem 8 ou 11 caracteres: instituição (4), país (2), local (2) e agência (3, opcional).')
      if (fail) return fail
      const country = compact.slice(4, 6)
      return [
        /^[A-Z]{4}$/.test(compact.slice(0, 4)) ? ok('Instituição', compact.slice(0, 4)) : warn('Instituição', 'Com algarismos: a ISO 9362:2014 admite, mas BICs antigos só usam letras (não conferido na norma).'),
        ALPHA2.has(country) ? ok('País', `${countryName(country)} (${country})`) : bad('País', `${country} não é um país ISO 3166.`),
        compact[7] === '0' ? warn('Local', 'O "0" na 8ª posição indica um BIC de teste.') : ok('Local', compact.slice(6, 8)),
        ok('Agência', compact.length === 11 ? (compact.endsWith('XXX') ? 'XXX (sede)' : compact.slice(8)) : 'Sem agência (sede)'),
      ]
    }
    case 'LEI':
      return shape(/^[A-Z0-9]{18}\d{2}$/.test(compact), 'O LEI tem 20 caracteres: 18 letras ou algarismos e 2 dígitos de controle.')
        ?? [ok('Prefixo (LOU)', compact.slice(0, 4)), dv(mod97(compact) === 1, `Pelo MOD 97-10 (ISO 7064), o controle seria ${mod97Digits(compact.slice(0, 18))}.`)]
    case 'ISIN':
      return shape(/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(compact), 'O ISIN tem 12 caracteres: país (2), código nacional (9) e dígito.')
        ?? [ALPHA2.has(compact.slice(0, 2)) ? ok('País', `${countryName(compact.slice(0, 2))} (${compact.slice(0, 2)})`) : ['XS', 'EU', 'XA', 'XB', 'XC', 'XD'].includes(compact.slice(0, 2)) ? ok('País', `${compact.slice(0, 2)} (emissão internacional)`) : warn('País', `${compact.slice(0, 2)} não é um país ISO 3166.`),
          dv(isinDigit(compact.slice(0, 11)) === Number(compact[11]), `Pelo Luhn, o dígito seria ${isinDigit(compact.slice(0, 11))}.`)]
    case 'CUSIP':
      return shape(/^[A-Z0-9*@#]{8}\d$/.test(compact), 'O CUSIP tem 9 caracteres: emissor (6), emissão (2) e dígito.')
        ?? [ok('Emissor', compact.slice(0, 6)), dv(cusipDigit(compact.slice(0, 8)) === Number(compact[8]), `Pelo "Double Add Double", o dígito seria ${cusipDigit(compact.slice(0, 8))} (regra da Wikipedia; a CUSIP Global Services não publica a fórmula).`)]
    case 'SEDOL':
      if (!/^[0-9B-DF-HJ-NP-TV-Z]{6}\d$/.test(compact)) return [bad('Formato', /[AEIOU]/.test(compact) ? 'O SEDOL não usa vogais.' : 'O SEDOL tem 7 caracteres: 6 algarismos ou consoantes e o dígito.')]
      return [dv(sedolDigit(compact.slice(0, 6)) === Number(compact[6]), `Pelos pesos 1-3-1-7-3-9, o dígito seria ${sedolDigit(compact.slice(0, 6))}.`)]
    case 'VIN':
      if (/[IOQ]/.test(compact)) return [bad('Formato', 'O VIN não usa I, O nem Q.')]
      return shape(/^[A-HJ-NPR-Z0-9]{17}$/.test(compact), 'O VIN tem 17 caracteres.')
        ?? [ok('Fabricante (WMI)', compact.slice(0, 3)), compact[0] === '9' ? ok('Região', 'América do Sul (9: Brasil e vizinhos).') : ok('Região', compact[0]),
          dv(compact[8] === vinDigit(compact), `Pela regra do 49 CFR 565, o 9º caractere seria ${vinDigit(compact)}. Fora da América do Norte o verificador é opcional: confira se o sistema exige.`)]
    case 'Contêiner (ISO 6346)':
      return shape(/^[A-Z]{3}[UJZ]\d{7}$/.test(compact), 'O código tem 11 caracteres: dono (3 letras), categoria (U, J ou Z), série (6) e dígito.')
        ?? [ok('Dono', compact.slice(0, 3)), ok('Categoria', { U: 'contêiner de carga', J: 'equipamento destacável', Z: 'chassi ou reboque' }[compact[3]]!),
          dv(containerDigit(compact.slice(0, 10)) === Number(compact[10]), `Pela ISO 6346, o dígito seria ${containerDigit(compact.slice(0, 10))}.`)]
    case 'ABA (EUA)': {
      if (!/^\d{9}$/.test(compact)) return [bad('Formato', 'O ABA tem 9 algarismos.')]
      const prefix = Number(compact.slice(0, 2))
      return [ABA_PREFIXES.includes(prefix) ? ok('Prefixo', compact.slice(0, 2)) : bad('Prefixo', `${compact.slice(0, 2)} não é um distrito do Federal Reserve (00–12, 21–32, 61–72, 80).`),
        dv(abaSum(compact) % 10 === 0, `Pelos pesos 3-7-1, o dígito seria ${abaDigit(compact.slice(0, 8))}.`)]
    }
    case 'CLABE (México)':
      return shape(/^\d{18}$/.test(compact), 'A CLABE tem 18 algarismos: banco (3), praça (3), conta (11) e dígito.')
        ?? [ok('Banco', compact.slice(0, 3)), ok('Praça', compact.slice(3, 6)), dv(clabeDigit(compact.slice(0, 17)) === Number(compact[17]), `Pelos pesos 3-7-1, o dígito seria ${clabeDigit(compact.slice(0, 17))}.`)]
    case 'Rastreio postal (UPU S10)': {
      const fail = shape(/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(compact), 'O código tem 13 caracteres: serviço (2 letras), série (8), dígito e país (2 letras).')
      if (fail) return fail
      const country = compact.slice(11)
      const rule = s10Digit(compact.slice(2, 10))
      return [ok('Serviço', compact.slice(0, 2)), ALPHA2.has(country) ? ok('País', `${countryName(country)} (${country})`) : bad('País', `${country} não é um país ISO 3166.`),
        rule === Number(compact[10]) ? ok('Dígito (regra usual)', 'Confere com a regra usual (pesos 8-6-4-2-3-5-9-7), que não conferimos na norma da UPU.') : warn('Dígito (regra usual)', `Pela regra usual seria ${rule}; a norma S10 da UPU não foi conferida.`)]
    }
    case 'País (ISO 3166)': {
      const found = /^\d{3}$/.test(compact) ? NUMERIC.get(compact) : compact.length === 3 ? ALPHA3.get(compact) : compact.length === 2 ? ALPHA2.get(compact) : undefined
      if (!/^([A-Z]{2,3}|\d{3})$/.test(compact)) {
        const byName = COUNTRIES.find(([a2]) => countryName(a2).toLowerCase() === raw.toLowerCase())
        return byName ? [ok('Na tabela vigente', 'Sim'), ok('Códigos', byName.join(' · '))] : [bad('Formato', 'Use o código alfa-2 (BR), alfa-3 (BRA), numérico (076) ou o nome em português.')]
      }
      return found ? [ok('Na tabela vigente', 'Sim'), ok('País', countryName(found[0])), ok('Códigos', found.join(' · '))] : [bad('Na tabela vigente', `${compact} não está na lista M49 da ONU (${paises.baixado}).`)]
    }
    case 'Moeda (ISO 4217)': {
      const found = /^\d{3}$/.test(compact) ? CURRENCY_NUM.get(compact) : CURRENCY.get(compact)
      if (!/^([A-Z]{3}|\d{3})$/.test(compact)) return [bad('Formato', 'Use o código de 3 letras (BRL) ou o numérico (986).')]
      return found ? [ok('Na tabela vigente', 'Sim'), ok('Moeda', currencyName.of(found[0]) ?? found[3]), ok('Códigos', `${found[0]} · ${found[1] ?? 'sem número'}`), ok('Casas decimais', found[2] === null ? 'não se aplica' : String(found[2]))]
        : [bad('Na tabela vigente', `${compact} não está na lista ISO 4217 publicada pela SIX em ${moedas.publicado}.`)]
    }
    case 'Idioma (ISO 639)': {
      const [language, region] = raw.replace('_', '-').split('-')
      if (!/^[a-zA-Z]{2,3}$/.test(language ?? '') || (region !== undefined && !/^([A-Za-z]{2}|\d{3})$/.test(region))) return [bad('Formato', 'Use o código do idioma (pt) ou o idioma com o país (pt-BR).')]
      const lower = language.toLowerCase()
      const known = lower.length === 2 ? languageCodes().includes(lower) : Boolean(languageName.of(lower))
      const checks = [known ? ok('Na tabela vigente', 'Sim') : bad('Na tabela vigente', `${lower} não é um idioma ISO 639 conhecido pelo navegador (CLDR).`)]
      if (known) checks.push(ok('Idioma', languageName.of(lower)!))
      if (region) checks.push(ALPHA2.has(region.toUpperCase()) ? ok('País', countryName(region.toUpperCase())) : bad('País', `${region} não é um país ISO 3166.`))
      if (language !== lower || (region && region !== region.toUpperCase())) checks.push(warn('Caixa', 'O padrão BCP 47 escreve o idioma em minúsculas e o país em maiúsculas (pt-BR).'))
      return checks
    }
    case 'Fuso horário': {
      if (!zoneExists(raw)) return [bad('Na tabela vigente', /^(GMT|UTC)?[+-]/i.test(raw) ? 'É um deslocamento, não um fuso da base IANA (ex.: America/Sao_Paulo).' : `${raw} não é um fuso da base IANA.`)]
      const offset = new Intl.DateTimeFormat('en', { timeZone: raw, timeZoneName: 'longOffset' }).formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value
      return [ok('Na tabela vigente', 'Sim'), timeZones().includes(raw) ? ok('Nome', 'Canônico.') : warn('Nome', 'É um apelido antigo; o navegador aceita, mas a base IANA prefere outro nome.'), ok('Deslocamento hoje', offset ?? '—')]
    }
    case 'Telefone internacional': {
      if (!raw.startsWith('+')) return [bad('Formato', 'O E.164 começa com + e o código do país.')]
      const number = raw.slice(1).replace(/[\s().-]/g, '')
      if (!/^\d+$/.test(number)) return [bad('Formato', 'Depois do +, só algarismos.')]
      const checks: Check[] = [number.length <= 15 ? ok('Tamanho total', `${number.length} algarismos (o E.164 permite até 15).`) : bad('Tamanho total', `${number.length} algarismos; o E.164 permite até 15.`)]
      const code = [1, 2, 3].map((n) => number.slice(0, n)).find((prefix) => PHONE_BY_CODE.has(prefix))
      if (!code) return [...checks, bad('Código do país', 'Nenhum país usa esse código (ITU-T E.164).')]
      const places = PHONE_BY_CODE.get(code)!
      const national = number.slice(code.length).length
      const fits = places.filter(([, , lengths]) => lengths.includes(national))
      checks.push(ok('Código do país', `+${code} · ${places.slice(0, 4).map(([id]) => countryName(id)).join(', ')}${places.length > 4 ? '…' : ''}`))
      checks.push(fits.length ? ok('Número possível', `${national} algarismos cabem em ${fits.slice(0, 3).map(([id]) => countryName(id)).join(', ')}. Não confere se a linha existe.`)
        : bad('Número possível', `${national} algarismos depois do +${code}; ali o número tem ${[...new Set(places.flatMap(([, , lengths]) => lengths))].sort((a, b) => a - b).join(', ')}.`))
      return checks
    }
    default:
      return [bad('Tipo', 'Tipo desconhecido.')]
  }
}

/** Descobre o tipo internacional de um valor (para o "Descobrir" do Validar). */
export function detectIntl(value: string): string {
  const raw = value.trim()
  const c = raw.replace(/[\s-]/g, '').toUpperCase()
  if (raw.startsWith('+')) return 'Telefone internacional'
  if (raw.includes('/') && zoneExists(raw)) return 'Fuso horário'
  if (/^[a-z]{2,3}([-_][A-Za-z]{2})?$/.test(raw)) return 'Idioma (ISO 639)'
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c) && IBAN.has(c.slice(0, 2))) return 'IBAN'
  if (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(c)) return 'Rastreio postal (UPU S10)'
  if (/^[A-Z]{3}[UJZ]\d{7}$/.test(c)) return 'Contêiner (ISO 6346)'
  if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(c)) return 'ISIN'
  if (/^[A-Z0-9]{18}\d{2}$/.test(c)) return 'LEI'
  if (c.length === 17 && /^[A-HJ-NPR-Z0-9]+$/.test(c) && /[A-Z]/.test(c)) return 'VIN'
  if (/^\d{18}$/.test(c)) return 'CLABE (México)'
  if (/^\d{9}$/.test(c)) return 'ABA (EUA)'
  if (/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(c)) return 'BIC/SWIFT'
  if (/^[A-Z0-9]{8}\d$/.test(c)) return 'CUSIP'
  if (/^[0-9B-DF-HJ-NP-TV-Z]{6}\d$/.test(c)) return 'SEDOL'
  if (/^[A-Z]{3}$/.test(c) && CURRENCY.has(c)) return 'Moeda (ISO 4217)'
  return 'País (ISO 3166)'
}
