import { describe, expect, it } from 'vitest'
import { defaultExtra, generateCustomReport, validateCustom, type CustomColumn } from '../src/domain/custom.ts'
import { ENG, rng, setReferenceDate } from '../src/domain/mfEngine.ts'
import { cnpjValid, cpfValid, validatePeople } from '../src/domain/inspect/people.ts'
import { UF_DATA, UF_LIST } from '../src/domain/br.ts'

const day = new Date(2026, 11, 28)
const col = (name: string, type: string, extra = defaultExtra(type)): CustomColumn => ({ id: name, name, type, rule: 'Válido', extra })
const repeated = (values: string[]) => values.length - new Set(values).size

describe('massa sem repetição', () => {
  it('10.000 linhas sem e-mail, CPF ou telefone repetido', () => {
    const columns = [col('nome', 'Nome completo'), col('email', 'E-mail'), col('cpf', 'CPF'), col('tel', 'Telefone')]
    const { records, duplicates } = generateCustomReport({ columns, count: 10000, seed: 42, referenceDate: day, consistent: true })
    expect(duplicates).toEqual({})
    for (const name of ['email', 'cpf', 'tel']) expect(repeated(records.map((row) => row.values[name]))).toBe(0)
  })

  it('mantém a pessoa coerente ao refazer a linha', () => {
    const { records } = generateCustomReport({ columns: [col('nome', 'Nome completo'), col('email', 'E-mail')], count: 2000, seed: 7, referenceDate: day, consistent: true })
    const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    for (const row of records) expect(fold(row.values.email)).toContain(fold(row.values.nome.split(' ')[0]))
  })

  it('conta a repetição quando o espaço de valores acaba', () => {
    const { records, duplicates } = generateCustomReport({ columns: [col('uf', 'UF', { unique: true })], count: 40, seed: 1, referenceDate: day, consistent: true })
    expect(new Set(records.map((row) => row.values.uf)).size).toBe(UF_LIST.length)
    expect(duplicates.uf).toBe(40 - UF_LIST.length)
  })

  it('sorteia os 27 estados, com DDD e CEP da faixa do estado', () => {
    const { records } = generateCustomReport({ columns: [col('uf', 'UF', undefined), col('cep', 'CEP', undefined), col('tel', 'Telefone', undefined)], count: 3000, seed: 3, referenceDate: day, consistent: true })
    expect(new Set(records.map((row) => row.values.uf)).size).toBe(27)
    for (const { values } of records.slice(0, 300)) {
      const info = UF_DATA[values.uf]
      expect(info.ddd).toContain(Number(values.tel.slice(1, 3)))
      const prefix = Number(values.cep.slice(0, 5))
      expect(prefix >= info.cep[0] && prefix <= info.cep[1]).toBe(true)
    }
  })

  it('o CPF coerente usa a região fiscal do estado e o validador reconhece todos os DDDs', () => {
    const { records } = generateCustomReport({ columns: [col('uf', 'UF', undefined), col('cpf', 'CPF')], count: 500, seed: 9, referenceDate: day, consistent: true })
    for (const { values } of records) {
      expect(cpfValid(values.cpf)).toBe(true)
      expect(Number(values.cpf.replace(/\D/g, '')[8])).toBe(UF_DATA[values.uf].fiscal)
    }
    const outcome = validatePeople('(68) 99999-1234', 'Telefone', day)
    expect(JSON.stringify(outcome)).toContain('AC')
  })

  it('SKU inválido sem SKU anterior não sai como um SKU válido marcado como falha', () => {
    const { records } = generateCustomReport({ columns: [{ id: 's', name: 'sku', type: 'SKU', rule: 'Inválido', extra: { skuLen: 8 } }], count: 3, seed: 5, referenceDate: day, consistent: false })
    for (const row of records) expect(row.values.sku === '' || row.values.sku.length !== 8).toBe(true)
  })

  it('CNPJ alfanumérico na massa, com DV válido', () => {
    const { records } = generateCustomReport({ columns: [col('cnpj', 'CNPJ', { cnpjFormat: 'Alfanumérico', unique: true })], count: 50, seed: 11, referenceDate: day, consistent: false })
    for (const { values } of records) {
      expect(values.cnpj).toMatch(/[A-Z]/)
      expect(cnpjValid(values.cnpj)).toBe(true)
    }
  })

  it('recusa coluna que colide com a conferência de outra na exportação', () => {
    expect(validateCustom([col('nome', 'Nome completo'), col('check_nome', 'Texto curto')], 10)).toMatch(/colide/)
  })
})

describe('geradores sem repetição', () => {
  it('1.000 nomes e 1.000 e-mails sem repetir', () => {
    setReferenceDate(day)
    for (const id of ['nome', 'email']) {
      const items = ENG[id].run({ ...ENG[id].def, qtd: 1000 }, rng(13))
      const values = items.map((item: { fields: { v: string }[] }) => item.fields[0].v)
      expect(values).toHaveLength(1000)
      expect(repeated(values)).toBe(0)
    }
  })

  it('desligar a opção volta ao sorteio livre', () => {
    setReferenceDate(day)
    const items = ENG.nome.run({ ...ENG.nome.def, unicos: false, qtd: 1000 }, rng(13))
    expect(items).toHaveLength(1000)
  })
})
