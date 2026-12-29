// Corpus do preenchimento · roda na página depois do motor (dist-extension/engine.js), fill.js, infer.js e meta.js.
// Captura, gera uma linha válida, preenche com o ajuste aos limites e, 400 ms depois, faz a conferência.
// data-expect diz o resultado esperado da conferência: ok, não coube, apagado ou recusado.
(() => {
  const T = globalThis.TokiCapture
  const F = globalThis.TokiFill
  const { metas } = globalThis.TokiMeta.collect(document.body, null)
  let key = 1
  const fields = metas.map((meta) => {
    const guess = T.inferGenerator(meta)
    return { ...meta, key: `f${key++}`, name: meta.label || meta.placeholder || meta.name || meta.id || 'campo', type: guess.type, confidence: guess.confidence, source: guess.source }
  })
  T.linkDependencies(fields)
  const keys = new Set(fields.map((field) => field.key))
  const record = globalThis.TokiEngine.row(fields.map((field) => F.columnFor(field, 'Válido', keys)))
  const written = fields.filter((field) => field.el && field.controlType !== 'file').map((field) => ({
    field, ...F.fill(field.el, record.values[field.key] ?? '', { adjust: record.checks[field.key] === 'passa', freeText: F.FREE_TEXT.has(field.type) }),
  }))
  setTimeout(() => {
    const result = [...document.querySelectorAll('[data-expect]')].map((marked) => {
      const item = written.find(({ field }) => field.el.closest('[data-expect]') === marked)
      return {
        field: marked.getAttribute('data-case') || marked.getAttribute('name'),
        expected: marked.getAttribute('data-expect'),
        predicted: item ? F.check(item.field.el, item.value, item.fits) : 'não preenchido',
        confidence: null,
        source: item ? `${item.field.type} → ${JSON.stringify(item.field.el.value ?? item.value)}` : '',
      }
    })
    const out = document.createElement('pre')
    out.id = 'toki-corpus'
    out.textContent = encodeURIComponent(JSON.stringify(result))
    document.body.append(out)
  }, 400)
})()
