// CNAB 240 de cobrança (títulos em cobrança, serviço '01', lote '060'), pelo "Layout Padrão Febraban 240 posições V10.1"
// (15/07/2016). Remessa: segmentos P e Q; retorno: T e U. Os códigos entre parênteses (G002, C004...) são as notas do layout.
// Cada banco publica o próprio caderno sobre este padrão: o nosso número (G069), a carteira e as ocorrências variam.
import { mod11Digit } from './check-digits.ts'
import { bankList } from './official.ts'
import { cnpjValid, cpfValid } from './inspect/people.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
const int = (r: Random, min: number, max: number) => min + Math.floor(r() * (max - min + 1))
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const two = (n: number) => String(n).padStart(2, '0')

/** Campo: nome, rótulo, tamanho e formato (N numérico, D data DDMMAAAA, A alfanumérico); dec = casas decimais implícitas. */
type Field = { key: string; label: string; size: number; kind: 'N' | 'D' | 'A'; dec?: number; start: number }
type Raw = [key: string, label: string, size: number, kind: 'N' | 'D' | 'A', dec?: number]

const CONTROL: Raw[] = [['banco', 'Código do banco', 3, 'N'], ['lote', 'Lote de serviço', 4, 'N'], ['registro', 'Tipo de registro', 1, 'N']]
const DETAIL: Raw[] = [...CONTROL, ['seq', 'Nº sequencial no lote', 5, 'N'], ['segmento', 'Segmento', 1, 'A'], ['cnab1', 'Uso FEBRABAN', 1, 'A'], ['movimento', 'Código de movimento', 2, 'N']]
const ACCOUNT: Raw[] = [['agencia', 'Agência', 5, 'N'], ['dvAgencia', 'DV da agência', 1, 'A'], ['conta', 'Conta corrente', 12, 'N'], ['dvConta', 'DV da conta', 1, 'A'], ['dvAgConta', 'DV da agência/conta', 1, 'A']]
const MONEY = (key: string, label: string): Raw => [key, label, 15, 'N', 2]

const RAW: Record<string, Raw[]> = {
  headerArquivo: [...CONTROL, ['cnab1', 'Uso FEBRABAN', 9, 'A'], ['tipoInsc', 'Tipo de inscrição da empresa', 1, 'N'], ['inscricao', 'Inscrição da empresa', 14, 'N'], ['convenio', 'Convênio', 20, 'A'], ...ACCOUNT,
    ['empresa', 'Nome da empresa', 30, 'A'], ['nomeBanco', 'Nome do banco', 30, 'A'], ['cnab2', 'Uso FEBRABAN', 10, 'A'], ['remRet', 'Código remessa/retorno', 1, 'N'], ['data', 'Data de geração', 8, 'D'],
    ['hora', 'Hora de geração', 6, 'N'], ['nsa', 'Nº sequencial do arquivo (NSA)', 6, 'N'], ['versao', 'Versão do layout do arquivo', 3, 'N'], ['densidade', 'Densidade', 5, 'N'],
    ['reservadoBanco', 'Reservado ao banco', 20, 'A'], ['reservadoEmpresa', 'Reservado à empresa', 20, 'A'], ['cnab3', 'Uso FEBRABAN', 29, 'A']],
  headerLote: [...CONTROL, ['operacao', 'Tipo de operação', 1, 'A'], ['servico', 'Tipo de serviço', 2, 'N'], ['cnab1', 'Uso FEBRABAN', 2, 'A'], ['versao', 'Versão do layout do lote', 3, 'N'], ['cnab2', 'Uso FEBRABAN', 1, 'A'],
    ['tipoInsc', 'Tipo de inscrição da empresa', 1, 'N'], ['inscricao', 'Inscrição da empresa', 15, 'N'], ['convenio', 'Convênio', 20, 'A'], ...ACCOUNT, ['empresa', 'Nome da empresa', 30, 'A'],
    ['mensagem1', 'Mensagem 1', 40, 'A'], ['mensagem2', 'Mensagem 2', 40, 'A'], ['numRemRet', 'Nº remessa/retorno', 8, 'N'], ['dataGravacao', 'Data de gravação', 8, 'D'], ['dataCredito', 'Data do crédito', 8, 'D'], ['cnab3', 'Uso FEBRABAN', 33, 'A']],
  P: [...DETAIL, ...ACCOUNT, ['nossoNumero', 'Nosso número', 20, 'A'], ['carteira', 'Carteira', 1, 'N'], ['cadastramento', 'Forma de cadastramento', 1, 'N'], ['tipoDocumento', 'Tipo de documento', 1, 'A'],
    ['emissaoBoleto', 'Emissão do boleto', 1, 'N'], ['distribuicao', 'Distribuição do boleto', 1, 'A'], ['numeroDocumento', 'Nº do documento', 15, 'A'], ['vencimento', 'Vencimento', 8, 'D'], MONEY('valor', 'Valor do título'),
    ['agCobradora', 'Agência cobradora', 5, 'N'], ['dvAgCobradora', 'DV da agência cobradora', 1, 'A'], ['especie', 'Espécie do título', 2, 'N'], ['aceite', 'Aceite', 1, 'A'], ['dataEmissao', 'Data de emissão', 8, 'D'],
    ['codJuros', 'Código de juros de mora', 1, 'N'], ['dataJuros', 'Data dos juros de mora', 8, 'D'], MONEY('juros', 'Juros de mora'), ['codDesconto', 'Código do desconto 1', 1, 'N'], ['dataDesconto', 'Data do desconto 1', 8, 'D'],
    MONEY('desconto', 'Desconto 1'), MONEY('iof', 'Valor do IOF'), MONEY('abatimento', 'Valor do abatimento'), ['usoEmpresa', 'Identificação na empresa', 25, 'A'], ['codProtesto', 'Código para protesto', 1, 'N'],
    ['diasProtesto', 'Dias para protesto', 2, 'N'], ['codBaixa', 'Código para baixa/devolução', 1, 'N'], ['diasBaixa', 'Dias para baixa/devolução', 3, 'A'], ['moeda', 'Código da moeda', 2, 'N'], ['contrato', 'Nº do contrato', 10, 'N'], ['usoLivre', 'Uso livre', 1, 'A']],
  Q: [...DETAIL, ['tipoInsc', 'Tipo de inscrição do pagador', 1, 'N'], ['inscricao', 'Inscrição do pagador', 15, 'N'], ['nome', 'Nome do pagador', 40, 'A'], ['endereco', 'Endereço', 40, 'A'], ['bairro', 'Bairro', 15, 'A'],
    ['cep', 'CEP', 5, 'N'], ['sufixoCep', 'Sufixo do CEP', 3, 'N'], ['cidade', 'Cidade', 15, 'A'], ['uf', 'UF', 2, 'A'], ['tipoInscAvalista', 'Tipo de inscrição do avalista', 1, 'N'], ['inscricaoAvalista', 'Inscrição do avalista', 15, 'N'],
    ['nomeAvalista', 'Nome do avalista', 40, 'A'], ['bancoCorresp', 'Banco correspondente', 3, 'N'], ['nossoNumCorresp', 'Nosso nº no correspondente', 20, 'A'], ['cnab2', 'Uso FEBRABAN', 8, 'A']],
  T: [...DETAIL, ['agencia', 'Agência', 5, 'N'], ['dvAgencia', 'DV da agência', 1, 'N'], ['conta', 'Conta corrente', 12, 'N'], ['dvConta', 'DV da conta', 1, 'N'], ['dvAgConta', 'DV da agência/conta', 1, 'N'],
    ['nossoNumero', 'Nosso número', 20, 'A'], ['carteira', 'Carteira', 1, 'N'], ['numeroDocumento', 'Nº do documento', 15, 'A'], ['vencimento', 'Vencimento', 8, 'D'], MONEY('valor', 'Valor do título'),
    ['bancoCobrador', 'Banco cobrador', 3, 'N'], ['agCobradora', 'Agência cobradora', 5, 'N'], ['dvAgCobradora', 'DV da agência cobradora', 1, 'N'], ['usoEmpresa', 'Identificação na empresa', 25, 'A'], ['moeda', 'Código da moeda', 2, 'N'],
    ['tipoInsc', 'Tipo de inscrição do pagador', 1, 'N'], ['inscricao', 'Inscrição do pagador', 15, 'N'], ['nome', 'Nome do pagador', 40, 'A'], ['contrato', 'Nº do contrato', 10, 'N'], MONEY('tarifa', 'Tarifa/custas'),
    ['motivo', 'Motivo da ocorrência', 10, 'A'], ['cnab2', 'Uso FEBRABAN', 17, 'A']],
  U: [...DETAIL, MONEY('acrescimos', 'Juros/multa/encargos'), MONEY('desconto', 'Desconto concedido'), MONEY('abatimento', 'Abatimento'), MONEY('iof', 'IOF recolhido'), MONEY('valorPago', 'Valor pago'),
    MONEY('valorLiquido', 'Valor líquido'), MONEY('outrasDespesas', 'Outras despesas'), MONEY('outrosCreditos', 'Outros créditos'), ['dataOcorrencia', 'Data da ocorrência', 8, 'D'], ['dataCredito', 'Data do crédito', 8, 'D'],
    ['ocorrenciaPagador', 'Ocorrência do pagador', 4, 'A'], ['dataOcorrenciaPagador', 'Data da ocorrência do pagador', 8, 'A'], MONEY('valorOcorrenciaPagador', 'Valor da ocorrência do pagador'),
    ['complemento', 'Complemento da ocorrência', 30, 'A'], ['bancoCorresp', 'Banco correspondente', 3, 'N'], ['nossoNumCorresp', 'Nosso nº no correspondente', 20, 'N'], ['cnab2', 'Uso FEBRABAN', 7, 'A']],
  trailerLote: [...CONTROL, ['cnab1', 'Uso FEBRABAN', 9, 'A'], ['qtdRegistros', 'Quantidade de registros do lote', 6, 'N'],
    ['qtd1', 'Títulos em cobrança simples', 6, 'N'], ['valor1', 'Valor em cobrança simples', 17, 'N', 2], ['qtd2', 'Títulos em cobrança vinculada', 6, 'N'], ['valor2', 'Valor em cobrança vinculada', 17, 'N', 2],
    ['qtd3', 'Títulos em cobrança caucionada', 6, 'N'], ['valor3', 'Valor em cobrança caucionada', 17, 'N', 2], ['qtd4', 'Títulos em cobrança descontada', 6, 'N'], ['valor4', 'Valor em cobrança descontada', 17, 'N', 2],
    ['aviso', 'Nº do aviso de lançamento', 8, 'A'], ['cnab2', 'Uso FEBRABAN', 117, 'A']],
  trailerArquivo: [...CONTROL, ['cnab1', 'Uso FEBRABAN', 9, 'A'], ['qtdLotes', 'Quantidade de lotes', 6, 'N'], ['qtdRegistros', 'Quantidade de registros do arquivo', 6, 'N'], ['qtdContas', 'Contas para conciliação', 6, 'N'], ['cnab2', 'Uso FEBRABAN', 205, 'A']],
}

export const CNAB_LAYOUT: Record<string, Field[]> = Object.fromEntries(Object.entries(RAW).map(([name, raw]) => {
  let start = 1
  return [name, raw.map(([key, label, size, kind, dec]) => { const field = { key, label, size, kind, dec, start }; start += size; return field })]
}))

/** Códigos de movimento (C004 na remessa, C044 no retorno) e carteiras (C006) que o Toki nomeia. */
const MOV_REMESSA = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '30', '31', '33', '34', '35', '40', '41', '42', '43', '44', '45', '46'])
const MOV_RETORNO = new Set(['02', '03', '04', '05', '06', '07', '08', '09', '11', '12', '13', '14', '15', '17', '19', '20', '23', '24', '25', '26', '27', '28', '29', '30', '33', '34', '35', '36', '37', '38'])
const MOV_NAME: Record<string, string> = { '01': 'entrada de títulos', '02': 'entrada confirmada', '03': 'entrada rejeitada', '06': 'liquidação', '09': 'baixa' }

const ascii = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^ -~]/g, ' ')
function put(field: Field, value: string | number) {
  if (field.kind === 'A') return ascii(String(value)).slice(0, field.size).padEnd(field.size, ' ')
  return String(value).replace(/\D/g, '').slice(-field.size).padStart(field.size, '0')
}
/** Monta um registro de 240 posições: numérico à direita com zeros, alfanumérico à esquerda com brancos (seção "Formato"). */
export function cnabRecord(name: string, values: Record<string, string | number>) {
  return CNAB_LAYOUT[name].map((field) => put(field, values[field.key] ?? '')).join('')
}

export const CNAB_DEFECTS = ['Nenhum', 'Linha com 239 posições', 'Campo numérico com branco', 'Segmento fora de ordem', 'Sequência quebrada', 'Total do trailer errado', 'Data inválida', 'CPF/CNPJ com DV errado', 'Versão do layout errada']
const COMMON_BANKS = ['001', '033', '104', '237', '341', '748', '756', '077', '260']
/** Opções do campo Banco: os bancos mais comuns, como "341 · ITAÚ UNIBANCO S.A."; o código são os 3 primeiros caracteres. */
export const CNAB_BANKS = ['Sortear', ...COMMON_BANKS.map((code) => `${code} · ${bankList().find((bank) => bank.code === code)?.name ?? ''}`)]
export type CnabOptions = { kind: 'remessa' | 'retorno'; bank: string; count: number; defect: string; today: Date }

const PAYERS = ['ANA SOUZA', 'CARLOS LIMA', 'MARIA OLIVEIRA', 'JOAO PEREIRA', 'LOJA EXEMPLO LTDA', 'MERCADO CENTRAL LTDA', 'PADARIA BOM DIA ME', 'FERNANDA COSTA']
const PLACES: [string, string, string, string][] = [['SAO PAULO', 'SP', 'CENTRO', '01001000'], ['RIO DE JANEIRO', 'RJ', 'COPACABANA', '22010000'], ['BELO HORIZONTE', 'MG', 'SAVASSI', '30140000'], ['CURITIBA', 'PR', 'BATEL', '80420000'], ['PORTO ALEGRE', 'RS', 'MOINHOS', '90570000'], ['RECIFE', 'PE', 'BOA VIAGEM', '51020000']]
const STREETS = ['RUA DAS FLORES', 'AVENIDA BRASIL', 'RUA SETE DE SETEMBRO', 'AVENIDA PAULISTA', 'RUA DO COMERCIO']

const ddmmaaaa = (d: Date) => `${two(d.getDate())}${two(d.getMonth() + 1)}${d.getFullYear()}`
const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
const digitsOf = (r: Random, size: number) => Array.from({ length: size }, () => int(r, 0, 9)).join('')
export function makeCpf(r: Random) {
  const base = digitsOf(r, 9)
  const d1 = mod11Digit(base, [2, 3, 4, 5, 6, 7, 8, 9, 10])
  return `${base}${d1}${mod11Digit(`${base}${d1}`, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11])}`
}
export function makeCnpj(r: Random) {
  const base = `${digitsOf(r, 8)}0001`
  const d1 = mod11Digit(base)
  return `${base}${d1}${mod11Digit(`${base}${d1}`)}`
}

/** Bytes por título no arquivo: dois registros de 240 mais CRLF. Usado para chegar perto de um tamanho pedido. */
export const CNAB_LINE = 242
export const cnabCountForSize = (bytes: number, perTitle = 2) => Math.max(1, Math.round((bytes - 4 * CNAB_LINE) / (perTitle * CNAB_LINE)))

export function buildCnab(r: Random, options: CnabOptions) {
  const banks = bankList()
  const bankCode = options.bank === 'Sortear' ? pick(r, COMMON_BANKS) : options.bank.slice(0, 3)
  const bankName = banks.find((bank) => bank.code === bankCode)?.name ?? 'BANCO'
  const retorno = options.kind === 'retorno'
  const count = Math.max(1, Math.min(50000, Math.floor(options.count) || 1))
  const middle = Math.floor((count - 1) / 2)
  const today = options.today
  const company = { tipoInsc: 2, inscricao: makeCnpj(r), convenio: digitsOf(r, 7), agencia: digitsOf(r, 4), dvAgencia: int(r, 0, 9), conta: digitsOf(r, 8), dvConta: int(r, 0, 9), dvAgConta: '', empresa: pick(r, ['EMPRESA EXEMPLO LTDA', 'COMERCIO TESTE SA', 'SERVICOS DEMO LTDA']) }
  const control = { banco: bankCode }
  const nsa = int(r, 1, 999)
  const lines: string[] = []
  lines.push(cnabRecord('headerArquivo', { ...control, ...company, lote: '0000', registro: 0, remRet: retorno ? 2 : 1, data: ddmmaaaa(today), hora: `${two(today.getHours())}${two(today.getMinutes())}${two(today.getSeconds())}`, nsa, versao: options.defect === 'Versão do layout errada' ? '100' : '101', densidade: 0, nomeBanco: bankName }))
  lines.push(cnabRecord('headerLote', { ...control, ...company, lote: 1, registro: 1, operacao: retorno ? 'T' : 'R', servico: '01', versao: '060', numRemRet: nsa, dataGravacao: ddmmaaaa(today), dataCredito: retorno ? ddmmaaaa(today) : 0 }))
  let seq = 0
  let total = 0
  for (let index = 0; index < count; index += 1) {
    const payer = pick(r, PAYERS)
    const company2 = /LTDA|ME$/.test(payer)
    let doc = company2 ? makeCnpj(r) : makeCpf(r)
    const due = addDays(today, retorno ? int(r, -30, 5) : int(r, 5, 60))
    const value = int(r, 1500, 500000)
    total += value
    const numero = `NF${String(1000 + index)}`
    const defect = index === middle ? options.defect : 'Nenhum'
    if (defect === 'CPF/CNPJ com DV errado') doc = `${doc.slice(0, -1)}${(Number(doc.slice(-1)) + 1) % 10}`
    const head = (segment: string, movimento: string) => ({ ...control, lote: 1, registro: 3, seq: (seq += 1), segmento: segment, movimento })
    const dueText = defect === 'Data inválida' ? `3002${due.getFullYear()}` : ddmmaaaa(due)
    let pair: string[]
    if (!retorno) {
      const [city, uf, district, cep] = pick(r, PLACES)
      pair = [
        cnabRecord('P', { ...head('P', '01'), ...company, nossoNumero: '', carteira: 1, cadastramento: 1, tipoDocumento: '1', emissaoBoleto: 2, distribuicao: '2', numeroDocumento: numero, vencimento: dueText, valor: value, especie: '02', aceite: 'N', dataEmissao: ddmmaaaa(today), codJuros: 3, codDesconto: 0, codProtesto: 3, codBaixa: 1, diasBaixa: '060', moeda: '09', usoEmpresa: numero }),
        cnabRecord('Q', { ...head('Q', '01'), tipoInsc: company2 ? 2 : 1, inscricao: doc, nome: payer, endereco: `${pick(r, STREETS)} ${int(r, 1, 2000)}`, bairro: district, cep: cep.slice(0, 5), sufixoCep: cep.slice(5), cidade: city, uf, tipoInscAvalista: 0 }),
      ]
    } else {
      const paid = r() < 0.6
      const nosso = digitsOf(r, 10)
      const extra = paid && due < today ? Math.round(value * 0.02) : 0
      pair = [
        cnabRecord('T', { ...head('T', paid ? '06' : '02'), ...company, dvAgencia: company.dvAgencia, dvAgConta: 0, nossoNumero: `${nosso}${mod11Digit(nosso)}`, carteira: 1, numeroDocumento: numero, vencimento: dueText, valor: value, bancoCobrador: bankCode, agCobradora: paid ? digitsOf(r, 4) : 0, dvAgCobradora: paid ? int(r, 0, 9) : 0, usoEmpresa: numero, moeda: '09', tipoInsc: company2 ? 2 : 1, inscricao: doc, nome: payer, tarifa: int(r, 150, 450), motivo: paid ? pick(r, ['04', '06', '33']) : '' }),
        cnabRecord('U', { ...head('U', paid ? '06' : '02'), acrescimos: extra, valorPago: paid ? value + extra : 0, valorLiquido: paid ? value + extra : 0, dataOcorrencia: ddmmaaaa(today), dataCredito: paid ? ddmmaaaa(addDays(today, 1)) : 0 }),
      ]
    }
    if (defect === 'Sequência quebrada') pair[0] = `${pair[0].slice(0, 8)}${String(seq + 5).padStart(5, '0')}${pair[0].slice(13)}`
    if (defect === 'Segmento fora de ordem') pair.reverse()
    if (defect === 'Linha com 239 posições') pair[0] = pair[0].slice(0, 239)
    if (defect === 'Campo numérico com branco') {
      const field = CNAB_LAYOUT[retorno ? 'T' : 'P'].find((f) => f.key === 'valor')!
      pair[0] = `${pair[0].slice(0, field.start - 1)}${String(value).padStart(field.size, ' ')}${pair[0].slice(field.start - 1 + field.size)}`
    }
    lines.push(...pair)
  }
  const inLote = count * 2 + 2
  lines.push(cnabRecord('trailerLote', { ...control, lote: 1, registro: 5, qtdRegistros: options.defect === 'Total do trailer errado' ? inLote + 1 : inLote, qtd1: retorno ? count : 0, valor1: retorno ? total : 0, qtd2: 0, valor2: 0, qtd3: 0, valor3: 0, qtd4: 0, valor4: 0 }))
  lines.push(cnabRecord('trailerArquivo', { ...control, lote: '9999', registro: 9, qtdLotes: 1, qtdRegistros: lines.length + 1, qtdContas: 0 }))
  return `${lines.join('\r\n')}\r\n`
}

/** Um arquivo que começa com o header de arquivo do CNAB 240: lote '0000' e tipo '0' nas posições 4 a 8. */
export const looksLikeCnab = (text: string) => /^\d{3}00000/.test(text) && /^[^\r\n]{235,245}(\r?\n|$)/.test(text)

const get = (line: string, name: string, key: string) => {
  const field = CNAB_LAYOUT[name].find((f) => f.key === key)!
  return line.slice(field.start - 1, field.start - 1 + field.size)
}
function validDate(text: string) {
  if (!/^\d{8}$/.test(text)) return false
  const [d, m, y] = [Number(text.slice(0, 2)), Number(text.slice(2, 4)), Number(text.slice(4))]
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}
const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const lineList = (numbers: number[]) => `${numbers.slice(0, 5).join(', ')}${numbers.length > 5 ? ` e mais ${numbers.length - 5}` : ''}`

/** Confere um arquivo CNAB 240 de cobrança: tamanho das linhas, estrutura, formatos, datas, inscrições e totais. */
export function cnabChecks(text: string): Check[] {
  const checks: Check[] = []
  const crlf = (text.match(/\r\n/g) ?? []).length
  const all = text.split(/\r?\n/)
  if (all.at(-1) === '') all.pop()
  if (!all.length) return [bad('Estrutura', 'Arquivo vazio.')]
  checks.push(ok('Quebra de linha', crlf === all.length || crlf === all.length - 1 ? 'CRLF (Windows).' : crlf ? 'Mistura CRLF e LF.' : 'LF (Unix).'))
  const wrong = all.flatMap((line, i) => (line.length === 240 ? [] : [`linha ${i + 1} com ${line.length}`]))
  checks.push(wrong.length ? bad('Tamanho das linhas', `${wrong.length} linha(s) sem 240 posições: ${wrong.slice(0, 5).join(', ')}.`) : ok('Tamanho das linhas', `${all.length} registros, todos com 240 posições.`))

  const formatErrors: string[] = []
  const nonAscii: number[] = []
  const reserved: number[] = []
  const layoutOf = (line: string) => {
    const type = line[7]
    if (type === '0') return 'headerArquivo'
    if (type === '1') return 'headerLote'
    if (type === '5') return 'trailerLote'
    if (type === '9') return 'trailerArquivo'
    if (type === '3' && 'PQTU'.includes(line[13])) return line[13]
    return ''
  }
  const unknown: string[] = []
  all.forEach((line, i) => {
    if (/[^ -~]/.test(line)) nonAscii.push(i + 1)
    const name = layoutOf(line)
    if (!name) { unknown.push(`linha ${i + 1} (tipo '${line[7] ?? ''}'${line[7] === '3' ? `, segmento '${line[13] ?? ''}'` : ''})`); return }
    for (const field of CNAB_LAYOUT[name]) {
      const value = line.slice(field.start - 1, field.start - 1 + field.size)
      if (value.length < field.size) break
      const where = `linha ${i + 1}, posições ${field.start} a ${field.start + field.size - 1} (${field.label})`
      if (field.kind !== 'A' && !/^\d+$/.test(value)) formatErrors.push(`${where}: '${value}' não é numérico`)
      else if (field.kind === 'D' && !/^0+$/.test(value) && !validDate(value)) formatErrors.push(`${where}: '${value}' não é uma data DDMMAAAA`)
      if (field.key.startsWith('cnab') && value.trim()) reserved.push(i + 1)
    }
  })
  checks.push(formatErrors.length ? bad('Formato dos campos', `${formatErrors.length} campo(s) fora do formato: ${formatErrors.slice(0, 4).join('; ')}${formatErrors.length > 4 ? '…' : ''}.`) : ok('Formato dos campos', 'Campos numéricos só com dígitos e datas válidas.'))
  if (unknown.length) checks.push(warn('Registros', `O Toki confere a cobrança (segmentos P, Q, T e U). Ficaram sem conferir: ${unknown.slice(0, 4).join('; ')}.`))
  if (nonAscii.length) checks.push(warn('Caracteres', `Caracteres fora do ASCII (acentos) nas linhas ${lineList(nonAscii)}. Confira o caderno do banco.`))
  if (reserved.length) checks.push(warn('Uso FEBRABAN', `Posições reservadas à FEBRABAN (brancos) preenchidas nas linhas ${lineList([...new Set(reserved)])}.`))

  // Estrutura: header de arquivo, lotes (1 … 3 … 5), trailer de arquivo.
  const first = all[0]
  const last = all.at(-1)!
  const remRet = first[7] === '0' ? get(first, 'headerArquivo', 'remRet') : ''
  const retorno = remRet === '2'
  if (first[7] !== '0') checks.push(bad('Header de arquivo', 'A primeira linha não é o header de arquivo (tipo 0).'))
  else {
    checks.push(get(first, 'headerArquivo', 'lote') === '0000' ? ok('Header de arquivo', `Arquivo de ${remRet === '1' ? 'remessa' : remRet === '2' ? 'retorno' : `código '${remRet}' (G015 aceita 1 e 2)`}, NSA ${Number(get(first, 'headerArquivo', 'nsa'))}.`) : bad('Header de arquivo', "O lote do header de arquivo deve ser '0000' (G002)."))
    if (!['1', '2'].includes(remRet)) checks.push(bad('Remessa/retorno', `Código '${remRet}' na posição 143; G015 aceita 1 (remessa) e 2 (retorno).`))
    const version = get(first, 'headerArquivo', 'versao')
    checks.push(version === '101' ? ok('Versão do layout', 'Arquivo na versão 101 (FEBRABAN v10.1).') : warn('Versão do layout', `Versão '${version}' nas posições 164 a 166. O Toki conhece a 101; o banco pode usar outra no caderno dele.`))
    const bank = get(first, 'headerArquivo', 'banco')
    const name = bankList().find((b) => b.code === bank)?.name
    checks.push(name ? ok('Banco', `${bank} · ${name}.`) : warn('Banco', `Código ${bank} não está na tabela de participantes do STR.`))
    const others = all.map((line, i) => [line.slice(0, 3), i + 1] as const).filter(([code]) => code !== bank)
    if (others.length) checks.push(bad('Banco', `Código do banco diferente do header nas linhas ${lineList(others.map(([, n]) => n))}.`))
    const type = get(first, 'headerArquivo', 'tipoInsc')
    const error = inscriptionError(type, get(first, 'headerArquivo', 'inscricao'))
    checks.push(error ? bad('Empresa', `${error} no header de arquivo.`) : ok('Empresa', `Tipo de inscrição ${type} (G005)${type === '1' || type === '2' ? ', DV certo' : ''}.`))
  }
  if (last[7] !== '9' || last.slice(3, 7) !== '9999') checks.push(bad('Trailer de arquivo', "A última linha não é o trailer de arquivo (tipo 9, lote '9999')."))

  const lots: { number: string; header: number; lines: string[]; numbers: number[] }[] = []
  let open: (typeof lots)[number] | null = null
  const structure: string[] = []
  all.forEach((line, i) => {
    const type = line[7]
    if (type === '1') {
      if (open) structure.push(`lote aberto na linha ${open.header} sem trailer de lote`)
      open = { number: line.slice(3, 7), header: i + 1, lines: [line], numbers: [i + 1] }
      lots.push(open)
    } else if (type === '3' || type === '5') {
      if (!open) { structure.push(`linha ${i + 1} fora de um lote`); return }
      open.lines.push(line)
      open.numbers.push(i + 1)
      if (line.slice(3, 7) !== open.number) structure.push(`linha ${i + 1} com lote ${line.slice(3, 7)} dentro do lote ${open.number}`)
      if (type === '5') open = null
    } else if (type !== '0' && type !== '9') structure.push(`linha ${i + 1} com tipo de registro '${type}'`)
  })
  if (open) structure.push(`lote aberto na linha ${(open as (typeof lots)[number]).header} sem trailer de lote`)
  lots.forEach((lot, k) => { if (Number(lot.number) !== k + 1) structure.push(`lote ${lot.number} na posição ${k + 1} (G002: 0001, 0002…)`) })

  const sequence: string[] = []
  const order: string[] = []
  const payers: string[] = []
  const movements = new Map<string, number>()
  const carteiras = [0, 0, 0, 0, 0].map(() => ({ count: 0, sum: 0 }))
  let titles = 0
  let total = 0
  for (const lot of lots) {
    const header = lot.lines[0]
    const operation = header[8]
    if (get(header, 'headerLote', 'servico') !== '01') structure.push(`lote ${lot.number}: serviço '${get(header, 'headerLote', 'servico')}'; o Toki confere a cobrança ('01', G025)`)
    const loteVersion = get(header, 'headerLote', 'versao')
    if (loteVersion !== '060') checks.push(warn('Versão do lote', `Lote ${lot.number} na versão '${loteVersion}'. A cobrança na v10.1 é '060'; o banco pode usar outra.`))
    if (remRet && operation !== (retorno ? 'T' : 'R')) structure.push(`lote ${lot.number}: operação '${operation}' num arquivo de ${retorno ? 'retorno (esperado T)' : 'remessa (esperado R)'}`)
    const details = lot.lines.slice(1, lot.lines.at(-1)?.[7] === '5' ? -1 : undefined)
    const expected = retorno ? ['T', 'U'] : ['P', 'Q']
    details.forEach((line, j) => {
      const number = lot.numbers[j + 1]
      const seq = line.slice(8, 13)
      if (Number(seq) !== j + 1) sequence.push(`linha ${number}: ${seq}, esperado ${String(j + 1).padStart(5, '0')}`)
      const segment = line[13]
      const previous = details[j - 1]?.[13]
      const extra = retorno ? [] : ['R', 'S']
      if (segment === expected[0]) { if (previous && !expected.slice(1).concat(extra).includes(previous)) order.push(`linha ${number}: ${segment} depois de ${previous}`) }
      else if (segment === expected[1]) { if (previous !== expected[0]) order.push(`linha ${number}: ${segment} sem o ${expected[0]} antes`) }
      else if (extra.includes(segment)) { if (!previous || previous === expected[0]) order.push(`linha ${number}: ${segment} fora do lugar`) }
      else order.push(`linha ${number}: segmento '${segment}' num arquivo de ${retorno ? 'retorno' : 'remessa'}`)
      const movement = line.slice(15, 17)
      if (segment === expected[0] && line.length === 240) {
        titles += 1
        movements.set(movement, (movements.get(movement) ?? 0) + 1)
        const value = Number(get(line, segment, 'valor')) || 0
        total += value
        const carteira = Number(get(line, segment, 'carteira'))
        if (carteira >= 1 && carteira <= 4) { carteiras[carteira].count += 1; carteiras[carteira].sum += value }
        const error = retorno ? inscriptionError(get(line, 'T', 'tipoInsc'), get(line, 'T', 'inscricao')) : null
        if (error) payers.push(`linha ${number}: ${error}`)
      }
      const qError = segment === 'Q' && line.length === 240 ? inscriptionError(get(line, 'Q', 'tipoInsc'), get(line, 'Q', 'inscricao')) : null
      if (qError) payers.push(`linha ${number}: ${qError}`)
      if (/^[PQTU]$/.test(segment) && !(retorno ? MOV_RETORNO : MOV_REMESSA).has(movement)) checks.push(warn('Movimento', `Linha ${number}: código de movimento '${movement}' fora da tabela ${retorno ? 'C044' : 'C004'}.`))
    })
    const trailer = lot.lines.at(-1)!
    if (trailer[7] === '5' && trailer.length === 240) {
      const declared = Number(get(trailer, 'trailerLote', 'qtdRegistros'))
      if (declared !== lot.lines.length) structure.push(`trailer do lote ${lot.number} declara ${declared} registros e o lote tem ${lot.lines.length} (G057)`)
      if (retorno) for (let c = 1; c <= 4; c += 1) {
        const qtd = Number(get(trailer, 'trailerLote', `qtd${c}`))
        const sum = Number(get(trailer, 'trailerLote', `valor${c}`))
        if (qtd !== carteiras[c].count || sum !== carteiras[c].sum) structure.push(`trailer do lote ${lot.number}, carteira ${c}: declara ${qtd} títulos e ${money(sum)}, os detalhes somam ${carteiras[c].count} e ${money(carteiras[c].sum)} (C070, C071)`)
      }
    }
  }
  if (last[7] === '9' && last.length === 240) {
    const lotsDeclared = Number(get(last, 'trailerArquivo', 'qtdLotes'))
    const recordsDeclared = Number(get(last, 'trailerArquivo', 'qtdRegistros'))
    if (lotsDeclared !== lots.length) structure.push(`trailer de arquivo declara ${lotsDeclared} lote(s) e há ${lots.length} (G049)`)
    if (recordsDeclared !== all.length) structure.push(`trailer de arquivo declara ${recordsDeclared} registros e há ${all.length} (G056)`)
  }
  checks.push(structure.length ? bad('Lotes e totais', `${structure.slice(0, 4).join('; ')}${structure.length > 4 ? '…' : ''}.`) : ok('Lotes e totais', `${lots.length} lote(s); as quantidades dos trailers conferem${retorno ? ', e os totais por carteira também' : ''}.`))
  checks.push(sequence.length ? bad('Sequência no lote', `${sequence.length} registro(s) fora da sequência (G038): ${sequence.slice(0, 3).join('; ')}.`) : ok('Sequência no lote', 'Começa em 00001 em cada lote e segue de 1 em 1.'))
  checks.push(order.length ? bad('Ordem dos segmentos', `${order.slice(0, 3).join('; ')}${order.length > 3 ? '…' : ''}.`) : ok('Ordem dos segmentos', retorno ? 'Cada T seguido do seu U.' : 'Cada P seguido do seu Q.'))
  if (payers.length) checks.push(bad('Inscrição do pagador', `${payers.length} inscrição(ões) com DV errado: ${payers.slice(0, 3).join('; ')}.`))
  else if (titles) checks.push(ok('Inscrição do pagador', 'CPF e CNPJ dos pagadores com DV certo.'))
  if (titles) {
    const names = [...movements].map(([code, n]) => `${n} × ${code}${MOV_NAME[code] ? ` (${MOV_NAME[code]})` : ''}`).join(', ')
    checks.push(ok('Títulos', `${titles} título(s), ${money(total)}. Movimentos: ${names}.`))
  }
  checks.push(warn('Campos do banco', 'Nosso número, carteira e ocorrências seguem o caderno de cada banco; o Toki confere só o formato da FEBRABAN.'))
  return checks
}

/** CPF (tipo 1) ou CNPJ (tipo 2) nos dígitos da direita do campo de inscrição; devolve o erro, ou null. */
function inscriptionError(type: string, number: string) {
  if (type === '1') return cpfValid(number.slice(-11)) ? null : `CPF ${number.slice(-11)} com DV errado`
  if (type === '2') return cnpjValid(number.slice(-14)) ? null : `CNPJ ${number.slice(-14)} com DV errado`
  return null
}
