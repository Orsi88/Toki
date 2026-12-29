import { describe, expect, it } from 'vitest'
import { cnhDigits, rgDigit } from '../src/domain/br.ts'
import { generateCustom, type CustomColumn } from '../src/domain/custom.ts'
import { validatePeople } from '../src/domain/inspect/people.ts'

const day = new Date('2026-12-28T12:00:00')
const run = (type: string, rule: CustomColumn['rule'], extra?: CustomColumn['extra'], count = 60) =>
  generateCustom({ columns: [{ id: 'v', name: 'v', type, rule, extra }], count, seed: 7, referenceDate: day, consistent: true })
    .map((row) => ({ value: row.values.v, check: row.checks.v }))

describe('tipos de identificação e acesso', () => {
  it('senha válida cumpre a política e respeita os limites; inválida quebra alguma regra', () => {
    for (const { value } of run('Senha', 'Válido', { min: 10, maxLength: 16 })) {
      expect(value.length).toBeGreaterThanOrEqual(10)
      expect(value.length).toBeLessThanOrEqual(16)
      expect(value).toMatch(/[A-Z]/); expect(value).toMatch(/[a-z]/); expect(value).toMatch(/\d/); expect(value).toMatch(/[^A-Za-z0-9]/)
    }
    for (const { value, check } of run('Senha', 'Inválido', { min: 10 })) {
      expect(check).toBe('falha')
      const passes = value.length >= 10 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value)
      expect(passes).toBe(false)
    }
  })

  it('RG e CNH válidos passam no validador; inválidos têm o dígito errado', () => {
    for (const { value } of run('RG', 'Válido')) expect(validatePeople(value, 'RG', day).verdicts[0].checks.every((c) => c.tone === 'ok')).toBe(true)
    for (const { value } of run('CNH', 'Válido')) expect(validatePeople(value, 'CNH', day).verdicts[0].checks.every((c) => c.tone === 'ok')).toBe(true)
    for (const { value } of run('CNH', 'Inválido')) expect(cnhDigits(value.slice(0, 9))).not.toBe(value.slice(9))
    for (const { value } of run('RG', 'Inválido')) expect(rgDigit(value.replace(/\D/g, '').slice(0, 8))).not.toBe(value.slice(-1))
  })

  it('OTP, usuário, número do endereço e e-mail ou CPF', () => {
    expect(run('Código OTP', 'Válido').every(({ value }) => /^\d{6}$/.test(value))).toBe(true)
    expect(run('Código OTP', 'Válido', { maxLength: 4 }).every(({ value }) => /^\d{4}$/.test(value))).toBe(true)
    expect(run('Usuário', 'Válido').every(({ value }) => /^[a-z]+\.[a-z]+\d{2}$/.test(value))).toBe(true)
    expect(run('Número do endereço', 'Válido').every(({ value }) => /^\d+$/.test(value))).toBe(true)
    expect(run('E-mail ou CPF', 'Válido').every(({ value }) => value.includes('@') || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(value))).toBe(true)
  })

  it('usuário sai igual ao e-mail da mesma pessoa no modo coerente', () => {
    const rows = generateCustom({ columns: [{ id: 'u', name: 'u', type: 'Usuário', rule: 'Válido' }, { id: 'e', name: 'e', type: 'E-mail', rule: 'Válido' }], count: 20, seed: 3, referenceDate: day, consistent: true })
    for (const row of rows) expect(row.values.e.startsWith(row.values.u.replace(/\d+$/, ''))).toBe(true)
  })
})
