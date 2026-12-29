import { describe, expect, it } from 'vitest'
import { generateCustomReport, type CustomColumn } from '../src/domain/custom.ts'
import { IE_UFS, accessKeyChecks, accessKeyDigit, gs1Checks, ieCheck, ieChecks, ieValue, pixIdChecks } from '../src/domain/fiscal.ts'
import { rng } from '../src/domain/mfEngine.ts'
import { OFFICIAL_TYPES, ibgeDigit, officialCell, officialChecks } from '../src/domain/official.ts'
import '../extension/infer.js'

const day = new Date(2026, 11, 29)
const T = (globalThis as unknown as { TokiCapture: { inferGenerator: (meta: Record<string, unknown>) => { type: string } } }).TokiCapture

// Exemplos das páginas do Sintegra (sintegra.gov.br/Cad_Estados/cad_XX.html). AM, RJ e MS não trazem exemplo.
const SINTEGRA: [string, string][] = [
  ['AC', '0100482300112'], ['AL', '240000048'], ['AP', '030123459'], ['BA', '12345663'], ['BA', '61234557'], ['BA', '100000306'],
  ['CE', '060000015'], ['DF', '0730000100109'], ['ES', '999999990'], ['GO', '109876547'], ['MA', '120000385'], ['MT', '00130000019'],
  ['MG', '0623079040081'], ['PA', '159999995'], ['PA', '750000023'], ['PB', '060000015'], ['PR', '1234567850'], ['PE', '032141840'],
  ['PE', '18100100000049'], ['PI', '012345679'], ['RN', '200400401'], ['RN', '2000400400'], ['RO', '101625213'], ['RO', '00000000625213'],
  ['RR', '240061536'], ['RR', '240066281'], ['RS', '2243658792'], ['SC', '251040852'], ['SP', '110042490114'], ['SP', 'P-01100424.3/002'],
  ['SE', '271234563'], ['TO', '29010227836'],
]

describe('Inscrição Estadual (Sintegra)', () => {
  it.each(SINTEGRA)('%s %s confere', (uf, ie) => {
    expect(ieCheck(uf, ie)).toBe('ok')
  })

  // No produtor rural de SP o verificador é o 9º algarismo (P-01100424.3/002), não o último.
  it.each(SINTEGRA.filter(([, ie]) => !ie.startsWith('P')))('%s %s com o último dígito trocado não confere', (uf, ie) => {
    const wrong = ie.slice(0, -1) + ((Number(ie.slice(-1)) + 1) % 10)
    expect(ieCheck(uf, wrong)).not.toBe('ok')
  })

  it('produtor rural de SP com o verificador trocado não confere', () => {
    expect(ieCheck('SP', 'P-01100424.4/002')).toBe('dv')
  })

  it('o gerador sai válido nas 27 UFs, e o inválido não', () => {
    expect(IE_UFS).toHaveLength(27)
    for (const uf of IE_UFS) {
      const r = rng(uf.charCodeAt(0) * 31 + uf.charCodeAt(1))
      for (let i = 0; i < 200; i += 1) {
        const ie = ieValue(r, uf)
        expect(ieCheck(uf, ie), `${uf} ${ie}`).toBe('ok')
        expect(ieCheck(uf, ieValue(r, uf, true)), uf).not.toBe('ok')
      }
    }
  })

  it('sem UF, diz em quais regras o número passa', () => {
    expect(ieChecks('110042490114').find((check) => check.label === 'UF')?.detail).toContain('SP')
  })
})

describe('chave de acesso (MOC)', () => {
  it('exemplo oficial: soma 644, resto 6, dígito 5', () => {
    expect(accessKeyDigit('5206043300991100250655012000000780026730161')).toBe(5)
    expect(accessKeyChecks('52060433009911002506550120000007800267301615')[0].tone).toBe('ok')
    expect(accessKeyChecks('52060433009911002506550120000007800267301614')[0].tone).toBe('bad')
  })

  it('a Massa gera chaves válidas de cada modelo, inclusive com CNPJ alfanumérico', () => {
    for (const dfeModel of ['NF-e', 'NFC-e', 'CT-e', 'MDF-e']) {
      const columns: CustomColumn[] = [{ id: 'k', name: 'k', type: 'Chave de acesso', rule: 'Válido', extra: { dfeModel, cnpjFormat: 'Misto', unique: true } }]
      for (const { values } of generateCustomReport({ columns, count: 100, seed: 5, referenceDate: day, consistent: true }).records) {
        expect(values.k).toMatch(/^\d{6}[A-Z0-9]{12}\d{26}$/)
        expect(accessKeyChecks(values.k).every((check) => check.tone === 'ok'), values.k).toBe(true)
      }
    }
  })
})

describe('GS1 e PIX', () => {
  it('confere GTIN, SSCC e GLN pelo dígito', () => {
    expect(gs1Checks('4006381333931')[1].tone).toBe('ok')
    expect(gs1Checks('73513537')[1].tone).toBe('ok')
    expect(gs1Checks('4006381333932')[1].tone).toBe('bad')
    const columns: CustomColumn[] = ['GTIN', 'SSCC', 'GLN'].map((type) => ({ id: type, name: type, type, rule: 'Válido' as const, extra: type === 'GTIN' ? { gtinLen: 14 } : undefined }))
    for (const { values } of generateCustomReport({ columns, count: 50, seed: 2, referenceDate: day, consistent: true }).records) {
      expect(values.GTIN).toHaveLength(14)
      expect(values.SSCC).toHaveLength(18)
      for (const value of Object.values(values)) expect(gs1Checks(value)[1].tone, value).toBe('ok')
    }
  })

  it('lê o exemplo oficial de EndToEndId da API Pix e recusa o txid curto', () => {
    const checks = pixIdChecks('E12345678202009091221abcdef12345')
    expect(checks.map((check) => check.tone)).toEqual(['ok', 'ok', 'ok'])
    expect(pixIdChecks('abc').find((check) => check.label === 'Tamanho')?.tone).toBe('warn')
  })
})

describe('extensão reconhece os campos', () => {
  it.each([
    ['Inscrição estadual', 'ie', 'Inscrição Estadual'],
    ['Chave de acesso da NF-e', 'chaveNfe', 'Chave de acesso'],
    ['GTIN', 'gtin', 'GTIN'],
    ['SSCC', 'sscc', 'SSCC'],
    ['EndToEndId', 'endToEndId', 'PIX EndToEndId'],
    ['Txid', 'txid', 'PIX txid'],
  ])('%s', (label, name, type) => {
    expect(T.inferGenerator({ type: 'text', controlType: 'text', label, name }).type).toBe(type)
  })
})

describe('códigos de tabela oficial (lote B2)', () => {
  it('cada tipo gera códigos da tabela, e o inválido fica fora dela', () => {
    const r = rng(9)
    for (const kind of OFFICIAL_TYPES) {
      for (let i = 0; i < 100; i += 1) {
        const good = officialCell(kind, false, r, { uf: 'MG', city: 'Belo Horizonte' })!
        expect(officialChecks(kind, good).every((check) => check.tone !== 'bad'), `${kind} ${good}`).toBe(true)
        const wrong = officialCell(kind, true, r, { uf: 'MG', city: 'Belo Horizonte' })!
        expect(officialChecks(kind, wrong).some((check) => check.tone === 'bad'), `${kind} ${wrong}`).toBe(true)
      }
    }
  })

  it('o município segue a cidade da linha e o dígito do IBGE confere', () => {
    expect(officialCell('Código IBGE do município', false, rng(1), { uf: 'SP', city: 'São Paulo' })).toBe('3550308')
    expect(ibgeDigit('355030')).toBe(8)
    // Uma das 9 exceções listadas no Manual da NF-e: vale o código da tabela.
    expect(officialChecks('Código IBGE do município', '2201919').map((check) => check.tone)).toEqual(['ok', 'ok', 'warn'])
  })

  it('confere códigos conhecidos', () => {
    expect(officialChecks('Banco (COMPE)', '001')[1].detail).toMatch(/Banco do Brasil/i)
    expect(officialChecks('CFOP', '5.102')[1].detail).toMatch(/Venda de mercadoria adquirida ou recebida de terceiros/)
    expect(officialChecks('CFOP', '5.150')[0].tone).toBe('bad')
    expect(officialChecks('CST ICMS', '052')[1].tone).toBe('bad')
    expect(officialChecks('CSOSN', '102')[0].tone).toBe('ok')
  })

  it('a extensão reconhece os campos', () => {
    for (const [label, type] of [['NCM', 'NCM'], ['CFOP', 'CFOP'], ['CST', 'CST ICMS'], ['CSOSN', 'CSOSN'], ['CNAE principal', 'CNAE'], ['Código do município (IBGE)', 'Código IBGE do município'], ['Código do banco', 'Banco (COMPE)'], ['ISPB', 'ISPB']]) {
      expect(T.inferGenerator({ type: 'text', controlType: 'text', label, name: 'x' }).type, label).toBe(type)
    }
  })
})
