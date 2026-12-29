// Mede o identificador da extensão contra o corpus num navegador real (Edge ou Chrome, headless).
// npm run corpus            → relatório no terminal, comparado com corpus/linha-de-base.json
// npm run corpus -- --salvar → grava o resultado atual como a nova linha de base
// forms/ é o conjunto de desenvolvimento; cego/ não deve ser usado para ajustar regras, só para confirmar.
// preencher/ mede o preenchimento: o valor gerado, ajustado aos limites e conferido depois (precisa do build da extensão).
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const browser = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync)
if (!browser) { console.error('Edge ou Chrome não encontrado.'); process.exit(1) }
if (!existsSync(join(here, '..', 'dist-extension', 'engine.js'))) { console.error('Falta dist-extension/engine.js: rode npm run build:extension.'); process.exit(1) }

function measure(file) {
  const dom = execFileSync(browser, ['--headless', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files', '--virtual-time-budget=2000', '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const raw = dom.match(/<pre id="toki-corpus">([^<]*)<\/pre>/)
  if (!raw) throw new Error(`${file}: o medidor não rodou`)
  return JSON.parse(decodeURIComponent(raw[1]))
}

const rows = []
for (const set of ['forms', 'cego', 'preencher']) {
  for (const page of readdirSync(join(here, set)).filter((name) => name.endsWith('.html')).sort()) {
    for (const row of measure(join(here, set, page))) rows.push({ set, page: page.replace('.html', ''), ...row, ok: row.expected === row.predicted })
  }
}

const pct = (part, total) => (total ? `${Math.round((part / total) * 100)}%` : '—')
const score = (list) => ({ total: list.length, ok: list.filter((row) => row.ok).length })
const summary = {}
for (const set of ['forms', 'cego', 'preencher']) summary[set] = score(rows.filter((row) => row.set === set))

console.log('\nAcertos por conjunto')
for (const [set, { ok, total }] of Object.entries(summary)) console.log(`  ${set.padEnd(6)} ${ok}/${total} (${pct(ok, total)})`)

console.log('\nAcertos por tipo esperado')
const byType = Map.groupBy(rows, (row) => row.expected)
for (const [type, list] of [...byType].sort((a, b) => a[0].localeCompare(b[0]))) {
  const { ok, total } = score(list)
  console.log(`  ${type.padEnd(26)} ${String(ok).padStart(2)}/${String(total).padEnd(2)} ${pct(ok, total)}`)
}

const wrong = rows.filter((row) => !row.ok)
const confident = wrong.filter((row) => row.confidence >= 0.75)
console.log(`\nErros: ${wrong.length} · ${confident.length} deles com confiança ≥ 0,75`)
for (const row of wrong) console.log(`  [${row.set}/${row.page}] ${row.field}: esperado ${row.expected}, saiu ${row.predicted}${row.confidence === null ? (row.source ? ` (${row.source})` : '') : ` (${row.confidence}, ${row.source})`}`)

const basePath = join(here, 'linha-de-base.json')
if (process.argv.includes('--salvar')) {
  writeFileSync(basePath, `${JSON.stringify({ summary, rows }, null, 2)}\n`)
  console.log('\nLinha de base gravada em corpus/linha-de-base.json')
} else if (existsSync(basePath)) {
  const base = JSON.parse(readFileSync(basePath, 'utf8'))
  console.log('\nComparado com a linha de base')
  for (const set of ['forms', 'cego'].filter((name) => base.summary[name])) console.log(`  ${set.padEnd(6)} ${pct(base.summary[set].ok, base.summary[set].total)} → ${pct(summary[set].ok, summary[set].total)}`)
  const before = new Map(base.rows.map((row) => [`${row.set}/${row.page}/${row.field}`, row.ok]))
  const regressions = rows.filter((row) => before.get(`${row.set}/${row.page}/${row.field}`) === true && !row.ok)
  for (const row of regressions) console.log(`  regrediu: [${row.set}/${row.page}] ${row.field} → ${row.predicted}`)
  if (regressions.length) process.exitCode = 1
}
