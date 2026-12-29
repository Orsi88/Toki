// Corpus dos uploads · captura os uploads da página, gera os arquivos com a variação pedida em data-variant
// e anexa pelo mesmo caminho da extensão (TokiFill.attachUpload). O gancho da janela de arquivo é instalado
// direto (na extensão, o background o injeta). Cada caso tem uma conferência em window.tokiCheck[data-case].
(async () => {
  const T = globalThis.TokiCapture
  const F = globalThis.TokiFill
  const { metas } = globalThis.TokiMeta.collect(document.body, null)
  const uploads = metas.filter((meta) => meta.controlType === 'file')
  const states = new Map()
  for (const field of uploads) {
    const marked = field.el.closest('[data-expect]')
    if (!marked) continue
    T.inferGenerator(field)
    const samples = []
    for (let index = 0; index < (field.multiple ? 2 : 1); index += 1) {
      samples.push(await globalThis.TokiEngine.sampleFile(field.accept || '', true, marked.getAttribute('data-variant') || 'Automático'))
    }
    states.set(marked, await F.attachUpload(field, samples, async () => { F.fileHook(); return true }))
  }
  setTimeout(async () => {
    const result = []
    for (const marked of document.querySelectorAll('[data-expect]')) {
      const name = marked.getAttribute('data-case')
      const state = states.get(marked)
      const ok = state && state !== 'falhou' && (await window.tokiCheck[name]?.())
      result.push({ field: name, expected: marked.getAttribute('data-expect'), predicted: !state ? 'não capturado' : ok ? 'ok' : `falhou (${state})`, confidence: null, source: window.tokiSeen?.[name] || '' })
    }
    const out = document.createElement('pre')
    out.id = 'toki-corpus'
    out.textContent = encodeURIComponent(JSON.stringify(result))
    document.body.append(out)
  }, 500)
})()
