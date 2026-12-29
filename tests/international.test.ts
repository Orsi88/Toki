import { describe, expect, it } from 'vitest'
import { rng } from '../src/domain/mfEngine.ts'
import { INTL_TYPES, abaDigit, clabeDigit, containerDigit, cusipDigit, intlCell, intlChecks, isinDigit, languageCodes, s10Digit, sedolDigit, vinDigit } from '../src/domain/international.ts'
import { detectIntl } from '../src/domain/international.ts'
import { verdict } from '../src/domain/inspect/verdict.ts'
import '../extension/infer.js'

const T = (globalThis as unknown as { TokiCapture: { inferGenerator: (meta: Record<string, unknown>) => { type: string } } }).TokiCapture

const calc = (kind: string, value: string) => verdict(value, intlChecks(kind, value)).calc

describe('lote C: exemplos publicados', () => {
  it('confere os dígitos dos exemplos das fontes', () => {
    expect(isinDigit('US037833100')).toBe(5) // Apple, Wikipedia
    expect(isinDigit('AU0000XVGZA')).toBe(3)
    expect(cusipDigit('03783310')).toBe(0)
    expect(sedolDigit('026349')).toBe(4) // BAE Systems
    expect(vinDigit('1M8GDM9A_KP042788')).toBe('X')
    expect(containerDigit('CSQU305438')).toBe(3)
    expect(abaDigit('11100002')).toBe(5)
    expect(clabeDigit('03218000011835971')).toBe(9)
    expect(s10Digit('12345678')).toBe(5) // RB123456785GB
  })
  it('dá veredito com os exemplos', () => {
    expect(calc('IBAN', 'GB82 WEST 1234 5698 7654 32')).toBe('Válido')
    expect(calc('IBAN', 'GB83WEST12345698765432')).toBe('Inválido')
    expect(calc('LEI', '5493001KJTIIGC8Y1R12')).toBe('Válido')
    expect(calc('ISIN', 'US0378331005')).toBe('Válido')
    expect(calc('ISIN', 'US0378331006')).toBe('Inválido')
    expect(calc('CUSIP', '037833100')).toBe('Válido')
    expect(calc('SEDOL', '0263494')).toBe('Válido')
    expect(calc('VIN', '1M8GDM9AXKP042788')).toBe('Válido')
    expect(calc('Contêiner (ISO 6346)', 'CSQU3054383')).toBe('Válido')
    expect(calc('ABA (EUA)', '111000025')).toBe('Válido')
    expect(calc('ABA (EUA)', '021000021')).toBe('Válido')
    expect(calc('CLABE (México)', '032180000118359719')).toBe('Válido')
    expect(calc('País (ISO 3166)', 'BRA')).toBe('Válido')
    expect(calc('País (ISO 3166)', 'XYZ')).toBe('Inválido')
    expect(calc('Moeda (ISO 4217)', 'BRL')).toBe('Válido')
    expect(calc('Moeda (ISO 4217)', '986')).toBe('Válido')
    expect(calc('Moeda (ISO 4217)', 'BRR')).toBe('Inválido')
    expect(calc('Idioma (ISO 639)', 'pt-BR')).toBe('Válido')
    expect(calc('Fuso horário', 'America/Sao_Paulo')).toBe('Válido')
    expect(calc('Fuso horário', 'America/Brasilia')).toBe('Inválido')
  })
  it('BIC, UPU S10 e telefone só mostram propriedades', () => {
    expect(calc('BIC/SWIFT', 'DEUTDEFF500')).toBeUndefined()
    expect(intlChecks('BIC/SWIFT', 'DEUTZZFF').some((c) => c.tone === 'bad')).toBe(true)
    expect(calc('Rastreio postal (UPU S10)', 'RB123456785GB')).toBeUndefined()
    expect(calc('Telefone internacional', '+5511961234567')).toBeUndefined()
    expect(intlChecks('Telefone internacional', '+5511961234567').every((c) => c.tone === 'ok')).toBe(true)
    expect(intlChecks('Telefone internacional', '+55119612345678901').some((c) => c.tone === 'bad')).toBe(true)
  })
  it('conhece os idiomas ISO 639-1 pelo navegador', () => {
    expect(languageCodes()).toEqual(expect.arrayContaining(['pt', 'en', 'es', 'ja']))
    expect(languageCodes()).not.toContain('iw')
  })
})

describe('lote C: geração', () => {
  it('cada tipo sai válido e inválido pela própria validação', () => {
    const r = rng(42)
    for (const type of INTL_TYPES) {
      for (let i = 0; i < 60; i++) {
        const good = intlCell(type, false, r, i)!
        expect(intlChecks(type, good).filter((c) => c.tone === 'bad'), `${type} válido: ${good}`).toEqual([])
        const wrong = intlCell(type, true, r, i)!
        expect(intlChecks(type, wrong).some((c) => c.tone !== 'ok'), `${type} inválido: ${wrong}`).toBe(true)
      }
    }
  })
  it('respeita o país escolhido', () => {
    const r = rng(7)
    expect(intlCell('IBAN', false, r, 0, { country: 'BR' })).toMatch(/^BR\d{2}\d{23}[A-Z][A-Z0-9]$/)
    expect(intlCell('Telefone internacional', false, r, 0, { country: 'BR' })).toMatch(/^\+55\d{10,11}$/)
    expect(intlCell('País (ISO 3166)', false, r, 0, { isoFormat: 'Alfa-3' })).toMatch(/^[A-Z]{3}$/)
  })
})

describe('lote C: reconhecimento', () => {
  it('o Descobrir do Validar acha o tipo dos exemplos publicados', () => {
    const cases: [string, string][] = [['GB82WEST12345698765432', 'IBAN'], ['DEUTDEFF500', 'BIC/SWIFT'], ['5493001KJTIIGC8Y1R12', 'LEI'], ['US0378331005', 'ISIN'],
      ['037833100', 'ABA (EUA)'], ['0263494', 'SEDOL'], ['1M8GDM9AXKP042788', 'VIN'], ['CSQU3054383', 'Contêiner (ISO 6346)'], ['032180000118359719', 'CLABE (México)'],
      ['RB123456785GB', 'Rastreio postal (UPU S10)'], ['BRA', 'País (ISO 3166)'], ['BRL', 'Moeda (ISO 4217)'], ['pt-BR', 'Idioma (ISO 639)'], ['America/Sao_Paulo', 'Fuso horário'],
      ['+5511961234567', 'Telefone internacional'], [`38259P50${cusipDigit('38259P50')}`, 'CUSIP']]
    for (const [value, type] of cases) expect(detectIntl(value), value).toBe(type)
  })
  it('a extensão reconhece rótulos e autocomplete', () => {
    const cases: [string, string, string][] = [['IBAN', 'iban', 'IBAN'], ['Código SWIFT', 'swift', 'BIC/SWIFT'], ['ISIN do ativo', 'isin', 'ISIN'], ['Chassi', 'chassi', 'VIN'],
      ['Código de rastreamento', 'rastreio', 'Rastreio postal (UPU S10)'], ['País', 'pais', 'País (ISO 3166)'], ['País de nascimento', 'pais_nasc', 'País (ISO 3166)'],
      ['Moeda', 'moeda', 'Moeda (ISO 4217)'], ['Idioma preferido', 'idioma', 'Idioma (ISO 639)'], ['Fuso horário', 'timezone', 'Fuso horário'],
      ['Telefone internacional', 'phone_intl', 'Telefone internacional'], ['Nome dos pais', 'pais', 'Nome completo'], ['CLABE', 'clabe', 'CLABE (México)']]
    for (const [label, name, type] of cases) expect(T.inferGenerator({ type: 'text', controlType: 'text', label, name }).type, label).toBe(type)
    expect(T.inferGenerator({ type: 'text', controlType: 'text', label: 'x', name: 'x', autocomplete: 'country' }).type).toBe('País (ISO 3166)')
    expect(T.inferGenerator({ type: 'text', controlType: 'text', label: 'x', name: 'x', autocomplete: 'transaction-currency' }).type).toBe('Moeda (ISO 4217)')
  })
})

describe('lote C: preenchimento do País', () => {
  it('escolhe código ou nome pelo campo', async () => {
    await import('../extension/fill.js')
    const F = (globalThis as unknown as { TokiFill: { columnFor: (field: Record<string, unknown>, rule: string, keys: Set<string>) => { extra?: { isoFormat?: string } } } }).TokiFill
    const form = (field: Record<string, unknown>) => F.columnFor({ key: 'p', type: 'País (ISO 3166)', constraints: {}, ...field }, 'Válido', new Set()).extra?.isoFormat
    expect(form({ autocomplete: 'country-name' })).toBe('Nome')
    expect(form({ autocomplete: 'shipping country' })).toBe('Alfa-2')
    expect(form({ constraints: { maxLength: 3 } })).toBe('Alfa-3')
  })
})
