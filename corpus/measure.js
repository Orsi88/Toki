// Corpus do identificador · roda dentro de cada página (depois de infer.js e meta.js), faz o mesmo caminho
// da captura (collect → inferGenerator → linkDependencies) e escreve o resultado num <pre> que o run.mjs lê.
// Cada campo da página diz o tipo esperado em data-expect (no próprio campo ou no fieldset do grupo);
// "ignorar" = o Toki não deve preencher; "Upload" = campo de arquivo que deve ser capturado.
(() => {
  const T = globalThis.TokiCapture
  const { metas } = globalThis.TokiMeta.collect(document.body, null)
  let key = 1
  const fields = metas.map((meta) => {
    const guess = T.inferGenerator(meta)
    return { ...meta, key: `f${key++}`, name: meta.label || meta.placeholder || meta.name || meta.id || 'campo', type: guess.source === 'campo de upload' ? 'Upload' : guess.type, confidence: guess.confidence, source: guess.source }
  })
  T.linkDependencies(fields)
  const elementsOf = (field) => [field.el, ...(field.items || []).map((item) => item.el)].filter(Boolean)
  const result = [...document.querySelectorAll('[data-expect]')].map((marked) => {
    const field = fields.find((item) => elementsOf(item).some((el) => el.closest('[data-expect]') === marked))
    return {
      field: marked.getAttribute('data-case') || marked.getAttribute('name') || marked.id || marked.tagName.toLowerCase(),
      expected: marked.getAttribute('data-expect'),
      predicted: field ? field.type : 'ignorar',
      confidence: field ? field.confidence : null,
      source: field ? field.source : 'ignorado',
    }
  })
  const out = document.createElement('pre')
  out.id = 'toki-corpus'
  out.textContent = encodeURIComponent(JSON.stringify(result))
  document.body.append(out)
})()
