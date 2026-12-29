import { describe, expect, it } from 'vitest'
import '../extension/infer.js'

type Meta = Record<string, unknown>
const T = (globalThis as unknown as { TokiCapture: {
  inferGenerator: (meta: Meta) => { type: string; confidence: number; source: string }
  linkDependencies: (fields: Meta[]) => Meta[]
} }).TokiCapture
const type = (meta: Meta) => T.inferGenerator({ type: 'text', controlType: 'text', ...meta }).type

describe('identificador · 3 juízes', () => {
  it('o rótulo vence o nome técnico, e o nome técnico vale pelo último pedaço', () => {
    expect(type({ label: 'Cidade', name: 'endereco_cidade' })).toBe('Cidade')
    expect(type({ label: 'Estado', name: 'billing_address_state' })).toBe('UF')
    expect(type({ label: 'Valor', name: 'cpf_valor' })).toBe('Valor monetário')
    expect(type({ label: 'Cidade de nascimento', name: 'cidade_nascimento' })).toBe('Cidade')
    expect(type({ name: 'cpfCliente' })).toBe('CPF')
    expect(type({ name: 'shipping.receiverName' })).toBe('Nome completo')
  })

  it('um pedaço técnico que sobra depois do reconhecido enfraquece a evidência', () => {
    expect(type({ label: 'Órgão emissor', name: 'rg_orgao' })).toBe('Texto curto')
    expect(type({ label: 'Ponto de referência', name: 'endereco_referencia' })).toBe('Texto curto')
  })

  it('o tipo específico absorve o geral', () => {
    expect(type({ label: 'Nome', name: 'customer.firstName' })).toBe('Nome')
  })

  it('juiz 2 lê máscara, pattern e caixa de 1 dígito', () => {
    expect(type({ label: 'Documento', placeholder: '000.000.000-00' })).toBe('CPF')
    expect(type({ placeholder: '00.000.000/0000-00' })).toBe('CNPJ')
    expect(type({ placeholder: '(00) 00000-0000' })).toBe('Telefone')
    expect(type({ constraints: { pattern: '\\d{5}-?\\d{3}' } })).toBe('CEP')
    expect(type({ label: 'Dígito 1', inputmode: 'numeric', constraints: { maxLength: 1 } })).toBe('Código OTP')
  })

  it('juiz 3 desempata pelo que cabe no campo', () => {
    const guess = T.inferGenerator({ type: 'checkbox', controlType: 'checkbox', label: 'Quero receber novidades por e-mail' })
    expect(guess.type).toBe('Booleano')
    expect(guess.source).toMatch(/desempate/)
    expect(type({ placeholder: 'nome@empresa.com' })).toBe('E-mail')
  })

  it('o texto de ajuda e os atributos de framework contam', () => {
    expect(type({ label: 'Documento', help: 'CPF, somente números', constraints: { maxLength: 11 } })).toBe('CPF')
    expect(type({ technical: ['cpf'] })).toBe('CPF')
    expect(type({ technical: ['input-telefone'] })).toBe('Telefone')
  })

  it('o campo antes da senha vira usuário quando nada o explicou', () => {
    const fields = [
      { key: 'a', label: 'Matrícula', name: 'matricula', controlType: 'text', type: 'Texto curto', confidence: 0.3 },
      { key: 'b', label: 'Senha', name: 'senha', controlType: 'password', type: 'Senha', confidence: 0.95 },
    ]
    expect(T.linkDependencies(fields)[0]).toMatchObject({ type: 'Usuário', source: 'campo antes da senha' })
  })
})
