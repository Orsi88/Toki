import { describe, expect, it } from 'vitest'
import { rng } from '../src/domain/mfEngine.ts'
import { CNAB_DEFECTS, CNAB_LAYOUT, buildCnab, cnabChecks, cnabRecord } from '../src/domain/cnab.ts'

const bads = (text: string) => cnabChecks(text).filter((c) => c.tone === 'bad').map((c) => `${c.label}: ${c.detail}`)
const warns = (text: string) => cnabChecks(text).filter((c) => c.tone === 'warn').map((c) => c.label)
const today = new Date(2026, 11, 29, 10, 30, 0)
const build = (kind: 'remessa' | 'retorno', defect = 'Nenhum', count = 20, seed = 7) => buildCnab(rng(seed), { kind, bank: 'Sortear', count, defect, today })

describe('leiaute CNAB 240 (FEBRABAN v10.1)', () => {
  it('cada registro soma 240 posições, sem buraco', () => {
    for (const [name, fields] of Object.entries(CNAB_LAYOUT)) {
      fields.forEach((field, i) => expect([name, field.start]).toEqual([name, i ? fields[i - 1].start + fields[i - 1].size : 1]))
      const last = fields.at(-1)!
      expect([name, last.start + last.size - 1]).toEqual([name, 240])
    }
  })

  it('posições conferidas no PDF: header de arquivo, P, Q, T, U e trailer de lote', () => {
    const at = (name: string, key: string) => { const f = CNAB_LAYOUT[name].find((x) => x.key === key)!; return [f.start, f.size] }
    expect(at('headerArquivo', 'versao')).toEqual([164, 3])
    expect(at('headerArquivo', 'remRet')).toEqual([143, 1])
    expect(at('headerLote', 'versao')).toEqual([14, 3])
    expect(at('P', 'vencimento')).toEqual([78, 8])
    expect(at('P', 'valor')).toEqual([86, 15])
    expect(at('P', 'moeda')).toEqual([228, 2])
    expect(at('Q', 'inscricao')).toEqual([19, 15])
    expect(at('Q', 'uf')).toEqual([152, 2])
    expect(at('T', 'valor')).toEqual([82, 15])
    expect(at('T', 'motivo')).toEqual([214, 10])
    expect(at('U', 'valorPago')).toEqual([78, 15])
    expect(at('U', 'dataCredito')).toEqual([146, 8])
    expect(at('trailerLote', 'aviso')).toEqual([116, 8])
    expect(at('trailerArquivo', 'qtdRegistros')).toEqual([24, 6])
  })

  it('numérico à direita com zeros, alfanumérico à esquerda com brancos e sem acento', () => {
    const line = cnabRecord('Q', { banco: 1, lote: 1, registro: 3, seq: 7, segmento: 'Q', nome: 'João Ação' })
    expect(line.slice(0, 14)).toBe('0010001300007Q')
    expect(line.slice(33, 73)).toBe('JOAO ACAO'.padEnd(40, ' '))
  })
})

describe('gerador e validador CNAB 240 de cobrança', () => {
  it('remessa e retorno saem limpos: só o aviso de que os campos do banco variam', () => {
    for (const kind of ['remessa', 'retorno'] as const) for (const seed of [1, 2, 3]) {
      const text = build(kind, 'Nenhum', 25, seed)
      expect([kind, bads(text)]).toEqual([kind, []])
      expect([kind, warns(text)]).toEqual([kind, ['Campos do banco']])
      expect(text.split('\r\n').filter(Boolean).every((line) => line.length === 240)).toBe(true)
    }
  })

  it('a estrutura é header, lote com P+Q (ou T+U) e os trailers com as contagens', () => {
    const lines = build('remessa', 'Nenhum', 3).split('\r\n').filter(Boolean)
    expect(lines.map((l) => `${l[7]}${l[7] === '3' ? l[13] : ''}`)).toEqual(['0', '1', '3P', '3Q', '3P', '3Q', '3P', '3Q', '5', '9'])
    expect(lines[8].slice(17, 23)).toBe('000008')
    expect(lines[9].slice(17, 29)).toBe('000001000010')
    const retorno = build('retorno', 'Nenhum', 4).split('\r\n').filter(Boolean)
    const sum = retorno.filter((l) => l[13] === 'T' && l[7] === '3').reduce((total, l) => total + Number(l.slice(81, 96)), 0)
    expect(Number(retorno.at(-2)!.slice(29, 46))).toBe(sum)
  })

  it('cada defeito é apontado', () => {
    const expected: Record<string, string> = {
      'Linha com 239 posições': 'Tamanho das linhas', 'Campo numérico com branco': 'Formato dos campos', 'Segmento fora de ordem': 'Ordem dos segmentos',
      'Sequência quebrada': 'Sequência no lote', 'Total do trailer errado': 'Lotes e totais', 'Data inválida': 'Formato dos campos', 'CPF/CNPJ com DV errado': 'Inscrição do pagador',
    }
    for (const kind of ['remessa', 'retorno'] as const) for (const defect of CNAB_DEFECTS.slice(1)) {
      const text = build(kind, defect)
      if (defect === 'Versão do layout errada') expect(warns(text)).toContain('Versão do layout')
      else expect([kind, defect, bads(text).some((b) => b.startsWith(expected[defect]))]).toEqual([kind, defect, true])
    }
  })

  it('aponta linha e posição do campo errado', () => {
    const text = build('remessa', 'Campo numérico com branco', 3)
    expect(bads(text).join(' ')).toMatch(/linha 5, posições 86 a 100 \(Valor do título\)/)
  })

  it('10.000 títulos validam em menos de 2 s', () => {
    const text = build('retorno', 'Nenhum', 10000)
    const start = performance.now()
    expect(bads(text)).toEqual([])
    expect(performance.now() - start).toBeLessThan(2000)
  })
})

describe('CNAB em Arquivos, no Validar e na extensão', () => {
  it('Arquivos gera .REM e .RET que o investigador aprova; tamanho definido vira quantidade de títulos', async () => {
    const { generateFiles } = await import('../src/domain/files.ts')
    const { FILE_DEF } = await import('../src/domain/mfEngine.ts')
    const { inspectFile } = await import('../src/domain/inspect/files.ts')
    for (const ext of ['REM', 'RET']) {
      const [file] = await generateFiles({ ...FILE_DEF, sel: [ext], qtd: 1, cnabQtd: 5 } as never, 3)
      const verdict = await inspectFile({ name: `cobranca.${ext.toLowerCase()}`, bytes: file.bytes })
      expect([ext, verdict.checks.filter((c) => c.tone === 'bad').map((c) => c.label)]).toEqual([ext, []])
      expect(verdict.checks.some((c) => c.label === 'Tipo real' && c.detail.includes('CNAB 240'))).toBe(true)
      const [big] = await generateFiles({ ...FILE_DEF, sel: [ext], qtd: 1, tamFixo: true, tam: 1, unid: 'MB' } as never, 3)
      expect(Math.abs(big.bytes.length - 1024 ** 2)).toBeLessThan(2 * 242)
      expect(bads(new TextDecoder().decode(big.bytes))).toEqual([])
    }
    const [txt] = await generateFiles({ ...FILE_DEF, sel: ['RET'], qtd: 1 } as never, 4)
    const asTxt = await inspectFile({ name: 'retorno.txt', bytes: txt.bytes })
    expect(asTxt.checks.find((c) => c.label === 'Extensão')?.tone).toBe('ok')
  })

  it('upload que aceita .rem recebe uma remessa válida', async () => {
    const engine = await import('../src/extension/engine.ts')
    const sample = await engine.sampleFile('.rem,.ret', true, 'Válido')
    expect(sample.name).toMatch(/\.rem$/)
    expect(bads(new TextDecoder().decode(sample.bytes))).toEqual([])
  })
})
