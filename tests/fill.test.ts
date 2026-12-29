import { describe, expect, it } from 'vitest'
import '../extension/fill.js'

type Limits = Record<string, unknown>
const F = (globalThis as unknown as { TokiFill: { fitValue: (value: string, limits?: Limits, freeText?: boolean) => { value: string; fits: boolean } } }).TokiFill

describe('preenchimento dentro dos limites do campo', () => {
  it('tira a máscara quando ela não cabe no tamanho ou no pattern', () => {
    expect(F.fitValue('(11) 91234-5678', { maxLength: 11 })).toEqual({ value: '11912345678', fits: true })
    expect(F.fitValue('123.456.789-09', { pattern: '\\d{11}' })).toEqual({ value: '12345678909', fits: true })
    expect(F.fitValue('01310-100', { pattern: '\\d{5}-\\d{3}' })).toEqual({ value: '01310-100', fits: true })
  })

  it('corta só texto livre; o resto vira "não coube"', () => {
    expect(F.fitValue('Ana Souza Lima', { maxLength: 9 }, true)).toEqual({ value: 'Ana Souza', fits: true })
    expect(F.fitValue('Ana Souza Lima', { maxLength: 9 }).fits).toBe(false)
    expect(F.fitValue('Entrega à tarde', { pattern: '[A-Z]{3}-\\d{4}' }, true).fits).toBe(false)
  })

  it('traz números e datas para dentro de min e max', () => {
    for (let i = 0; i < 50; i += 1) {
      const age = Number(F.fitValue('68', { type: 'number', min: '18', max: '21' }).value)
      expect(age).toBeGreaterThanOrEqual(18)
      expect(age).toBeLessThanOrEqual(21)
      const day = F.fitValue('2013-01-03', { type: 'date', min: '2030-01-01', max: '2030-01-31' }).value
      expect(day >= '2030-01-01' && day <= '2030-01-31').toBe(true)
    }
    expect(F.fitValue('2', { type: 'number', min: '1', max: '3' }).value).toBe('2')
    expect(F.fitValue('1.5', { type: 'number', min: '2', max: '3', step: '0.5' }).value).toMatch(/^(2|2\.5|3)$/)
  })
})
