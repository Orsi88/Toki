import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FILE_DEF } from '../src/domain/mfEngine.ts'
import { generateFiles } from '../src/domain/files.ts'
import { inspectFile } from '../src/domain/inspect/files.ts'

const KINDS = ['PNG', 'JPG', 'GIF', 'PDF', 'WAV', 'AVI', 'ZIP', 'DOCX', 'XLSX', 'PPTX', 'ODT', 'ODS', 'ODP', 'TXT', 'CSV']
const TARGET = 3 * 1024 * 1024
// TOKI_PAD_DIR=<pasta> grava os arquivos para abrir num leitor de verdade (Word, Pillow, pypdf...).
const dump = process.env.TOKI_PAD_DIR

describe('tamanho definido no arquivo real', () => {
  it('chega ao tamanho exato e continua íntegro', async () => {
    if (dump) mkdirSync(dump, { recursive: true })
    for (const sel of KINDS) {
      const [file] = await generateFiles({ ...FILE_DEF, sel: [sel], qtd: 1, tamFixo: true, tam: 3, unid: 'MB' } as never, 7)
      expect([sel, file.bytes.length]).toEqual([sel, TARGET])
      const verdict = await inspectFile({ name: `a.${sel.toLowerCase()}`, bytes: file.bytes })
      expect([sel, verdict.checks.filter((check) => check.tone === 'bad').map((check) => check.detail)]).toEqual([sel, []])
      if (dump) writeFileSync(join(dump, `a.${sel.toLowerCase()}`), file.bytes)
    }
  })

  it('no truncado, corta no tamanho pedido', async () => {
    const [file] = await generateFiles({ ...FILE_DEF, sel: ['PDF'], qtd: 1, tamFixo: true, tam: 3, unid: 'MB', conteudo: 'Truncado' } as never, 7)
    expect(file.bytes.length).toBe(TARGET)
    expect(new TextDecoder().decode(file.bytes.slice(-1024))).not.toMatch(/%%EOF/)
  })
})
