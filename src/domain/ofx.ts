// OFX (Open Financial Exchange): gerador e validador de extrato, pela especificação OFX 2.2 (FDX, 26/11/2017).
// 1.0.2 é SGML (só os agregados fecham, 2.8.1); 2.2 é XML (tudo fecha). Seções citadas nas mensagens.
// Convenções dos bancos brasileiros (CHARSET:1252, fuso [-3:BRT], COMPE no BANKID) são prática de mercado, não regra:
// o gerador usa, o validador não exige.
import { bankList } from './official.ts'
import { bad, ok, warn, type Check } from './inspect/verdict.ts'

type Random = () => number
const int = (r: Random, min: number, max: number) => min + Math.floor(r() * (max - min + 1))
const pick = <T,>(r: Random, list: readonly T[]) => list[Math.floor(r() * list.length)]
const two = (n: number) => String(n).padStart(2, '0')

export const OFX_VERSIONS = ['1.0.2 (SGML)', '2.2 (XML)']
export const OFX_ACCOUNTS = ['Conta corrente', 'Poupança', 'Cartão de crédito']
export const OFX_DEFECTS = ['Nenhum', 'FITID repetido', 'Data inválida', 'Valor com milhar', 'Sinal trocado', 'NAME acima de 32', 'Agregado sem fechar', 'Sem cabeçalho', 'Acento em USASCII']
export type OfxOptions = { version: string; account: string; count: number; days: number; defect: string; today: Date }

/** Tipos de transação (11.4.4.3) com o sinal que o extrato costuma ter e descrições de exemplo. */
const BANK_KINDS: [string, 1 | -1, string[]][] = [
  ['CREDIT', 1, ['PIX RECEBIDO', 'TED RECEBIDA', 'ESTORNO']],
  ['DEBIT', -1, ['PIX ENVIADO', 'TED ENVIADA', 'DEBITO AUTOMATICO']],
  ['PAYMENT', -1, ['PAGAMENTO DE BOLETO', 'PAGAMENTO DE CONTA']],
  ['POS', -1, ['COMPRA CARTAO DEBITO', 'COMPRA MERCADO']],
  ['ATM', -1, ['SAQUE TERMINAL']],
  ['FEE', -1, ['TARIFA PACOTE SERVICOS']],
  ['INT', 1, ['RENDIMENTO']],
  ['DEP', 1, ['DEPOSITO']],
  ['DIRECTDEP', 1, ['SALARIO']],
  ['XFER', -1, ['TRANSFERENCIA ENTRE CONTAS']],
]
const CARD_KINDS: [string, 1 | -1, string[]][] = [
  ['DEBIT', -1, ['COMPRA SUPERMERCADO', 'COMPRA FARMACIA', 'COMPRA POSTO', 'ASSINATURA STREAMING']],
  ['FEE', -1, ['ANUIDADE']],
  ['CREDIT', 1, ['PAGAMENTO RECEBIDO', 'ESTORNO COMPRA']],
]
const PEOPLE = ['ANA SOUZA', 'CARLOS LIMA', 'MARIA OLIVEIRA', 'JOAO PEREIRA', 'LOJA EXEMPLO LTDA', 'MERCADO CENTRAL']

const stamp = (d: Date, time = true) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}${time ? `${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}[-3:BRT]` : ''}`
const money = (cents: number) => `${cents < 0 ? '-' : ''}${Math.floor(Math.abs(cents) / 100)}.${two(Math.abs(cents) % 100)}`

type Txn = { type: string; posted: Date; cents: number; fitid: string; name: string; memo: string }

/** Gera o extrato. O saldo final é o inicial mais a soma das transações; os FITID não se repetem. */
export function buildOfx(r: Random, options: OfxOptions) {
  const card = options.account === 'Cartão de crédito'
  const xml = options.version.startsWith('2')
  const count = Math.max(1, Math.min(5000, Math.floor(options.count) || 1))
  const days = Math.max(1, Math.min(366, Math.floor(options.days) || 30))
  const end = new Date(options.today.getFullYear(), options.today.getMonth(), options.today.getDate(), 18, 0, 0)
  const start = new Date(end.getTime() - days * 86_400_000)
  const bank = pick(r, bankList())
  const kinds = card ? CARD_KINDS : BANK_KINDS
  const txns: Txn[] = Array.from({ length: count }, () => {
    const [type, sign, names] = pick(r, kinds)
    const posted = new Date(start.getTime() + Math.floor(r() * (end.getTime() - start.getTime())))
    const cents = sign * (type === 'FEE' ? int(r, 990, 4990) : type === 'INT' ? int(r, 1, 9999) : int(r, 1000, 350_000))
    const base = pick(r, names)
    const name = /PIX|TED|TRANSF/.test(base) ? `${base} ${pick(r, PEOPLE)}` : base
    return { type, posted, cents, fitid: '', name: name.slice(0, 32), memo: `${name} - REF ${int(r, 100000, 999999)}` }
  }).sort((a, b) => a.posted.getTime() - b.posted.getTime())
  txns.forEach((t, i) => { t.fitid = `${stamp(t.posted, false)}${String(i + 1).padStart(6, '0')}` })
  const opening = card ? 0 : int(r, 50_000, 2_000_000)
  const balance = opening + txns.reduce((total, t) => total + t.cents, 0)

  // Defeitos de propósito: um por arquivo, sempre na mesma transação do meio para ser fácil de achar.
  const hit = Math.floor(txns.length / 2)
  const defect = options.defect
  if (defect === 'FITID repetido' && txns.length > 1) txns[hit].fitid = txns[0].fitid
  if (defect === 'NAME acima de 32') txns[hit].name = `${txns[hit].name} PAGAMENTO REFERENTE A NOTA 123456`.slice(0, 50)
  if (defect === 'Acento em USASCII') txns[hit].name = 'PIX RECEBIDO JOÃO CONCEIÇÃO'
  if (defect === 'Sinal trocado') { txns[hit].type = 'DEBIT'; txns[hit].cents = Math.abs(txns[hit].cents) || 100 }

  // 1.0.2: elementos sem fecho (como os bancos costumam mandar); 2.2: tudo fecha.
  const el = (tag: string, value: string) => (xml ? `<${tag}>${value}</${tag}>` : `<${tag}>${value}`)
  const lines: string[] = []
  const agg = (tag: string, body: () => void) => { lines.push(`<${tag}>`); body(); lines.push(`</${tag}>`) }
  const status = () => agg('STATUS', () => { lines.push(el('CODE', '0'), el('SEVERITY', 'INFO')) })
  agg('OFX', () => {
    agg('SIGNONMSGSRSV1', () => agg('SONRS', () => { status(); lines.push(el('DTSERVER', stamp(end)), el('LANGUAGE', 'POR')) }))
    agg(card ? 'CREDITCARDMSGSRSV1' : 'BANKMSGSRSV1', () => agg(card ? 'CCSTMTTRNRS' : 'STMTTRNRS', () => {
      lines.push(el('TRNUID', '1'))
      status()
      agg(card ? 'CCSTMTRS' : 'STMTRS', () => {
        lines.push(el('CURDEF', 'BRL'))
        if (card) agg('CCACCTFROM', () => lines.push(el('ACCTID', `${int(r, 1000, 9999)}********${int(r, 1000, 9999)}`)))
        else agg('BANKACCTFROM', () => lines.push(el('BANKID', bank.code), el('ACCTID', `${int(r, 1000, 9999)}${int(r, 10000, 999999)}`), el('ACCTTYPE', options.account === 'Poupança' ? 'SAVINGS' : 'CHECKING')))
        agg('BANKTRANLIST', () => {
          lines.push(el('DTSTART', stamp(start)), el('DTEND', stamp(end)))
          txns.forEach((t, i) => {
            agg('STMTTRN', () => {
              const posted = defect === 'Data inválida' && i === hit ? `${t.posted.getFullYear()}1332120000[-3:BRT]` : stamp(t.posted)
              const amount = defect === 'Valor com milhar' && i === hit ? `${t.cents < 0 ? '-' : ''}1.234,56` : money(t.cents)
              lines.push(el('TRNTYPE', t.type), el('DTPOSTED', posted), el('TRNAMT', amount), el('FITID', t.fitid), el('NAME', t.name), el('MEMO', t.memo))
            })
            if (defect === 'Agregado sem fechar' && i === hit) lines.splice(lines.length - 1, 1)
          })
        })
        agg('LEDGERBAL', () => lines.push(el('BALAMT', money(balance)), el('DTASOF', stamp(end))))
        if (!card) agg('AVAILBAL', () => lines.push(el('BALAMT', money(balance)), el('DTASOF', stamp(end))))
      })
    }))
  })
  const ascii = defect === 'Acento em USASCII'
  const header = defect === 'Sem cabeçalho' ? ''
    : xml
      ? `<?xml version="1.0" encoding="${ascii ? 'US-ASCII' : 'UTF-8'}" standalone="no"?>\n<?OFX OFXHEADER="200" VERSION="220" SECURITY="NONE" OLDFILEUID="NONE" NEWFILEUID="NONE"?>\n`
      : `OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nSECURITY:NONE\nENCODING:USASCII\nCHARSET:${ascii ? 'NONE' : '1252'}\nCOMPRESSION:NONE\nOLDFILEUID:NONE\nNEWFILEUID:NONE\n\n`
  return `${header}${lines.join('\n')}\n`
}

// ---------- validação ----------
type Node = { name: string; children: Node[]; value?: string; line: number }
const TRNTYPES = new Set(['CREDIT', 'DEBIT', 'INT', 'DIV', 'FEE', 'SRVCHG', 'DEP', 'ATM', 'POS', 'XFER', 'CHECK', 'PAYMENT', 'CASH', 'DIRECTDEP', 'DIRECTDEBIT', 'REPEATPMT', 'HOLD', 'OTHER'])
const ACCTTYPES = new Set(['CHECKING', 'SAVINGS', 'MONEYMRKT', 'CREDITLINE', 'CD'])
const DATE = /^(\d{4})(\d{2})(\d{2})(?:(\d{2})(?:(\d{2})(?:(\d{2})(?:\.\d{3})?)?)?)?(?:\[[+-]?\d{1,2}(?:\.\d{2})?(?::[A-Za-z]+)?\])?$/
/** 3.2.8.1: AAAAMMDDHHMMSS.XXX[fuso:nome], com campos que podem faltar à direita. */
function dateOk(value: string) {
  const m = DATE.exec(value)
  if (!m) return false
  const [y, mo, d, h = '0', mi = '0', s = '0'] = m.slice(1).map((x) => x ?? '0')
  const date = new Date(Number(y), Number(mo) - 1, Number(d))
  return date.getMonth() === Number(mo) - 1 && date.getDate() === Number(d) && Number(h) <= 23 && Number(mi) <= 59 && Number(s) <= 60
}
const dateKey = (value: string) => value.slice(0, 8)
/** 3.2.8: ponto ou vírgula decimal, sem separador de milhar. */
const AMOUNT = /^[+-]?\d+(?:[.,]\d+)?$/
const find = (node: Node | undefined, name: string): Node | undefined => node?.children.find((c) => c.name === name)
const all = (node: Node, name: string): Node[] => node.children.flatMap((c) => [...(c.name === name ? [c] : []), ...all(c, name)])
const val = (node: Node | undefined, name: string) => find(node, name)?.value
const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cents = (amount: string) => Math.round(Number(amount.replace(',', '.')) * 100)
/** Junta os problemas da mesma regra numa linha só, citando as transações. */
const listed = (items: string[], max = 5) => `${items.slice(0, max).join('; ')}${items.length > max ? `; e mais ${items.length - max}` : ''}`

/** Confere um OFX 1.x (SGML) ou 2.x (XML) pela especificação OFX 2.2. */
export function ofxChecks(text: string): Check[] {
  const checks: Check[] = []
  const body = text.replace(/^﻿/, '')
  // ---- cabeçalho (2.2 e 2.8.2) ----
  let xml = false
  let ascii = false
  const oldHeader = /^\s*OFXHEADER:\s*(\d+)/.exec(body)
  const newHeader = /<\?OFX\s+([^?]*)\?>/.exec(body.slice(0, 2000))
  if (oldHeader) {
    const fields = Object.fromEntries([...body.slice(0, body.indexOf('<')).matchAll(/^([A-Z]+):(.*)$/gm)].map(([, k, v]) => [k, v.trim()]))
    const missing = ['DATA', 'VERSION', 'SECURITY', 'ENCODING', 'CHARSET', 'COMPRESSION', 'OLDFILEUID', 'NEWFILEUID'].filter((k) => !(k in fields))
    checks.push(missing.length ? bad('Cabeçalho', `OFX 1.x sem ${missing.join(', ')} (seção 2.8.2).`) : ok('Cabeçalho', `OFX ${fields.VERSION} (SGML), ${fields.ENCODING}, charset ${fields.CHARSET}.`))
    if (fields.DATA && fields.DATA !== 'OFXSGML') checks.push(bad('Cabeçalho', `DATA:${fields.DATA}; no 1.x o valor é OFXSGML.`))
    if (fields.ENCODING && !['USASCII', 'UTF-8'].includes(fields.ENCODING)) checks.push(warn('Codificação', `${fields.ENCODING}: o OFX 1.x só garante USASCII e UTF-8 (2.8.3).`))
    // USASCII com CHARSET 1252 ou ISO-8859-1 é texto de 8 bits nessa página (prática dos bancos); só NONE exige ASCII puro.
    ascii = fields.ENCODING === 'USASCII' && (fields.CHARSET ?? 'NONE') === 'NONE'
  } else if (newHeader) {
    xml = true
    const attrs = Object.fromEntries([...newHeader[1].matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, v]))
    const missing = ['OFXHEADER', 'VERSION', 'SECURITY', 'OLDFILEUID', 'NEWFILEUID'].filter((k) => !(k in attrs))
    checks.push(missing.length ? bad('Cabeçalho', `<?OFX?> sem ${missing.join(', ')} (seção 2.2).`) : ok('Cabeçalho', `OFX ${attrs.VERSION} (XML).`))
    const encoding = /<\?xml[^>]*encoding="([^"]+)"/i.exec(body.slice(0, 500))?.[1]?.toUpperCase()
    ascii = encoding === 'US-ASCII' || encoding === 'USASCII'
  } else {
    checks.push(bad('Cabeçalho', 'Sem cabeçalho OFX: nem OFXHEADER:100 (1.x) nem <?OFX OFXHEADER="200" …?> (2.x).'))
    xml = /<\/(CODE|TRNAMT|FITID)>/.test(body)
  }
  if (ascii && [...body].some((c) => c.charCodeAt(0) > 127)) checks.push(bad('Codificação', 'O cabeçalho declara USASCII sem página de código (CHARSET:NONE), mas o arquivo tem caracteres fora do ASCII (acentos).'))

  // ---- estrutura: agregados fecham sempre; no XML os elementos também (2.8.1) ----
  const start = body.indexOf('<OFX>')
  if (start < 0) return [...checks, bad('Estrutura', 'Não há <OFX>.')]
  const source = body.slice(start).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '))
  const tokens = [...source.matchAll(/<(\/?)([^>\s]+)>([^<]*)/g)]
  const offset = body.slice(0, start).split('\n').length - 1
  const breaks = [...source.matchAll(/\n/g)].map((m) => m.index ?? 0)
  const lineOf = (index: number) => { let lo = 0, hi = breaks.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (breaks[mid] < index) lo = mid + 1; else hi = mid } return lo + 1 + offset }
  const root: Node = { name: '#', children: [], line: 0 }
  const stack: Node[] = [root]
  const structural: string[] = []
  let lowercase = false
  for (let i = 0; i < tokens.length; i++) {
    const [, slash, name, rest] = tokens[i]
    const index = tokens[i].index ?? 0
    if (name !== name.toUpperCase()) lowercase = true
    const tag = name.toUpperCase()
    const top = stack[stack.length - 1]
    if (slash) {
      if (top.name === tag) { stack.pop(); continue }
      const at = stack.map((n) => n.name).lastIndexOf(tag)
      if (at > 0) {
        structural.push(`<${stack[stack.length - 1].name}> (linha ${stack[stack.length - 1].line}) não foi fechado antes de </${tag}>`)
        stack.length = at
      } else structural.push(`</${tag}> na linha ${lineOf(index)} fecha algo que não foi aberto`)
      continue
    }
    const value = rest.trim()
    const next = tokens[i + 1]
    const closesNow = next && next[1] === '/' && next[2].toUpperCase() === tag
    if (value || closesNow) {
      // Elemento: tem dado (1.3.8). No XML, precisa do fecho.
      if (!value) structural.push(`<${tag}> na linha ${lineOf(index)} está vazio (1.3.8 proíbe elemento vazio)`)
      else if (xml && !closesNow) structural.push(`<${tag}> na linha ${lineOf(index)} não tem </${tag}> (2.8.1)`)
      top.children.push({ name: tag, value, children: [], line: lineOf(index) })
      if (closesNow) i++
    } else {
      const node: Node = { name: tag, children: [], line: lineOf(index) }
      top.children.push(node)
      stack.push(node)
    }
  }
  for (const open of stack.slice(1).reverse()) structural.push(`<${open.name}> (linha ${open.line}) não foi fechado`)
  checks.push(structural.length ? bad('Estrutura', listed(structural)) : ok('Estrutura', xml ? 'Todas as tags fecham.' : 'Todos os agregados fecham.'))
  if (lowercase) checks.push(bad('Maiúsculas', 'Há tags em minúsculas; o OFX exige maiúsculas (2.4.2).'))

  // ---- conteúdo ----
  const ofx = find(root, 'OFX')
  const sonrs = find(find(ofx, 'SIGNONMSGSRSV1'), 'SONRS')
  const code = val(find(sonrs, 'STATUS'), 'CODE')
  checks.push(!sonrs ? bad('Signon', 'Falta <SIGNONMSGSRSV1><SONRS>, obrigatório na resposta (2.4.3).') : code === '0' ? ok('Signon', 'STATUS 0 (sucesso).') : warn('Signon', `STATUS ${code ?? 'ausente'}.`))
  const statements = ofx ? [...all(ofx, 'STMTRS'), ...all(ofx, 'CCSTMTRS')] : []
  if (!statements.length) return [...checks, bad('Extrato', 'Não há <STMTRS> nem <CCSTMTRS>.')]
  statements.forEach((st, n) => {
    const tagLabel = statements.length > 1 ? ` ${n + 1}` : ''
    const card = st.name === 'CCSTMTRS'
    const account = find(st, card ? 'CCACCTFROM' : 'BANKACCTFROM')
    if (!account) checks.push(bad(`Conta${tagLabel}`, `Falta <${card ? 'CCACCTFROM' : 'BANKACCTFROM'}> (11.3).`))
    else if (card) checks.push(val(account, 'ACCTID') ? ok(`Conta${tagLabel}`, `Cartão ${val(account, 'ACCTID')}`) : bad(`Conta${tagLabel}`, 'Falta ACCTID.'))
    else {
      const type = val(account, 'ACCTTYPE') ?? ''
      const missing = ['BANKID', 'ACCTID', 'ACCTTYPE'].filter((k) => !val(account, k))
      checks.push(missing.length ? bad(`Conta${tagLabel}`, `Falta ${missing.join(', ')} (11.3.1).`) : ACCTTYPES.has(type) ? ok(`Conta${tagLabel}`, `Banco ${val(account, 'BANKID')}, conta ${val(account, 'ACCTID')}, ${type}`) : bad(`Conta${tagLabel}`, `ACCTTYPE ${type} não existe (11.3.1.1: CHECKING, SAVINGS, MONEYMRKT, CREDITLINE, CD).`))
    }
    checks.push(/^[A-Z]{3}$/.test(val(st, 'CURDEF') ?? '') ? ok(`Moeda${tagLabel}`, val(st, 'CURDEF')!) : bad(`Moeda${tagLabel}`, 'CURDEF ausente ou fora do formato ISO 4217.'))
    const list = find(st, 'BANKTRANLIST')
    const dtStart = val(list, 'DTSTART') ?? ''
    const dtEnd = val(list, 'DTEND') ?? ''
    if (list) checks.push(dateOk(dtStart) && dateOk(dtEnd) ? ok(`Período${tagLabel}`, `${dtStart.slice(6, 8)}/${dtStart.slice(4, 6)}/${dtStart.slice(0, 4)} a ${dtEnd.slice(6, 8)}/${dtEnd.slice(4, 6)}/${dtEnd.slice(0, 4)}`) : bad(`Período${tagLabel}`, 'DTSTART e DTEND precisam ser datas válidas (3.2.8.1).'))
    const txns = list ? list.children.filter((c) => c.name === 'STMTTRN') : []
    const problems: Record<string, string[]> = {}
    const add = (rule: string, text: string) => (problems[rule] ??= []).push(text)
    const seen = new Map<string, number>()
    let credits = 0
    let debits = 0
    txns.forEach((t, i) => {
      const tag = `#${i + 1} (linha ${t.line})`
      const type = val(t, 'TRNTYPE') ?? ''
      const posted = val(t, 'DTPOSTED') ?? ''
      const amount = val(t, 'TRNAMT') ?? ''
      const fitid = val(t, 'FITID') ?? ''
      const name = val(t, 'NAME') ?? ''
      if (!TRNTYPES.has(type)) add('TRNTYPE', `${tag}: ${type || 'ausente'}`)
      if (!dateOk(posted)) add('DTPOSTED', `${tag}: ${posted || 'ausente'}`)
      else if (dateOk(dtStart) && dateOk(dtEnd) && (dateKey(posted) < dateKey(dtStart) || dateKey(posted) > dateKey(dtEnd))) add('Fora do período', `${tag}: ${posted.slice(0, 8)}`)
      if (!AMOUNT.test(amount)) add('TRNAMT', `${tag}: ${amount || 'ausente'}`)
      else {
        const value = cents(amount)
        if (value >= 0) credits += value
        else debits += value
        if ((type === 'DEBIT' && value > 0) || (type === 'CREDIT' && value < 0)) add('Sinal', `${tag}: ${type} com ${amount}`)
      }
      if (!fitid) add('FITID', `${tag}: ausente`)
      else if (seen.has(fitid)) add('FITID repetido', `${tag} repete o FITID da #${seen.get(fitid)}`)
      else seen.set(fitid, i + 1)
      if (name.length > 32) add('NAME', `${tag}: ${name.length} caracteres`)
      if ((val(t, 'MEMO') ?? '').length > 255) add('MEMO', `${tag}: mais de 255 caracteres`)
      if (find(t, 'NAME') && find(t, 'PAYEE')) add('NAME e PAYEE', `${tag}: use um ou outro`)
    })
    const rules: [string, 'bad' | 'warn', string][] = [
      ['TRNTYPE', 'bad', 'tipo fora da lista da seção 11.4.4.3'],
      ['DTPOSTED', 'bad', 'data inválida (3.2.8.1)'],
      ['TRNAMT', 'bad', 'valor fora do formato: ponto ou vírgula decimal, sem milhar (3.2.8)'],
      ['FITID', 'bad', 'FITID obrigatório (11.4.4.1)'],
      ['FITID repetido', 'bad', 'o FITID identifica a transação para evitar duplicidade (11.4.4.1)'],
      ['NAME', 'bad', 'NAME tem no máximo 32 caracteres (A-32)'],
      ['MEMO', 'bad', 'MEMO tem no máximo 255 caracteres (A-255)'],
      ['NAME e PAYEE', 'bad', 'NAME e PAYEE não vêm juntos (11.4.4.1)'],
      ['Sinal', 'warn', 'o valor tem sinal do ponto de vista do cliente: DEBIT negativo (seção 3.2.8 e 11.4.4.1)'],
      ['Fora do período', 'warn', 'data fora de DTSTART a DTEND'],
    ]
    checks.push(ok(`Transações${tagLabel}`, `${txns.length} · créditos R$ ${brl(credits)} · débitos R$ ${brl(debits)}`))
    for (const [rule, tone, why] of rules) {
      const items = problems[rule]
      if (items) checks.push((tone === 'bad' ? bad : warn)(rule, `${why}: ${listed(items)}.`))
    }
    const ledger = find(st, 'LEDGERBAL')
    const balance = val(ledger, 'BALAMT')
    checks.push(!ledger ? bad(`Saldo${tagLabel}`, 'Falta <LEDGERBAL>, obrigatório no extrato (11.4.2.2).') : balance && AMOUNT.test(balance) && dateOk(val(ledger, 'DTASOF') ?? '') ? ok(`Saldo${tagLabel}`, `R$ ${brl(cents(balance))} em ${val(ledger, 'DTASOF')!.slice(6, 8)}/${val(ledger, 'DTASOF')!.slice(4, 6)}/${val(ledger, 'DTASOF')!.slice(0, 4)} (o OFX não traz o saldo de abertura, então não dá para conferir se fecha)`) : bad(`Saldo${tagLabel}`, 'LEDGERBAL precisa de BALAMT e DTASOF válidos.'))
  })
  return checks
}

/** Reconhece um OFX pelo começo do texto. */
export const looksLikeOfx = (text: string) => /^\s*OFXHEADER:/.test(text) || /<\?OFX\s/.test(text.slice(0, 2000)) || /^\s*<OFX>/.test(text)
