import { describe, expect, it } from 'vitest'
import { rng } from '../src/domain/mfEngine.ts'
import { verhoeffDigit, mod11_10Digit } from '../src/domain/check-digits.ts'
import { FOREIGN_DOCS, foreignChecks, foreignDoc, mrz, mrzChecks, mrzDigit } from '../src/domain/foreign-docs.ts'

const passes = (id: string, value: string) => !foreignChecks(id, value).some((check) => check.tone === 'bad')

// Exemplos publicados nas doctests do python-stdnum 2.2 (válidos e recusados).
const EXAMPLES: Record<string, [string[], string[]]> = {
  'AR-DNI': [['20.123.456'], ['2012345699']],
  'AR-CUIT': [['20-05536168-2'], ['20267565392']],
  'US-SSN': [['536-90-4399'], ['666-00-0000', '078-05-0000']],
  'US-ITIN': [['912-90-3456'], ['123-45-6789', '912-93-4567']],
  'PT-NIF': [['PT 501 964 843'], ['PT 501 964 842']],
  'PT-CC': [['00000000 0 ZZ4'], ['00000000 A ZZ4', '00000000 0 ZZ3']],
  'FR-NIR': [['2 95 10 99 126 111 93', '253072B07300470', '253072A07300443'], ['295109912611199', '253072C07300443']],
  'DE-IDNR': [['36 574 261 809'], ['36574261890', '36554266806']],
  'JP-MYNUMBER': [['6214 9832 0257'], ['6214 9832 0258', '6214 9832 025X']],
  'CL-RUT': [['76086428-5', 'CL 12531909-2'], ['12531909-3', '76086A28-5']],
  'PY-RUC': [['80028061-0', '9991603', '2660-3'], ['800532492', '80123456789']],
  'CO-NIT': [['213.123.432-1'], ['2131234325']],
  'MX-CURP': [['BOXW310820HNERXN09'], ['BOXW310820HNERXN08']],
  'MX-RFC': [['GODE 561231 GR8', 'COMG-600703', 'VACE-460910-SX6'], []],
  'PE-DNI': [['10117410', '10117410-2'], ['10117410-3']],
  'PE-RUC': [['20512333797'], ['20512333798']],
  'ES-DNI': [['54362315-K'], ['54362315Z', '54362315']],
  'ES-NIE': [['x-2482300w'], ['x-2482300a', 'X2482300']],
  'IT-CF': [['RCCMNL83S18D969H'], ['RCCMNL83S18D969']],
  'CA-SIN': [['123-456-782'], ['12345678Z', '823456785']],
  'PL-PESEL': [['44051401359'], ['44051401358', '02381307589']],
  'IN-PAN': [['ACUPA7085R'], ['ACUPA7085RR', 'ABMPA32111', 'ABMXA3211G', 'ACUPA0000R']],
  'IN-AADHAAR': [['234123412346'], ['234123412347', '123412341234', '643343121', '222222222222']],
  // HMRC NIM39110: prefixos proibidos e sufixo A-D.
  'GB-NINO': [['AB 12 34 56 C'], ['GB123456A', 'DA123456A', 'AO123456A', 'AB123456E']],
  // Uruguai: 1.234.567-2 (exemplo das fontes não oficiais dos pesos).
  'UY-CI': [['1.234.567-2'], ['1.234.567-3']],
}

describe('lote D: documentos estrangeiros', () => {
  it('aceita e recusa os exemplos publicados', () => {
    for (const [id, [good, wrong]] of Object.entries(EXAMPLES)) {
      for (const value of good) expect([id, value, passes(id, value)]).toEqual([id, value, true])
      for (const value of wrong) expect([id, value, passes(id, value)]).toEqual([id, value, false])
    }
    // O RFC com dígito errado é ressalva, não recusa: ~1,5% dos números em uso não seguem o dígito.
    expect(foreignChecks('MX-RFC', 'VACE-460910-SX6').some((c) => c.tone === 'warn')).toBe(true)
  })

  it('cada gerado válido passa e cada inválido é recusado', () => {
    const r = rng(42)
    for (const doc of FOREIGN_DOCS) {
      for (let i = 0; i < 60; i++) {
        const holder = { first: 'Ana Beatriz', last: 'Conceição', birth: new Date(1960 + (i % 60), i % 12, 1 + (i % 28)), fem: i % 2 === 0 }
        const valid = foreignDoc(r, doc.id, holder, false, i)
        expect([doc.id, valid, passes(doc.id, valid)]).toEqual([doc.id, valid, true])
        const invalid = foreignDoc(r, doc.id, holder, true, i)
        expect([doc.id, invalid, passes(doc.id, invalid)]).toEqual([doc.id, invalid, false])
      }
    }
  })

  it('codifica nascimento e sexo da pessoa', () => {
    const holder = { first: 'Maria', last: 'Rossi', birth: new Date(1983, 10, 18), fem: true }
    const cf = foreignDoc(rng(1), 'IT-CF', holder, false, 0)
    expect(cf.slice(0, 11)).toBe('RSSMRA83S58')
    expect(foreignDoc(rng(1), 'PL-PESEL', holder, false, 0).slice(0, 6)).toBe('831118')
    expect(foreignDoc(rng(1), 'MX-CURP', holder, false, 0).slice(4, 11)).toBe('831118M')
  })

  it('Descobrir aponta os documentos em que o número passa', () => {
    expect(foreignChecks('', 'X2482300W')[0].detail).toMatch(/NIE/)
  })

  it('confere os algoritmos novos', () => {
    expect(verhoeffDigit('23412341234')).toBe(6) // Aadhaar 2341 2341 2346
    expect(mod11_10Digit('3657426180')).toBe(9) // IdNr 36 574 261 809
  })
})

describe('MRZ (ICAO Doc 9303, 8ª edição)', () => {
  it('recalcula os exemplos da Parte 3, apêndice A', () => {
    expect(mrzDigit('520727')).toBe('3')
    expect(mrzDigit('AB2134<<<')).toBe('5')
    const line = 'HA672242<6YTO5802254M9601086<<<<<<<<<<<<<<0' // exemplo 3: dígito composto 8
    expect(mrzDigit(line.slice(0, 10) + line.slice(13, 20) + line.slice(21, 43))).toBe('8')
  })

  it('aceita o espécime TD3 da Parte 4 e o TD1 da Parte 5', () => {
    const td3 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F3404159ZE184226B<<<<<16'
    expect(mrzChecks(td3).filter((c) => c.tone === 'bad')).toEqual([])
    const td1 = 'I<UTOD231458907<<<<<<<<<<<<<<<\n7408122F1204159UTO<<<<<<<<<<<6\nERIKSSON<<ANNA<MARIA<<<<<<<<<<'
    expect(mrzChecks(td1).filter((c) => c.tone === 'bad')).toEqual([])
    expect(mrzChecks(td1.replace('7408122F', '7408123F')).some((c) => c.tone === 'bad')).toBe(true)
  })

  it('gera MRZ que confere e inválido que não confere', () => {
    const r = rng(7)
    const today = new Date(2026, 11, 29)
    for (const format of ['TD3 (passaporte)', 'TD1 (identidade)']) {
      for (let i = 0; i < 40; i++) {
        const holder = { first: 'João Pedro', last: 'Müller da Silva', birth: new Date(1970 + i, i % 12, 1 + i % 28), fem: i % 2 === 1 }
        expect(mrzChecks(mrz(r, holder, format, 'BR', today, false, i)).filter((c) => c.tone === 'bad')).toEqual([])
        expect(mrzChecks(mrz(r, holder, format, 'BR', today, true, i)).some((c) => c.tone === 'bad')).toBe(true)
      }
    }
    expect(mrz(rng(1), { first: 'Ana', last: 'Souza', birth: new Date(1990, 0, 2), fem: true }, 'TD3 (passaporte)', 'BR', today, false, 0)).toMatch(/^P<BRASOUZA<<ANA</)
  })
})

describe('extensão reconhece documentos estrangeiros', () => {
  it('rótulo inconfundível vira o documento certo', async () => {
    await import('../extension/infer.js')
    const T = (globalThis as unknown as { TokiCapture: { inferGenerator: (m: Record<string, unknown>) => { type: string }; foreignDocOf: (f: Record<string, unknown>) => string } }).TokiCapture
    const cases: [string, string, string][] = [['Social Security Number', 'Documento estrangeiro', 'US-SSN'], ['NIE', 'Documento estrangeiro', 'ES-NIE'], ['Codice Fiscale', 'Documento estrangeiro', 'IT-CF'], ['CURP', 'Documento estrangeiro', 'MX-CURP'], ['Número Aadhaar', 'Documento estrangeiro', 'IN-AADHAAR'], ['MRZ', 'MRZ', '']]
    for (const [label, type, doc] of cases) {
      const meta = { label, type: 'text', controlType: 'input', constraints: {} }
      expect([label, T.inferGenerator(meta).type, T.foreignDocOf(meta)]).toEqual([label, type, doc])
    }
    expect(T.inferGenerator({ label: 'DNI', type: 'text', controlType: 'input', constraints: {} }).type).not.toBe('Documento estrangeiro')
  })
})

describe('Validar › Pessoais', () => {
  it('agrupa as linhas de cada MRZ e confere documentos estrangeiros', async () => {
    const { validatePeople } = await import('../src/domain/inspect/people.ts')
    const text = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F3404159ZE184226B<<<<<16\n\nI<UTOD231458907<<<<<<<<<<<<<<<\n7408122F1204159UTO<<<<<<<<<<<6\nERIKSSON<<ANNA<MARIA<<<<<<<<<<'
    const outcome = validatePeople(text, 'MRZ', new Date())
    expect(outcome.verdicts.map((v) => v.checks.some((c) => c.tone === 'bad'))).toEqual([false, false])
    const docs = validatePeople('X2482300W\nX2482300A', 'Documento estrangeiro', new Date(), '', 'Banco (COMPE)', undefined, 'ES-NIE')
    expect(docs.verdicts.map((v) => v.checks.some((c) => c.tone === 'bad'))).toEqual([false, true])
  })
})
