// Códigos de tabela oficial (lote B2). Um código sorteado ao acaso não existe: o válido sai da tabela, o inválido fica fora dela.
// Tabelas grandes em src/data (npm run tabelas). CST e CSOSN à mão, do Convênio s/nº de 1970 (CONFAZ):
// Tabela A pelo Ajuste SINIEF 20/12 e 15/13; Tabela B pelo Ajuste SINIEF 39/23 com os itens 12, 13, 52, 72 e 74
// revogados pelo Ajuste SINIEF 20/24 (efeitos a partir de 09.07.24); Anexo III-A (CSOSN) pelo Ajuste SINIEF 39/23.
import bancos from '../data/bancos.json'
import cfop from '../data/cfop.json'
import cnae from '../data/cnae.json'
import municipios from '../data/municipios.json'
import ncm from '../data/ncm.json'
import { UF_IBGE } from './fiscal.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const digits = (r: Random, n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('')

export const CST_ORIGEM: [string, string][] = [
  ['0', 'Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8'],
  ['1', 'Estrangeira - Importação direta, exceto a indicada no código 6'],
  ['2', 'Estrangeira - Adquirida no mercado interno, exceto a indicada no código 7'],
  ['3', 'Nacional, com Conteúdo de Importação superior a 40% e inferior ou igual a 70%'],
  ['4', 'Nacional, produzida conforme os processos produtivos básicos'],
  ['5', 'Nacional, com Conteúdo de Importação inferior ou igual a 40%'],
  ['6', 'Estrangeira - Importação direta, sem similar nacional, em lista da CAMEX e gás natural'],
  ['7', 'Estrangeira - Adquirida no mercado interno, sem similar nacional, em lista da CAMEX e gás natural'],
  ['8', 'Nacional, com Conteúdo de Importação superior a 70%'],
]
export const CST_TRIBUTACAO: [string, string][] = [
  ['00', 'Tributada integralmente'],
  ['02', 'Tributação monofásica própria sobre combustíveis'],
  ['10', 'Tributada com ICMS devido por substituição tributária, relativo às operações e prestações subsequentes'],
  ['15', 'Tributação monofásica própria e com responsabilidade pela retenção sobre combustíveis'],
  ['20', 'Tributada com redução de base de cálculo'],
  ['30', 'Isenta ou não tributada com ICMS devido por substituição tributária'],
  ['40', 'Isenta'],
  ['41', 'Não tributada'],
  ['50', 'Suspensão'],
  ['51', 'Diferimento'],
  ['53', 'Tributação monofásica sobre combustíveis com recolhimento diferido'],
  ['60', 'ICMS cobrado anteriormente por substituição tributária ou por antecipação com encerramento de tributação'],
  ['61', 'Tributação monofásica sobre combustíveis cobrada anteriormente'],
  ['70', 'Tributada com redução de base de cálculo e com ICMS devido por substituição tributária relativo às operações e prestações subsequentes'],
  ['90', 'Outras'],
]
export const CSOSN: [string, string][] = [
  ['101', 'Tributada pelo Simples Nacional com permissão de crédito'],
  ['102', 'Tributada pelo Simples Nacional sem permissão de crédito'],
  ['103', 'Isenção do ICMS no Simples Nacional para faixa de receita bruta'],
  ['201', 'Tributada pelo Simples Nacional com permissão de crédito e com cobrança do ICMS por substituição tributária'],
  ['202', 'Tributada pelo Simples Nacional sem permissão de crédito e com cobrança do ICMS por substituição tributária'],
  ['203', 'Isenção do ICMS no Simples Nacional para faixa de receita bruta e com cobrança do ICMS por substituição tributária'],
  ['300', 'Imune'],
  ['400', 'Não tributada pelo Simples Nacional'],
  ['500', 'ICMS cobrado anteriormente por substituição tributária (substituído) ou por antecipação'],
  ['900', 'Outros'],
]

const BANKS = (bancos.itens as [string, string, string][])
const COMPE = new Map(BANKS.filter(([, compe]) => compe).map(([ispb, compe, name]) => [compe, { ispb, name }]))
const ISPB = new Map(BANKS.map(([ispb, compe, name]) => [ispb, { compe, name }]))
const TOWNS = new Map(municipios.itens as [string, string][])
const TOWNS_BY_UF = new Map<string, [string, string][]>()
for (const [code, name] of TOWNS) {
  const uf = Object.keys(UF_IBGE).find((key) => UF_IBGE[key] === code.slice(0, 2)) ?? ''
  if (!TOWNS_BY_UF.has(uf)) TOWNS_BY_UF.set(uf, [])
  TOWNS_BY_UF.get(uf)!.push([code, name])
}
const CNAE = new Map(cnae.itens as [string, string][])
const NCM = new Set(ncm.itens as string[])
const CFOP = new Map(cfop.itens as [string, string][])
const ORIGEM = new Map(CST_ORIGEM)
const TRIBUTACAO = new Map(CST_TRIBUTACAO)
const SIMPLES = new Map(CSOSN)
const CNAE_CODES = [...CNAE.keys()]
const NCM_CODES = [...NCM]
const CFOP_CODES = [...CFOP.keys()]
const COMPE_CODES = [...COMPE.keys()]
const ISPB_CODES = [...ISPB.keys()]

/** Bancos com código COMPE, para a Conta bancária. */
export const bankList = () => COMPE_CODES.map((code) => ({ code, name: COMPE.get(code)!.name }))

/**
 * Dígito do código IBGE do município (Manual da NF-e): pesos 1 e 2 alternados nos 6 primeiros, somando os algarismos
 * de cada produto; 0 quando a soma é múltipla de 10, senão 10 − resto. Nove municípios fogem da regra e valem pela tabela.
 */
export function ibgeDigit(code6: string) {
  const sum = code6.split('').reduce((total, d, i) => { const p = Number(d) * (i % 2 === 0 ? 1 : 2); return total + Math.floor(p / 10) + (p % 10) }, 0)
  return (10 - (sum % 10)) % 10
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const fmtCnae = (code: string) => `${code.slice(0, 4)}-${code[4]}/${code.slice(5)}`
const fmtNcm = (code: string) => `${code.slice(0, 4)}.${code.slice(4, 6)}.${code.slice(6)}`
const fmtCfop = (code: string) => `${code[0]}.${code.slice(1)}`
/** Sorteia um código com a forma certa que não está na tabela. */
function outside(has: (code: string) => boolean, make: () => string) {
  for (;;) { const code = make(); if (!has(code)) return code }
}

export type OfficialKind = 'Banco (COMPE)' | 'ISPB' | 'Código IBGE do município' | 'CNAE' | 'NCM' | 'CFOP' | 'CST ICMS' | 'CSOSN'
export const OFFICIAL_TYPES: OfficialKind[] = ['Banco (COMPE)', 'ISPB', 'Código IBGE do município', 'CNAE', 'NCM', 'CFOP', 'CST ICMS', 'CSOSN']

/** Valor de um tipo deste arquivo; `null` quando o tipo é de outro lugar. city e uf vêm da pessoa da linha. */
export function officialCell(type: string, invalid: boolean, r: Random, place: { uf: string; city: string }): string | null {
  switch (type) {
    case 'Banco (COMPE)':
      return invalid ? outside((code) => COMPE.has(code), () => digits(r, 3)) : pick(r, COMPE_CODES)
    case 'ISPB':
      return invalid ? pick(r, [outside((code) => ISPB.has(code), () => digits(r, 8)), digits(r, 7)]) : pick(r, ISPB_CODES)
    case 'Código IBGE do município': {
      const towns = TOWNS_BY_UF.get(place.uf) ?? [...TOWNS]
      const same = towns.find(([, name]) => fold(name) === fold(place.city))
      const [code] = same ?? pick(r, towns)
      if (!invalid) return code
      // Dígito trocado, ou um código com o dígito certo que não é de nenhum município.
      return r() < 0.5 ? code.slice(0, 6) + ((Number(code[6]) + 1) % 10) : outside((c) => TOWNS.has(c), () => { const base = (UF_IBGE[place.uf] ?? '35') + digits(r, 4); return base + ibgeDigit(base) })
    }
    case 'CNAE':
      return fmtCnae(invalid ? outside((code) => CNAE.has(code), () => digits(r, 7)) : pick(r, CNAE_CODES))
    case 'NCM':
      return fmtNcm(invalid ? outside((code) => NCM.has(code), () => digits(r, 8)) : pick(r, NCM_CODES))
    case 'CFOP':
      return fmtCfop(invalid ? outside((code) => CFOP.has(code), () => `${pick(r, ['1', '2', '3', '5', '6', '7', '4', '8'])}${digits(r, 3)}`) : pick(r, CFOP_CODES))
    case 'CST ICMS':
      return invalid ? pick(r, ['012', '113', '052', '972', '099', '91']) : `${pick(r, CST_ORIGEM)[0]}${pick(r, CST_TRIBUTACAO)[0]}`
    case 'CSOSN':
      return invalid ? pick(r, ['100', '104', '204', '301', '600', '999']) : pick(r, CSOSN)[0]
    default:
      return null
  }
}

/** Confere um código na tabela oficial. ncmNames: descrições do NCM, carregadas sob demanda pelo Validar. */
export function officialChecks(kind: string, value: string, ncmNames?: Record<string, string>): Check[] {
  const code = value.replace(/[\s./-]/g, '')
  const found = (label: string, detail: string) => [ok('Na tabela vigente', 'Sim'), ok(label, detail)]
  const missing = (detail: string) => [bad('Na tabela vigente', detail)]
  switch (kind) {
    case 'Banco (COMPE)':
      if (!/^\d{3}$/.test(code)) return [bad('Formato', 'O código COMPE tem 3 algarismos.')]
      return COMPE.has(code) ? [...found('Banco', COMPE.get(code)!.name), ok('ISPB', COMPE.get(code)!.ispb)] : missing(`Nenhum participante do STR usa o código ${code} (Banco Central, ${bancos.baixado}).`)
    case 'ISPB':
      if (!/^\d{8}$/.test(code)) return [bad('Formato', 'O ISPB tem 8 algarismos.')]
      return ISPB.has(code) ? [...found('Instituição', ISPB.get(code)!.name), ...(ISPB.get(code)!.compe ? [ok('COMPE', ISPB.get(code)!.compe)] : [])] : missing(`Nenhum participante do STR tem esse ISPB (Banco Central, ${bancos.baixado}).`)
    case 'Código IBGE do município': {
      if (!/^\d{7}$/.test(code)) return [bad('Formato', 'O código do município tem 7 algarismos.')]
      const uf = Object.keys(UF_IBGE).find((key) => UF_IBGE[key] === code.slice(0, 2))
      if (TOWNS.has(code)) {
        const digitOk = ibgeDigit(code.slice(0, 6)) === Number(code[6])
        return [...found('Município', `${TOWNS.get(code)} (${uf})`), digitOk ? ok('Dígito', 'Confere.') : warn('Dígito', 'É um dos 9 municípios cujo dígito não segue a regra: vale o da tabela.')]
      }
      const digitOk = ibgeDigit(code.slice(0, 6)) === Number(code[6])
      return [...missing(`Não é um município do IBGE (${municipios.baixado}).`), uf ? ok('UF', uf) : bad('UF', `${code.slice(0, 2)} não é código de UF.`), digitOk ? ok('Dígito', 'O dígito segue a regra, mas o código não existe.') : bad('Dígito', `Pela regra, o dígito seria ${ibgeDigit(code.slice(0, 6))}.`)]
    }
    case 'CNAE':
      if (!/^\d{7}$/.test(code)) return [bad('Formato', 'A subclasse CNAE tem 7 algarismos (0000-0/00).')]
      return CNAE.has(code) ? found('Atividade', CNAE.get(code)!) : missing('Não é uma subclasse da CNAE 2.3 (IBGE).')
    case 'NCM':
      if (!/^\d{8}$/.test(code)) return [bad('Formato', 'O NCM tem 8 algarismos (0000.00.00).')]
      return NCM.has(code) ? found('Mercadoria', ncmNames?.[code] ?? 'Código vigente') : missing(`Não está na NCM vigente (${ncm.ato}).`)
    case 'CFOP':
      if (!/^\d{4}$/.test(code)) return [bad('Formato', 'O CFOP tem 4 algarismos (0.000).')]
      return CFOP.has(code) ? [...found('Operação', CFOP.get(code)!), ok('Sentido', `${'123'.includes(code[0]) ? 'Entrada' : 'Saída'} · ${['', 'no estado', 'de outro estado', 'do exterior', '', 'no estado', 'para outro estado', 'para o exterior'][Number(code[0])]}`)] : missing(`Não está no Anexo II do Convênio s/nº de 1970 (Ajuste SINIEF 03/24).`)
    case 'CST ICMS':
      if (!/^\d{3}$/.test(code)) return [bad('Formato', 'O CST do ICMS tem 3 algarismos: origem (1) e tributação (2).')]
      return [
        ORIGEM.has(code[0]) ? ok('Origem (tabela A)', ORIGEM.get(code[0])!) : bad('Origem (tabela A)', `${code[0]} não existe.`),
        TRIBUTACAO.has(code.slice(1)) ? ok('Tributação (tabela B)', TRIBUTACAO.get(code.slice(1))!) : bad('Tributação (tabela B)', `${code.slice(1)} não existe ou foi revogado.`),
      ]
    case 'CSOSN':
      if (!/^\d{3}$/.test(code)) return [bad('Formato', 'O CSOSN tem 3 algarismos.')]
      return SIMPLES.has(code) ? found('Situação', SIMPLES.get(code)!) : missing('Não está no Anexo III-A (Ajuste SINIEF 39/23).')
    default:
      return [bad('Tabela', 'Tabela desconhecida.')]
  }
}

export const TABLE_VERSIONS = { bancos: bancos.baixado, municipios: municipios.baixado, cnae: cnae.baixado, ncm: `${ncm.ato} · ${ncm.vigencia}`, cfop: cfop.ato }
