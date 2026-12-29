import { describe, expect, it } from 'vitest'
import { rng } from '../src/domain/mfEngine.ts'
import { OFX_DEFECTS, buildOfx, ofxChecks } from '../src/domain/ofx.ts'

const bads = (text: string) => ofxChecks(text).filter((c) => c.tone === 'bad').map((c) => `${c.label}: ${c.detail}`)
const warns = (text: string) => ofxChecks(text).filter((c) => c.tone === 'warn').map((c) => c.label)

// OFX 2.2, seção 11.14.1 (resposta do Statement Download), com o cabeçalho da seção 2.8.2. Comentários do exemplo mantidos.
const SPEC = `<?OFX OFXHEADER="200" VERSION="220" SECURITY="NONE" OLDFILEUID="NONE" NEWFILEUID="NONE"?>
<OFX> <!-- Begin response data -->
<SIGNONMSGSRSV1>
<SONRS> <!-- Begin signon -->
<STATUS> <!-- Begin status aggregate -->
<CODE>0</CODE> <!-- OK -->
<SEVERITY>INFO</SEVERITY>
</STATUS>
<DTSERVER>20051029101003</DTSERVER>
<LANGUAGE>ENG</LANGUAGE>
<DTPROFUP>19991029101003</DTPROFUP>
<DTACCTUP>20031029101003</DTACCTUP>
<FI>
<ORG>NCH</ORG>
<FID>1001</FID>
</FI>
</SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1001</TRNUID>
<STATUS>
<CODE>0</CODE>
<SEVERITY>INFO</SEVERITY>
</STATUS>
<STMTRS>
<CURDEF>USD</CURDEF>
<BANKACCTFROM>
<BANKID>121099999</BANKID>
<ACCTID>999988</ACCTID>
<ACCTTYPE>CHECKING</ACCTTYPE>
</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>20051001</DTSTART>
<DTEND>20051028</DTEND>
<STMTTRN>
     <TRNTYPE>CHECK</TRNTYPE>
<DTPOSTED>20051004</DTPOSTED>
     <TRNAMT>-200.00</TRNAMT>
      <FITID>00002</FITID>
   <CHECKNUM>1000</CHECKNUM>
</STMTTRN>
     <STMTTRN>
      <TRNTYPE>ATM</TRNTYPE>
      <DTPOSTED>20051020</DTPOSTED>
      <DTUSER>20051020</DTUSER>
      <TRNAMT>-300.00</TRNAMT>
      <FITID>00003</FITID>
    </STMTTRN>
</BANKTRANLIST>
<LEDGERBAL>
<BALAMT>200.29</BALAMT>
<DTASOF>200510291120</DTASOF>
</LEDGERBAL>
<AVAILBAL>
<BALAMT>200.29</BALAMT>
<DTASOF>200510291120</DTASOF>
</AVAILBAL>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`

const today = new Date(2026, 11, 29)
const make = (version: string, account: string, defect = 'Nenhum', count = 40) => buildOfx(rng(11), { version, account, count, days: 30, defect, today })

describe('OFX', () => {
  it('aceita o exemplo da especificação OFX 2.2 (11.14.1)', () => {
    expect(bads(SPEC)).toEqual([])
    expect(ofxChecks(SPEC).find((c) => c.label === 'Transações')?.detail).toMatch(/^2 /)
  })

  it('a mesma resposta em SGML 1.0.2 (sem fecho dos elementos) também passa', () => {
    const sgml = `OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nSECURITY:NONE\nENCODING:USASCII\nCHARSET:NONE\nCOMPRESSION:NONE\nOLDFILEUID:NONE\nNEWFILEUID:NONE\n\n${SPEC.split('\n').slice(1).join('\n').replace(/<\/(CODE|SEVERITY|DTSERVER|LANGUAGE|DTPROFUP|DTACCTUP|ORG|FID|TRNUID|CURDEF|BANKID|ACCTID|ACCTTYPE|DTSTART|DTEND|TRNTYPE|DTPOSTED|DTUSER|TRNAMT|FITID|CHECKNUM|BALAMT|DTASOF)>/g, '')}`
    expect(bads(sgml)).toEqual([])
    // No XML (2.x), elemento sem fecho é erro.
    expect(bads(SPEC.replace('<CODE>0</CODE> <!-- OK -->', '<CODE>0'))).not.toEqual([])
  })

  it('gera extratos válidos nas duas versões e nos três tipos de conta', () => {
    for (const version of ['1.0.2 (SGML)', '2.2 (XML)']) {
      for (const account of ['Conta corrente', 'Poupança', 'Cartão de crédito']) {
        const text = make(version, account)
        expect([version, account, bads(text), warns(text)]).toEqual([version, account, [], []])
      }
    }
  })

  it('o saldo final é o inicial mais as transações e os FITID não se repetem', () => {
    const text = make('2.2 (XML)', 'Cartão de crédito', 'Nenhum', 200)
    const amounts = [...text.matchAll(/<TRNAMT>([^<]+)</g)].map((m) => Math.round(Number(m[1]) * 100))
    const balance = Math.round(Number(/<BALAMT>([^<]+)</.exec(text)![1]) * 100)
    expect(balance).toBe(amounts.reduce((a, b) => a + b, 0)) // cartão começa em zero
    const fitids = [...text.matchAll(/<FITID>([^<]+)</g)].map((m) => m[1])
    expect(new Set(fitids).size).toBe(200)
  })

  it('cada defeito é acusado', () => {
    const expected: Record<string, RegExp> = {
      'FITID repetido': /^FITID repetido/, 'Data inválida': /^DTPOSTED/, 'Valor com milhar': /^TRNAMT/, 'NAME acima de 32': /^NAME/,
      'Agregado sem fechar': /^Estrutura/, 'Sem cabeçalho': /^Cabeçalho/, 'Acento em USASCII': /^Codificação/,
    }
    for (const version of ['1.0.2 (SGML)', '2.2 (XML)']) {
      for (const defect of OFX_DEFECTS.filter((d) => d !== 'Nenhum' && d !== 'Sinal trocado')) {
        const found = bads(make(version, 'Conta corrente', defect))
        expect([version, defect, found.some((line) => expected[defect].test(line))]).toEqual([version, defect, true])
      }
      expect(warns(make(version, 'Conta corrente', 'Sinal trocado'))).toContain('Sinal')
    }
  })

  it('5 mil transações validam rápido', () => {
    const text = make('1.0.2 (SGML)', 'Conta corrente', 'Nenhum', 5000)
    const started = performance.now()
    expect(bads(text)).toEqual([])
    expect(performance.now() - started).toBeLessThan(2000)
  })
})

describe('OFX em Arquivos, no Validar e na extensão', () => {
  it('o gerador de Arquivos produz OFX que o investigador aprova, e o defeito aparece', async () => {
    const { generateFiles } = await import('../src/domain/files.ts')
    const { FILE_DEF } = await import('../src/domain/mfEngine.ts')
    const { inspectFile } = await import('../src/domain/inspect/files.ts')
    for (const ofxVersao of ['1.0.2 (SGML)', '2.2 (XML)']) {
      const [good] = await generateFiles({ ...FILE_DEF, sel: ['OFX'], qtd: 1, ofxVersao } as never, 3)
      const verdict = await inspectFile({ name: 'extrato.ofx', bytes: good.bytes })
      expect([ofxVersao, verdict.checks.filter((c) => c.tone !== 'ok').map((c) => c.label)]).toEqual([ofxVersao, []])
      const [broken] = await generateFiles({ ...FILE_DEF, sel: ['OFX'], qtd: 1, ofxVersao, ofxDefeito: 'FITID repetido' } as never, 3)
      expect((await inspectFile({ name: 'extrato.ofx', bytes: broken.bytes })).checks.some((c) => c.label === 'FITID repetido')).toBe(true)
    }
  })

  it('upload que aceita .ofx recebe um OFX válido', async () => {
    const engine = await import('../src/extension/engine.ts')
    const sample = await engine.sampleFile('.ofx', true, 'Válido')
    expect(sample.name).toMatch(/\.ofx$/)
    expect(bads(new TextDecoder().decode(sample.bytes))).toEqual([])
  })
})
