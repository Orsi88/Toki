// npm run tabelas: baixa as tabelas oficiais e grava src/data/*.json com a fonte e a data.
// CST ICMS e CSOSN são pequenos e mudam por ajuste SINIEF: ficam à mão em src/domain/official.ts.
import { writeFileSync } from 'node:fs'

const SOURCES = {
  bancos: 'https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv',
  municipios: 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios',
  cnae: 'https://servicodados.ibge.gov.br/api/v2/cnae/subclasses',
  ncm: 'https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json',
  cfop: 'https://www.confaz.fazenda.gov.br/legislacao/ajustes/sinief/cfop_cvsn_1-6.24',
  // Lote C (internacional). O registro IBAN da SWIFT recusa download automático; a cópia do python-stdnum diz de qual versão veio.
  iban: 'https://raw.githubusercontent.com/arthurdejong/python-stdnum/master/stdnum/iban.dat',
  paises: 'https://unstats.un.org/unsd/methodology/m49/overview/',
  moedas: 'https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml',
  telefones: 'https://raw.githubusercontent.com/google/libphonenumber/master/resources/PhoneNumberMetadata.xml',
}
const today = new Date().toISOString().slice(0, 10)
const out = (name, data) => {
  writeFileSync(new URL(`../src/data/${name}.json`, import.meta.url), JSON.stringify(data))
  console.log(`${name}: ${Array.isArray(data.itens) ? data.itens.length : Object.keys(data.itens).length} itens`)
}
async function get(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response.text()
}

// CSV simples com aspas (o do Banco Central não tem quebra de linha dentro de campo).
function csv(text) {
  return text.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map((line) => {
    const cells = []
    let cell = ''
    let quoted = false
    for (const char of line) {
      if (char === '"') quoted = !quoted
      else if (char === ',' && !quoted) { cells.push(cell); cell = '' } else cell += char
    }
    cells.push(cell)
    return cells.map((value) => value.trim())
  })
}

const [header, ...banks] = csv(await get(SOURCES.bancos))
if (header[0] !== 'ISPB' || header.length < 6) throw new Error('O CSV do STR mudou de formato.')
out('bancos', { fonte: SOURCES.bancos, baixado: today, itens: banks.map((row) => [row[0], /^\d{3}$/.test(row[2]) ? row[2] : '', row[5] || row[1]]) })

const towns = JSON.parse(await get(SOURCES.municipios))
out('municipios', { fonte: SOURCES.municipios, baixado: today, itens: towns.map((town) => [String(town.id), town.nome]) })

const cnae = JSON.parse(await get(SOURCES.cnae))
out('cnae', { fonte: SOURCES.cnae, baixado: today, itens: cnae.map((item) => [String(item.id), item.descricao]) })

const ncm = JSON.parse(await get(SOURCES.ncm))
const clean = (code) => code.replace(/\D/g, '')
const strip = (text) => text.replace(/<[^>]+>/g, '').replace(/^[-\s]+/, '').trim()
const headings = new Map(ncm.Nomenclaturas.filter((item) => clean(item.Codigo).length === 4).map((item) => [clean(item.Codigo), strip(item.Descricao)]))
const leaves = ncm.Nomenclaturas.filter((item) => clean(item.Codigo).length === 8)
const ncmMeta = { fonte: SOURCES.ncm, baixado: today, ato: ncm.Ato, vigencia: ncm.Data_Ultima_Atualizacao_NCM }
out('ncm', { ...ncmMeta, itens: leaves.map((item) => clean(item.Codigo)) })
// Descrição da folha com a da posição (4 dígitos), porque a folha sozinha costuma ser só "Outros".
out('ncm-descricoes', { ...ncmMeta, itens: Object.fromEntries(leaves.map((item) => [clean(item.Codigo), `${headings.get(clean(item.Codigo).slice(0, 4)) ?? ''} › ${strip(item.Descricao)}`])) })

// CFOP do Anexo II (Ajuste SINIEF 03/24). Fica a primeira redação de cada código: a página põe a anterior depois.
const page = (await get(SOURCES.cfop)).replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
const cfop = new Map()
for (const [, code, title] of page.matchAll(/^\s*([1-7])\.(\d{3}) - (.+)$/gm).map((match) => [match[0], `${match[1]}${match[2]}`, match[3].trim()])) {
  // Títulos de grupo vêm em maiúsculas (1.000, 1.100...): não são códigos de operação.
  if (title === title.toUpperCase() || cfop.has(code)) continue
  cfop.set(code, title.replace(/\.$/, ''))
}
if (cfop.size < 600) throw new Error(`CFOP: só ${cfop.size} códigos; a página mudou?`)
out('cfop', { fonte: SOURCES.cfop, baixado: today, ato: 'Anexo II do Convênio s/nº de 1970 (Ajuste SINIEF 03/24)', itens: [...cfop] })

// IBAN: país → BBAN na notação do registro SWIFT (4!n = 4 algarismos, a = letras, c = letras e algarismos).
const ibanText = await get(SOURCES.iban)
const ibanVersion = ibanText.match(/generated from (iban-registry-v\d+)/)?.[1] ?? 'versão desconhecida'
const iban = [...ibanText.matchAll(/^([A-Z]{2}) country="[^"]*" bban="([^"]+)"/gm)].map(([, country, bban]) => [country, bban])
if (iban.length < 80) throw new Error(`IBAN: só ${iban.length} países; o arquivo mudou?`)
out('iban', { fonte: SOURCES.iban, baixado: today, registro: ibanVersion, itens: iban })

// ISO 3166 pela tabela M49 da ONU: numérico, alfa-2 e alfa-3 em células seguidas.
const m49 = await get(SOURCES.paises)
const countries = new Map()
for (const [, numeric, alpha2, alpha3] of m49.matchAll(/<td>(\d{3})<\/td>\s*<td>([A-Z]{2})<\/td>\s*<td>([A-Z]{3})<\/td>/g)) countries.set(alpha2, [alpha2, alpha3, numeric])
if (countries.size < 240) throw new Error(`Países: só ${countries.size}; a página mudou?`)
out('paises', { fonte: SOURCES.paises, baixado: today, itens: [...countries.values()].sort() })

// ISO 4217 (lista um da SIX, agência de manutenção): código, número e casas decimais ("N.A." vira null).
const six = await get(SOURCES.moedas)
const currencies = new Map()
for (const [, entry] of six.matchAll(/<CcyNtry>([\s\S]*?)<\/CcyNtry>/g)) {
  const tag = (name) => entry.match(new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)<`))?.[1]
  const code = tag('Ccy')
  if (code && !currencies.has(code)) currencies.set(code, [code, tag('CcyNbr'), /^\d$/.test(tag('CcyMnrUnts') ?? '') ? Number(tag('CcyMnrUnts')) : null, tag('CcyNm')])
}
const published = six.match(/Pblshd="([^"]+)"/)?.[1]
out('moedas', { fonte: SOURCES.moedas, baixado: today, publicado: published, itens: [...currencies.values()].sort() })

// Telefones (metadados do libphonenumber, Apache-2.0): território, código do país, tamanhos do número nacional e um celular de exemplo.
const lengths = (text) => (text ?? '').split(',').flatMap((part) => { const range = part.match(/\[(\d+)-(\d+)\]/); return range ? Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, i) => Number(range[1]) + i) : [Number(part)] }).filter(Boolean)
const phones = []
for (const [, id, code, body] of (await get(SOURCES.telefones)).matchAll(/<territory id="([A-Z]{2})"[^>]*?countryCode="(\d+)"[^>]*>([\s\S]*?)<\/territory>/g)) {
  // Tamanhos possíveis: a união dos tipos de número (fixo, celular, gratuito...) do território.
  const general = [...new Set([...body.matchAll(/<possibleLengths national="([^"]+)"/g)].flatMap(([, text]) => lengths(text)))].sort((a, b) => a - b)
  const example = (kind) => body.match(new RegExp(`<${kind}>([\\s\\S]*?)</${kind}>`))?.[1].match(/<exampleNumber>(\d+)</)?.[1]
  const mobile = example('mobile') ?? example('fixedLine')
  if (mobile) phones.push([id, code, general.length ? general : [mobile.length], mobile])
}
if (phones.length < 240) throw new Error(`Telefones: só ${phones.length} territórios; o arquivo mudou?`)
out('telefones', { fonte: SOURCES.telefones, licenca: 'Apache-2.0 (Google libphonenumber)', baixado: today, itens: phones })
