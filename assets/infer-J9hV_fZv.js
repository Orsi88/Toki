var e=`// Captura Inteligente · inferência determinística. Script clássico: roda no content script,
// no service worker (importScripts) e nos testes do Toki (tests/capture.test.ts).
// Não lê valores de campos: só recebe metadados (atributos, labels, opções).
(() => {
  // Tipos reais da Massa Personalizada, por categoria (src/domain/custom.ts · TYPE_GROUPS). O teste garante que batem.
  const GROUPS = [
    ['Pessoa', ['Nome completo', 'Nome', 'Sobrenome', 'Data de nascimento', 'Idade', 'Gênero', 'Estado civil']],
    ['Documentos BR', ['CPF', 'CNPJ', 'RG', 'CNH', 'PIS/PASEP/NIS', 'Título de eleitor', 'CNS (Cartão SUS)', 'Passaporte', 'RENAVAM', 'Placa']],
    ['Acesso', ['Usuário', 'Senha', 'Código OTP', 'E-mail ou CPF']],
    ['Contato', ['E-mail', 'Telefone']],
    ['Endereço', ['CEP', 'Endereço', 'Número do endereço', 'Complemento', 'Bairro', 'Cidade', 'UF', 'Código IBGE do município', 'Coordenada']],
    ['Empresa', ['Razão social', 'Nome fantasia', 'Cargo', 'CNAE']],
    ['Fiscal', ['Inscrição Estadual', 'Chave de acesso', 'NCM', 'CFOP', 'CST ICMS', 'CSOSN']],
    ['Financeiro', ['Valor monetário', 'Cartão', 'CVV', 'Validade (MM/AA)', 'Chave PIX', 'PIX EndToEndId', 'PIX txid', 'Banco (COMPE)', 'ISPB', 'Conta bancária']],
    ['Web e rede', ['URL', 'Domínio', 'IPv4', 'IPv6', 'Endereço MAC', 'Porta', 'Slug']],
    ['Produto', ['SKU', 'EAN-13', 'GTIN', 'SSCC', 'GLN', 'ISBN', 'Código (AAA-9999)']],
    ['Internacional', ['IBAN', 'BIC/SWIFT', 'LEI', 'ISIN', 'CUSIP', 'SEDOL', 'VIN', 'Contêiner (ISO 6346)', 'ABA (EUA)', 'CLABE (México)',
      'Rastreio postal (UPU S10)', 'País (ISO 3166)', 'Moeda (ISO 4217)', 'Idioma (ISO 639)', 'Fuso horário', 'Telefone internacional',
      'Documento estrangeiro', 'MRZ']],
    ['Datas e horas', ['Data', 'Data e hora', 'Hora']],
    ['Números e medidas', ['Número inteiro', 'Decimal', 'Porcentagem', 'Comprimento', 'Massa', 'Volume', 'Cor']],
    ['Texto e estrutura', ['Texto curto', 'Descrição', 'Booleano', 'Status', 'UUID', 'Lista de opções', 'Cópia de outra coluna']],
  ]


  const CATALOG = GROUPS.flatMap(([, types]) => types)

  const AUTOCOMPLETE = {
    name: 'Nome completo', 'given-name': 'Nome', 'family-name': 'Sobrenome', email: 'E-mail', tel: 'Telefone',
    'tel-national': 'Telefone', 'postal-code': 'CEP', 'street-address': 'Endereço', 'address-line1': 'Endereço',
    'address-level2': 'Cidade', 'address-level1': 'UF', 'address-level3': 'Bairro', 'address-line2': 'Complemento',
    username: 'Usuário', 'current-password': 'Senha', 'new-password': 'Senha', 'one-time-code': 'Código OTP', url: 'URL', 'cc-csc': 'CVV', 'cc-exp': 'Validade (MM/AA)',
    country: 'País (ISO 3166)', 'country-name': 'País (ISO 3166)', language: 'Idioma (ISO 639)', 'transaction-currency': 'Moeda (ISO 4217)',
    organization: 'Razão social', 'organization-title': 'Cargo', sex: 'Gênero', bday: 'Data de nascimento', 'cc-number': 'Cartão', 'cc-name': 'Nome completo',
  }

  // Cada regra é uma evidência, e a ordem da lista não decide: ver meaning(). O terceiro valor é o peso da regra.
  // Documentos estrangeiros com rótulo inconfundível (src/domain/foreign-docs.ts). DNI, RUC e "cédula" ficam de fora:
  // valem em vários países e o rótulo não diz qual.
  const FOREIGN = [
    [/\\bssn\\b|social security/, 'US-SSN'], [/\\bitin\\b/, 'US-ITIN'], [/\\bcui[lt]\\b/, 'AR-CUIT'], [/\\bnif\\b/, 'PT-NIF'],
    [/cartao de cidadao/, 'PT-CC'], [/\\bnir\\b|securite sociale|numero insee/, 'FR-NIR'], [/steuer ?id|steueridentifikationsnummer|\\bidnr\\b/, 'DE-IDNR'],
    [/my ?number|kojin bango/, 'JP-MYNUMBER'], [/\\brut\\b/, 'CL-RUT'], [/\\bnit\\b/, 'CO-NIT'], [/\\bcurp\\b/, 'MX-CURP'], [/\\brfc\\b/, 'MX-RFC'],
    [/\\bnie\\b/, 'ES-NIE'], [/codice fiscale/, 'IT-CF'], [/\\bnino\\b|national insurance/, 'GB-NINO'], [/social insurance/, 'CA-SIN'],
    [/\\bpesel\\b/, 'PL-PESEL'], [/permanent account number|\\bpan (number|card|no)\\b/, 'IN-PAN'], [/aadhaa?r/, 'IN-AADHAAR'],
  ]
  /** Qual documento estrangeiro o campo pede, pelo rótulo, ajuda, placeholder ou nome técnico. */
  function foreignDocOf(field) {
    const text = normalize([field.label, field.help, field.placeholder, field.name, field.technical, field.id].filter(Boolean).join(' '))
    return (FOREIGN.find(([pattern]) => pattern.test(text)) || [])[1] || ''
  }
  const KEYWORDS = [
    ...FOREIGN.map(([pattern]) => [pattern, 'Documento estrangeiro']),
    [/\\bmrz\\b|machine readable zone|zona de leitura (mecanica|automatica)/, 'MRZ'],
    [/e ?mail ou cpf|cpf ou e ?mail|cpf\\/e ?mail|e ?mail\\/cpf/, 'E-mail ou CPF'],
    [/\\bcnh\\b|habilitacao|driver/, 'CNH'],
    [/\\brg\\b|identidade|registro geral/, 'RG'],
    [/\\b(cvv|cvc|csc|cvv2)\\b|codigo de seguranca|security code/, 'CVV'],
    [/(validade|vencimento|expira).*(cartao|card)|\\bmm ?\\/? ?aa\\b|\\bexpir/, 'Validade (MM/AA)'],
    [/\\b(otp|token|pin|codigo de verificacao|verification code|2fa|mfa)\\b/, 'Código OTP'],
    [/\\bcns\\b|cartao (do )?sus|cartao nacional de saude/, 'CNS (Cartão SUS)'],
    [/\\b(pis|pasep|nis|nit)\\b/, 'PIS/PASEP/NIS'],
    [/titulo (de )?eleitor|titulo eleitoral/, 'Título de eleitor'],
    [/renavam/, 'RENAVAM'],
    [/\\bplaca\\b|license plate/, 'Placa'],
    [/passaporte|passport/, 'Passaporte'],
    [/\\bisbn\\b/, 'ISBN'],
    [/\\bean\\b|codigo de barras|barcode/, 'EAN-13'],
    [/\\bgtin\\b/, 'GTIN'],
    [/\\bsscc\\b/, 'SSCC'],
    [/\\bgln\\b/, 'GLN'],
    [/inscricao estadual|\\binsc\\.? ?est|\\bie\\b/, 'Inscrição Estadual'],
    [/chave (de )?acesso|chave (da )?(nf ?e|nfc ?e|ct ?e|mdf ?e|nota)|access key/, 'Chave de acesso'],
    [/end ?to ?end|\\be2e\\b/, 'PIX EndToEndId'],
    [/\\btx ?id\\b/, 'PIX txid'],
    [/\\bispb\\b/, 'ISPB'],
    [/codigo (do )?banco|\\bcompe\\b|^banco$|\\bbank (code|number)\\b/, 'Banco (COMPE)'],
    [/codigo (do )?(municipio|ibge)|\\bibge\\b|\\bc ?mun\\b|cod municipio/, 'Código IBGE do município'],
    [/\\bcnae\\b|atividade economica/, 'CNAE'],
    [/\\bncm\\b/, 'NCM'],
    [/\\biban\\b/, 'IBAN'],
    [/\\b(bic|swift)\\b/, 'BIC/SWIFT'],
    [/legal entity identifier|^lei$|\\blei (code|number)\\b|codigo lei\\b/, 'LEI'],
    [/\\bisin\\b/, 'ISIN'],
    [/\\bcusip\\b/, 'CUSIP'],
    [/\\bsedol\\b/, 'SEDOL'],
    [/\\bvin\\b|chassi|vehicle identification/, 'VIN'],
    [/\\bconteiner\\b|container (number|no|code)|numero do container|iso 6346/, 'Contêiner (ISO 6346)'],
    [/routing (transit )?number|\\baba (routing|number)\\b/, 'ABA (EUA)'],
    [/\\bclabe\\b/, 'CLABE (México)'],
    [/rastreio|rastreamento|tracking (number|code)|codigo (do )?objeto/, 'Rastreio postal (UPU S10)'],
    [/telefone internacional|international phone|\\be ?164\\b/, 'Telefone internacional'],
    [/\\bpais\\b|\\bcountry\\b/, 'País (ISO 3166)'],
    [/\\bmoeda\\b|currency/, 'Moeda (ISO 4217)'],
    [/idioma|\\blingua\\b|\\blanguage\\b|\\blocale\\b/, 'Idioma (ISO 639)'],
    [/fuso horario|\\bfuso\\b|time ?zone|\\btz\\b/, 'Fuso horário'],
    [/\\bcfop\\b/, 'CFOP'],
    [/\\bcsosn\\b/, 'CSOSN'],
    [/\\bcst\\b/, 'CST ICMS'],
    [/ip ?v6/, 'IPv6'],
    [/\\bip\\b|ip ?v4|endereco ip|ip address/, 'IPv4'],
    [/endereco mac|\\bmac\\b/, 'Endereço MAC'],
    [/\\bslug\\b/, 'Slug'],
    [/\\b(url|site|website|homepage|link)\\b/, 'URL', 0.75],
    [/dominio|\\bdomain\\b/, 'Domínio'],
    [/\\bporta\\b|\\bport\\b/, 'Porta', 0.7],
    [/estado civil|marital/, 'Estado civil'],
    [/genero|\\bsexo\\b|gender/, 'Gênero'],
    [/\\bcargo\\b|job ?title|\\bfuncao\\b|profissao|occupation/, 'Cargo'],
    [/data e hora|datetime/, 'Data e hora'],
    [/senha|password|\\bpass\\b|\\bpwd\\b/, 'Senha'],
    [/nome de usuario|(e ?mail|cpf) (ou|or) (usuario|username|user|login)|usuario|username|\\buser\\b|\\blogin\\b/, 'Usuário', 0.75],
    [/complemento|address ?line ?2|\\bapto\\b/, 'Complemento'],
    [/bairro|neighbou?rhood|district/, 'Bairro'],
    [/^(n|nº|no|num|numero|number|nro)$|numero (do )?(endereco|casa|residencia)/, 'Número do endereço', 0.75],
    [/\\bcnpj\\b/, 'CNPJ'],
    [/\\bcpf\\b/, 'CPF'],
    [/\\b(chave )?pix\\b/, 'Chave PIX'],
    [/\\bcep\\b|\\bzip\\b|postal/, 'CEP'],
    [/e ?mail/, 'E-mail'],
    [/\\b(tel|telefone|celular|fone|phone|whats ?app|mobile)\\b/, 'Telefone'],
    [/data de nascimento|nascimento|birth|\\bbday\\b|\\bdob\\b/, 'Data de nascimento'],
    [/\\b(idade|age)\\b/, 'Idade'],
    [/sobrenome|last ?name|family ?name|surname/, 'Sobrenome'],
    [/nome completo|full ?name/, 'Nome completo'],
    [/primeiro nome|first ?name|given ?name/, 'Nome'],
    [/nome fantasia|trade ?name/, 'Nome fantasia'],
    [/razao social|empresa|company|organiza/, 'Razão social', 0.75],
    [/\\b(nome|name)\\b|responsavel|titular/, 'Nome completo', 0.65],
    [/endereco|logradouro|\\brua\\b|address|street/, 'Endereço'],
    [/cidade|municipio|\\bcity\\b/, 'Cidade'],
    [/\\buf\\b|\\bestado\\b(?! civil)|\\bstate\\b/, 'UF'],
    [/cartao|card ?number|\\bcard\\b/, 'Cartão'],
    [/\\bconta\\b|agencia|account/, 'Conta bancária', 0.6],
    [/preco|valor|price|amount|salario|\\btotal\\b/, 'Valor monetário', 0.7],
    [/percent|porcentagem/, 'Porcentagem', 0.7],
    [/\\bcor\\b|colou?r/, 'Cor'],
    [/\\buuid\\b|\\bguid\\b/, 'UUID'],
    [/\\bsku\\b/, 'SKU'],
    [/descri|observa|comentario|mensagem|message|comment|bio\\b/, 'Descrição', 0.7],
    [/\\bstatus\\b|situacao/, 'Status', 0.6],
    [/\\bdata\\b|\\bdate\\b/, 'Data', 0.7],
    [/\\bhora\\b|horario|\\btime\\b/, 'Hora', 0.7],
  ]


  // Upload (file) não é ignorado: vira campo de arquivo, preenchido com um arquivo de exemplo do Toki.
  const IGNORED_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image'])
  // "token" sozinho não entra: campo visível chamado token costuma ser o código OTP.
  const TECHNICAL = /csrf|xsrf|authenticity|captcha|honeypot|^utm_|^_|viewstate|nonce/i

  function normalize(text) {
    return String(text || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[_\\-.[\\]:]+/g, ' ').replace(/\\s+/g, ' ').trim()
  }

  function ignoreReason(meta) {
    if (IGNORED_TYPES.has(meta.type)) return meta.type === 'hidden' ? 'oculto' : 'botão'
    if (meta.disabled) return 'desabilitado'
    if (meta.readOnly) return 'somente leitura'
    if (meta.hidden) return 'invisível'
    if (TECHNICAL.test(meta.name || '') || TECHNICAL.test(meta.id || '')) return 'técnico'
    return null
  }

  // ---------- juiz 2 · forma: o que o tipo do input, a máscara e os limites dizem que cabe ----------
  const BY_TYPE = {
    email: ['E-mail', 0.9], tel: ['Telefone', 0.85], date: ['Data', 0.75], 'datetime-local': ['Data e hora', 0.8], url: ['URL', 0.9], time: ['Hora', 0.85],
    number: ['Número inteiro', 0.6], color: ['Cor', 0.9], checkbox: ['Booleano', 0.75], password: ['Senha', 0.85],
  }
  const NUMERIC = ['Número inteiro', 'Decimal', 'Idade', 'Porta', 'Valor monetário', 'Porcentagem', 'Número do endereço', 'Código OTP', 'CVV', 'Comprimento', 'Massa', 'Volume']
  // Tipos de input que só aceitam certos geradores. Fora desta tabela (text, search, textarea…) cabe qualquer um.
  const KIND = {
    email: ['E-mail', 'E-mail ou CPF', 'Usuário', 'Cópia de outra coluna'], tel: ['Telefone', 'Cópia de outra coluna'], url: ['URL', 'Domínio'],
    number: NUMERIC, date: ['Data', 'Data de nascimento'], 'datetime-local': ['Data e hora'], time: ['Hora'], color: ['Cor'], checkbox: ['Booleano'],
    password: ['Senha', 'Cópia de outra coluna', 'Código OTP', 'CVV'],
  }
  // Valores de exemplo para o desempate: o tipo cabe no campo se algum deles passa no tamanho e no pattern.
  const SAMPLES = {
    CPF: ['123.456.789-09', '12345678909'], CNPJ: ['12.345.678/0001-95', '12345678000195'], Telefone: ['(11) 91234-5678', '11912345678', '912345678'],
    CEP: ['01310-100', '01310100'], 'E-mail': ['ana@exemplo.com'], UF: ['SP'], Data: ['31/01/1990', '1990-01-31'], 'Data de nascimento': ['31/01/1990', '1990-01-31'],
    'Validade (MM/AA)': ['12/28', '1228'], CVV: ['123'], 'Código OTP': ['123456', '1234', '1'], Cartão: ['4111 1111 1111 1111', '4111111111111111'],
    'Chave de acesso': ['35261212345678000195550010000012341000012345'], GTIN: ['7891234567895'], 'Inscrição Estadual': ['110042490114'],
    'Número do endereço': ['123'], IBAN: ['GB82WEST12345698765432'], 'Telefone internacional': ['+5511961234567'], 'Nome completo': ['Ana Souza'], Usuário: ['ana.souza42'], Senha: ['Tk@abc12345'], Hora: ['14:30'],
  }
  const MASK_TYPES = ['CPF', 'CNPJ', 'Telefone', 'CEP']
  const fullMatch = (pattern, value) => { try { return new RegExp(\`^(?:\${pattern})$\`).test(value) } catch { return false } }

  function shape(meta) {
    const c = meta.constraints || {}
    const raw = String(meta.placeholder || '').trim()
    const masked = raw.replace(/[0-9_#xX]/g, '9')
    if (meta.type === 'number' && (meta.step === 'any' || /[.,]/.test(meta.step || ''))) return { type: 'Decimal', score: 0.6, source: 'tipo do input' }
    if (BY_TYPE[meta.type]) return { type: BY_TYPE[meta.type][0], score: BY_TYPE[meta.type][1], source: 'tipo do input', family: KIND[meta.type] }
    const mask = /^999\\.999\\.999-99$/.test(masked) ? 'CPF' : /^99\\.999\\.999\\/9999-99$/.test(masked) ? 'CNPJ' : /^\\(99\\) ?9{4,5}-?9{4}$/.test(masked) ? 'Telefone'
      : /^99999-999$/.test(masked) ? 'CEP' : /^(dd|99)\\/(mm|99)\\/(aaaa|yyyy|9999)$/i.test(raw.replace(/_/g, '9')) ? 'Data' : /^mm ?\\/ ?(aa|yy)$/i.test(raw) ? 'Validade (MM/AA)'
        : /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(raw) ? 'E-mail' : /^https?:\\/\\//i.test(raw) ? 'URL' : ''
    if (mask) return { type: mask, score: 0.85, source: 'formato do placeholder', family: mask === 'Data' ? ['Data', 'Data de nascimento'] : [mask] }
    const byPattern = c.pattern && !fullMatch(c.pattern, 'abc') && MASK_TYPES.find((type) => fullMatch(c.pattern, SAMPLES[type][0]))
    if (byPattern) return { type: byPattern, score: 0.8, source: 'pattern do campo', family: [byPattern] }
    if (c.maxLength === 1 && (meta.inputmode === 'numeric' || /\\\\d|\\[0-9\\]/.test(c.pattern || ''))) return { type: 'Código OTP', score: 0.7, source: 'caixa de 1 dígito', family: ['Código OTP'] }
    if (meta.controlType === 'textarea') return { type: 'Descrição', score: 0.6, source: 'tipo do controle', family: null }
    return null
  }

  function fits(type, meta) {
    const kind = KIND[meta.type]
    if (kind && !kind.includes(type)) return false
    const c = meta.constraints || {}
    const samples = SAMPLES[type]
    if (!samples) return !(Number.isInteger(c.maxLength) && c.maxLength < 2)
    return samples.some((value) => (!Number.isInteger(c.maxLength) || value.length <= c.maxLength)
      && (!Number.isInteger(c.minLength) || value.length >= c.minLength) && (!c.pattern || fullMatch(c.pattern, value)))
  }

  // ---------- juiz 1 · significado: autocomplete, rótulo, ajuda, title, placeholder e nomes técnicos ----------
  // Pedaços de nome técnico que só qualificam ("cpf_cliente", "nome_mae") e não mudam o tipo.
  const MODIFIERS = /^(\\d+|input|field|campo|txt|fld|ctrl|control|box|cliente|client|customer|usuario|user|pessoa|titular|responsavel|resp|contato|comercial|residencial|principal|secundario|empresa|mae|pai|pac|paciente|novo|nova|atual|confirm\\w*|billing|shipping|entrega|cobranca|form|value)$/

  function matchesIn(text) {
    return KEYWORDS.flatMap(([pattern, type, base = 0.8]) => {
      const hit = pattern.exec(text)
      return hit ? [{ type, base, start: hit.index, end: hit.index + hit[0].length }] : []
    })
  }

  // Texto para pessoas: o núcleo vem primeiro ("Cidade de nascimento" é Cidade). Nome técnico: o último pedaço
  // reconhecido decide ("billing_address_state" é UF, "receiverName" é nome) e vale menos quando sobra, depois dele,
  // um pedaço que não é só qualificador ("endereco_referencia" não é endereço).
  function pick(text, technical) {
    const found = matchesIn(text)
    if (!found.length) return null
    const size = (hit) => hit.end - hit.start
    found.sort((a, b) => (technical ? b.end - a.end : a.start - b.start) || size(b) - size(a))
    if (!technical) return { ...found[0], weak: false }
    let at = 0
    const loose = text.split(' ').filter((token) => {
      const start = text.indexOf(token, at)
      at = start + token.length
      return start >= found[0].end && !found.some((hit) => start < hit.end && at > hit.start)
    })
    return { ...found[0], weak: loose.some((token) => !MODIFIERS.test(token)) }
  }

  function meaning(meta) {
    const auto = AUTOCOMPLETE[String(meta.autocomplete || '').toLowerCase().split(/\\s+/).pop()]
    if (auto) return [{ type: auto, score: 0.95, source: 'atributo autocomplete' }]
    const sources = [[meta.label, 1, 'label'], [meta.help, 0.7, 'texto de ajuda'], [meta.title, 0.6, 'title'], [meta.placeholder, 0.5, 'placeholder'],
      ...[meta.name, meta.id, ...(meta.technical || [])].map((text) => [text, 0.6, 'nome técnico', true])]
    const seen = new Set()
    const scores = new Map()
    for (const [raw, weight, source, technical = false] of sources) {
      const text = normalize(raw)
      if (!text || seen.has(text)) continue
      seen.add(text)
      const hit = pick(text, technical)
      if (!hit) continue
      const score = (hit.weak ? 0.3 : weight) * hit.base
      const before = scores.get(hit.type)
      // Evidências do mesmo tipo vindas de fontes diferentes se somam.
      scores.set(hit.type, before ? { ...before, score: 1 - (1 - before.score) * (1 - score) } : { type: hit.type, score, source })
    }
    // Um tipo mais específico absorve o geral quando os dois aparecem ("Nome" + firstName é Nome).
    for (const [specific, general] of REFINES) {
      const a = scores.get(specific)
      const b = scores.get(general)
      if (a && b) { scores.set(specific, { ...a, score: 1 - (1 - a.score) * (1 - b.score) }); scores.delete(general) }
    }
    return [...scores.values()].sort((a, b) => b.score - a.score)
  }
  const REFINES = [['Nome', 'Nome completo'], ['Sobrenome', 'Nome completo'], ['Data de nascimento', 'Data'], ['Data e hora', 'Data'], ['Nome fantasia', 'Razão social']]

  const round = (value) => Math.round(value * 100) / 100

  // Juiz 1 e juiz 2 concordando: confiança alta. Discordando: o juiz 3 testa um valor de exemplo de cada
  // candidato contra o campo e fica com o mais forte que cabe. Nada convincente: pergunta (Texto curto, 30%).
  function inferGenerator(meta) {
    if (meta.type === 'file') {
      const accept = meta.accept ? \` (aceita \${meta.accept})\` : ''
      return { type: 'Texto curto', confidence: 0.95, source: 'campo de upload', hint: \`Upload\${accept}: no Preencher recebe um arquivo de exemplo do Toki; na Massa Personalizada vira o nome do arquivo.\` }
    }
    if (meta.options && meta.options.length) {
      const multiple = meta.controlType === 'checkbox-group' || meta.multiple
      return { type: 'Lista de opções', confidence: 0.9, source: 'opções do controle', hint: multiple ? 'Múltipla escolha: o Toki gera uma opção por linha.' : '' }
    }
    const said = meaning(meta).filter((item) => item.score >= 0.35)
    const form = shape(meta)
    const top = said[0]
    if (top && form && (form.family || [form.type]).includes(top.type) && fits(top.type, meta)) {
      return { type: top.type, confidence: round(Math.min(0.95, 1 - (1 - top.score) * (1 - form.score))), source: \`\${top.source} + \${form.source}\`, hint: '' }
    }
    if (top && !form) {
      const chosen = said.find((item) => fits(item.type, meta))
      if (chosen) return { type: chosen.type, confidence: round(Math.min(0.9, chosen.score)), source: chosen.source, hint: '' }
    }
    if (!top && form && fits(form.type, meta)) return { type: form.type, confidence: round(form.score), source: form.source, hint: '' }
    if (form) {
      const chosen = [...said.slice(0, 3), form].filter((item) => fits(item.type, meta)).sort((a, b) => b.score - a.score)[0]
      if (chosen) return { type: chosen.type, confidence: round(Math.min(0.7, chosen.score)), source: \`desempate · \${chosen.source}\`, hint: 'O que o campo diz e o formato dele discordaram; o Toki ficou com o que cabe no campo. Confira.' }
    }
    return { type: 'Texto curto', confidence: 0.3, source: 'padrão', hint: 'Não reconhecido; escolha o tipo.' }
  }

  const CONFIRM = /confirm|repet|repit|redigit|novamente|again|verify/
  const END = /\\b(fim|final|termino|ate|saida|volta|retorno|end|to|checkout|validade|vencimento)\\b/
  const DATE = new Set(['Data', 'Data e hora'])

  // Vínculos que o formulário deixa claros: "confirmar senha/e-mail" copia o campo anterior do mesmo tipo,
  // e a data de fim sai depois da data anterior. Só declara; quem gera coerente é o motor do Toki.
  function linkDependencies(fields) {
    fields.forEach((field, index) => {
      const text = normalize(\`\${field.label} \${field.name} \${field.id || ''}\`)
      const before = fields.slice(0, index).reverse()
      if (CONFIRM.test(text) && field.type !== 'Cópia de outra coluna') {
        const target = before.find((other) => other.type === field.type && other.controlType === field.controlType && !CONFIRM.test(normalize(\`\${other.label} \${other.name}\`)))
        if (target) Object.assign(field, { type: 'Cópia de outra coluna', ref: target.key, confidence: 0.85, source: 'confirmação', hint: '' })
      } else if (DATE.has(field.type) && END.test(text) && !field.after) {
        const target = before.find((other) => DATE.has(other.type))
        if (target) Object.assign(field, { after: target.key })
      }
    })
    // Tela de login: o campo de texto logo antes de uma senha é o usuário, quando nada melhor o explicou.
    fields.forEach((field, index) => {
      const user = fields[index - 1]
      if ((field.controlType === 'password' || field.type === 'Senha') && user && user.confidence < 0.5 && /^(text|email|search)$/.test(user.controlType)) {
        Object.assign(user, { type: 'Usuário', confidence: 0.7, source: 'campo antes da senha', hint: '' })
      }
    })
    return fields
  }

  function buildPayload({ captureId, formName, fields }) {
    const keys = new Set(fields.map((item) => item.key).filter(Boolean))
    return {
      schemaVersion: '1.0',
      source: 'toki-browser-extension',
      captureId,
      form: {
        name: String(formName || '').slice(0, 120),
        fields: fields.map((field, index) => {
          const constraints = {}
          for (const key of ['minLength', 'maxLength', 'min', 'max']) {
            if (typeof field.constraints?.[key] === 'number' && Number.isFinite(field.constraints[key])) constraints[key] = field.constraints[key]
          }
          if (field.constraints?.step) constraints.step = String(field.constraints.step)
          if (field.constraints?.pattern) constraints.pattern = String(field.constraints.pattern).slice(0, 200)
          return {
            id: field.key || \`field-\${index + 1}\`,
            name: field.name,
            label: field.label,
            controlType: field.controlType,
            required: Boolean(field.required),
            constraints,
            ...(field.options && field.options.length ? { options: field.options.slice(0, 200) } : {}),
            generator: {
              type: field.type,
              valid: true,
              ...(field.type === 'Cópia de outra coluna' && keys.has(field.ref) ? { ref: field.ref } : {}),
              ...(DATE.has(field.type) && keys.has(field.after) ? { after: field.after } : {}),
            },
            confidence: field.confidence,
            source: field.source,
            ...(field.hint ? { hint: field.hint } : {}),
          }
        }),
      },
    }
  }

  function encodePayload(payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload))
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
  }

  globalThis.TokiCapture = { CATALOG, GROUPS, normalize, ignoreReason, inferGenerator, foreignDocOf, linkDependencies, buildPayload, encodePayload, MAX_PARAM: 120000 }
})()
`;export{e as default};