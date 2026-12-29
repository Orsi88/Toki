// Dados de referência dos 27 estados: cidades de exemplo (capital primeiro), faixa de CEP (5 primeiros dígitos,
// Correios), DDDs em uso e região fiscal do CPF (9º dígito). Fonte única para geradores e validadores.
export type UfInfo = { cities: string[]; cep: [number, number]; ddd: number[]; fiscal: number }

export const UF_DATA: Record<string, UfInfo> = {
  AC: { cities: ['Rio Branco', 'Cruzeiro do Sul', 'Sena Madureira'], cep: [69900, 69999], ddd: [68], fiscal: 2 },
  AL: { cities: ['Maceió', 'Arapiraca', 'Palmeira dos Índios'], cep: [57000, 57999], ddd: [82], fiscal: 4 },
  AP: { cities: ['Macapá', 'Santana', 'Laranjal do Jari'], cep: [68900, 68999], ddd: [96], fiscal: 2 },
  AM: { cities: ['Manaus', 'Parintins', 'Itacoatiara'], cep: [69000, 69299], ddd: [92, 97], fiscal: 2 },
  BA: { cities: ['Salvador', 'Feira de Santana', 'Vitória da Conquista'], cep: [40000, 48999], ddd: [71, 73, 74, 75, 77], fiscal: 5 },
  CE: { cities: ['Fortaleza', 'Juazeiro do Norte', 'Sobral'], cep: [60000, 63999], ddd: [85, 88], fiscal: 3 },
  DF: { cities: ['Brasília', 'Taguatinga', 'Ceilândia'], cep: [70000, 72799], ddd: [61], fiscal: 1 },
  ES: { cities: ['Vitória', 'Vila Velha', 'Serra'], cep: [29000, 29999], ddd: [27, 28], fiscal: 7 },
  GO: { cities: ['Goiânia', 'Anápolis', 'Rio Verde'], cep: [74000, 76799], ddd: [62, 64], fiscal: 1 },
  MA: { cities: ['São Luís', 'Imperatriz', 'Caxias'], cep: [65000, 65999], ddd: [98, 99], fiscal: 3 },
  MT: { cities: ['Cuiabá', 'Várzea Grande', 'Rondonópolis'], cep: [78000, 78899], ddd: [65, 66], fiscal: 1 },
  MS: { cities: ['Campo Grande', 'Dourados', 'Três Lagoas'], cep: [79000, 79999], ddd: [67], fiscal: 1 },
  MG: { cities: ['Belo Horizonte', 'Uberlândia', 'Juiz de Fora'], cep: [30000, 39999], ddd: [31, 32, 33, 34, 35, 37, 38], fiscal: 6 },
  PA: { cities: ['Belém', 'Ananindeua', 'Santarém'], cep: [66000, 68899], ddd: [91, 93, 94], fiscal: 2 },
  PB: { cities: ['João Pessoa', 'Campina Grande', 'Patos'], cep: [58000, 58999], ddd: [83], fiscal: 4 },
  PR: { cities: ['Curitiba', 'Londrina', 'Maringá'], cep: [80000, 87999], ddd: [41, 42, 43, 44, 45, 46], fiscal: 9 },
  PE: { cities: ['Recife', 'Jaboatão dos Guararapes', 'Caruaru'], cep: [50000, 56999], ddd: [81, 87], fiscal: 4 },
  PI: { cities: ['Teresina', 'Parnaíba', 'Picos'], cep: [64000, 64999], ddd: [86, 89], fiscal: 3 },
  RJ: { cities: ['Rio de Janeiro', 'Niterói', 'Petrópolis'], cep: [20000, 28999], ddd: [21, 22, 24], fiscal: 7 },
  RN: { cities: ['Natal', 'Mossoró', 'Parnamirim'], cep: [59000, 59999], ddd: [84], fiscal: 4 },
  RS: { cities: ['Porto Alegre', 'Caxias do Sul', 'Pelotas'], cep: [90000, 99999], ddd: [51, 53, 54, 55], fiscal: 0 },
  RO: { cities: ['Porto Velho', 'Ji-Paraná', 'Ariquemes'], cep: [76800, 76999], ddd: [69], fiscal: 2 },
  RR: { cities: ['Boa Vista', 'Rorainópolis', 'Caracaraí'], cep: [69300, 69399], ddd: [95], fiscal: 2 },
  SC: { cities: ['Florianópolis', 'Joinville', 'Blumenau'], cep: [88000, 89999], ddd: [47, 48, 49], fiscal: 9 },
  SP: { cities: ['São Paulo', 'Campinas', 'Santos'], cep: [1000, 19999], ddd: [11, 12, 13, 14, 15, 16, 17, 18, 19], fiscal: 8 },
  SE: { cities: ['Aracaju', 'Nossa Senhora do Socorro', 'Lagarto'], cep: [49000, 49999], ddd: [79], fiscal: 5 },
  TO: { cities: ['Palmas', 'Araguaína', 'Gurupi'], cep: [77000, 77999], ddd: [63], fiscal: 1 },
}

export const UF_LIST = Object.keys(UF_DATA)

/**
 * RG no formato de SP (00.000.000-D): pesos 2 a 9 sobre os 8 dígitos, módulo 11, resto 10 vira X.
 * Não há regra nacional: cada UF emite o seu. Esta é a regra usual de SP, descrita por fontes não oficiais.
 */
export function rgDigit(base: string) {
  const rest = base.split('').reduce((sum, d, i) => sum + Number(d) * (i + 2), 0) % 11
  return rest === 10 ? 'X' : String(rest)
}

/**
 * CNH (registro nacional, 11 dígitos): 9 de base e 2 verificadores em módulo 11 (Res. CONTRAN 886/2021).
 * O DENATRAN não publica os pesos; este é o algoritmo dos validadores públicos.
 */
export function cnhDigits(base: string) {
  const d = base.split('').map(Number)
  let first = d.reduce((sum, n, i) => sum + n * (9 - i), 0) % 11
  let shift = 0
  if (first >= 10) { first = 0; shift = 2 }
  let second = (d.reduce((sum, n, i) => sum + n * (i + 1), 0) % 11) - shift
  if (second < 0) second += 11
  if (second >= 10) second = 0
  return `${first}${second}`
}

export const PASSWORD_RULES: [string, RegExp][] = [
  ['Maiúscula', /[A-Z]/], ['Minúscula', /[a-z]/], ['Número', /\d/], ['Símbolo', /[^A-Za-z0-9\s]/],
]
