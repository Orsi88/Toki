var e=`// Toki · escrita em campos da página. Só roda quando a pessoa pede (inserir um valor ou preencher um formulário).
// Usa o setter nativo e dispara input/change, para que React, Vue e Angular registrem o valor. Nunca envia formulário.
(() => {
  if (globalThis.TokiFill) return

  const NOT_TEXT = new Set(['button', 'submit', 'reset', 'image', 'file', 'hidden', 'checkbox', 'radio', 'range'])
  const BR_DATE = /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/

  function forInput(element, value) {
    const type = (element.getAttribute('type') || '').toLowerCase()
    const br = BR_DATE.exec(value)
    if (type === 'date' && br) return \`\${br[3]}-\${br[2]}-\${br[1]}\`
    if (type === 'month' && br) return \`\${br[3]}-\${br[2]}\`
    if (type === 'datetime-local') {
      const iso = /^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2})/.exec(value)
      if (iso) return iso[1]
      if (br) return \`\${br[3]}-\${br[2]}-\${br[1]}T12:00\`
    }
    if (type === 'number') {
      const raw = value.replace(/[^\\d,.-]/g, '')
      return raw.includes(',') ? raw.replace(/\\./g, '').replace(',', '.') : raw
    }
    if (type === 'color' && /^#[0-9a-f]{6}/i.test(value)) return value.slice(0, 7)
    return value
  }

  function setNative(element, value) {
    const proto = Object.getPrototypeOf(element)
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
    // Muitos validadores só rodam ao sair do campo.
    element.dispatchEvent(new FocusEvent('blur'))
    element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }))
  }

  const fullMatch = (pattern, value) => { try { return new RegExp(\`^(?:\${pattern})$\`, 'v').test(value) } catch { try { return new RegExp(\`^(?:\${pattern})$\`, 'u').test(value) } catch { return true } } }
  const ISO_DATE = /^\\d{4}-\\d{2}-\\d{2}/

  // O navegador não aplica maxlength, pattern, min e max ao que um script escreve; quem respeita é o Toki.
  // limits: { maxLength, minLength, pattern, min, max, step, type }. Devolve o valor ajustado e se ele coube.
  function fitValue(value, limits = {}, freeText = false) {
    let text = String(value ?? '')
    const { type = 'text', step } = limits
    if (type === 'number' && text !== '') {
      const min = limits.min === '' || limits.min === undefined ? undefined : Number(limits.min)
      const max = limits.max === '' || limits.max === undefined ? undefined : Number(limits.max)
      const number = Number(text)
      if ((min !== undefined && number < min) || (max !== undefined && number > max)) {
        const unit = step === 'any' || !step ? (Number.isInteger(number) ? 1 : 0.01) : Number(step)
        const low = min ?? max - 100
        const high = max ?? low + 100
        const slots = Math.floor((high - low) / unit)
        text = String(Number((low + Math.floor(Math.random() * (slots + 1)) * unit).toFixed(6)))
      }
      return { value: text, fits: true }
    }
    if ((type === 'date' || type === 'datetime-local' || type === 'month') && ISO_DATE.test(text) && (limits.min || limits.max)) {
      const low = Date.parse(limits.min || '1900-01-01')
      const high = Date.parse(limits.max || '2100-12-31')
      const at = Date.parse(text.slice(0, 10))
      if (at < low || at > high) {
        const day = new Date(low + Math.floor(Math.random() * Math.max(1, (high - low) / 86400000 + 1)) * 86400000).toISOString().slice(0, 10)
        text = type === 'month' ? day.slice(0, 7) : type === 'datetime-local' ? \`\${day}\${text.slice(10) || 'T12:00'}\` : day
      }
      return { value: text, fits: true }
    }
    const max = Number.isInteger(limits.maxLength) && limits.maxLength >= 0 ? limits.maxLength : undefined
    const min = Number.isInteger(limits.minLength) && limits.minLength > 0 ? limits.minLength : undefined
    const ok = (item) => (max === undefined || item.length <= max) && (min === undefined || item.length >= min) && (!limits.pattern || fullMatch(limits.pattern, item))
    // Máscara que não cabe: tenta sem pontuação ("(11) 91234-5678" → "11912345678").
    const options = [text, text.replace(/\\D/g, ''), text.replace(/[^\\p{L}\\p{N}]/gu, '')].filter((item, index, list) => item && list.indexOf(item) === index)
    const hit = options.find(ok)
    if (hit !== undefined || !text) return { value: hit ?? text, fits: true }
    if (freeText && max !== undefined) {
      const cut = text.slice(0, max).trimEnd()
      if (ok(cut)) return { value: cut, fits: true }
    }
    return { value: text, fits: false }
  }

  function limitsOf(element) {
    const length = (key) => (element[key] >= 0 ? element[key] : undefined)
    return { type: (element.getAttribute('type') || 'text').toLowerCase(), maxLength: length('maxLength'), minLength: length('minLength'), pattern: element.getAttribute('pattern') || '', min: element.getAttribute('min') ?? undefined, max: element.getAttribute('max') ?? undefined, step: element.getAttribute('step') || '' }
  }

  // options.adjust: ajustar ao campo (só para valores que devem ser válidos). options.freeText: pode cortar no tamanho.
  // Devolve { ok, value, fits }: ok = escreveu; fits = o valor obedece aos limites do campo.
  function fill(element, value, options = {}) {
    const result = (ok, written = value, fits = true) => ({ ok, value: written, fits })
    if (!element || element.disabled || element.readOnly) return result(false)
    if (element instanceof HTMLInputElement && element.type === 'file') return result(false) // upload: arquivo de exemplo à parte
    if (element.isContentEditable) {
      element.focus()
      document.execCommand('selectAll')
      document.execCommand('insertText', false, value)
      return result(true)
    }
    if (element instanceof HTMLSelectElement) {
      const option = [...element.options].find((item) => item.textContent.trim() === value || item.value === value)
      if (!option) return result(false)
      setNative(element, option.value)
      return result(true)
    }
    if (element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')) {
      const on = /^(true|sim|1|yes|verdadeiro)$/i.test(String(value).trim())
      if (element.checked !== on) element.click()
      return result(true)
    }
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      let written = forInput(element, String(value))
      let fits = true
      if (options.adjust !== false) ({ value: written, fits } = fitValue(written, limitsOf(element), options.freeText))
      setNative(element, written)
      return result(true, written, fits)
    }
    return result(false)
  }

  // Conferência depois do preenchimento: o valor ficou e o campo não se declarou inválido?
  // 'ok' · 'não coube' (não obedece aos limites) · 'apagado' (a página limpou) · 'recusado' (inválido para a página).
  function check(element, written, fits = true) {
    if (!element?.isConnected) return 'apagado'
    if (element instanceof HTMLInputElement && element.type === 'file') return element.files?.length ? 'ok' : 'apagado'
    if (element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')) return 'ok'
    const now = element.isContentEditable ? element.textContent.trim() : element.value
    if (written && !now) return 'apagado'
    // tooLong/tooShort só valem para digitação: o tamanho é conferido à mão.
    const tooLong = element.maxLength >= 0 && now.length > element.maxLength
    const tooShort = element.minLength > 0 && now && now.length < element.minLength
    if (!fits || tooLong || tooShort) return 'não coube'
    if (element.validity && !element.validity.valid) return 'recusado'
    if (element.getAttribute('aria-invalid') === 'true') return 'recusado'
    return 'ok'
  }

  function focused() {
    let active = document.activeElement
    while (active && active.shadowRoot && active.shadowRoot.activeElement) active = active.shadowRoot.activeElement
    return active
  }

  function editable(element) {
    if (!element || element.disabled || element.readOnly) return false
    return element.isContentEditable || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
      || (element instanceof HTMLInputElement && !NOT_TEXT.has(element.type))
  }

  // adjust: só valores válidos são ajustados aos limites do campo; o inválido entra como foi gerado.
  function insertFocused(value, adjust = true) {
    const element = focused()
    if (!editable(element)) return { ok: false }
    const { ok, value: written, fits } = fill(element, value, { adjust })
    element.focus?.()
    const label = element.getAttribute('aria-label') || element.labels?.[0]?.textContent?.trim() || element.name || element.id || element.tagName.toLowerCase()
    return { ok, value: written, fits, label: String(label).replace(/\\s+/g, ' ').slice(0, 60) }
  }


  // ---------- anexos: campo de arquivo (mesmo escondido) e área de soltar sem campo ----------
  const toFiles = (samples) => samples.map((sample) => new File([sample.bytes], sample.name, { type: sample.type }))

  // Coloca os arquivos no campo de arquivo e avisa o componente, como a janela do sistema faria.
  function attach(element, samples) {
    const transfer = new DataTransfer()
    for (const file of toFiles(samples)) transfer.items.add(file)
    element.files = transfer.files
    element.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
    return element.files.length > 0
  }

  // Área de arrastar sem campo de arquivo: simula o arrastar e soltar com os arquivos dentro.
  function drop(element, samples) {
    const transfer = new DataTransfer()
    for (const file of toFiles(samples)) transfer.items.add(file)
    for (const type of ['dragenter', 'dragover', 'drop']) {
      element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }))
    }
    return true
  }

  // "Inserir" com o foco num campo de upload: anexa um arquivo de exemplo do tipo pedido pelo accept.
  async function attachFocused(valid = true, variant = 'Automático') {
    const element = focused()
    if (!(element instanceof HTMLInputElement) || element.type !== 'file' || element.disabled) return { ok: false }
    const count = element.multiple ? 2 : 1
    const samples = []
    for (let index = 0; index < count; index += 1) samples.push(await globalThis.TokiEngine.sampleFile(element.accept || '', valid, variant))
    const ok = attach(element, samples)
    const label = element.getAttribute('aria-label') || element.labels?.[0]?.textContent?.trim() || element.name || element.id || 'upload'
    return { ok, names: samples.map((sample) => sample.name), label: String(label).replace(/\\s+/g, ' ').slice(0, 60) }
  }

  // Botão de upload que cria o campo de arquivo só no clique: no mundo da página, o clique nesse campo (ou showPicker)
  // recebe os arquivos que o Toki mandou nos últimos 5 s, em vez de abrir a janela do sistema. Sem arquivos pendentes,
  // tudo segue normal. Só é instalado quando a pessoa pede o preenchimento.
  function fileHook() {
    if (window.__tokiFileHook) return
    window.__tokiFileHook = true
    let pending = null
    let until = 0
    window.addEventListener('message', (event) => {
      if (event.source !== window || !Array.isArray(event.data?.__tokiFiles)) return
      const zone = event.data.__tokiDrop && document.querySelector('[data-toki-drop]')
      if (zone) {
        // Soltar no mundo da página: no Firefox, o DataTransfer do content script chega embrulhado e a página não lê os arquivos.
        zone.removeAttribute('data-toki-drop')
        const transfer = new DataTransfer()
        for (const file of event.data.__tokiFiles) transfer.items.add(file)
        for (const type of ['dragenter', 'dragover', 'drop']) zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }))
      } else {
        pending = event.data.__tokiFiles
        until = Date.now() + 5000
      }
      window.postMessage({ __tokiFilesReady: true }, '*')
    })
    const take = (input) => {
      if (!pending || Date.now() > until || String(input.type).toLowerCase() !== 'file') return false
      const transfer = new DataTransfer()
      for (const file of pending) transfer.items.add(file)
      pending = null
      input.files = transfer.files
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    }
    const click = HTMLInputElement.prototype.click
    HTMLInputElement.prototype.click = function tokiClick() { if (!take(this)) return click.call(this) }
    const picker = HTMLInputElement.prototype.showPicker
    if (picker) HTMLInputElement.prototype.showPicker = function tokiPicker() { if (!take(this)) return picker.call(this) }
  }

  // Anexa no upload do jeito que ele aceita. arm: instala o fileHook na página (no content script, pelo background).
  // Devolve 'anexado' (o campo ficou com o arquivo), 'confira' (soltou ou clicou; só a página sabe) ou 'falhou'.
  // Entrega os arquivos ao gancho no mundo da página e espera a confirmação.
  async function handOver(samples, arm, drop = false) {
    if (!(await arm())) return false
    const ready = new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 1000)
      window.addEventListener('message', function onReady(event) {
        if (event.source !== window || !event.data?.__tokiFilesReady) return
        window.removeEventListener('message', onReady)
        clearTimeout(timer)
        resolve(true)
      })
    })
    window.postMessage({ __tokiFiles: toFiles(samples), __tokiDrop: drop }, location.origin === 'null' ? '*' : location.origin)
    return ready
  }

  async function attachUpload(field, samples, arm) {
    if (field.uploadKind === 'dropzone') {
      field.el.setAttribute('data-toki-drop', '')
      if (!(await handOver(samples, arm, true))) { field.el.removeAttribute('data-toki-drop'); drop(field.el, samples) }
      return 'confira'
    }
    if (field.uploadKind === 'button') {
      // O gancho confirma que recebeu os arquivos; só então o botão é clicado.
      if (!(await handOver(samples, arm))) return 'falhou'
      field.el.click()
      return 'confira'
    }
    return attach(field.el, samples) ? 'anexado' : 'falhou'
  }

  // Coluna do motor para um campo capturado (mesma pessoa, opções, limites e vínculos).
  function columnFor(field, rule, keys) {
    const c = field.constraints || {}
    const extra = {}
    let type = field.type
    if (type === 'Lista de opções') {
      if (field.options?.length) extra.options = field.options
      else type = 'Texto curto'
    }
    if (type === 'Cópia de outra coluna') {
      if (keys.has(field.ref)) extra.ref = field.ref
      else type = 'Texto curto'
    }
    if ((type === 'Data' || type === 'Data e hora') && keys.has(field.after)) extra.after = field.after
    if (type === 'Texto curto' && Number.isInteger(c.maxLength) && c.maxLength >= 1 && c.maxLength <= 10000) extra.maxLength = c.maxLength
    if ((type === 'Senha' || type === 'Código OTP') && Number.isInteger(c.maxLength) && c.maxLength >= 1) extra.maxLength = c.maxLength
    if (type === 'Senha' && Number.isInteger(c.minLength) && c.minLength >= 1) extra.min = c.minLength
    // País: autocomplete "country" e campos de 2 ou 3 posições pedem o código; o resto, o nome.
    if (type === 'País (ISO 3166)') extra.isoFormat = c.maxLength === 3 ? 'Alfa-3' : c.maxLength === 2 || String(field.autocomplete || '').split(/\\s+/).pop() === 'country' ? 'Alfa-2' : 'Nome'
    if (type === 'Documento estrangeiro') {
      const doc = globalThis.TokiCapture?.foreignDocOf(field)
      if (doc) extra.docId = doc
    }
    if (type === 'Número inteiro') {
      if (Number.isInteger(c.min)) extra.min = c.min
      if (Number.isInteger(c.max)) extra.max = c.max
      if (extra.min !== undefined && extra.max !== undefined && extra.min > extra.max) { delete extra.min; delete extra.max }
    }
    return { id: field.key, name: field.key, type, rule, extra: Object.keys(extra).length ? extra : undefined }
  }

  // Tipos de texto livre: podem ser cortados no tamanho do campo sem deixar de ser válidos.
  const FREE_TEXT = new Set(['Texto curto', 'Descrição', 'Nome completo', 'Nome', 'Sobrenome', 'Endereço', 'Complemento', 'Bairro', 'Cidade', 'Razão social', 'Nome fantasia', 'Cargo'])
  globalThis.TokiFill = { fill, fitValue, check, editable, insertFocused, attach, drop, attachFocused, attachUpload, fileHook, toFiles, columnFor, FREE_TEXT }
})()
`;export{e as default};