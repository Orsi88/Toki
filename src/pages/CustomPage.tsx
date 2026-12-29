import { useDeferredValue, useMemo, useState } from 'react'
import { decodeCapture, parseCapture, type CaptureImport } from '../domain/capture.ts'
import { DATE_TYPES, NUMERIC_PRESETS, RANGED_NUMBERS, TYPE_GROUPS, customToCsv, customToJson, defaultExtra, generateCustomReport, productColumns, validateCustom, type ColumnExtra, type ColumnRule, type CustomColumn, type CustomRow } from '../domain/custom.ts'
import { DFE_MODELS, GTIN_SIZES, IE_UFS } from '../domain/fiscal.ts'
import { ISO_FORMATS, countriesFor } from '../domain/international.ts'
import { FOREIGN_DOC_OPTIONS, MRZ_FORMATS } from '../domain/foreign-docs.ts'
import { isMeasure, parseColor, unitsFor } from '../domain/values.ts'
import { copyText, downloadNotice, downloadText, type Notice } from '../ui/browser.ts'
import { CopyButton } from '../ui/CopyButton.tsx'
import { IconButton } from '../ui/IconButton.tsx'
import { Switch } from '../ui/Fields.tsx'
import { ClearButton } from '../ui/ClearButton.tsx'
import { VaryButton } from '../ui/VaryButton.tsx'
import { TypeCombo } from '../ui/TypeCombo.tsx'

const RULES: ColumnRule[] = ['Válido', 'Inválido', 'Misto']

function starterColumns(): CustomColumn[] {
  return [
    { id: 'c1', name: 'nome', type: 'Nome completo', rule: 'Válido' },
    { id: 'c2', name: 'cpf', type: 'CPF', rule: 'Válido', extra: defaultExtra('CPF') },
    { id: 'c3', name: 'email', type: 'E-mail', rule: 'Válido', extra: defaultExtra('E-mail') },
  ]
}

function ColumnExtraFields({ column, columns, onChange }: { column: CustomColumn; columns: CustomColumn[]; onChange: (extra: ColumnExtra) => void }) {
  const extra = column.extra ?? {}
  const set = (patch: ColumnExtra) => onChange({ ...extra, ...patch })
  const others = columns.filter((item) => item.id !== column.id)
  if (column.type === 'Cópia de outra coluna') {
    return (
      <label className="field">
        <span>Copia a coluna</span>
        <select aria-label="Coluna copiada" value={extra.ref ?? ''} onChange={(event) => set({ ref: event.target.value || undefined })}>
          <option value="">Escolha…</option>
          {others.map((item) => <option key={item.id} value={item.id}>{item.name || '(sem nome)'}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'Data' || column.type === 'Data e hora') {
    return (
      <label className="field">
        <span>Depois de (opcional)</span>
        <select aria-label="Data anterior" value={extra.after ?? ''} onChange={(event) => set({ after: event.target.value || undefined })}>
          <option value="">Sem vínculo</option>
          {others.filter((item) => DATE_TYPES.includes(item.type)).map((item) => <option key={item.id} value={item.id}>{item.name || '(sem nome)'}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'CNPJ') {
    return (
      <label className="field">
        <span>Formato do CNPJ</span>
        <select aria-label="Formato do CNPJ" value={extra.cnpjFormat ?? 'Numérico'} onChange={(event) => set({ cnpjFormat: event.target.value as ColumnExtra['cnpjFormat'] })}>
          {['Numérico', 'Alfanumérico', 'Misto'].map((format) => <option key={format}>{format}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'Inscrição Estadual') {
    return (
      <label className="field">
        <span>UF da inscrição</span>
        <select aria-label="UF da inscrição" value={extra.ieUf ?? ''} onChange={(event) => set({ ieUf: event.target.value || undefined })}>
          <option value="">Da pessoa da linha</option>
          {IE_UFS.map((uf) => <option key={uf}>{uf}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'Chave de acesso') {
    return (
      <>
        <label className="field">
          <span>Documento</span>
          <select aria-label="Documento fiscal" value={extra.dfeModel ?? 'NF-e'} onChange={(event) => set({ dfeModel: event.target.value })}>
            {Object.entries(DFE_MODELS).map(([model, code]) => <option key={model} value={model}>{`${model} (modelo ${code})`}</option>)}
          </select>
        </label>
        <label className="field">
          <span>CNPJ do emitente</span>
          <select aria-label="Formato do CNPJ" value={extra.cnpjFormat ?? 'Numérico'} onChange={(event) => set({ cnpjFormat: event.target.value as ColumnExtra['cnpjFormat'] })}>
            {['Numérico', 'Alfanumérico', 'Misto'].map((format) => <option key={format}>{format}</option>)}
          </select>
        </label>
      </>
    )
  }
  if (['IBAN', 'BIC/SWIFT', 'Telefone internacional', 'Rastreio postal (UPU S10)'].includes(column.type)) {
    return (
      <label className="field">
        <span>País</span>
        <select aria-label="País" value={extra.country ?? ''} onChange={(event) => set({ country: event.target.value || undefined })}>
          <option value="">{column.type === 'Rastreio postal (UPU S10)' ? 'Brasil (BR)' : 'Sortear'}</option>
          {countriesFor(column.type).map(({ code, name }) => <option key={code} value={code}>{`${name} (${code})`}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'Documento estrangeiro') {
    return (
      <label className="field">
        <span>Documento</span>
        <select aria-label="Documento" value={extra.docId ?? ''} onChange={(event) => set({ docId: event.target.value || undefined })}>
          <option value="">Sortear</option>
          {FOREIGN_DOC_OPTIONS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'MRZ') {
    return (
      <>
        <label className="field">
          <span>Formato</span>
          <select aria-label="Formato do MRZ" value={extra.mrzFormat ?? MRZ_FORMATS[0]} onChange={(event) => set({ mrzFormat: event.target.value })}>
            {MRZ_FORMATS.map((format) => <option key={format}>{format}</option>)}
          </select>
        </label>
        <label className="field">
          <span>País emissor</span>
          <select aria-label="País emissor" value={extra.country ?? ''} onChange={(event) => set({ country: event.target.value || undefined })}>
            <option value="">Sortear</option>
            {countriesFor('País (ISO 3166)').map(({ code, name }) => <option key={code} value={code}>{`${name} (${code})`}</option>)}
          </select>
        </label>
      </>
    )
  }
  if (ISO_FORMATS[column.type]) {
    return (
      <label className="field">
        <span>Forma</span>
        <select aria-label="Forma do código" value={extra.isoFormat ?? ISO_FORMATS[column.type][0]} onChange={(event) => set({ isoFormat: event.target.value })}>
          {ISO_FORMATS[column.type].map((format) => <option key={format}>{format}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'GTIN') {
    return (
      <label className="field">
        <span>Tamanho</span>
        <select aria-label="Tamanho do GTIN" value={extra.gtinLen ?? 13} onChange={(event) => set({ gtinLen: Number(event.target.value) })}>
          {GTIN_SIZES.map((size) => <option key={size} value={size}>{`GTIN-${size}`}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'SKU') {
    return (
      <label className="field">
        <span>Comprimento do SKU</span>
        <input type="number" aria-label="Comprimento do SKU" value={extra.skuLen ?? ''} onChange={(event) => set({ skuLen: event.target.value === '' ? Number.NaN : Number(event.target.value) })} />
      </label>
    )
  }
  if (column.type === 'Descrição') {
    return (
      <label className="field">
        <span>Tamanho da descrição</span>
        <select aria-label="Tamanho da descrição" value={extra.descSize ?? 'Média'} onChange={(event) => set({ descSize: event.target.value })}>
          {['Curta', 'Média', 'Extensa'].map((size) => <option key={size}>{size}</option>)}
        </select>
      </label>
    )
  }
  if (column.type === 'Cor') {
    return (
      <>
        <label className="field">
          <span>Formato da cor</span>
          <select aria-label="Formato da cor" value={extra.colorFormat ?? 'HEX'} onChange={(event) => set({ colorFormat: event.target.value })}>
            {['HEX', 'RGB', 'RGBA'].map((format) => <option key={format}>{format}</option>)}
          </select>
        </label>
        {extra.colorFormat === 'RGBA' ? (
          <label className="field">
            <span>Alfa (0 a 100)</span>
            <input type="number" aria-label="Alfa" value={extra.alpha ?? 100} onChange={(event) => set({ alpha: event.target.value === '' ? Number.NaN : Number(event.target.value) })} />
          </label>
        ) : null}
      </>
    )
  }
  if (column.type === 'Lista de opções') {
    return (
      <label className="field">
        <span>Opções (uma por linha)</span>
        <textarea aria-label="Opções" rows={3} value={(extra.options ?? []).join('\n')} onChange={(event) => set({ options: event.target.value.split('\n') })} />
      </label>
    )
  }
  if (column.type === 'Texto curto') {
    return (
      <label className="field">
        <span>Tamanho máximo (opcional)</span>
        <input type="number" aria-label="Tamanho máximo" value={extra.maxLength ?? ''} onChange={(event) => set({ maxLength: event.target.value === '' ? undefined : Number(event.target.value) })} />
      </label>
    )
  }
  if (column.type === 'Senha') {
    return (
      <>
        <label className="field">
          <span>Tamanho mínimo</span>
          <input type="number" aria-label="Tamanho mínimo" value={extra.min ?? 8} onChange={(event) => set({ min: event.target.value === '' ? undefined : Number(event.target.value) })} />
        </label>
        <label className="field">
          <span>Tamanho máximo (opcional)</span>
          <input type="number" aria-label="Tamanho máximo" value={extra.maxLength ?? ''} onChange={(event) => set({ maxLength: event.target.value === '' ? undefined : Number(event.target.value) })} />
        </label>
        <p className="hint">Exige maiúscula, minúscula, número e símbolo. O inválido quebra uma regra por linha.</p>
      </>
    )
  }
  if (column.type === 'Número inteiro') {
    return (
      <>
        <label className="field">
          <span>Mínimo (opcional)</span>
          <input type="number" aria-label="Mínimo" value={extra.min ?? ''} onChange={(event) => set({ min: event.target.value === '' ? undefined : Number(event.target.value) })} />
        </label>
        <label className="field">
          <span>Máximo (opcional)</span>
          <input type="number" aria-label="Máximo" value={extra.max ?? ''} onChange={(event) => set({ max: event.target.value === '' ? undefined : Number(event.target.value) })} />
        </label>
      </>
    )
  }
  if (RANGED_NUMBERS.includes(column.type)) {
    const presets = NUMERIC_PRESETS[column.type] ?? []
    const number = (value: string) => (value === '' ? undefined : Number(value))
    return (
      <>
        <label className="field">
          <span>Predefinição</span>
          <select aria-label="Predefinição" value={extra.preset ?? ''} onChange={(event) => {
            const chosen = presets.find((preset) => preset.name === event.target.value)
            onChange(chosen ? { ...extra, preset: chosen.name, min: chosen.min, max: chosen.max, decimals: chosen.decimals } : { ...extra, preset: undefined, min: undefined, max: undefined, decimals: undefined })
          }}>
            <option value="">Livre</option>
            {presets.map((preset) => <option key={preset.name}>{preset.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Mínimo (opcional)</span>
          <input type="number" aria-label="Mínimo" value={extra.min ?? ''} onChange={(event) => set({ min: number(event.target.value), preset: undefined })} />
        </label>
        <label className="field">
          <span>Máximo (opcional)</span>
          <input type="number" aria-label="Máximo" value={extra.max ?? ''} onChange={(event) => set({ max: number(event.target.value), preset: undefined })} />
        </label>
        <label className="field">
          <span>Casas decimais</span>
          <input type="number" aria-label="Casas decimais" value={extra.decimals ?? ''} placeholder="2" onChange={(event) => set({ decimals: number(event.target.value), preset: undefined })} />
        </label>
        <p className="hint">As predefinições são faixas plausíveis para teste, não limites legais.</p>
      </>
    )
  }
  if (!isMeasure(column.type)) return null
  const units = unitsFor(column.type)
  return (
    <>
      <label className="field">
        <span>Unidade</span>
        <select aria-label="Unidade" value={extra.unit ?? units[0]} onChange={(event) => set({ unit: event.target.value })}>
          {units.map((unit) => <option key={unit}>{unit}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Mínimo</span>
        <input type="number" aria-label="Mínimo" value={extra.min ?? ''} onChange={(event) => set({ min: event.target.value === '' ? Number.NaN : Number(event.target.value) })} />
      </label>
      <label className="field">
        <span>Máximo</span>
        <input type="number" aria-label="Máximo" value={extra.max ?? ''} onChange={(event) => set({ max: event.target.value === '' ? Number.NaN : Number(event.target.value) })} />
      </label>
    </>
  )
}

function todayInput() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function readCapture(param: string | null): CaptureImport | { error: string } | null {
  if (!param) return null
  try {
    return parseCapture(decodeCapture(param))
  } catch {
    return { error: 'Não foi possível ler a captura recebida. Envie de novo pela extensão.' }
  }
}

function forgetCapture() {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/massa`)
}

export function CustomPage({ query, onToast }: { query?: URLSearchParams; onToast: (message: string | Notice, bad?: boolean) => void }) {
  const captureParam = query?.get('captura') ?? null
  const [incoming, setIncoming] = useState(() => readCapture(captureParam))
  const [seenParam, setSeenParam] = useState(captureParam)
  if (seenParam !== captureParam) {
    // Nova captura chegando com a aba já aberta: mostra a revisão sem mexer nas colunas atuais.
    setSeenParam(captureParam)
    setIncoming(readCapture(captureParam))
  }
  const [columns, setColumns] = useState<CustomColumn[]>(starterColumns)
  const [count, setCount] = useState(10)
  const [consistent, setConsistent] = useState(true)
  const [reference, setReference] = useState(todayInput)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000))
  const error = validateCustom(columns, count)
  // A prévia acompanha cada mudança, como nos geradores; os dadinhos só trocam a seed.
  const inputs = useMemo(() => ({ columns, count, reference, consistent, seed }), [columns, count, reference, consistent, seed])
  const settled = useDeferredValue(inputs)
  const report = useMemo(() => {
    if (validateCustom(settled.columns, settled.count)) return null
    return generateCustomReport({
      columns: settled.columns,
      count: settled.count,
      seed: settled.seed,
      referenceDate: new Date(`${settled.reference}T12:00:00`),
      consistent: settled.consistent,
    })
  }, [settled])
  const records: CustomRow[] | null = report?.records ?? null
  const repeated = report ? Object.entries(report.duplicates) : []

  function roll() {
    setSeed(Math.floor(Math.random() * 1_000_000_000))
  }

  function reset() {
    setColumns(starterColumns())
    setCount(10)
    setConsistent(true)
    setReference(todayInput())
    onToast('Configurações e prévia limpas.')
  }

  const preview = records?.slice(0, 10) ?? []

  function applyCapture(mode: 'replace' | 'append') {
    if (!incoming || 'error' in incoming) return
    if (mode === 'replace') {
      setColumns(incoming.columns)
      onToast({ title: 'Captura importada', detail: `${incoming.columns.length} colunas de "${incoming.formName}". Confira e gere o lote.` })
    } else {
      const taken = new Set(columns.map((column) => column.name.trim().toLocaleLowerCase('pt-BR')))
      const fresh = incoming.columns.filter((column) => !taken.has(column.name.toLocaleLowerCase('pt-BR')))
      setColumns((list) => [...list, ...fresh])
      const skipped = incoming.columns.length - fresh.length
      onToast({ title: 'Captura acrescentada', detail: `${fresh.length} colunas novas${skipped ? `; ${skipped} já existiam e ficaram como estavam` : ''}.` })
    }
    setIncoming(null)
    forgetCapture()
  }

  function discardCapture() {
    setIncoming(null)
    forgetCapture()
    onToast('Captura descartada; nada foi alterado.')
  }

  return (
    <div className="work">
      <ClearButton onClick={reset} />
      {incoming && 'error' in incoming ? (
        <section className="banner bad" role="alert">
          <p>{incoming.error}</p>
          <button type="button" className="ghost" onClick={discardCapture}>Fechar</button>
        </section>
      ) : null}
      {incoming && !('error' in incoming) ? (
        <section className="panel capture-review" aria-labelledby="capture-title">
          <header className="preview-head">
            <h2 id="capture-title">Captura recebida: {incoming.formName}</h2>
          </header>
          <p className="muted">A extensão mandou só a estrutura do formulário ({incoming.columns.length} campos), sem os valores preenchidos. Nada muda até você escolher.</p>
          <ul className="capture-list">
            {incoming.columns.map((column) => {
              const notes = incoming.notes.filter((note) => note.column === column.name)
              return (
                <li key={column.id}>
                  <div className="capture-row">
                    <b>{column.name}</b>
                    <span>{column.type}{column.extra?.options ? ` · ${column.extra.options.length} opções` : ''}</span>
                  </div>
                  {notes.map((note, index) => <p key={index}>{note.text}</p>)}
                </li>
              )
            })}
          </ul>
          <div className="row-actions">
            <button type="button" className="primary" onClick={() => applyCapture('replace')}>Substituir as colunas atuais</button>
            <button type="button" onClick={() => applyCapture('append')}>Acrescentar às colunas atuais</button>
            <button type="button" className="ghost" onClick={discardCapture}>Descartar</button>
          </div>
        </section>
      ) : null}
      <section className="panel" id="resultado">
        <header className="preview-head">
          <h2>Prévia</h2>
          <VaryButton disabled={Boolean(error)} onClick={roll} />
        </header>
        {!records ? <p className="muted">Ajuste as colunas abaixo; a prévia aparece aqui.</p> : <p className="muted">Mostrando {preview.length} de {records.length}.</p>}
        {records && (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {columns.map((column) => <th key={column.id}>{column.name}</th>)}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, index) => (
                    <tr key={index}>
                      {columns.map((column) => {
                        const value = row.values[column.name] ?? ''
                        return (
                          <td key={column.id}>
                            <span className="cell">
                              <button type="button" className="cell-hit" title="Clique para copiar" onClick={() => copyText(value).then((ok) => onToast(ok ? 'Copiado.' : 'Não foi possível copiar.', !ok))}>
                                {parseColor(value) ? <i className="swatch" style={{ background: value }} /> : null}
                                {value || '(vazio)'}
                              </button>
                              {row.checks[column.name] === 'falha' ? <span className="tone bad">falha</span> : null}
                              <CopyButton label={`Copiar ${column.name}`} onCopy={async () => { const ok = await copyText(value); onToast(ok ? 'Copiado.' : 'Não foi possível copiar.', !ok) }} />
                            </span>
                          </td>
                        )
                      })}
                      <td>
                        <CopyButton
                          label={`Copiar linha ${index + 1}`}
                          onCopy={async () => {
                            const ok = await copyText(columns.map((column) => row.values[column.name] ?? '').join('\t'))
                            onToast(ok ? 'Linha copiada.' : 'Não foi possível copiar.', !ok)
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="lote-actions">
              <IconButton icon="copy" tip="Copiar o lote em CSV" badge="CSV" onClick={async () => {
                const ok = await copyText(customToCsv(columns, records).replace(/^\uFEFF/, ''))
                onToast(ok ? 'CSV copiado.' : 'Não foi possível copiar.', !ok)
              }} />
              <IconButton icon="download" tip="Baixar CSV" badge="CSV" onClick={() => { downloadText('massa.csv', customToCsv(columns, records), 'text/csv;charset=utf-8'); onToast(downloadNotice()) }} />
              <IconButton icon="download" tip="Baixar JSON" badge="JSON" onClick={() => { downloadText('massa.json', customToJson(columns, records), 'application/json'); onToast(downloadNotice()) }} />
            </div>
          </>
        )}
      </section>
      <section className="step">
        <header className="step-title">
          <div>
            <h2>Defina as colunas</h2>
            <p>Nome, tipo e regra de cada coluna do lote.</p>
          </div>
        </header>
        <div className="column-list">
          {columns.map((column, index) => (
            <article key={column.id} className="card column-card">
              <header className="column-head">
                <div className="step-title">
                  <b>{index + 1}</b>
                  <h3>Coluna</h3>
                </div>
                <div className="column-actions">
                  <button type="button" className="ghost" disabled={index === 0} onClick={() => setColumns((list) => {
                    if (index === 0) return list
                    const copy = [...list]
                    const [item] = copy.splice(index, 1)
                    copy.splice(index - 1, 0, item)
                    return copy
                  })}>Subir</button>
                  <button type="button" className="ghost" disabled={index === columns.length - 1} onClick={() => setColumns((list) => {
                    if (index === list.length - 1) return list
                    const copy = [...list]
                    const [item] = copy.splice(index, 1)
                    copy.splice(index + 1, 0, item)
                    return copy
                  })}>Descer</button>
                  <button type="button" className="ghost" onClick={() => setColumns((list) => list.filter((item) => item.id !== column.id))}>Remover</button>
                </div>
              </header>
              <div className="fields">
                <label className="field">
                  <span>Nome</span>
                  <input value={column.name} aria-label="Nome da coluna" onChange={(event) => setColumns((list) => list.map((item) => item.id === column.id ? { ...item, name: event.target.value } : item))} />
                </label>
                <div className="field">
                  <span>Tipo</span>
                  <TypeCombo value={column.type} groups={TYPE_GROUPS} label="Tipo" onChange={(type) => setColumns((list) => list.map((item) => item.id === column.id ? { ...item, type, extra: defaultExtra(type) } : item))} />
                </div>
                <label className="field">
                  <span>Regra</span>
                  <select value={column.rule} aria-label="Regra" onChange={(event) => setColumns((list) => list.map((item) => item.id === column.id ? { ...item, rule: event.target.value as ColumnRule } : item))}>
                    {RULES.map((rule) => <option key={rule}>{rule}</option>)}
                  </select>
                </label>
                <ColumnExtraFields column={column} columns={columns} onChange={(extra) => setColumns((list) => list.map((item) => item.id === column.id ? { ...item, extra } : item))} />
                {column.type !== 'Cópia de outra coluna' ? (
                  <label className="field">
                    <Switch checked={Boolean(column.extra?.unique)} label="Sem repetição" onChange={(unique) => setColumns((list) => list.map((item) => item.id === column.id ? { ...item, extra: { ...item.extra, unique } } : item))} />
                  </label>
                ) : null}
              </div>
            </article>
          ))}
        </div>
        <button type="button" className="ghost" onClick={() => setColumns((list) => [...list, { id: `c${Date.now()}`, name: `coluna_${list.length + 1}`, type: 'Texto curto', rule: 'Válido' }])}>Adicionar coluna</button>
        <button type="button" className="ghost" onClick={() => { setColumns(productColumns())}}>Usar preset Produtos</button>
      </section>
      <section className="step">
        <header className="step-title">
          <div>
            <h2>Defina a geração do lote</h2>
            <p>Quantidade, data de referência e se os dados da mesma linha saem da mesma pessoa.</p>
          </div>
        </header>
        <div className="fields">
          <label className="field">
            <span>Quantidade</span>
            <input type="number" value={count} onChange={(event) => setCount(event.target.value === '' ? Number.NaN : Number(event.target.value))} />
          </label>
          <label className="field">
            <span>Data de referência</span>
            <input type="date" value={reference} onChange={(event) => setReference(event.target.value)} />
          </label>
          <label className="field">
            <Switch checked={consistent} label="Consistência" onChange={setConsistent} />
          </label>
        </div>
        <p className="muted">Misto sorteia cerca de metade das células como inválidas. Com consistência, nome, endereço, CPF e, quando os dois existem, idade e nascimento saem da mesma pessoa. Cópias repetem a coluna escolhida e datas com vínculo saem depois da data de origem; se a origem sair inválida, a dependente segue a própria regra.</p>
        {error ? <p className="banner bad">{error}</p> : null}
        {!error && repeated.length ? (
          <p className="banner">Sem valores distintos suficientes: {repeated.map(([name, total]) => `"${name}" repetiu ${total} ${total === 1 ? 'vez' : 'vezes'}`).join('; ')}. Diminua a quantidade ou desligue "Sem repetição" nessa coluna.</p>
        ) : null}
      </section>
    </div>
  )
}
