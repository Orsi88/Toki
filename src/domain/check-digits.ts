// Algoritmos de dígito verificador usados pelos tipos do Toki e pelo "Dígito personalizado" do Validar.
// Todos recebem só a base (sem o dígito) e devolvem o dígito calculado, exceto luhnValid e mod97Valid.

const digits = (base: string) => base.split('').map(Number)

/** Soma ponderada da direita para a esquerda, com os pesos repetidos em ciclo (2, 3, ..., 9, 2, 3...). */
function weightedFromRight(base: string, weights: number[]) {
  return digits(base).reverse().reduce((sum, d, i) => sum + d * weights[i % weights.length], 0)
}
const TWO_TO_NINE = [2, 3, 4, 5, 6, 7, 8, 9]

/** Luhn (ISO/IEC 7812): cartões. */
export function luhnDigit(base: string) {
  const sum = digits(base).reverse().reduce((total, d, i) => {
    const doubled = i % 2 === 0 ? d * 2 : d
    return total + (doubled > 9 ? doubled - 9 : doubled)
  }, 0)
  return (10 - (sum % 10)) % 10
}
export const luhnValid = (full: string) => /^\d{2,}$/.test(full) && luhnDigit(full.slice(0, -1)) === Number(full.slice(-1))

/** Módulo 10 da FEBRABAN: pesos 2 e 1 a partir da direita, somando os algarismos do produto (campos da linha digitável). */
export function mod10Digit(base: string) {
  const sum = digits(base).reverse().reduce((total, d, i) => {
    const value = d * (i % 2 === 0 ? 2 : 1)
    return total + Math.floor(value / 10) + (value % 10)
  }, 0)
  return (10 - (sum % 10)) % 10
}

/** Módulo 11 com pesos 2 a 9 em ciclo; o dígito é 11 − resto, e 10 ou 11 viram 0. */
export function mod11Digit(base: string, weights: number[] = TWO_TO_NINE) {
  const dv = 11 - (weightedFromRight(base, weights) % 11)
  return dv >= 10 ? 0 : dv
}

/** Módulo 11 do código de barras do boleto bancário: 0, 10 e 11 viram 1. */
export function mod11BoletoDigit(base: string) {
  const dv = 11 - (weightedFromRight(base, TWO_TO_NINE) % 11)
  return dv === 0 || dv > 9 ? 1 : dv
}

/** Módulo 11 da arrecadação (convênios, identificador 8 ou 9): resto 0 ou 1 vira 0, resto 10 vira 1. */
export function mod11CollectionDigit(base: string) {
  const rest = weightedFromRight(base, TWO_TO_NINE) % 11
  return rest === 0 || rest === 1 ? 0 : rest === 10 ? 1 : 11 - rest
}

/** Módulo 11 com pesos na ordem da esquerda para a direita (PIS, RENAVAM): 11 − resto, 10 e 11 viram 0. */
export function mod11LeftDigit(base: string, weights: number[]) {
  const rest = digits(base).reduce((sum, d, i) => sum + d * weights[i], 0) % 11
  const dv = 11 - rest
  return dv >= 10 ? 0 : dv
}

/** GS1 (EAN-8, UPC-A, EAN-13, GTIN-14, SSCC, GLN): pesos 3 e 1 a partir da direita. */
export function gs1Digit(base: string) {
  return (10 - (weightedFromRight(base, [3, 1]) % 10)) % 10
}

/** Resto por 97 de um número de qualquer tamanho; letras valem 10 (A) a 35 (Z), como no IBAN e no LEI. */
export function mod97(text: string) {
  const numeric = text.toUpperCase().replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55))
  let rest = 0
  for (const d of numeric) rest = (rest * 10 + Number(d)) % 97
  return rest
}

/** ISO 7064 MOD 97-10: os dois dígitos que, postos no fim, deixam o resto 1. */
export const mod97Digits = (base: string) => String(98 - mod97(`${base}00`)).padStart(2, '0')
export const mod97Valid = (full: string) => /^[0-9A-Za-z]{3,}$/.test(full) && mod97(full) === 1

/** Verhoeff (diedro D5): pega todo erro de um dígito e toda troca de vizinhos. Aadhaar (Índia). */
const VERHOEFF_D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'].map((row) => [...row].map(Number))
const VERHOEFF_P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'].map((row) => [...row].map(Number))
const verhoeffSum = (text: string) => digits(text).reverse().reduce((check, d, i) => VERHOEFF_D[check][VERHOEFF_P[i % 8][d]], 0)
export const verhoeffDigit = (base: string) => VERHOEFF_D[verhoeffSum(`${base}0`)].indexOf(0)
export const verhoeffValid = (full: string) => /^\d{2,}$/.test(full) && verhoeffSum(full) === 0

/** ISO 7064 MOD 11,10 (híbrido): Steuer-IdNr (Alemanha). */
export function mod11_10Digit(base: string) {
  let check = 5
  for (const d of digits(base)) check = ((((check || 10) * 2) % 11) + d) % 10
  return (1 - (((check || 10) * 2) % 11) + 10) % 10
}

/** Algoritmos do "Dígito personalizado" no Validar: nome → quantos dígitos no fim e como calculá-los. */
export const CUSTOM_ALGORITHMS: Record<string, { size: number; alnum?: boolean; digit: (base: string) => string }> = {
  'Luhn': { size: 1, digit: (base) => String(luhnDigit(base)) },
  'Módulo 10 (FEBRABAN)': { size: 1, digit: (base) => String(mod10Digit(base)) },
  'Módulo 11 (resto 10 e 11 → 0)': { size: 1, digit: (base) => String(mod11Digit(base)) },
  'Módulo 11 (boleto: 0, 10 e 11 → 1)': { size: 1, digit: (base) => String(mod11BoletoDigit(base)) },
  'GS1 (EAN, GTIN, SSCC)': { size: 1, digit: (base) => String(gs1Digit(base)) },
  'Módulo 97 (ISO 7064, 2 dígitos)': { size: 2, alnum: true, digit: mod97Digits },
  'Verhoeff': { size: 1, digit: (base) => String(verhoeffDigit(base)) },
  'ISO 7064 MOD 11,10': { size: 1, digit: (base) => String(mod11_10Digit(base)) },
}
