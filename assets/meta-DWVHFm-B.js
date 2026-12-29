var e=`// Captura Inteligente · leitura dos campos (só atributos, labels e opções; nunca .value, .checked
// ou textContent de campos). Script clássico: roda no content script e no corpus (corpus/measure.js).
(() => {
  const T = globalThis.TokiCapture
  const CONTROL = 'input, select, textarea, [role="textbox"], [role="combobox"], [role="checkbox"], [role="switch"], [role="radio"], [contenteditable="true"], [contenteditable=""]'
  // skip: elemento que não entra na busca (o painel do próprio Toki).
  function deepAll(scope, selector, skip) {
    const found = [...scope.querySelectorAll(selector)]
    for (const element of scope.querySelectorAll('*')) {
      if (element.shadowRoot && element !== skip) found.push(...deepAll(element.shadowRoot, selector, skip))
    }
    return found
  }

  const tidy = (text) => String(text || '').replace(/\\s+/g, ' ').trim().slice(0, 120)
  function textWithoutControls(element) {
    const clone = element.cloneNode(true)
    clone.querySelectorAll('input, select, textarea, [contenteditable]').forEach((node) => node.remove())
    return tidy(clone.textContent)
  }
  // Visível de verdade: armadilhas anti-robô ficam fora da tela, com opacidade 0, com 1px ou sob aria-hidden.
  function shown(element) {
    if (!element.getClientRects().length) return false
    if (getComputedStyle(element).visibility === 'hidden') return false
    const rect = element.getBoundingClientRect()
    if (rect.width <= 1 || rect.height <= 1) return false
    if (rect.right + window.scrollX <= 0 || rect.bottom + window.scrollY <= 0) return false
    if (element.closest('[aria-hidden="true"]')) return false
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (getComputedStyle(node).opacity === '0') return false
    }
    return true
  }
  // Texto que acompanha o campo quando o site usa <div>/<span> como rótulo: o irmão anterior (sem campos dentro),
  // subindo até 3 níveis enquanto o bloco for só deste campo. Nunca lê valores.
  function nearbyText(element) {
    let node = element
    for (let depth = 0; depth < 3 && node && node !== document.body; depth += 1) {
      for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
        if (prev.matches(CONTROL) || prev.querySelector(CONTROL)) return ''
        const text = textWithoutControls(prev)
        if (text && text.length <= 80) return text
      }
      const parent = node.parentElement
      if (!parent || deepAll(parent, CONTROL).length > 1) return ''
      node = parent
    }
    return ''
  }

  function labelOf(element) {
    const scope = element.getRootNode()
    const by = element.getAttribute('aria-labelledby')
    if (by) {
      const text = by.split(/\\s+/).map((id) => scope.getElementById?.(id) || document.getElementById(id)).filter(Boolean).map(textWithoutControls).join(' ')
      if (tidy(text)) return tidy(text)
    }
    if (element.getAttribute('aria-label')) return tidy(element.getAttribute('aria-label'))
    if (element.labels && element.labels.length) return textWithoutControls(element.labels[0])
    const wrap = element.closest('label')
    if (wrap) return textWithoutControls(wrap)
    if (element.getAttribute('role') && !/^(textbox|combobox)$/.test(element.getAttribute('role'))) return textWithoutControls(element)
    if (scope instanceof ShadowRoot && scope.host.getAttribute('aria-label')) return tidy(scope.host.getAttribute('aria-label'))
    // Rótulo flutuante (Material e afins): um <label> solto logo depois do campo.
    const next = element.nextElementSibling
    if (next && next.tagName === 'LABEL' && !next.htmlFor && !next.querySelector(CONTROL)) return textWithoutControls(next)
    return nearbyText(element) || tidy(element.getAttribute('placeholder') || element.getAttribute('title') || '')
  }
  function numberAttr(element, name) {
    const raw = element.getAttribute(name)
    if (raw === null || raw === '') return undefined
    const value = Number(raw)
    return Number.isFinite(value) ? value : undefined
  }
  function metaOf(element) {
    const tag = element.tagName.toLowerCase()
    const role = element.getAttribute('role')
    const type = tag === 'input' ? (element.getAttribute('type') || 'text').toLowerCase()
      : role === 'checkbox' || role === 'switch' ? 'checkbox' : role === 'radio' ? 'radio' : tag === 'textarea' || element.isContentEditable ? 'textarea' : tag === 'select' ? 'select' : 'text'
    const options = tag === 'select'
      ? [...element.querySelectorAll('option')].filter((option) => option.getAttribute('value') !== '').map((option) => tidy(option.textContent)).filter(Boolean)
      : []
    const list = element.getAttribute('list') ? element.getRootNode().getElementById?.(element.getAttribute('list')) : null
    return {
      controlType: tag === 'select' ? 'select' : type === 'textarea' ? 'textarea' : type,
      type,
      id: element.id || '',
      name: element.getAttribute('name') || '',
      label: labelOf(element),
      placeholder: element.getAttribute('placeholder') || '',
      autocomplete: element.getAttribute('autocomplete') || '',
      required: element.hasAttribute('required') || element.getAttribute('aria-required') === 'true',
      disabled: element.disabled || element.getAttribute('aria-disabled') === 'true',
      readOnly: element.readOnly || element.getAttribute('aria-readonly') === 'true',
      // Upload nunca é descartado por estar escondido: os componentes escondem o campo e mostram uma área no lugar.
      hidden: type !== 'file' && !shown(element) && !(element.labels && [...element.labels].some(shown)),
      help: tidy((element.getAttribute('aria-describedby') || '').split(/\\s+/).map((id) => element.getRootNode().getElementById?.(id)).filter(Boolean).map(textWithoutControls).join(' ')),
      title: element.getAttribute('title') || '',
      inputmode: element.getAttribute('inputmode') || '',
      technical: ['formcontrolname', 'data-testid', 'data-test', 'data-cy', 'ng-model', 'v-model'].map((name) => element.getAttribute(name)).filter(Boolean),
      multiple: element.multiple || false,
      step: element.getAttribute('step') || '',
      options,
      datalist: Boolean(list),
      accept: type === 'file' ? element.getAttribute('accept') || '' : '',
      constraints: {
        minLength: numberAttr(element, 'minlength'), maxLength: numberAttr(element, 'maxlength'),
        min: numberAttr(element, 'min'), max: numberAttr(element, 'max'),
        step: element.getAttribute('step') || undefined, pattern: element.getAttribute('pattern') || undefined,
      },
    }
  }


  // Lista os campos do bloco (rádios e checkboxes de mesmo nome viram um grupo) e conta os ignorados.
  function collect(container, skip) {
    const found = []
    const groups = new Map()
    let skipped = 0
    const elements = container.matches(CONTROL) ? [container] : deepAll(container, CONTROL, skip)
    for (const element of elements) {
      if (skip && skip.contains(element)) continue
      if (element.closest('[contenteditable]') && element.closest('[contenteditable]') !== element) continue
      const meta = metaOf(element)
      if (T.ignoreReason(meta)) { skipped += 1; continue }
      const isRadio = meta.type === 'radio'
      const scope = element.getRootNode()
      const groupKey = isRadio ? (meta.name || element.closest('[role="radiogroup"]')?.id || 'radio')
        : meta.type === 'checkbox' && meta.name && scope.querySelectorAll(\`input[type="checkbox"][name="\${CSS.escape(meta.name)}"]\`).length > 1 ? \`cb:\${meta.name}\` : null
      meta.el = element
      if (groupKey) {
        let group = groups.get(groupKey)
        if (!group) {
          const holder = element.closest('fieldset, [role="radiogroup"], [role="group"]')
          const legend = holder?.querySelector('legend') ? textWithoutControls(holder.querySelector('legend')) : holder?.getAttribute('aria-label') || ''
          group = { ...meta, el: null, items: [], controlType: isRadio ? 'radio' : 'checkbox-group', label: tidy(legend) || meta.name, options: [] }
          groups.set(groupKey, group)
          found.push(group)
        }
        group.required = group.required || meta.required
        if (meta.label) { group.options.push(meta.label); group.items.push({ el: element, label: meta.label }) }
        continue
      }
      found.push(meta)
    }
    found.push(...uploadTargets(container, skip))
    const frames = container.matches('iframe') ? [container] : deepAll(container, 'iframe')
    return { skipped, frames: frames.length, metas: found }
  }

  // Uploads sem campo de arquivo na página: a área de arrastar (recebe o arquivo soltando) e o botão que cria
  // o campo só no clique (o Toki intercepta a janela de arquivo). Com um campo de arquivo por perto, quem vale é ele.
  const ZONE = /drop.?zone|file.?drop|upload.?(area|zone|box|drop)|drag.?(and.?|n.?)?drop|\\bdz-/i
  const BUTTON = /anexar|anexe|enviar arquivo|carregar arquivo|selecionar arquivo|escolher arquivo|upload|attach|browse/i
  function nearFile(element) {
    for (let node = element, depth = 0; node && depth < 3 && !node.matches('form, fieldset, body'); node = node.parentElement, depth += 1) {
      if (node.querySelector('input[type="file" i]')) return true
    }
    return false
  }
  function uploadTargets(container, skip) {
    const picked = []
    const candidates = deepAll(container, '[class*="drop" i], [id*="drop" i], [class*="upload" i], [id*="upload" i], [data-dropzone], button, [role="button"]', skip)
    for (const element of candidates) {
      if ((skip && skip.contains(element)) || picked.some((other) => other.el.contains(element)) || !shown(element) || nearFile(element)) continue
      const marks = \`\${element.className && typeof element.className === 'string' ? element.className : ''} \${element.id}\`
      const text = textWithoutControls(element)
      const kind = ZONE.test(marks) && !/dropdown/i.test(marks) ? 'dropzone' : (element.matches('button, [role="button"]') && BUTTON.test(text)) ? 'button' : ''
      if (!kind) continue
      picked.push({
        controlType: 'file', type: 'file', uploadKind: kind, id: element.id || '', name: '', label: text || (kind === 'dropzone' ? 'Área de arquivo' : 'Botão de upload'),
        placeholder: '', autocomplete: '', required: false, disabled: false, readOnly: false, hidden: false, multiple: false, step: '', options: [],
        datalist: false, accept: element.getAttribute('data-accept') || element.getAttribute('accept') || '', help: '', title: '', inputmode: '', technical: [], constraints: {}, el: element,
      })
    }
    return picked
  }

  globalThis.TokiMeta = { CONTROL, deepAll, tidy, textWithoutControls, metaOf, collect }
})()
`;export{e as default};