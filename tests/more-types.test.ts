import { describe, expect, it } from 'vitest'
import { generateCustom, type CustomColumn } from '../src/domain/custom.ts'
import { validatePeople } from '../src/domain/inspect/people.ts'
import { validateStructured } from '../src/domain/inspect/structured.ts'
import { MORE_TYPES, cnsValid, pisDigit, tituloDigits } from '../src/domain/more-types.ts'

const day = new Date('2026-12-28T12:00:00')
const run = (type: string, rule: CustomColumn['rule']) =>
  generateCustom({ columns: [{ id: 'v', name: 'v', type, rule }], count: 80, seed: 11, referenceDate: day, consistent: false })
    .map((row) => row.values.v)

// Tipo da Massa → [validador, opção do validador]
const CHECKED: Record<string, ['p' | 's', string]> = {
  'PIS/PASEP/NIS': ['p', 'PIS'], 'Título de eleitor': ['p', 'Título de eleitor'], 'CNS (Cartão SUS)': ['p', 'CNS'],
  RENAVAM: ['p', 'RENAVAM'], Placa: ['p', 'Placa'], Passaporte: ['p', 'Passaporte'],
  URL: ['s', 'URL'], 'Domínio': ['s', 'Domínio'], IPv4: ['s', 'IP'], IPv6: ['s', 'IP'], 'Endereço MAC': ['s', 'MAC'], ISBN: ['s', 'ISBN'],
  'EAN-13': ['s', 'Código de barras'],
}

describe('mais 23 tipos', () => {
  it('todos geram valor válido não vazio', () => {
    expect(MORE_TYPES).toHaveLength(23)
    for (const type of MORE_TYPES) expect(run(type, 'Válido').every(Boolean), type).toBe(true)
  })

  it('válidos passam e inválidos falham no Validar', () => {
    // Com cálculo (dígito, soma): veredito. Só formato: propriedade com tom "bad", sem veredito.
    const CALC = new Set(['PIS/PASEP/NIS', 'Título de eleitor', 'CNS (Cartão SUS)', 'RENAVAM', 'ISBN', 'EAN-13'])
    for (const [type, [where, option]] of Object.entries(CHECKED)) {
      const check = (values: string[]) => (where === 'p' ? validatePeople(values.join('\n'), option, day) : validateStructured(values.join('\n'), option)).verdicts
      const failed = (v: ReturnType<typeof check>[number]) => (CALC.has(type) ? v.tone === 'bad' : v.checks.some((c) => c.tone === 'bad'))
      expect(check(run(type, 'Válido')).every((v) => !failed(v)), `${type} válido`).toBe(true)
      expect(check(run(type, 'Inválido')).every(failed), `${type} inválido`).toBe(true)
    }
  })

  it('regras de dígito', () => {
    // PIS 120.12345.67-? : soma 3+4+0+8+14+18+20+20+18+14 = 119, resto 9, dígito 11 − 9 = 2.
    expect(pisDigit('1201234567')).toBe(2)
    // Título: SP (01) com resto 0 no primeiro dígito vira 1.
    expect(tituloDigits('00000000', '01')[0]).toBe('1')
    expect(cnsValid('700000000000005')).toBe(true)
    expect(cnsValid('700000000000006')).toBe(false)
  })

  it('porta, hora, CVV e validade respeitam a faixa', () => {
    expect(run('Porta', 'Válido').every((v) => Number(v) >= 1024 && Number(v) <= 65535)).toBe(true)
    expect(run('Porta', 'Inválido').every((v) => Number(v) < 1 || Number(v) > 65535)).toBe(true)
    expect(run('Hora', 'Válido').every((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v))).toBe(true)
    expect(run('CVV', 'Válido').every((v) => /^\d{3}$/.test(v))).toBe(true)
    expect(run('Validade (MM/AA)', 'Válido').every((v) => Number(v.slice(3)) > 26 && Number(v.slice(0, 2)) <= 12)).toBe(true)
  })
})
