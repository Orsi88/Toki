import { describe, expect, it } from 'vitest'

describe('variações de arquivo para upload', () => {
  it('cada variação testa uma regra do site', async () => {
    const engine = await import('../src/extension/engine.ts')
    const head = (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 4))
    const big = await engine.sampleFile('.pdf', true, 'Grande (6 MB)')
    expect(big.bytes.length).toBe(6 * 1024 * 1024)
    expect(head(big.bytes)).toBe('%PDF')
    expect((await engine.sampleFile('.pdf', true, 'Vazio (0 B)')).bytes.length).toBe(0)
    const swapped = await engine.sampleFile('.pdf', true, 'Tipo trocado')
    expect(swapped.name).toMatch(/\.pdf$/)
    expect(head(swapped.bytes)).not.toBe('%PDF')
    expect((await engine.sampleFile('image/png', true, 'Fora do accept')).name).not.toMatch(/\.png$/)
    expect((await engine.sampleFile('.pdf', true, 'Nome com acentos')).name).toMatch(/[À-ÿ]/)
    expect((await engine.sampleFile('.pdf', true, 'Nome com 255 caracteres')).name.length).toBeGreaterThanOrEqual(200)
    const zipBig = await engine.sampleFile('.docx', true, 'Grande (6 MB)')
    expect(zipBig.corrupt).toBe(false)
    expect(zipBig.bytes.length).toBe(6 * 1024 * 1024)
  })
})
