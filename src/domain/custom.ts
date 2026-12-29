import { cnpjS, cpfD, ctVal, fmtCnpj, fmtCpf, int, person, rng, setReferenceDate } from './mfEngine.ts'
import { cnhDigits, rgDigit } from './br.ts'
import { GTIN_SIZES, IE_UFS, accessKey, endToEndId, gs1Value, ieValue, txid } from './fiscal.ts'
import { MORE_TYPES, moreCell } from './more-types.ts'
import { officialCell } from './official.ts'
import { INTL_TYPES, intlCell } from './international.ts'
import { foreignDoc, mrz } from './foreign-docs.ts'
import { colorCell, descriptionValue, isMeasure, measureCell, skuValue, unitsFor } from './values.ts'

export const COLUMN_TYPES = [
  'Nome completo', 'Nome', 'Sobrenome', 'CPF', 'CNPJ', 'E-mail', 'Telefone', 'CEP', 'Endereço',
  'Cidade', 'UF', 'Data de nascimento', 'Idade', 'Data', 'Data e hora', 'Número inteiro', 'Decimal',
  'Valor monetário', 'Porcentagem', 'Cor', 'Comprimento', 'Massa', 'Volume', 'Coordenada', 'Booleano', 'Status',
  'Texto curto', 'Descrição', 'Código (AAA-9999)', 'SKU', 'Cartão', 'Chave PIX', 'Conta bancária', 'UUID', 'Lista de opções',
  'Usuário', 'Senha', 'Código OTP', 'E-mail ou CPF', 'Número do endereço', 'Complemento', 'Bairro', 'RG', 'CNH',
  ...MORE_TYPES,
  'Inscrição Estadual', 'Chave de acesso', 'GTIN', 'SSCC', 'GLN', 'PIX EndToEndId', 'PIX txid',
  'Banco (COMPE)', 'ISPB', 'Código IBGE do município', 'CNAE', 'NCM', 'CFOP', 'CST ICMS', 'CSOSN',
  ...INTL_TYPES,
  'Documento estrangeiro', 'MRZ',
  'Cópia de outra coluna',
] as const

/** Categorias do seletor de tipo (Massa e revisão da extensão). O teste garante que cada tipo está em uma só. */
export const TYPE_GROUPS: [string, string[]][] = [
  ['Pessoa', ['Nome completo', 'Nome', 'Sobrenome', 'Data de nascimento', 'Idade', 'Gênero', 'Estado civil']],
  ['Documentos BR', ['CPF', 'CNPJ', 'RG', 'CNH', 'PIS/PASEP/NIS', 'Título de eleitor', 'CNS (Cartão SUS)', 'Passaporte', 'RENAVAM', 'Placa']],
  ['Acesso', ['Usuário', 'Senha', 'Código OTP', 'E-mail ou CPF']],
  ['Contato', ['E-mail', 'Telefone']],
  ['Endereço', ['CEP', 'Endereço', 'Número do endereço', 'Complemento', 'Bairro', 'Cidade', 'UF', 'Código IBGE do município', 'Coordenada']],
  ['Empresa', ['Razão social', 'Nome fantasia', 'Cargo', 'CNAE']],
  ['Fiscal', ['Inscrição Estadual', 'Chave de acesso', 'NCM', 'CFOP', 'CST ICMS', 'CSOSN']],
  ['Financeiro', ['Valor monetário', 'Cartão', 'CVV', 'Validade (MM/AA)', 'Chave PIX', 'PIX EndToEndId', 'PIX txid', 'Banco (COMPE)', 'ISPB', 'Conta bancária']],
  ['Web e rede', ['URL', 'Domínio', 'IPv4', 'IPv6', 'Endereço MAC', 'Porta', 'Slug']],
  ['Produto', ['SKU', 'EAN-13', 'GTIN', 'SSCC', 'GLN', 'ISBN', 'Código (AAA-9999)']],
  ['Internacional', [...INTL_TYPES, 'Documento estrangeiro', 'MRZ']],
  ['Datas e horas', ['Data', 'Data e hora', 'Hora']],
  ['Números e medidas', ['Número inteiro', 'Decimal', 'Porcentagem', 'Comprimento', 'Massa', 'Volume', 'Cor']],
  ['Texto e estrutura', ['Texto curto', 'Descrição', 'Booleano', 'Status', 'UUID', 'Lista de opções', 'Cópia de outra coluna']],
]

/** Tipos numéricos com faixa, casas decimais e predefinições. */
export const RANGED_NUMBERS = ['Decimal', 'Valor monetário', 'Porcentagem']

/**
 * Faixas típicas para dados de teste. São sugestões para gerar valores plausíveis, não limites legais nem de mercado.
 * ponytail: lista fixa; vira configurável se alguém pedir faixas próprias salvas.
 */
export const NUMERIC_PRESETS: Record<string, { name: string; min: number; max: number; decimals: number }[]> = {
  'Valor monetário': [
    { name: 'Preço de produto', min: 1, max: 5000, decimals: 2 },
    { name: 'Salário', min: 1500, max: 30000, decimals: 2 },
    { name: 'Saldo em conta', min: -5000, max: 100000, decimals: 2 },
    { name: 'Limite de crédito', min: 500, max: 50000, decimals: 2 },
    { name: 'Parcela', min: 50, max: 5000, decimals: 2 },
    { name: 'Valor de pedido', min: 20, max: 2000, decimals: 2 },
  ],
  Porcentagem: [
    { name: 'Juros ao mês', min: 0.5, max: 15, decimals: 2 },
    { name: 'Juros ao ano', min: 5, max: 300, decimals: 2 },
    { name: 'Alíquota de ICMS', min: 4, max: 25, decimals: 2 },
    { name: 'Desconto', min: 5, max: 70, decimals: 0 },
    { name: 'Comissão', min: 1, max: 20, decimals: 1 },
    { name: 'Inflação ao ano', min: 2, max: 12, decimals: 2 },
  ],
  Decimal: [
    { name: 'Peso bruto (kg)', min: 0.1, max: 1000, decimals: 3 },
    { name: 'IMC', min: 15, max: 45, decimals: 1 },
    { name: 'Nota de 0 a 10', min: 0, max: 10, decimals: 1 },
    { name: 'Taxa de câmbio', min: 3, max: 7, decimals: 4 },
    { name: 'Quantidade fracionada', min: 0.01, max: 100, decimals: 2 },
  ],
}

/** Número no formato brasileiro do tipo: 1.234,56 · R$ 1.234,56 · 12,5%. */
export function rangedText(type: string, value: number, decimals: number) {
  const body = Math.abs(value).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  const sign = value < 0 && Number(Math.abs(value).toFixed(decimals)) !== 0 ? '-' : ''
  if (type === 'Valor monetário') return `${sign}R$ ${body}`
  return `${sign}${body}${type === 'Porcentagem' ? '%' : ''}`
}

export const DATE_TYPES = ['Data', 'Data de nascimento', 'Data e hora']

export type ColumnRule = 'Válido' | 'Inválido' | 'Misto'
export type ColumnExtra = {
  skuLen?: number
  descSize?: string
  unit?: string
  min?: number
  max?: number
  colorFormat?: string
  alpha?: number
  options?: string[]
  maxLength?: number
  /** Cópia de outra coluna: id da coluna copiada (senha → confirmação). */
  ref?: string
  /** Data / Data e hora: id da coluna de data que esta precisa seguir (início → fim). */
  after?: string
  /** Valores válidos não se repetem entre as linhas (vazios e inválidos não contam). */
  unique?: boolean
  /** CNPJ: numérico, alfanumérico (Receita, a partir de julho de 2026) ou os dois. */
  cnpjFormat?: 'Numérico' | 'Alfanumérico' | 'Misto'
  /** Decimal, Valor monetário e Porcentagem: casas decimais e a predefinição que preencheu a faixa. */
  decimals?: number
  preset?: string
  /** Inscrição Estadual: UF fixa; sem ela, a UF da pessoa da linha. */
  ieUf?: string
  /** Chave de acesso: NF-e, NFC-e, CT-e ou MDF-e (o CNPJ segue cnpjFormat). */
  dfeModel?: string
  /** GTIN: 8, 12, 13 ou 14 posições. */
  gtinLen?: number
  /** IBAN, BIC, telefone internacional e rastreio postal: país ISO alfa-2; sem ele, sorteia. */
  country?: string
  /** País, Moeda e Idioma: forma do código (Alfa-2, Alfa-3, Numérico, Nome; Código ou Com país). */
  isoFormat?: string
  /** Documento estrangeiro: id do documento (AR-DNI, US-SSN...); sem ele, sorteia. */
  docId?: string
  /** MRZ: TD3 (passaporte) ou TD1 (identidade); o país emissor vem de country. */
  mrzFormat?: string
}
export type CustomColumn = { id: string; name: string; type: string; rule: ColumnRule; extra?: ColumnExtra }
export type CustomRow = { values: Record<string, string>; checks: Record<string, 'passa' | 'falha'> }

const MAX_ROWS = 10000

/** Tipos que identificam um registro: saem sem repetição por padrão. */
export const UNIQUE_BY_DEFAULT = ['CPF', 'CNPJ', 'E-mail', 'Telefone', 'UUID', 'SKU', 'Cartão', 'Chave PIX', 'Conta bancária', 'Usuário', 'E-mail ou CPF', 'RG', 'CNH',
  'PIS/PASEP/NIS', 'Título de eleitor', 'CNS (Cartão SUS)', 'RENAVAM', 'Placa', 'Passaporte', 'EAN-13', 'ISBN', 'IPv4', 'IPv6', 'Endereço MAC', 'URL', 'Domínio',
  'Inscrição Estadual', 'Chave de acesso', 'GTIN', 'SSCC', 'GLN', 'PIX EndToEndId', 'PIX txid',
  'IBAN', 'LEI', 'ISIN', 'CUSIP', 'SEDOL', 'VIN', 'Contêiner (ISO 6346)', 'CLABE (México)', 'Rastreio postal (UPU S10)', 'Telefone internacional']

export function validateCustom(columns: CustomColumn[], count: number) {
  if (columns.length === 0) return 'Inclua ao menos uma coluna.'
  if (!Number.isInteger(count) || count < 1 || count > MAX_ROWS) {
    return `A quantidade precisa ser um inteiro de 1 a ${MAX_ROWS}.`
  }
  const seen = new Set<string>()
  for (const column of columns) {
    const name = column.name.trim()
    if (!name) return 'Toda coluna precisa de um nome.'
    if (!column.type) return `A coluna "${name}" está sem tipo.`
    const folded = name.toLocaleLowerCase('pt-BR')
    if (seen.has(folded)) return `O nome "${name}" está repetido. JSON não pode perder uma coluna por sobrescrita.`
    seen.add(folded)
    const extraError = extraErrorFor(column, name)
    if (extraError) return extraError
  }
  for (const folded of seen) {
    if (seen.has(`check_${folded}`)) return `A coluna "check_${folded}" colide com a conferência da coluna "${folded}" na exportação. Renomeie uma delas.`
  }
  return dependencyError(columns)
}

/** Coluna de que esta depende, quando o vínculo vale para o tipo dela. */
export function dependencyOf(column: CustomColumn) {
  if (column.type === 'Cópia de outra coluna') return column.extra?.ref
  if ((column.type === 'Data' || column.type === 'Data e hora') && column.extra?.after) return column.extra.after
  return undefined
}

function dependencyError(columns: CustomColumn[]) {
  const byId = new Map(columns.map((column) => [column.id, column]))
  for (const column of columns) {
    const name = column.name.trim()
    if (column.type === 'Cópia de outra coluna' && !column.extra?.ref) return `Escolha a coluna que "${name}" copia.`
    const ref = dependencyOf(column)
    if (!ref) continue
    const target = byId.get(ref)
    if (!target) return `A coluna que "${name}" segue não existe mais.`
    if (target.id === column.id) return `"${name}" não pode depender de si mesma.`
    if (column.extra?.after && column.type !== 'Cópia de outra coluna' && !DATE_TYPES.includes(target.type)) {
      return `"${name}" só pode vir depois de uma coluna de data; "${target.name}" é ${target.type.toLowerCase()}.`
    }
  }
  try {
    dependencyOrder(columns)
  } catch (error) {
    return (error as Error).message
  }
  return null
}

/** Ordem de geração: cada coluna depois daquela de que depende. Lança erro em ciclo. */
export function dependencyOrder(columns: CustomColumn[]) {
  const byId = new Map(columns.map((column) => [column.id, column]))
  const state = new Map<string, 'visiting' | 'done'>()
  const order: CustomColumn[] = []
  const visit = (column: CustomColumn, path: string[]) => {
    if (state.get(column.id) === 'done') return
    if (state.get(column.id) === 'visiting') {
      throw new Error(`Dependência circular: ${[...path, column.name].join(' → ')}. Desfaça um dos vínculos.`)
    }
    state.set(column.id, 'visiting')
    const ref = dependencyOf(column)
    const target = ref ? byId.get(ref) : undefined
    if (target) visit(target, [...path, column.name])
    state.set(column.id, 'done')
    order.push(column)
  }
  for (const column of columns) visit(column, [])
  return order
}

function parseDateCell(text: string) {
  let match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (match) {
    const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]), 12)
    return date.getDate() === Number(match[1]) && date.getMonth() === Number(match[2]) - 1 ? date : null
  }
  match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(text)
  if (match) {
    const [, y, m, d, h, min, sec] = match.map(Number)
    const date = new Date(y, m - 1, d, h, min, sec)
    return date.getDate() === d && date.getMonth() === m - 1 && date.getHours() === h && min < 60 && sec < 60 ? date : null
  }
  return null
}

function formatDateCell(type: string, date: Date) {
  const day = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
  if (type !== 'Data e hora') return day
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}-03:00`
}

function dependentCell(column: CustomColumn, source: string, random: () => number, index: number) {
  const bad = column.rule === 'Inválido' || (column.rule === 'Misto' && random() < 0.5)
  if (column.type === 'Cópia de outra coluna') {
    if (!bad) return { text: source, bad: false }
    return index % 2 === 0 || !source ? { text: `${source}x`, bad: true } : { text: '', bad: true }
  }
  const start = parseDateCell(source)
  if (!start) return null // a coluna de origem saiu inválida: esta segue a própria regra
  const date = new Date(start)
  if (!bad) {
    date.setDate(date.getDate() + int(random, 0, 365))
    if (column.type === 'Data e hora') date.setHours(int(random, 0, 23), int(random, 0, 59), int(random, 0, 59))
    if (date < start) date.setTime(start.getTime())
  } else {
    date.setDate(date.getDate() - int(random, 1, 365))
  }
  return { text: formatDateCell(column.type, date), bad }
}

function extraErrorFor(column: CustomColumn, name: string) {
  if (column.type === 'SKU') {
    const length = column.extra?.skuLen ?? 8
    if (!Number.isInteger(length) || length < 1 || length > 32) {
      return `O comprimento do SKU em "${name}" precisa ser um inteiro de 1 a 32.`
    }
  }
  if (column.type === 'Descrição') {
    const size = column.extra?.descSize ?? 'Média'
    if (!['Curta', 'Média', 'Extensa'].includes(size)) return `O tamanho da descrição em "${name}" é desconhecido.`
  }
  if (column.type === 'Cor' && column.extra?.colorFormat === 'RGBA') {
    const alpha = column.extra.alpha ?? 100
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 100) return `O alfa de "${name}" precisa estar entre 0 e 100.`
  }
  if (column.type === 'Lista de opções') {
    const options = (column.extra?.options ?? []).filter((option) => option.trim())
    if (options.length === 0) return `A lista de opções de "${name}" está vazia.`
  }
  if (column.type === 'Texto curto' && column.extra?.maxLength !== undefined) {
    const length = column.extra.maxLength
    if (!Number.isInteger(length) || length < 1 || length > 10000) return `O tamanho máximo de "${name}" precisa ser um inteiro de 1 a 10000.`
  }
  if (column.type === 'Número inteiro') {
    for (const [label, value] of [['mínimo', column.extra?.min], ['máximo', column.extra?.max]] as const) {
      if (value !== undefined && !Number.isInteger(value)) return `O ${label} de "${name}" precisa ser um número inteiro.`
    }
  }
  if (RANGED_NUMBERS.includes(column.type) && column.extra?.decimals !== undefined) {
    const decimals = column.extra.decimals
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6) return `As casas decimais de "${name}" precisam ser um inteiro de 0 a 6.`
  }
  if (isMeasure(column.type) || column.type === 'Número inteiro' || RANGED_NUMBERS.includes(column.type)) {
    const min = column.extra?.min
    const max = column.extra?.max
    if (min !== undefined && !Number.isFinite(min)) return `O mínimo de "${name}" precisa ser um número.`
    if (max !== undefined && !Number.isFinite(max)) return `O máximo de "${name}" precisa ser um número.`
    if (min !== undefined && max !== undefined && min > max) return `O mínimo de "${name}" está acima do máximo.`
    const unit = column.extra?.unit
    if (unit && !unitsFor(column.type).includes(unit)) return `A unidade de "${name}" não combina com ${column.type.toLowerCase()}.`
  }
  return null
}

export function defaultExtra(type: string): ColumnExtra | undefined {
  if (type === 'SKU') return { skuLen: 8, unique: true }
  if (type === 'CNPJ') return { cnpjFormat: 'Numérico', unique: true }
  if (type === 'Chave de acesso') return { dfeModel: 'NF-e', cnpjFormat: 'Numérico', unique: true }
  if (type === 'GTIN') return { gtinLen: 13, unique: true }
  if (UNIQUE_BY_DEFAULT.includes(type)) return { unique: true }
  if (type === 'Descrição') return { descSize: 'Média' }
  if (type === 'Massa') return { unit: 'g', min: 50, max: 2000 }
  if (type === 'Comprimento') return { unit: 'cm', min: 1, max: 100 }
  if (type === 'Volume') return { unit: 'ml', min: 1, max: 1000 }
  if (type === 'Cor') return { colorFormat: 'HEX', alpha: 100 }
  if (type === 'Lista de opções') return { options: ['Opção A', 'Opção B'] }
  return undefined
}

export function productColumns(): CustomColumn[] {
  const spec: Omit<CustomColumn, 'id'>[] = [
    { name: 'sku', type: 'SKU', rule: 'Válido', extra: { skuLen: 8, unique: true } },
    { name: 'nome', type: 'Texto curto', rule: 'Válido' },
    { name: 'descricao', type: 'Descrição', rule: 'Válido', extra: { descSize: 'Média' } },
    { name: 'preco', type: 'Valor monetário', rule: 'Válido' },
    { name: 'estoque', type: 'Número inteiro', rule: 'Válido' },
    { name: 'peso', type: 'Massa', rule: 'Válido', extra: { unit: 'g', min: 50, max: 2000 } },
    { name: 'largura', type: 'Comprimento', rule: 'Válido', extra: { unit: 'cm', min: 5, max: 40 } },
    { name: 'altura', type: 'Comprimento', rule: 'Válido', extra: { unit: 'cm', min: 2, max: 30 } },
    { name: 'profundidade', type: 'Comprimento', rule: 'Válido', extra: { unit: 'cm', min: 5, max: 40 } },
  ]
  return spec.map((column, index) => ({ ...column, id: `prod-${index + 1}` }))
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function birthFor(random: () => number, today: Date) {
  const age = int(random, 18, 80)
  const date = new Date(today.getFullYear() - age, today.getMonth(), today.getDate())
  date.setDate(date.getDate() - int(random, 0, 364))
  let years = today.getFullYear() - date.getFullYear()
  const anniversary = new Date(today.getFullYear(), date.getMonth(), date.getDate())
  if (today < anniversary) years -= 1
  const label = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
  return { label, age: years }
}

function consistentCell(
  column: CustomColumn,
  random: () => number,
  individual: ReturnType<typeof person>,
  birth: { label: string; age: number },
  linkBirth: boolean,
) {
  if (column.rule !== 'Válido') return null
  switch (column.type) {
    case 'Nome completo':
      return individual.nome
    case 'Nome':
      return individual.first
    case 'Sobrenome':
      return individual.last
    case 'E-mail':
      return individual.email
    case 'Telefone':
      return individual.tel
    case 'CEP':
      return individual.cep
    case 'Endereço':
      return `${individual.rua}, ${individual.numero} – ${individual.bairro}`
    case 'Cidade':
      return individual.cidade
    case 'UF':
      return individual.uf
    case 'Bairro':
      return individual.bairro
    case 'Número do endereço':
      return String(individual.numero)
    case 'Usuário':
      return userOf(individual)
    case 'CPF':
      return fmtCpf(cpfD(random, individual.uf).join(''), true)
    case 'Data de nascimento':
      return linkBirth ? birth.label : null
    case 'Idade':
      return linkBirth ? String(birth.age) : null
    default:
      return null
  }
}

type GenerateOptions = {
  columns: CustomColumn[]
  count: number
  seed: number
  referenceDate: Date
  consistent: boolean
}

export function generateCustom(options: GenerateOptions) {
  return generateCustomReport(options).records
}

/** Tentativas de refazer uma linha quando um valor único já saiu antes. */
const UNIQUE_RETRIES = 60

/**
 * Gera o lote. Colunas com `unique` não repetem valores válidos: a linha inteira é refeita, o que mantém
 * a mesma pessoa coerente. Quando o espaço de valores acaba, a repetição entra e é contada em `duplicates`.
 */
export function generateCustomReport(options: GenerateOptions) {
  setReferenceDate(options.referenceDate)
  const random = rng(options.seed)
  const linkBirth = options.consistent
    && options.columns.some((column) => column.type === 'Data de nascimento' && column.rule === 'Válido')
    && options.columns.some((column) => column.type === 'Idade' && column.rule === 'Válido')
  const records: CustomRow[] = []
  const seenSku: string[] = []
  const order = dependencyOrder(options.columns)
  const nameOf = new Map(options.columns.map((column) => [column.id, column.name]))
  const uniqueColumns = options.columns.filter((column) => column.extra?.unique && column.type !== 'Cópia de outra coluna')
  const used = new Map(uniqueColumns.map((column) => [column.name, new Set<string>()]))
  const duplicates: Record<string, number> = {}
  const clash = (row: CustomRow) => uniqueColumns.filter((column) => {
    const value = row.values[column.name]
    return Boolean(value) && row.checks[column.name] === 'passa' && used.get(column.name)!.has(value)
  })

  const makeRow = (index: number): CustomRow => {
    const individual = person(random, {})
    const birth = birthFor(random, options.referenceDate)
    const values: Record<string, string> = {}
    const checks: Record<string, 'passa' | 'falha'> = {}
    for (const column of order) {
      const ref = dependencyOf(column)
      const dependent = ref ? dependentCell(column, values[nameOf.get(ref) ?? ''] ?? '', random, index) : null
      if (dependent) {
        values[column.name] = dependent.text
        checks[column.name] = dependent.bad ? 'falha' : 'passa'
        continue
      }
      const linked = options.consistent
        ? consistentCell(column, random, individual, birth, linkBirth)
        : null
      if (linked !== null) {
        values[column.name] = linked
        checks[column.name] = 'passa'
      } else {
        const special = specialCell(column, random, index, seenSku) ?? identityCell(column, random, index, individual, options.referenceDate, birth)
        if (special) {
          values[column.name] = special.text
          checks[column.name] = special.bad ? 'falha' : 'passa'
        } else {
          const cell = ctVal(column.type, column.rule, random, individual)
          values[column.name] = String(cell.t)
          checks[column.name] = cell.bad ? 'falha' : 'passa'
        }
      }
    }
    return { values, checks }
  }

  for (let index = 0; index < options.count; index += 1) {
    let row = makeRow(index)
    for (let attempt = 0; attempt < UNIQUE_RETRIES && clash(row).length; attempt += 1) row = makeRow(index)
    for (const column of clash(row)) duplicates[column.name] = (duplicates[column.name] ?? 0) + 1
    for (const column of uniqueColumns) {
      if (row.checks[column.name] === 'passa' && row.values[column.name]) used.get(column.name)!.add(row.values[column.name])
    }
    for (const column of options.columns) {
      if (column.type === 'SKU' && row.checks[column.name] === 'passa') seenSku.push(row.values[column.name])
    }
    records.push(row)
  }
  return { records, duplicates }
}

function specialCell(column: CustomColumn, random: () => number, index: number, seenSku: string[]) {
  const bad = column.rule === 'Inválido' || (column.rule === 'Misto' && random() < 0.5)
  if (column.type === 'SKU') {
    const length = column.extra?.skuLen ?? 8
    if (!bad) return { text: skuValue(random, length), bad: false }
    const mode = index % 3
    if (mode === 0) return { text: '', bad: true }
    // Duplicado só quando já existe um SKU válido para repetir; senão, comprimento acima do pedido.
    if (mode === 1 && seenSku.length) return { text: seenSku[0], bad: true }
    return { text: `${skuValue(random, length)}EXTRA`, bad: true }
  }
  if (column.type === 'CNPJ' && column.extra?.cnpjFormat && column.extra.cnpjFormat !== 'Numérico') {
    const alfa = column.extra.cnpjFormat === 'Alfanumérico' || random() < 0.5
    let cnpj = String(cnpjS(random, alfa, false))
    if (bad) cnpj = cnpj.slice(0, 13) + ((Number(cnpj[13]) + 1) % 10)
    return { text: String(fmtCnpj(cnpj, true)), bad }
  }
  if (column.type === 'Descrição') {
    const size = column.extra?.descSize ?? 'Média'
    if (!bad) return { text: descriptionValue(random, size), bad: false }
    return index % 2 === 0
      ? { text: '', bad: true }
      : { text: descriptionValue(random, 'Extensa').repeat(6), bad: true }
  }
  if (column.type === 'Lista de opções') {
    const options = (column.extra?.options ?? []).filter((option) => option.trim())
    if (!bad) return { text: options[Math.floor(random() * options.length)] ?? '', bad: false }
    return index % 2 === 0 ? { text: '', bad: true } : { text: 'Opção fora da lista', bad: true }
  }
  if (column.type === 'Texto curto' && column.extra?.maxLength !== undefined) {
    const limit = column.extra.maxLength
    if (!bad) return { text: String(ctVal('Texto curto', 'Válido', random, person(random, {})).t).slice(0, limit), bad: false }
    return index % 2 === 0 ? { text: '', bad: true } : { text: 'x'.repeat(limit + 1), bad: true }
  }
  if (column.type === 'Número inteiro' && (column.extra?.min !== undefined || column.extra?.max !== undefined)) {
    const min = column.extra?.min ?? Math.min(1, column.extra?.max ?? 1)
    const max = column.extra?.max ?? Math.max(1000, min)
    if (!bad) return { text: String(int(random, min, max)), bad: false }
    const mode = index % 3
    if (mode === 0) return { text: '', bad: true }
    if (mode === 1) return { text: 'abc', bad: true }
    return { text: String(column.extra?.max !== undefined ? max + 1 : min - 1), bad: true }
  }
  if (RANGED_NUMBERS.includes(column.type) && (column.extra?.min !== undefined || column.extra?.max !== undefined || column.extra?.decimals !== undefined)) {
    const decimals = column.extra?.decimals ?? 2
    const min = column.extra?.min ?? 0
    const max = column.extra?.max ?? Math.max(min, 1000)
    const step = 10 ** -decimals
    // Sorteia entre os múltiplos da casa decimal que cabem na faixa, para o arredondamento nunca sair dela.
    const low = Math.ceil(Number((min / step).toFixed(6)))
    const high = Math.max(low, Math.floor(Number((max / step).toFixed(6))))
    if (!bad) return { text: rangedText(column.type, int(random, low, high) * step, decimals), bad: false }
    const mode = index % 3
    if (mode === 0) return { text: '', bad: true }
    if (mode === 1) return { text: 'abc', bad: true }
    return { text: rangedText(column.type, column.extra?.max !== undefined ? max + step : min - step, decimals), bad: true }
  }
  if (column.type === 'Cor') {
    const format = column.extra?.colorFormat ?? 'HEX'
    const alpha = column.extra?.alpha ?? 100
    return { text: colorCell(random, bad, format, alpha), bad }
  }
  if (isMeasure(column.type)) {
    if (!bad) return { text: measureCell(column.type, random, false, column.extra), bad: false }
    const mode = index % 3
    if (mode === 0) return { text: '', bad: true }
    if (mode === 2) return { text: 'abc', bad: true }
    const unit = column.extra?.unit && unitsFor(column.type).includes(column.extra.unit) ? column.extra.unit : unitsFor(column.type)[0]
    const min = Number.isFinite(column.extra?.min) ? Number(column.extra?.min) : 1
    return { text: `${(min - 10).toLocaleString('pt-BR')} ${unit}`, bad: true }
  }
  return null
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const userOf = (p: ReturnType<typeof person>) => `${fold(p.first)}.${fold(p.last)}${String(p.numero).slice(-2)}`
const digitsOf = (random: () => number, size: number) => Array.from({ length: size }, () => Math.floor(random() * 10)).join('')
const pickOf = <T,>(random: () => number, list: T[]) => list[Math.floor(random() * list.length)]
const COMPLEMENTS = ['Apto 12', 'Apto 304, Bloco B', 'Casa 2', 'Sala 1203', 'Fundos', 'Loja 5', 'Cobertura']
const SYMBOLS = '!@#$%&*?'

function passwordValue(random: () => number, min: number, max: number) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', SYMBOLS]
  const size = Math.min(max, Math.max(min, 12))
  const chars = sets.map((set) => pickOf(random, [...set]))
  const all = sets.join('')
  while (chars.length < size) chars.push(pickOf(random, [...all]))
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

/** Tipos de identificação e acesso (Usuário, Senha, OTP, RG, CNH...): válidos e inválidos. */
function identityCell(column: CustomColumn, random: () => number, index: number, p: ReturnType<typeof person>, today: Date, birth?: { label: string }) {
  const bad = column.rule === 'Inválido' || (column.rule === 'Misto' && random() < 0.5)
  const cell = (text: string) => ({ text, bad })
  const more = moreCell(column.type, bad, random, index, today)
  if (more !== null) return cell(more)
  const official = officialCell(column.type, bad, random, { uf: p.uf, city: p.cidade })
  if (official !== null) return cell(official)
  if (column.type === 'Documento estrangeiro' || column.type === 'MRZ') {
    // A pessoa da linha (nome, nascimento e sexo) entra nos documentos que codificam esses dados.
    const [d, m, y] = (birth?.label ?? '01/01/1990').split('/').map(Number)
    const holder = { first: p.first, last: p.last, birth: new Date(y, m - 1, d), fem: Boolean(p.fem) }
    return cell(column.type === 'MRZ'
      ? mrz(random, holder, column.extra?.mrzFormat ?? 'TD3 (passaporte)', column.extra?.country, today, bad, index)
      : foreignDoc(random, column.extra?.docId, holder, bad, index))
  }
  const intl = intlCell(column.type, bad, random, index, { country: column.extra?.country || undefined, isoFormat: column.extra?.isoFormat })
  if (intl !== null) return cell(intl)
  switch (column.type) {
    case 'Inscrição Estadual': {
      const uf = column.extra?.ieUf && IE_UFS.includes(column.extra.ieUf) ? column.extra.ieUf : p.uf
      return cell(bad && index % 3 === 0 ? ieValue(random, uf).slice(0, -2) : ieValue(random, uf, bad))
    }
    case 'Chave de acesso': {
      const format = column.extra?.cnpjFormat ?? 'Numérico'
      const cnpj = String(cnpjS(random, format === 'Alfanumérico' || (format === 'Misto' && random() < 0.5), false))
      const key = accessKey(random, { uf: p.uf, model: column.extra?.dfeModel ?? 'NF-e', cnpj, today, invalid: bad })
      return cell(bad && index % 3 === 0 ? key.slice(0, 43) : key)
    }
    case 'GTIN': {
      const size = GTIN_SIZES.includes(column.extra?.gtinLen ?? 13) ? column.extra?.gtinLen ?? 13 : 13
      return cell(gs1Value(random, 'GTIN', size, bad))
    }
    case 'SSCC':
    case 'GLN':
      return cell(gs1Value(random, column.type, 13, bad))
    case 'PIX EndToEndId':
      return cell(endToEndId(random, today, bad))
    case 'PIX txid':
      return cell(txid(random, bad))
    case 'Usuário':
      return cell(bad ? pickOf(random, ['', `${p.first} ${p.last}`, 'ab']) : userOf(p))
    case 'Senha': {
      // min = tamanho mínimo, maxLength = máximo; a política exige maiúscula, minúscula, número e símbolo.
      const min = Math.max(4, column.extra?.min ?? 8)
      const max = Math.max(min, column.extra?.maxLength ?? 64)
      if (!bad) return cell(passwordValue(random, min, max))
      const good = passwordValue(random, min, max)
      const broken = [good.slice(0, min - 1), good.toLowerCase(), good.toUpperCase(), good.replace(/\d/g, 'a'), good.replace(/[^A-Za-z0-9]/g, 'b')]
      return cell(broken[index % broken.length])
    }
    case 'Código OTP': {
      const size = column.extra?.maxLength && column.extra.maxLength <= 10 ? column.extra.maxLength : 6
      return cell(bad ? (index % 2 ? digitsOf(random, size - 1) : `${digitsOf(random, size - 1)}A`) : digitsOf(random, size))
    }
    case 'E-mail ou CPF':
      return cell(random() < 0.5
        ? (bad ? p.email.replace('@', '') : p.email)
        : String(ctVal('CPF', bad ? 'Inválido' : 'Válido', random, p).t))
    case 'Número do endereço':
      return cell(bad ? pickOf(random, ['', 'abc', '-5']) : String(p.numero))
    case 'Complemento':
      return cell(bad ? 'Apto '.repeat(30) : pickOf(random, COMPLEMENTS))
    case 'Bairro':
      return cell(bad ? '' : p.bairro)
    case 'RG': {
      const base = digitsOf(random, 8)
      const right = rgDigit(base)
      const dv = bad ? (right === '0' ? '1' : right === 'X' ? '0' : String((Number(right) + 1) % 10)) : right
      return cell(`${base.slice(0, 2)}.${base.slice(2, 5)}.${base.slice(5)}-${dv}`)
    }
    case 'CNH': {
      let base = digitsOf(random, 9)
      if (/^(\d)\1{8}$/.test(base)) base = `1${base.slice(1)}`
      const dv = cnhDigits(base)
      return cell(base + (bad ? `${dv[0]}${(Number(dv[1]) + 1) % 10}` : dv))
    }
    default:
      return null
  }
}

export function customToCsv(columns: CustomColumn[], records: CustomRow[]) {
  const headers = [
    ...columns.map((column) => column.name),
    ...columns.map((column) => `check_${column.name}`),
  ]
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`
  const lines = [headers.map(escape).join(',')]
  for (const record of records) {
    const row = [
      ...columns.map((column) => record.values[column.name] ?? ''),
      ...columns.map((column) => record.checks[column.name] ?? ''),
    ]
    lines.push(row.map(escape).join(','))
  }
  return `\uFEFF${lines.join('\r\n')}`
}

export function customToJson(columns: CustomColumn[], records: CustomRow[]) {
  const payload = records.map((record) => {
    const row: Record<string, string> = {}
    for (const column of columns) {
      row[column.name] = record.values[column.name] ?? ''
      row[`check_${column.name}`] = record.checks[column.name] ?? ''
    }
    return row
  })
  return JSON.stringify(payload, null, 2)
}
