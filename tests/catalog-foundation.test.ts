import { describe, expect, it } from 'vitest'
import { gs1Digit, luhnDigit, luhnValid, mod10Digit, mod11BoletoDigit, mod97, mod97Digits, mod97Valid } from '../src/domain/check-digits.ts'
import { NUMERIC_PRESETS, generateCustomReport, rangedText, validateCustom, type CustomColumn } from '../src/domain/custom.ts'
import { validateStructured } from '../src/domain/inspect/structured.ts'

const day = new Date(2026, 11, 28)

// Exemplos publicados nas fontes de cada algoritmo (conferidos à mão contra elas).
describe('biblioteca de dígitos verificadores', () => {
  it('Luhn: 79927398713 (exemplo do artigo "Luhn algorithm", Wikipédia) e o cartão de teste 4111 1111 1111 1111', () => {
    expect(luhnDigit('7992739871')).toBe(3)
    expect(luhnValid('79927398713')).toBe(true)
    expect(luhnValid('4111111111111111')).toBe(true)
    expect(luhnValid('4111111111111112')).toBe(false)
  })

  it('GS1: EAN-13 4006381333931, UPC-A 036000291452 e EAN-8 73513537 (exemplos dos artigos da Wikipédia)', () => {
    expect(gs1Digit('400638133393')).toBe(1)
    expect(gs1Digit('03600029145')).toBe(2)
    expect(gs1Digit('7351353')).toBe(7)
  })

  it('módulo 97 (ISO 7064 MOD 97-10): IBAN GB82 WEST 1234 5698 7654 32 e LEI 5493001KJTIIGC8Y1R12', () => {
    // IBAN: os 4 primeiros vão para o fim e o resto por 97 precisa dar 1 (ISO 13616; exemplo do artigo "IBAN").
    expect(mod97('WEST12345698765432GB82')).toBe(1)
    // LEI: os 2 últimos são o verificador MOD 97-10 (ISO 17442).
    expect(mod97Digits('5493001KJTIIGC8Y1R')).toBe('12')
    expect(mod97Valid('5493001KJTIIGC8Y1R12')).toBe(true)
    expect(mod97Valid('5493001KJTIIGC8Y1R13')).toBe(false)
  })

  it('módulo 10 e 11 da FEBRABAN: 0 e 10 viram 1 no boleto', () => {
    expect(mod10Digit('001905009')).toBe(5)
    expect(mod11BoletoDigit('0000000000000000000000000000000000000000000')).toBe(1)
  })
})

describe('dígito personalizado no Validar', () => {
  it('confere o último dígito e mostra o certo quando não bate', () => {
    const [good, wrong] = validateStructured('79927398713\n79927398710', 'Dígito', 'Luhn').verdicts
    expect(good.calc).toBe('Válido')
    expect(wrong.calc).toBe('Inválido')
    expect(wrong.checks.find((check) => check.label === 'Dígito verificador')?.detail).toContain('o certo é 3')
  })

  it('no módulo 97 usa os dois últimos caracteres e aceita letras', () => {
    expect(validateStructured('5493001KJTIIGC8Y1R12', 'Dígito', 'Módulo 97 (ISO 7064, 2 dígitos)').verdicts[0].calc).toBe('Válido')
  })
})

describe('predefinições numéricas', () => {
  const column = (type: string, extra: CustomColumn['extra'], rule: CustomColumn['rule'] = 'Válido'): CustomColumn => ({ id: 'v', name: 'v', type, rule, extra })
  const parse = (text: string) => Number(text.replace(/R\$\s|%/g, '').replace(/\./g, '').replace(',', '.'))

  it('cada predefinição gera valores dentro da faixa, com as casas pedidas', () => {
    for (const [type, presets] of Object.entries(NUMERIC_PRESETS)) {
      for (const preset of presets) {
        const extra = { preset: preset.name, min: preset.min, max: preset.max, decimals: preset.decimals }
        const { records } = generateCustomReport({ columns: [column(type, extra)], count: 300, seed: 3, referenceDate: day, consistent: true })
        for (const { values } of records) {
          const value = parse(values.v)
          expect(value, `${preset.name}: ${values.v}`).toBeGreaterThanOrEqual(preset.min)
          expect(value, `${preset.name}: ${values.v}`).toBeLessThanOrEqual(preset.max)
          expect((values.v.replace(/%$/, '').split(',')[1] ?? '').length).toBe(preset.decimals)
        }
      }
    }
  })

  it('formata no padrão brasileiro e o inválido sai da faixa', () => {
    expect(rangedText('Valor monetário', -1234.5, 2)).toBe('-R$ 1.234,50')
    expect(rangedText('Porcentagem', 12.5, 1)).toBe('12,5%')
    const { records } = generateCustomReport({ columns: [column('Porcentagem', { min: 4, max: 25, decimals: 2 }, 'Inválido')], count: 3, seed: 1, referenceDate: day, consistent: true })
    expect(records.map((row) => row.values.v)).toEqual(['', 'abc', '25,01%'])
  })

  it('recusa faixa invertida e casas fora de 0 a 6', () => {
    expect(validateCustom([column('Decimal', { min: 10, max: 1 })], 10)).toMatch(/acima do máximo/)
    expect(validateCustom([column('Decimal', { decimals: 9 })], 10)).toMatch(/casas decimais/)
  })
})
