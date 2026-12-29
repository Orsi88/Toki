import { accessKeyChecks, ieChecks } from '../fiscal.ts'
import { officialChecks } from '../official.ts'
import { PASSWORD_RULES, UF_DATA, cnhDigits, rgDigit } from '../br.ts'
import { cnsChecks, passaporteChecks, pisChecks, placaChecks, renavamChecks, tituloChecks } from './more.ts'
import { foreignChecks, mrzChecks } from '../foreign-docs.ts'
import { bad, emptyInput, fmtDate, lines, ok, verdict, warn, type Check, type Outcome } from './verdict.ts'

const FISCAL: Record<string, string> = { 0: 'RS', 1: 'DF, GO, MS, MT e TO', 2: 'AC, AM, AP, PA, RO e RR', 3: 'CE, MA e PI', 4: 'AL, PB, PE e RN', 5: 'BA e SE', 6: 'MG', 7: 'ES e RJ', 8: 'SP', 9: 'PR e SC' }
const DDD: Record<number, string> = {}
for (const [uf, info] of Object.entries(UF_DATA)) for (const code of info.ddd) DDD[code] = uf
const CEP_REGION = ['SP (capital e região)', 'SP (interior)', 'RJ e ES', 'MG', 'BA e SE', 'PE, AL, PB e RN', 'CE, PI, MA, PA, AM, AC, AP e RR', 'DF, GO, TO, MT, MS e RO', 'PR e SC', 'RS']

export function cpfValid(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false
  const dv = (size: number) => {
    let sum = 0
    for (let index = 0; index < size; index += 1) sum += Number(digits[index]) * (size + 1 - index)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return dv(9) === Number(digits[9]) && dv(10) === Number(digits[10])
}

function cnpjDigit(base: string) {
  const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2].slice(13 - base.length)
  const sum = base.split('').reduce((total, char, index) => total + (char.charCodeAt(0) - 48) * weights[index], 0) % 11
  return sum < 2 ? 0 : 11 - sum
}

export function cnpjValid(value: string) {
  const clean = value.replace(/[./-\s]/g, '').toUpperCase()
  if (!/^[0-9A-Z]{12}\d{2}$/.test(clean) || /^(.)\1{13}$/.test(clean)) return false
  const first = cnpjDigit(clean.slice(0, 12))
  return first === Number(clean[12]) && cnpjDigit(clean.slice(0, 13)) === Number(clean[13])
}

function cpfChecks(value: string): Check[] {
  const digits = value.replace(/\D/g, '')
  const masked = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(value)
  const checks: Check[] = []
  if (/[^\d.\-\s]/.test(value)) checks.push(bad('Caracteres', 'Tem caracteres além de dígitos, ponto e hífen.'))
  if (digits.length !== 11) return [...checks, bad('Tamanho', `${digits.length} dígitos; o CPF tem 11.`)]
  checks.push(masked || /^\d{11}$/.test(value) ? ok('Formato', masked ? 'Com máscara 000.000.000-00.' : 'Só dígitos, sem máscara.') : warn('Formato', 'Máscara diferente de 000.000.000-00.'))
  if (/^(\d)\1{10}$/.test(digits)) return [...checks, bad('Sequência', 'Todos os dígitos iguais: passa no cálculo, mas a Receita não emite.')]
  checks.push(cpfValid(digits) ? ok('Dígitos verificadores', `Conferem (${digits.slice(9)}).`) : bad('Dígitos verificadores', 'Não conferem com os 9 primeiros dígitos.'))
  checks.push(ok('Região fiscal', `9º dígito ${digits[8]}: ${FISCAL[digits[8]]}.`))
  return checks
}

function cnpjChecks(value: string): Check[] {
  const clean = value.replace(/[./-\s]/g, '').toUpperCase()
  const checks: Check[] = []
  if (clean.length !== 14) return [bad('Tamanho', `${clean.length} caracteres; o CNPJ tem 14.`)]
  if (!/^[0-9A-Z]{12}\d{2}$/.test(clean)) return [bad('Formato', 'Composição diferente de 12 letras maiúsculas ou dígitos seguidos de 2 dígitos.')]
  checks.push(/[A-Z]/.test(clean) ? ok('Formato', 'CNPJ alfanumérico (padrão da Receita a partir de julho de 2026).') : ok('Formato', 'CNPJ numérico.'))
  if (/^(.)\1{13}$/.test(clean)) return [...checks, bad('Sequência', 'Todos os caracteres iguais.')]
  checks.push(cnpjValid(clean) ? ok('Dígitos verificadores', `Conferem (${clean.slice(12)}).`) : bad('Dígitos verificadores', 'Não conferem.'))
  const branch = clean.slice(8, 12)
  checks.push(ok('Estabelecimento', branch === '0001' ? 'Matriz (0001).' : `Filial ${branch}.`))
  return checks
}

export function emailChecks(value: string): Check[] {
  const checks: Check[] = []
  const at = value.split('@')
  if (at.length !== 2) return [bad('Formato', at.length < 2 ? 'Sem @.' : 'Mais de um @.')]
  const [local, domain] = at
  if (!local) checks.push(bad('Usuário', 'Nada antes do @.'))
  else if (local.length > 64) checks.push(bad('Usuário', `${local.length} caracteres antes do @; o limite é 64.`))
  else if (/^\.|\.$|\.\./.test(local)) checks.push(bad('Usuário', 'Ponto no começo, no fim ou dois seguidos antes do @.'))
  else if (/[^\w.!#$%&'*+/=?^`{|}~-]/.test(local)) checks.push(bad('Usuário', 'Caractere não permitido antes do @ (espaço, acento ou símbolo).'))
  else checks.push(ok('Usuário', local))
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) checks.push(bad('Domínio', domain ? `"${domain}" não é um domínio com ponto e sem caracteres inválidos.` : 'Nada depois do @.'))
  else if (domain.split('.').some((part) => part.startsWith('-') || part.endsWith('-'))) checks.push(bad('Domínio', 'Parte do domínio começa ou termina com hífen.'))
  else if (/^(exemplo|example)\.|\.(test|example|invalid|localhost)$/i.test(domain)) checks.push(ok('Domínio', `${domain} (reservado para testes: não entrega em caixa real).`))
  else checks.push(ok('Domínio', domain))
  if (value.length > 254) checks.push(bad('Tamanho', `${value.length} caracteres; o limite é 254.`))
  if (value !== value.trim()) checks.push(warn('Espaços', 'Tem espaço nas pontas.'))
  if (/[A-Z]/.test(domain)) checks.push(warn('Caixa', 'Domínio com maiúsculas; normalize para minúsculas antes de comparar.'))
  return checks
}

function phoneChecks(value: string): Check[] {
  let digits = value.replace(/\D/g, '')
  const checks: Check[] = []
  if (/[^\d\s()+-]/.test(value)) checks.push(bad('Caracteres', 'Tem caracteres além de dígitos, espaço, parênteses, + e hífen.'))
  if (digits.startsWith('55') && digits.length >= 12) {
    digits = digits.slice(2)
    checks.push(ok('País', value.trim().startsWith('+') ? '+55 (Brasil).' : '55 (Brasil), sem o +.'))
  }
  if (digits.startsWith('0')) digits = digits.replace(/^0+/, '')
  if (digits.length !== 10 && digits.length !== 11) return [...checks, bad('Tamanho', `${digits.length} dígitos sem o país; precisa de DDD + 8 (fixo) ou 9 (celular).`)]
  const ddd = Number(digits.slice(0, 2))
  checks.push(DDD[ddd] ? ok('DDD', `${ddd} · ${DDD[ddd]}.`) : bad('DDD', `${ddd} não é um DDD em uso no Brasil.`))
  const number = digits.slice(2)
  if (number.length === 9) checks.push(number.startsWith('9') ? ok('Tipo', 'Celular (9 dígitos começando com 9).') : bad('Tipo', `9 dígitos começando com ${number[0]} (celulares começam com 9).`))
  else checks.push(/^[2-5]/.test(number) ? ok('Tipo', 'Fixo (8 dígitos começando de 2 a 5).') : /^[6-9]/.test(number) ? bad('Tipo', `8 dígitos começando com ${number[0]} (faixa de celular, sem o 9 inicial).`) : bad('Tipo', `8 dígitos começando com ${number[0]} (fixos começam de 2 a 5).`))
  if (/^(\d)\1+$/.test(number)) checks.push(bad('Sequência', 'Número com todos os dígitos iguais.'))
  return checks
}

function cepChecks(value: string): Check[] {
  const digits = value.replace(/\D/g, '')
  if (/[^\d.\-\s]/.test(value)) return [bad('Caracteres', 'Tem caracteres além de dígitos e hífen.')]
  if (digits.length !== 8) return [bad('Tamanho', `${digits.length} dígitos; o CEP tem 8.`)]
  const checks = [/^\d{5}-\d{3}$/.test(value) ? ok('Formato', '00000-000.') : /^\d{8}$/.test(value) ? ok('Formato', 'Só dígitos.') : warn('Formato', 'Máscara diferente de 00000-000.')]
  if (/^0{5}/.test(digits) || /^(\d)\1{7}$/.test(digits)) checks.push(bad('Faixa', 'Faixa que os Correios não usam.'))
  else checks.push(ok('Região', `Começa com ${digits[0]}: ${CEP_REGION[Number(digits[0])]}.`))
  checks.push(warn('Existência', 'A faixa confere, mas só a base dos Correios diz se o logradouro existe.'))
  return checks
}

export function parseBirth(value: string) {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const [y, m, d] = br ? [Number(br[3]), Number(br[2]), Number(br[1])] : iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : [0, 0, 0]
  if (!y) return null
  const date = new Date(y, m - 1, d)
  return { date, exists: date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d, y, m, d }
}

export function ageOn(date: Date, day: Date) {
  let age = day.getFullYear() - date.getFullYear()
  if (day.getMonth() < date.getMonth() || (day.getMonth() === date.getMonth() && day.getDate() < date.getDate())) age -= 1
  return age
}

function birthChecks(value: string, day: Date): Check[] {
  const parsed = parseBirth(value.trim())
  if (!parsed) return [bad('Formato', 'Use DD/MM/AAAA ou AAAA-MM-DD.')]
  if (!parsed.exists) return [bad('Data', `${String(parsed.d).padStart(2, '0')}/${String(parsed.m).padStart(2, '0')}/${parsed.y} não existe.`)]
  const age = ageOn(parsed.date, day)
  if (parsed.date > day) return [ok('Data', fmtDate(parsed.date)), bad('Idade', 'Nascimento no futuro.')]
  const checks = [ok('Data', fmtDate(parsed.date)), age > 120 ? bad('Idade', `${age} anos: acima do plausível.`) : ok('Idade', `${age} anos em ${fmtDate(day)}.`)]
  checks.push(age >= 18 ? ok('Maioridade', 'Maior de idade.') : warn('Maioridade', 'Menor de idade.'))
  if (parsed.d === day.getDate() && parsed.m === day.getMonth() + 1) checks.push(warn('Aniversário', 'Faz aniversário na data de referência: bom caso de fronteira.'))
  return checks
}

function nameChecks(value: string): Check[] {
  const checks: Check[] = []
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (!value.trim()) return [bad('Preenchimento', 'Vazio.')]
  if (/\d/.test(value)) checks.push(bad('Caracteres', 'Tem números.'))
  if (/[^\p{L}\s'.-]/u.test(value)) checks.push(bad('Caracteres', 'Tem símbolos além de apóstrofo, ponto e hífen.'))
  checks.push(parts.length >= 2 ? ok('Partes', `${parts.length} partes.`) : warn('Partes', 'Só um nome, sem sobrenome.'))
  if (/\s{2,}/.test(value.trim())) checks.push(warn('Espaços', 'Espaços duplos entre as partes.'))
  if (value !== value.trim()) checks.push(warn('Espaços', 'Espaço nas pontas.'))
  if (value.length > 60) checks.push(warn('Tamanho', `${value.length} caracteres: pode não caber em campos de 60.`))
  if (value === value.toUpperCase() && /\p{L}/u.test(value)) checks.push(warn('Caixa', 'Tudo em maiúsculas.'))
  if (/[^\x00-\x7f]/.test(value)) checks.push(ok('Acentos', 'Tem acentos: confira se o sistema grava em UTF-8.'))
  return checks
}

function rgChecks(value: string): Check[] {
  const clean = value.replace(/[.\-\s]/g, '').toUpperCase()
  if (!/^\d{8}[\dX]$/.test(clean)) return [bad('Formato', 'Esperado 8 dígitos e o verificador (0-9 ou X), como 12.345.678-9.')]
  const right = rgDigit(clean.slice(0, 8))
  return [
    ok('Formato', /^\d{2}\.\d{3}\.\d{3}-[\dX]$/i.test(value) ? 'Com máscara 00.000.000-0.' : 'Sem a máscara 00.000.000-0.'),
    right === clean[8] ? ok('Dígito (regra usual de SP)', 'Confere.') : warn('Dígito (regra usual de SP)', `Pela regra de SP seria ${right}. Outras UFs usam regras próprias; a regra não é oficial.`),
  ]
}

function cnhChecks(value: string): Check[] {
  const digits = value.replace(/\D/g, '')
  if (/[^\d\s.-]/.test(value) || digits.length !== 11) return [bad('Tamanho', `${digits.length} dígitos; a CNH tem 11.`)]
  if (/^(\d)\1{10}$/.test(digits)) return [bad('Repetição', 'Todos os dígitos iguais.')]
  const right = cnhDigits(digits.slice(0, 9))
  return [right === digits.slice(9) ? ok('Dígitos verificadores', 'Conferem pelo algoritmo dos validadores públicos (o DENATRAN não publica os pesos).') : bad('Dígitos verificadores', `Seriam ${right} pelo algoritmo dos validadores públicos.`)]
}

function passwordChecks(value: string): Check[] {
  const checks: Check[] = [value.length >= 8 ? ok('Tamanho', `${value.length} caracteres.`) : warn('Tamanho', `${value.length} caracteres: abaixo de 8.`)]
  for (const [label, pattern] of PASSWORD_RULES) checks.push(pattern.test(value) ? ok(label, 'Tem.') : warn(label, 'Não tem.'))
  if (/\s/.test(value)) checks.push(warn('Espaços', 'Tem espaço.'))
  return checks
}

export function detectPerson(value: string) {
  const digits = value.replace(/\D/g, '')
  if (value.includes('@')) return 'E-mail'
  if (/^\d{6}[A-Z0-9]{12}\d{26}$/i.test(value.replace(/\s/g, ''))) return 'Chave de acesso'
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(value)) return 'CPF'
  if (/^\d{2}\.\d{3}\.\d{3}-[\dX]$/i.test(value)) return 'RG'
  if (/^\d{3}\.\d{5}\.\d{2}-\d$/.test(value)) return 'PIS'
  if (/^[A-Z]{3}\d[A-Z]\d{2}$|^[A-Z]{3}-\d{4}$/i.test(value.trim())) return 'Placa'
  if (/^\d{3} \d{4} \d{4} \d{4}$/.test(value)) return 'CNS'
  if (/^\d{4} \d{4} \d{4}$/.test(value)) return 'Título de eleitor'
  if (/^[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}$/i.test(value) && value.replace(/[./-]/g, '').length === 14) return 'CNPJ'
  if (/^\d{5}-\d{3}$/.test(value) || (/^\d{8}$/.test(value))) return 'CEP'
  if (/^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(value)) return 'Nascimento'
  if (/^\+|\(\d{2}\)/.test(value) || ((digits.length === 10 || digits.length === 13) && /^[\d\s()+-]+$/.test(value))) return 'Telefone'
  if (/^\d{11}$/.test(value)) return cpfValid(value) ? 'CPF' : 'Telefone'
  if (/^\d{14}$/.test(value)) return 'CNPJ'
  if (/^[\d\s()+-]+$/.test(value)) return 'Telefone'
  return 'Nome'
}

export function validatePeople(text: string, tipo: string, day: Date, uf = '', table = 'Banco (COMPE)', ncmNames?: Record<string, string>, docId = ''): Outcome {
  const items = lines(text)
  if (!items.length) return emptyInput()
  if (tipo === 'MRZ') {
    // Cada documento ocupa 2 linhas de 44 (TD3) ou 3 de 30 (TD1); uma linha de outro tamanho é conferida sozinha.
    const docs: string[] = []
    for (let i = 0; i < items.length;) {
      const size = items[i].replace(/\s/g, '').length
      const take = size === 44 ? 2 : size === 30 ? 3 : 1
      docs.push(items.slice(i, i + take).join('\n'))
      i += take
    }
    return { verdicts: docs.map((doc) => verdict(doc, mrzChecks(doc), { ok: 'MRZ válido', bad: 'MRZ inválido', warn: 'MRZ com ressalva' })) }
  }
  const seen = new Map<string, number>()
  return {
    verdicts: items.map((item) => {
      const kind = tipo === 'Detectar' ? detectPerson(item) : tipo
      const checks: Check[] = tipo === 'Detectar' ? [ok('Reconhecido como', kind)] : []
      checks.push(...(kind === 'CPF' ? cpfChecks(item) : kind === 'CNPJ' ? cnpjChecks(item) : kind === 'E-mail' ? emailChecks(item) : kind === 'Telefone' ? phoneChecks(item) : kind === 'CEP' ? cepChecks(item) : kind === 'Nascimento' ? birthChecks(item, day) : kind === 'RG' ? rgChecks(item) : kind === 'CNH' ? cnhChecks(item) : kind === 'Senha' ? passwordChecks(item) : kind === 'PIS' ? pisChecks(item) : kind === 'Título de eleitor' ? tituloChecks(item) : kind === 'CNS' ? cnsChecks(item) : kind === 'RENAVAM' ? renavamChecks(item) : kind === 'Placa' ? placaChecks(item) : kind === 'Passaporte' ? passaporteChecks(item) : kind === 'Inscrição Estadual' ? ieChecks(item, uf || undefined) : kind === 'Chave de acesso' ? accessKeyChecks(item) : kind === 'Código oficial' ? officialChecks(table, item, ncmNames) : kind === 'Documento estrangeiro' ? foreignChecks(docId, item) : nameChecks(item)))
      const normal = `${kind}:${['CPF', 'CNPJ', 'Telefone', 'CEP', 'RG', 'CNH', 'PIS', 'Título de eleitor', 'CNS', 'RENAVAM', 'Placa', 'Passaporte', 'Inscrição Estadual', 'Chave de acesso'].includes(kind) ? item.replace(/\W/g, '').toUpperCase() : item.toLowerCase()}`
      const before = seen.get(normal) ?? 0
      seen.set(normal, before + 1)
      if (before) checks.push(warn('Duplicidade', 'O mesmo valor já apareceu antes na lista.'))
      return verdict(item, checks, kind === 'Código oficial' || (kind === 'Documento estrangeiro' && !docId) ? undefined : { ok: `${kind} válido`, bad: `${kind} inválido`, warn: `${kind} com ressalva` })
    }),
  }
}
