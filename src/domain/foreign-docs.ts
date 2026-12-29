// Documentos pessoais de 18 países (lote D) e o MRZ do ICAO Doc 9303 (8ª edição, 2021, Partes 3, 4 e 5).
// Regras: python-stdnum 2.2 e as fontes que ele cita; NINO pelo manual NIM39110 do HMRC; SSN pela POMS RM 10201.035
// da SSA; cédula do Uruguai pelo decreto 501/978 (módulo 10) com os pesos de fontes não oficiais.
// Os exemplos publicados de cada fonte estão em tests/foreign-docs.test.ts.
import paises from '../data/paises.json'
import { luhnDigit, mod11_10Digit, verhoeffDigit, verhoeffValid } from './check-digits.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
/** A pessoa do documento: nome, nascimento e sexo saem da linha da Massa. */
export type Holder = { first: string; last: string; birth: Date; fem: boolean }

const int = (r: Random, min: number, max: number) => min + Math.floor(r() * (max - min + 1))
const pick = <T,>(r: Random, list: ArrayLike<T>) => list[Math.floor(r() * list.length)]
const nums = (r: Random, n: number) => Array.from({ length: n }, () => String(int(r, 0, 9))).join('')
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const two = (n: number) => String(n).padStart(2, '0')
const yymmdd = (d: Date) => `${two(d.getFullYear() % 100)}${two(d.getMonth() + 1)}${two(d.getDate())}`
/** Só letras A-Z, sem acentos: a forma que os documentos usam para nomes. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'SS').replace(/Æ/gi, 'AE').toUpperCase().replace(/[^A-Z ]/g, '')
const dots = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const sum = (text: string, weights: number[], value: (c: string) => number = Number) => [...text].reduce((total, c, i) => total + value(c) * weights[i % weights.length], 0)
const validDate = (y: number, m: number, d: number) => { const date = new Date(y, m - 1, d); return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d }
const dv = (right: boolean, expected: string, label = 'Dígito verificador') => (right ? ok(label, 'Confere.') : bad(label, `Pela regra, seria ${expected}.`))
const noDigit = (detail = 'Este documento não tem dígito verificador público: só o formato foi conferido.') => ok('Dígito verificador', detail)

type Doc = {
  id: string
  country: string
  name: string
  /** Fonte da regra, mostrada na ajuda do Validar. */
  source: string
  make: (r: Random, h: Holder) => string
  check: (value: string) => Check[]
}

// ---------- cálculos ----------
const cuitDigit = (base10: string) => '012345678990'[11 - (sum(base10, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]) % 11)]
const nifDigit = (base8: string) => String((((11 - sum(base8, [9, 8, 7, 6, 5, 4, 3, 2])) % 11) + 11) % 11 % 10)
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
function ccDigit(base: string) {
  const s = [...base].reverse().reduce((total, c, i) => { const v = ALNUM.indexOf(c); const doubled = v * 2; return total + (i % 2 === 0 ? (doubled > 9 ? doubled - 9 : doubled) : v) }, 0)
  return String((10 - (s % 10) + 10) % 10)
}
const nirKey = (base13: string) => two(97 - Number(BigInt(base13.slice(0, 5) + (base13.slice(5, 7) === '2A' ? '19' : base13.slice(5, 7) === '2B' ? '18' : base13.slice(5, 7)) + base13.slice(7)) % 97n))
const myNumberDigit = (base11: string) => String((((-sum(base11, [6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2])) % 11) + 11) % 11 % 10)
const rutDigit = (body: string) => '0123456789K'[[...body].reverse().reduce((total, d, i) => total + Number(d) * (4 + ((5 - i) % 6 + 6) % 6), 0) % 11]
const uyDigit = (base7: string) => String((10 - (sum(base7.padStart(7, '0'), [2, 9, 8, 7, 6, 3, 4]) % 10)) % 10)
const pyDigit = (base: string) => String(((-[...base].reverse().reduce((total, d, i) => total + Number(d) * (i + 2), 0) % 11) + 11) % 11 % 10)
const nitDigit = (base: string) => '01987654321'[[...base].reverse().reduce((total, d, i) => total + Number(d) * [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71][i], 0) % 11]
const CURP_ALPHA = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ'
const curpDigit = (base17: string) => String((10 - ([...base17].reduce((total, c, i) => total + CURP_ALPHA.indexOf(c) * (18 - i), 0) % 10)) % 10)
const RFC_ALPHA = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ'
const rfcDigit = (base12: string) => { const n = `   ${base12}`.slice(-12); return RFC_ALPHA[((11 - [...n].reduce((total, c, i) => total + RFC_ALPHA.indexOf(c) * (13 - i), 0)) % 11 + 11) % 11] }
const cuiDigits = (base8: string) => { const c = sum(base8, [3, 2, 7, 6, 5, 4, 3, 2]) % 11; return '65432110987'[c] + 'KJIHGFEDCBA'[c] }
const rucPeDigit = (base10: string) => String((11 - (sum(base10, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]) % 11)) % 10)
const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE'
const dniLetter = (number: string) => DNI_LETTERS[Number(number) % 23]
const CF_ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23]
const cfValue = (c: string, odd: boolean) => { const i = /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65; return odd ? CF_ODD[i] : i }
const cfDigit = (base15: string) => LETTERS[[...base15].reduce((total, c, i) => total + cfValue(c, i % 2 === 0), 0) % 26]
const peselDigit = (base10: string) => String((10 - (sum(base10, [1, 3, 7, 9]) % 10)) % 10)

// ---------- nomes nos códigos (CURP, RFC, Codice Fiscale) ----------
const VOWELS = /[AEIOU]/
function curpLetters(h: Holder) {
  const last = plain(h.last).replace(/ /g, '') || 'X'
  const first = plain(h.first).replace(/ /g, '') || 'X'
  const vowel = [...last.slice(1)].find((c) => VOWELS.test(c)) ?? 'X'
  // A pessoa da Massa tem um sobrenome só: o segundo sobrenome entra como X, como a regra manda quando falta.
  return `${last[0]}${vowel}X${first[0]}`
}
const CURP_STATES = 'AS BC BS CC CH CL CM CS DF DG GR GT HG JC MC MN MS NE NL NT OC PL QR QT SL SP SR TC TL TS VZ YN ZS'.split(' ')
const CURP_BLOCKED = new Set('BACA BAKA BUEI BUEY CACA CACO CAGA CAGO CAKA CAKO COGE COGI COJA COJE COJI COJO COLA CULO FALO FETO GETA GUEI GUEY JETA JOTO KACA KACO KAGA KAGO KAKA KAKO KOGE KOGI KOJA KOJE KOJI KOJO KOLA KULO LILO LOCA LOCO LOKA LOKO MAME MAMO MEAR MEAS MEON MIAR MION MOCO MOKO MULA MULO NACA NACO PEDA PEDO PENE PIPI PITO POPO PUTA PUTO QULO RATA ROBA ROBE ROBO RUIN SENO TETA VACA VAGA VAGO VAKA VUEI VUEY WUEI WUEY'.split(' '))
const safeName = (letters: string) => (CURP_BLOCKED.has(letters) ? `${letters.slice(0, 3)}X` : letters)
const consonantAfter = (text: string) => [...plain(text).replace(/ /g, '').slice(1)].find((c) => /[B-DF-HJ-NP-TV-Z]/.test(c)) ?? 'X'
function cfPart(text: string, isFirst: boolean) {
  const letters = plain(text).replace(/ /g, '')
  const cons = [...letters].filter((c) => !VOWELS.test(c))
  const vows = [...letters].filter((c) => VOWELS.test(c))
  if (isFirst && cons.length >= 4) return cons[0] + cons[2] + cons[3]
  return [...cons, ...vows, 'X', 'X', 'X'].slice(0, 3).join('')
}
const CF_MONTHS = 'ABCDEHLMPRST'
const CF_DIGITS = 'LMNPQRSTUV'

// ---------- validação comum ----------
const compact = (value: string) => value.trim().toUpperCase().replace(/[\s.\-/]/g, '')
const shapeBad = (detail: string) => [bad('Formato', detail)]

export const FOREIGN_DOCS: Doc[] = [
  {
    id: 'AR-DNI', country: 'AR', name: 'DNI', source: 'python-stdnum (ar.dni); sem dígito verificador',
    make: (r) => dots(String(int(r, 10_000_000, 49_999_999))),
    check: (v) => { const c = compact(v); return /^\d{7,8}$/.test(c) ? [ok('Formato', `${c.length} dígitos.`), noDigit()] : shapeBad('O DNI tem 7 ou 8 dígitos.') },
  },
  {
    id: 'AR-CUIT', country: 'AR', name: 'CUIL/CUIT', source: 'python-stdnum (ar.cuit): pesos 5432765432, módulo 11',
    make: (r, h) => { for (;;) { const base = `${h.fem ? '27' : '20'}${int(r, 10_000_000, 49_999_999)}`; const d = 11 - (sum(base, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]) % 11); if (d !== 10) return `${base.slice(0, 2)}-${base.slice(2)}-${cuitDigit(base)}` } },
    check: (v) => {
      const c = compact(v)
      if (!/^\d{11}$/.test(c)) return shapeBad('O CUIL/CUIT tem 11 dígitos (tipo, DNI e dígito).')
      const types: Record<string, string> = { 20: 'Pessoa (masculino)', 23: 'Pessoa', 24: 'Pessoa', 27: 'Pessoa (feminino)', 30: 'Empresa', 33: 'Empresa', 34: 'Empresa', 50: 'Especial', 51: 'Especial', 55: 'Especial' }
      return [types[c.slice(0, 2)] ? ok('Tipo', `${c.slice(0, 2)}: ${types[c.slice(0, 2)]}`) : bad('Tipo', `${c.slice(0, 2)} não é um prefixo usado.`), dv(cuitDigit(c.slice(0, 10)) === c[10], cuitDigit(c.slice(0, 10)))]
    },
  },
  {
    id: 'US-SSN', country: 'US', name: 'SSN', source: 'SSA, POMS RM 10201.035 (números nunca atribuídos)',
    make: (r) => { let area = int(r, 1, 899); if (area === 666) area = 665; return `${String(area).padStart(3, '0')}-${two(int(r, 1, 99))}-${String(int(r, 1, 9999)).padStart(4, '0')}` },
    check: (v) => {
      const c = compact(v)
      if (!/^\d{9}$/.test(c)) return shapeBad('O SSN tem 9 dígitos (AAA-GG-SSSS).')
      const area = c.slice(0, 3)
      const checks = [
        area === '000' || area === '666' || area[0] === '9' ? bad('Área', `${area}: a SSA nunca atribui 000, 666 nem a série 900.`) : ok('Área', area),
        c.slice(3, 5) === '00' ? bad('Grupo', 'O grupo 00 nunca é atribuído.') : ok('Grupo', c.slice(3, 5)),
        c.slice(5) === '0000' ? bad('Série', 'A série 0000 nunca é atribuída.') : ok('Série', c.slice(5)),
        ok('Dígito verificador', 'O SSN não tem dígito verificador; um número possível pode não ter sido emitido.'),
      ]
      return checks
    },
  },
  {
    id: 'US-ITIN', country: 'US', name: 'ITIN', source: 'python-stdnum (us.itin): começa com 9, grupo 70-88, 90-92 ou 94-99',
    make: (r) => `9${two(int(r, 0, 99))}-${pick(r, [...Array.from({ length: 19 }, (_, i) => 70 + i), 90, 91, 92, 94, 95, 96, 97, 98, 99])}-${String(int(r, 0, 9999)).padStart(4, '0')}`,
    check: (v) => {
      const c = compact(v)
      if (!/^\d{9}$/.test(c)) return shapeBad('O ITIN tem 9 dígitos (9XX-GG-XXXX).')
      const group = Number(c.slice(3, 5))
      return [c[0] === '9' ? ok('Início', '9') : bad('Início', 'O ITIN começa com 9.'), group >= 70 && group !== 89 && group !== 93 ? ok('Grupo', String(group)) : bad('Grupo', `${c.slice(3, 5)}: o ITIN usa 70 a 88, 90 a 92 e 94 a 99.`), ok('Dígito verificador', 'O ITIN não tem dígito verificador.')]
    },
  },
  {
    id: 'PT-NIF', country: 'PT', name: 'NIF', source: 'python-stdnum (pt.nif): pesos 9 a 2, módulo 11',
    make: (r) => { const base = `${int(r, 1, 3)}${nums(r, 7)}`; const n = base + nifDigit(base); return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` },
    check: (v) => { const c = compact(v).replace(/^PT/, ''); if (!/^[1-9]\d{8}$/.test(c)) return shapeBad('O NIF tem 9 dígitos e não começa com 0.'); return [ok('Tipo', /^[123]/.test(c) ? 'Pessoa singular' : 'Pessoa coletiva ou outro'), dv(nifDigit(c.slice(0, 8)) === c[8], nifDigit(c.slice(0, 8)))] },
  },
  {
    id: 'PT-CC', country: 'PT', name: 'Cartão de Cidadão', source: 'AMA, "Validação de Número de Documento do Cartão de Cidadão" (via python-stdnum pt.cc)',
    make: (r) => { const civil = nums(r, 9); const version = `${pick(r, LETTERS)}${pick(r, ['Z', 'Y', 'X', ...'0123456789'])}`; return `${civil.slice(0, 8)} ${civil[8]} ${version}${ccDigit(civil + version)}` },
    check: (v) => {
      const c = compact(v)
      if (!/^\d{9}[A-Z0-9]{2}\d$/.test(c)) return shapeBad('Número civil (8 dígitos + 1), versão (2 caracteres) e dígito: 00000000 0 ZZ4.')
      return [ok('Número civil', `${c.slice(0, 8)} ${c[8]}`), ok('Versão', c.slice(9, 11)), dv(ccDigit(c.slice(0, 11)) === c[11], ccDigit(c.slice(0, 11))), ok('Dígito do número civil', 'Não conferido (a regra não está na fonte usada).')]
    },
  },
  {
    id: 'FR-NIR', country: 'FR', name: 'NIR (sécurité sociale)', source: 'INSEE e python-stdnum (fr.nir): chave 97 − (13 primeiros mod 97)',
    make: (r, h) => {
      const dept = pick(r, [...Array.from({ length: 95 }, (_, i) => two(i + 1)).filter((d) => d !== '20'), '2A', '2B'])
      const base = `${h.fem ? 2 : 1}${two(h.birth.getFullYear() % 100)}${two(h.birth.getMonth() + 1)}${dept}${String(int(r, 1, 990)).padStart(3, '0')}${String(int(r, 1, 999)).padStart(3, '0')}`
      const n = base + nirKey(base)
      return `${n[0]} ${n.slice(1, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7, 10)} ${n.slice(10, 13)} ${n.slice(13)}`
    },
    check: (v) => {
      const c = compact(v)
      if (!/^[12378]\d{4}(\d{2}|2A|2B)\d{8}$/.test(c)) return shapeBad('15 caracteres: sexo, ano, mês, departamento (ou 2A/2B), comuna, ordem e chave.')
      const month = Number(c.slice(3, 5))
      return [
        ok('Sexo', c[0] === '1' ? 'Masculino' : c[0] === '2' ? 'Feminino' : `${c[0]} (provisório)`),
        ok('Nascimento', `${month >= 1 && month <= 12 ? two(month) : `${two(month)} (mês fictício)`}/${c.slice(1, 3)}`),
        ok('Local', `Departamento ${c.slice(5, 7)}, comuna ${c.slice(7, 10)} (a tabela de comunas não é conferida).`),
        dv(nirKey(c.slice(0, 13)) === c.slice(13), nirKey(c.slice(0, 13)), 'Chave'),
      ]
    },
  },
  {
    id: 'DE-IDNR', country: 'DE', name: 'Steuer-IdNr', source: 'python-stdnum (de.idnr): um algarismo repetido 2 ou 3 vezes e ISO 7064 MOD 11,10',
    make: (r) => {
      for (;;) {
        const twice = int(r, 0, 9)
        const times = r() < 0.5 ? 2 : 3
        const others = [...'0123456789'].map(Number).filter((d) => d !== twice).sort(() => r() - 0.5).slice(0, 10 - times)
        const ten = [...others, ...Array(times).fill(twice)].sort(() => r() - 0.5).join('')
        if (ten[0] !== '0') { const n = ten + mod11_10Digit(ten); return `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}` }
      }
    },
    check: (v) => {
      const c = compact(v)
      if (!/^[1-9]\d{10}$/.test(c)) return shapeBad('A IdNr tem 11 dígitos e não começa com 0.')
      const counts = [...c.slice(0, 10)].reduce((map, d) => map.set(d, (map.get(d) ?? 0) + 1), new Map<string, number>())
      const repeated = [...counts.values()].filter((n) => n > 1)
      return [repeated.length === 1 && (repeated[0] === 2 || repeated[0] === 3) ? ok('Algarismos', 'Um algarismo aparece 2 ou 3 vezes; os outros, uma vez.') : bad('Algarismos', 'Nos 10 primeiros, exatamente um algarismo se repete (2 ou 3 vezes).'), dv(String(mod11_10Digit(c.slice(0, 10))) === c[10], String(mod11_10Digit(c.slice(0, 10))))]
    },
  },
  {
    id: 'JP-MYNUMBER', country: 'JP', name: 'My Number (個人番号)', source: 'python-stdnum (jp.in_): pesos 6 5 4 3 2 7 6 5 4 3 2, módulo 11',
    make: (r) => { const base = nums(r, 11); const n = base + myNumberDigit(base); return `${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8)}` },
    check: (v) => { const c = compact(v); return /^\d{12}$/.test(c) ? [dv(myNumberDigit(c.slice(0, 11)) === c[11], myNumberDigit(c.slice(0, 11)))] : shapeBad('O My Number tem 12 dígitos.') },
  },
  {
    id: 'CL-RUT', country: 'CL', name: 'RUT/RUN', source: 'python-stdnum (cl.rut): módulo 11, com K',
    make: (r) => { const body = String(int(r, 5_000_000, 29_999_999)); return `${dots(body)}-${rutDigit(body)}` },
    check: (v) => { const c = compact(v).replace(/^CL/, ''); if (!/^\d{7,8}[\dK]$/.test(c)) return shapeBad('O RUT tem 7 ou 8 dígitos e o verificador (0 a 9 ou K).'); return [dv(rutDigit(c.slice(0, -1)) === c.slice(-1), rutDigit(c.slice(0, -1)))] },
  },
  {
    id: 'UY-CI', country: 'UY', name: 'Cédula de identidad', source: 'Decreto 501/978, art. 2 (módulo 10); pesos 2 9 8 7 6 3 4 de fontes não oficiais',
    make: (r) => { const base = String(int(r, 1_000_000, 6_999_999)); return `${dots(base)}-${uyDigit(base)}` },
    check: (v) => {
      const c = compact(v)
      if (!/^\d{7,8}$/.test(c)) return shapeBad('A cédula tem até 7 dígitos e o verificador.')
      return [dv(uyDigit(c.slice(0, -1)) === c.slice(-1), uyDigit(c.slice(0, -1))), warn('Fonte', 'O decreto 501/978 diz só "módulo diez"; os pesos 2-9-8-7-6-3-4 vêm de fontes não oficiais.')]
    },
  },
  {
    id: 'PY-CI', country: 'PY', name: 'Cédula de identidad', source: 'Sem dígito verificador público',
    make: (r) => dots(String(int(r, 500_000, 7_999_999))),
    check: (v) => { const c = compact(v); return /^\d{5,8}$/.test(c) ? [ok('Formato', `${c.length} dígitos.`), noDigit()] : shapeBad('A cédula paraguaia tem até 8 dígitos.') },
  },
  {
    id: 'PY-RUC', country: 'PY', name: 'RUC', source: 'python-stdnum (py.ruc): pesos 2, 3, 4... da direita, módulo 11',
    make: (r) => { const base = String(int(r, 500_000, 7_999_999)); return `${base}-${pyDigit(base)}` },
    check: (v) => { const c = compact(v); if (!/^\d{2,9}$/.test(c)) return shapeBad('O RUC tem até 8 dígitos e o verificador.'); return [ok('Tipo', Number(c.slice(0, -1)) >= 80_000_000 ? 'Empresa' : 'Pessoa'), dv(pyDigit(c.slice(0, -1)) === c.slice(-1), pyDigit(c.slice(0, -1)))] },
  },
  {
    id: 'CO-CC', country: 'CO', name: 'Cédula de ciudadanía', source: 'Sem dígito verificador público',
    make: (r) => dots(String(r() < 0.5 ? int(r, 10_000_000, 99_999_999) : int(r, 1_000_000_000, 1_199_999_999))),
    check: (v) => { const c = compact(v); return /^\d{6,10}$/.test(c) ? [ok('Formato', `${c.length} dígitos.`), noDigit()] : shapeBad('A cédula colombiana tem de 6 a 10 dígitos.') },
  },
  {
    id: 'CO-NIT', country: 'CO', name: 'NIT', source: 'python-stdnum (co.nit): pesos primos 3, 7, 13, 17... módulo 11',
    make: (r) => { const base = String(int(r, 800_000_000, 999_999_999)); return `${dots(base)}-${nitDigit(base)}` },
    check: (v) => { const c = compact(v); if (!/^\d{8,16}$/.test(c)) return shapeBad('O NIT tem de 7 a 15 dígitos e o verificador.'); return [dv(nitDigit(c.slice(0, -1)) === c.slice(-1), nitDigit(c.slice(0, -1)))] },
  },
  {
    id: 'MX-CURP', country: 'MX', name: 'CURP', source: 'python-stdnum (mx.curp) e gob.mx/curp',
    make: (r, h) => {
      const base = `${safeName(curpLetters(h))}${yymmdd(h.birth)}${h.fem ? 'M' : 'H'}${pick(r, CURP_STATES)}${consonantAfter(h.last)}X${consonantAfter(h.first)}${h.birth.getFullYear() < 2000 ? int(r, 0, 9) : pick(r, LETTERS)}`
      return base + curpDigit(base)
    },
    check: (v) => {
      const c = compact(v)
      if (!/^[A-Z]{4}\d{6}[A-Z]{6}[0-9A-Z]\d$/.test(c)) return shapeBad('18 caracteres: 4 letras do nome, AAMMDD, sexo, estado, 3 consoantes, homoclave e dígito.')
      const year = Number(c.slice(4, 6)) + (/\d/.test(c[16]) ? 1900 : 2000)
      return [
        CURP_BLOCKED.has(c.slice(0, 4)) ? bad('Nome', `${c.slice(0, 4)} é uma palavra bloqueada pela regra.`) : ok('Nome', c.slice(0, 4)),
        validDate(year, Number(c.slice(6, 8)), Number(c.slice(8, 10))) ? ok('Nascimento', `${c.slice(8, 10)}/${c.slice(6, 8)}/${year}`) : bad('Nascimento', 'A data não existe.'),
        c[10] === 'H' || c[10] === 'M' ? ok('Sexo', c[10] === 'H' ? 'Masculino' : 'Feminino') : bad('Sexo', 'H ou M.'),
        CURP_STATES.includes(c.slice(11, 13)) ? ok('Estado', c.slice(11, 13)) : bad('Estado', `${c.slice(11, 13)} não é um estado da regra.`),
        dv(curpDigit(c.slice(0, 17)) === c[17], curpDigit(c.slice(0, 17))),
      ]
    },
  },
  {
    id: 'MX-RFC', country: 'MX', name: 'RFC (pessoa física)', source: 'python-stdnum (mx.rfc) e SAT',
    make: (r, h) => { const base = `${safeName(curpLetters(h))}${yymmdd(h.birth)}${pick(r, '123456789ABCDEFGHIJKLMNPQRSTUV')}${pick(r, '123456789ABCDEFGHIJKLMNPQRSTUVWXYZ')}`; return base + rfcDigit(base) },
    check: (v) => {
      const c = compact(v)
      if (!/^[A-Z&Ñ]{4}\d{6}([0-9A-Z]{3})?$/.test(c)) return shapeBad('13 caracteres: 4 letras, AAMMDD e homoclave de 3 (ou 10 sem homoclave).')
      const checks = [validDate(2000 + Number(c.slice(4, 6)), Number(c.slice(6, 8)), Number(c.slice(8, 10))) ? ok('Nascimento', `${c.slice(8, 10)}/${c.slice(6, 8)}/${c.slice(4, 6)}`) : bad('Nascimento', 'A data não existe.')]
      if (c.length === 13) checks.push(rfcDigit(c.slice(0, 12)) === c[12] ? ok('Dígito verificador', 'Confere.') : warn('Dígito verificador', `Seria ${rfcDigit(c.slice(0, 12))}. Cerca de 1,5% dos RFC em uso não seguem o dígito, então isso não invalida o número.`))
      else checks.push(ok('Homoclave', 'Sem homoclave.'))
      return checks
    },
  },
  {
    id: 'PE-DNI', country: 'PE', name: 'DNI (CUI)', source: 'python-stdnum (pe.cui) e gob.pe',
    make: (r) => { const base = nums(r, 8); return `${base}-${cuiDigits(base)[0]}` },
    check: (v) => { const c = compact(v); if (!/^\d{8}[0-9A-K]?$/.test(c)) return shapeBad('O DNI tem 8 dígitos e, opcionalmente, o verificador.'); return c.length === 8 ? [ok('Formato', '8 dígitos, sem o verificador.')] : [dv(cuiDigits(c.slice(0, 8)).includes(c[8]), cuiDigits(c.slice(0, 8)).split('').join(' ou '))] },
  },
  {
    id: 'PE-RUC', country: 'PE', name: 'RUC', source: 'python-stdnum (pe.ruc) e SUNAT',
    make: (r) => { const base = `10${nums(r, 8)}`; return base + rucPeDigit(base) },
    check: (v) => { const c = compact(v); if (!/^\d{11}$/.test(c)) return shapeBad('O RUC tem 11 dígitos.'); const kinds: Record<string, string> = { 10: 'Pessoa (DNI)', 15: 'Pessoa (outro documento)', 17: 'Pessoa (outro documento)', 20: 'Empresa' }; return [kinds[c.slice(0, 2)] ? ok('Tipo', kinds[c.slice(0, 2)]) : bad('Tipo', `${c.slice(0, 2)} não é um prefixo usado.`), dv(rucPeDigit(c.slice(0, 10)) === c[10], rucPeDigit(c.slice(0, 10)))] },
  },
  {
    id: 'ES-DNI', country: 'ES', name: 'DNI', source: 'python-stdnum (es.dni): letra pelo resto da divisão por 23',
    make: (r) => { const n = nums(r, 8); return n + dniLetter(n) },
    check: (v) => { const c = compact(v); if (!/^\d{8}[A-Z]$/.test(c)) return shapeBad('8 dígitos e uma letra.'); return [dv(dniLetter(c.slice(0, 8)) === c[8], dniLetter(c.slice(0, 8)), 'Letra de controle')] },
  },
  {
    id: 'ES-NIE', country: 'ES', name: 'NIE', source: 'python-stdnum (es.nie): X/Y/Z valem 0/1/2, letra pelo resto por 23',
    make: (r) => { const head = pick(r, ['X', 'Y', 'Z']); const n = nums(r, 7); return head + n + dniLetter(String('XYZ'.indexOf(head)) + n) },
    check: (v) => { const c = compact(v); if (!/^[XYZ]\d{7}[A-Z]$/.test(c)) return shapeBad('X, Y ou Z, 7 dígitos e uma letra.'); const right = dniLetter(String('XYZ'.indexOf(c[0])) + c.slice(1, 8)); return [dv(right === c[8], right, 'Letra de controle')] },
  },
  {
    id: 'IT-CF', country: 'IT', name: 'Codice Fiscale', source: 'python-stdnum (it.codicefiscale); código do município só pelo formato',
    make: (r, h) => {
      const day = h.birth.getDate() + (h.fem ? 40 : 0)
      const base = `${cfPart(h.last, false)}${cfPart(h.first, true)}${two(h.birth.getFullYear() % 100)}${CF_MONTHS[h.birth.getMonth()]}${two(day)}${pick(r, 'ABCDEFGHILM')}${String(int(r, 1, 999)).padStart(3, '0')}`
      return base + cfDigit(base)
    },
    check: (v) => {
      const c = compact(v)
      if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(c)) return shapeBad('16 caracteres: sobrenome (3), nome (3), ano, mês (letra), dia, município (4) e controle.')
      const num = (s: string) => Number([...s].map((x) => (/\d/.test(x) ? x : String(CF_DIGITS.indexOf(x)))).join(''))
      const rawDay = num(c.slice(9, 11))
      const day = rawDay % 40
      return [
        ok('Sexo', rawDay > 40 ? 'Feminino' : 'Masculino'),
        day >= 1 && day <= 31 ? ok('Nascimento', `${two(day)}/${two(CF_MONTHS.indexOf(c[8]) + 1)}/${c.slice(6, 8)}`) : bad('Nascimento', 'O dia não existe.'),
        ok('Município', `${c.slice(11, 15)} (a tabela de municípios não é conferida).`),
        dv(cfDigit(c.slice(0, 15)) === c[15], cfDigit(c.slice(0, 15)), 'Caractere de controle'),
      ]
    },
  },
  {
    id: 'GB-NINO', country: 'GB', name: 'National Insurance number', source: 'HMRC, National Insurance Manual NIM39110',
    make: (r) => {
      const first = 'ABCEGHJKLMNOPRSTWXYZ'
      const second = 'ABCEGHJKLMNPRSTWXYZ'
      for (;;) { const prefix = pick(r, [...first]) + pick(r, [...second]); if (!NINO_BLOCKED.has(prefix)) return `${prefix} ${nums(r, 2)} ${nums(r, 2)} ${nums(r, 2)} ${pick(r, ['A', 'B', 'C', 'D'])}` }
    },
    check: (v) => {
      const c = compact(v)
      if (!/^[A-Z]{2}\d{6}[A-Z]$/.test(c)) return shapeBad('2 letras, 6 dígitos e uma letra final.')
      const prefix = c.slice(0, 2)
      const wrongLetter = /[DFIQUV]/.test(prefix) || prefix[1] === 'O'
      return [
        wrongLetter ? bad('Prefixo', 'D, F, I, Q, U e V não entram no prefixo, e O não é a 2ª letra.') : NINO_BLOCKED.has(prefix) ? bad('Prefixo', `${prefix} não é usado (BG, GB, KN, NK, NT, TN e ZZ).`) : ok('Prefixo', prefix),
        /[A-D]/.test(c[8]) ? ok('Sufixo', c[8]) : bad('Sufixo', 'A letra final é sempre A, B, C ou D.'),
        ok('Dígito verificador', 'O NINO não tem dígito verificador: só o formato do HMRC foi conferido.'),
      ]
    },
  },
  {
    id: 'CA-SIN', country: 'CA', name: 'SIN', source: 'canada.ca e python-stdnum (ca.sin): Luhn; 9 = temporário',
    make: (r) => { const base = `${pick(r, [1, 2, 3, 4, 5, 6, 7, 9])}${nums(r, 7)}`; const n = base + luhnDigit(base); return `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}` },
    check: (v) => { const c = compact(v); if (!/^\d{9}$/.test(c)) return shapeBad('O SIN tem 9 dígitos.'); return [c[0] === '0' || c[0] === '8' ? bad('Início', 'O SIN não começa com 0 nem 8.') : ok('Tipo', c[0] === '9' ? 'Temporário (trabalhador estrangeiro)' : 'Residente'), dv(String(luhnDigit(c.slice(0, 8))) === c[8], String(luhnDigit(c.slice(0, 8))))] },
  },
  {
    id: 'PL-PESEL', country: 'PL', name: 'PESEL', source: 'python-stdnum (pl.pesel): pesos 1 3 7 9',
    make: (r, h) => {
      const y = h.birth.getFullYear()
      const month = h.birth.getMonth() + 1 + (y >= 2000 ? 20 : y < 1900 ? 80 : 0)
      const sexDigit = h.fem ? pick(r, [0, 2, 4, 6, 8]) : pick(r, [1, 3, 5, 7, 9])
      const base = `${two(y % 100)}${two(month)}${two(h.birth.getDate())}${nums(r, 3)}${sexDigit}`
      return base + peselDigit(base)
    },
    check: (v) => {
      const c = compact(v)
      if (!/^\d{11}$/.test(c)) return shapeBad('O PESEL tem 11 dígitos.')
      const mm = Number(c.slice(2, 4))
      const year = Number(c.slice(0, 2)) + ({ 0: 1900, 1: 2000, 2: 2100, 3: 2200, 4: 1800 } as Record<number, number>)[Math.floor(mm / 20)]
      return [
        validDate(year, mm % 20, Number(c.slice(4, 6))) ? ok('Nascimento', `${c.slice(4, 6)}/${two(mm % 20)}/${year}`) : bad('Nascimento', 'A data não existe.'),
        ok('Sexo', Number(c[9]) % 2 ? 'Masculino' : 'Feminino'),
        dv(peselDigit(c.slice(0, 10)) === c[10], peselDigit(c.slice(0, 10))),
      ]
    },
  },
  {
    id: 'IN-PAN', country: 'IN', name: 'PAN', source: 'python-stdnum (in_.pan); o algoritmo do caractere final não é publicado',
    make: (r, h) => `${pick(r, LETTERS)}${pick(r, LETTERS)}${pick(r, LETTERS)}P${(plain(h.last)[0] || 'X')}${String(int(r, 1, 9999)).padStart(4, '0')}${pick(r, LETTERS)}`,
    check: (v) => {
      const c = compact(v)
      if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(c)) return shapeBad('5 letras, 4 dígitos e 1 letra.')
      const holders: Record<string, string> = { A: 'Associação', B: 'Grupo de pessoas', C: 'Empresa', F: 'Firma', G: 'Governo', H: 'Família hindu', L: 'Autoridade local', J: 'Pessoa jurídica artificial', P: 'Pessoa física', T: 'Trust', K: 'Krish' }
      return [holders[c[3]] ? ok('Titular', `${c[3]}: ${holders[c[3]]}`) : bad('Titular', `${c[3]} não é um tipo de titular.`), c.slice(5, 9) === '0000' ? bad('Série', '0000 não é usada.') : ok('Série', c.slice(5, 9)), noDigit('O algoritmo do caractere final não é publicado: só o formato foi conferido.')]
    },
  },
  {
    id: 'IN-AADHAAR', country: 'IN', name: 'Aadhaar', source: 'UIDAI (via python-stdnum in_.aadhaar): Verhoeff, não começa com 0 nem 1',
    make: (r) => { for (;;) { const base = `${int(r, 2, 9)}${nums(r, 10)}`; const n = base + verhoeffDigit(base); if (n !== [...n].reverse().join('')) return `${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8)}` } },
    check: (v) => { const c = compact(v); if (!/^[2-9]\d{11}$/.test(c)) return shapeBad('12 dígitos, sem começar com 0 nem 1.'); return [c === [...c].reverse().join('') ? bad('Formato', 'Um número palíndromo não é emitido.') : ok('Formato', '12 dígitos.'), dv(verhoeffValid(c), String(verhoeffDigit(c.slice(0, 11))))] },
  },
]
const NINO_BLOCKED = new Set(['BG', 'GB', 'KN', 'NK', 'NT', 'TN', 'ZZ'])

const BY_ID = new Map(FOREIGN_DOCS.map((doc) => [doc.id, doc]))
const regionName = new Intl.DisplayNames(['pt-BR'], { type: 'region', fallback: 'code' })
export const docLabel = (doc: Doc) => `${regionName.of(doc.country)} · ${doc.name}`
export const FOREIGN_DOC_OPTIONS = FOREIGN_DOCS.map((doc) => ({ id: doc.id, label: docLabel(doc) }))

/** Troca um caractere sem deixar o formato inválido: o erro fica no dígito, não no tamanho. */
const bumpAt = (text: string, i: number) => text.slice(0, i) + (/\d/.test(text[i]) ? String((Number(text[i]) + 1) % 10) : text[i] === 'Z' ? 'A' : String.fromCharCode(text.charCodeAt(i) + 1)) + text.slice(i + 1)

export function foreignDoc(r: Random, id: string | undefined, h: Holder, invalid: boolean, index: number) {
  const doc = (id && BY_ID.get(id)) || pick(r, FOREIGN_DOCS)
  const value = doc.make(r, h)
  if (!invalid) return value
  // Tenta erros diferentes a cada linha e fica com o primeiro que a validação recusa.
  const last = value.length - 1
  const tries = [bumpAt(value, last), value.slice(0, -2), `${value}7`, bumpAt(value, 0), 'X'.repeat(value.length)]
  for (let k = 0; k < tries.length; k++) {
    const candidate = tries[(index + k) % tries.length]
    if (doc.check(candidate).some((c) => c.tone === 'bad')) return candidate
  }
  return 'X'.repeat(value.length)
}

/** Confere um documento; sem id, testa todos e devolve os que passam (o "Descobrir"). */
export function foreignChecks(id: string, value: string): Check[] {
  const doc = BY_ID.get(id)
  if (doc) return [ok('Documento', docLabel(doc)), ...doc.check(value)]
  const passing = FOREIGN_DOCS.filter((d) => !d.check(value).some((c) => c.tone === 'bad'))
  if (!passing.length) return [bad('Documento', 'Não passa na regra de nenhum dos documentos.')]
  return [ok('Passa como', passing.map(docLabel).join('; '))]
}
export const foreignSource = (id: string) => BY_ID.get(id)?.source ?? ''

// ---------- MRZ (ICAO Doc 9303) ----------
const MRZ_VALUE = (c: string) => (c === '<' ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55)
/** Parte 3, 4.9: pesos 7 3 1 em ciclo, módulo 10; A a Z valem 10 a 35 e < vale 0. */
export const mrzDigit = (field: string) => String(sum(field, [7, 3, 1], MRZ_VALUE) % 10)
const COUNTRY3 = new Map((paises.itens as [string, string, string][]).map(([a2, a3]) => [a2, a3]))
const ALPHA3 = new Set(COUNTRY3.values())
const fill = (text: string, size: number) => text.slice(0, size).padEnd(size, '<')
/** Nome no MRZ: SOBRENOME<<NOMES, espaços viram <, cortado no tamanho do campo. */
const mrzName = (h: Holder, size: number) => fill(`${plain(h.last).trim().replace(/ +/g, '<')}<<${plain(h.first).trim().replace(/ +/g, '<')}`, size)
export const MRZ_FORMATS = ['TD3 (passaporte)', 'TD1 (identidade)']

export function mrz(r: Random, h: Holder, format: string, country: string | undefined, today: Date, invalid: boolean, index: number) {
  const state = (country && COUNTRY3.get(country)) || pick(r, [...COUNTRY3.values()])
  const expiry = new Date(today.getFullYear() + int(r, 1, 9), int(r, 0, 11), int(r, 1, 28))
  const number = `${pick(r, LETTERS)}${pick(r, LETTERS)}${nums(r, 7)}`
  const birth = yymmdd(h.birth)
  const sex = h.fem ? 'F' : 'M'
  let lines: string[]
  if (format.startsWith('TD1')) {
    const optional1 = fill('', 15)
    const line1 = `I<${state}${number}${mrzDigit(number)}${optional1}`
    const head2 = `${birth}${mrzDigit(birth)}${sex}${yymmdd(expiry)}${mrzDigit(yymmdd(expiry))}${state}${fill('', 11)}`
    const composite = mrzDigit(line1.slice(5, 30) + head2.slice(0, 7) + head2.slice(8, 15) + head2.slice(18, 29))
    lines = [line1, head2 + composite, mrzName(h, 30)]
  } else {
    const personal = fill('', 14)
    const head = `${number}${mrzDigit(number)}${state}${birth}${mrzDigit(birth)}${sex}${yymmdd(expiry)}${mrzDigit(yymmdd(expiry))}${personal}${mrzDigit(personal)}`
    const composite = mrzDigit(head.slice(0, 10) + head.slice(13, 20) + head.slice(21, 43))
    lines = [`P<${state}${mrzName(h, 39)}`, head + composite]
  }
  if (invalid) {
    // Um dígito trocado por linha da massa: documento, nascimento, validade ou o composto.
    const row = format.startsWith('TD1') ? [0, 1, 1, 1] : [1, 1, 1, 1]
    const at = format.startsWith('TD1') ? [14, 6, 14, 29] : [9, 19, 27, 43]
    const k = index % 4
    const line = lines[row[k]]
    lines[row[k]] = line.slice(0, at[k]) + String((Number(line[at[k]]) + 1) % 10) + line.slice(at[k] + 1)
  }
  return lines.join('\n')
}

/** Lê um MRZ (2 linhas de 44 ou 3 de 30) e confere campo a campo. */
export function mrzChecks(text: string): Check[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim().toUpperCase().replace(/\s/g, '')).filter(Boolean)
  if (lines.some((l) => /[^A-Z0-9<]/.test(l))) return shapeBad('O MRZ só tem A-Z, 0-9 e <.')
  const field = (label: string, value: string, digit: string) => (mrzDigit(value) === digit ? ok(label, `${value.replace(/<+$/, '') || '(vazio)'} · dígito confere`) : bad(label, `${value.replace(/<+$/, '') || '(vazio)'} · o dígito seria ${mrzDigit(value)}, veio ${digit}`))
  const date = (label: string, v: string, d: string) => { const okDate = /^\d{6}$/.test(v) && Number(v.slice(2, 4)) >= 1 && Number(v.slice(2, 4)) <= 12 && Number(v.slice(4)) >= 1 && Number(v.slice(4)) <= 31; return okDate ? field(label, v, d) : bad(label, `${v}: não é uma data AAMMDD.`) }
  const nation = (label: string, v: string) => (ALPHA3.has(v) || /^(UTO|XX[ABCX]|EU[ETU]|UN[OAK]|XOM|XPO|XCC|XES|XMP|XIM|XDC|XBA|XCE|XEC|D<<)$/.test(v) ? ok(label, v) : warn(label, `${v} não está na lista ISO 3166 (pode ser um código ICAO especial).`))
  const sexOf = (c: string) => (c === 'M' || c === 'F' || c === '<' ? ok('Sexo', c === '<' ? 'Não informado' : c) : bad('Sexo', `${c}: o ICAO aceita M, F ou <.`))
  const name = (v: string) => { const [last, first = ''] = v.replace(/<+$/, '').split('<<'); return ok('Nome', `${last.replace(/</g, ' ')}${first ? `, ${first.replace(/</g, ' ')}` : ''}`) }
  if (lines.length === 2 && lines.every((l) => l.length === 44)) {
    const [a, b] = lines
    return [
      a[0] === 'P' ? ok('Documento', `Passaporte (${a.slice(0, 2)})`) : bad('Documento', 'No TD3 o código começa com P.'),
      nation('Emissor', a.slice(2, 5)), name(a.slice(5)),
      field('Número', b.slice(0, 9), b[9]), nation('Nacionalidade', b.slice(10, 13)),
      date('Nascimento', b.slice(13, 19), b[19]), sexOf(b[20]), date('Validade', b.slice(21, 27), b[27]),
      b.slice(28, 42) === fill('', 14) && (b[42] === '<' || b[42] === '0') ? ok('Dados opcionais', 'Vazio') : field('Dados opcionais', b.slice(28, 42), b[42]),
      field('Dígito composto', b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43), b[43]),
    ]
  }
  if (lines.length === 3 && lines.every((l) => l.length === 30)) {
    const [a, b, c] = lines
    return [
      /^[ACI]/.test(a) ? ok('Documento', `Identidade (${a.slice(0, 2)})`) : bad('Documento', 'No TD1 o código começa com A, C ou I.'),
      nation('Emissor', a.slice(2, 5)), field('Número', a.slice(5, 14), a[14]),
      date('Nascimento', b.slice(0, 6), b[6]), sexOf(b[7]), date('Validade', b.slice(8, 14), b[14]), nation('Nacionalidade', b.slice(15, 18)),
      field('Dígito composto', a.slice(5, 30) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29), b[29]), name(c),
    ]
  }
  return shapeBad('O MRZ tem 2 linhas de 44 caracteres (TD3, passaporte) ou 3 de 30 (TD1, identidade).')
}
