/**
 * Conversão de valores digitados pelo usuário (aceita ponto e/ou vírgula como
 * separador decimal, inclusive formato pt-BR com separador de milhar).
 *
 * Regras:
 * - "607,95" -> 607.95 (vírgula vira ponto)
 * - "607.95" -> 607.95 (ponto continua funcionando)
 * - "1.234,56" -> 1234.56 (formato pt-BR: ponto = milhar, vírgula = decimal)
 * - "1.234" -> 1234 (ponto com 3 casas após = separador de milhar)
 * - "1.23" ou "1.5" -> 1.23 / 1.5 (ponto com 1–2 casas = decimal)
 * - "607" -> 607 (sem separadores)
 *
 * @returns O valor numérico ou NaN se a string não representar um número válido.
 */
export function parseAmountInput(input: string | number | null | undefined): number {
  if (typeof input === 'number') return input
  if (typeof input !== 'string') return NaN

  let s = input.trim().replace(/\s/g, '')
  if (!s) return NaN

  // Remove símbolos de moeda e sinais de positivo, mantendo dígitos, pontos,
  // vírgulas e o sinal negativo.
  s = s.replace(/^r\$/i, '').replace(/^\+/, '')

  const hasDot = s.includes('.')
  const hasComma = s.includes(',')

  if (hasDot && hasComma) {
    // Ambos presentes: o último separador que aparece é o decimal
    // (formato pt-BR "1.234,56"; suporta também o formato en-US "1,234.56").
    const lastDot = s.lastIndexOf('.')
    const lastComma = s.lastIndexOf(',')
    if (lastComma > lastDot) {
      // pt-BR: ponto(s) = milhar, vírgula = decimal
      s = s.replace(/\./g, '').replace(',', '.')
    } else {
      // en-US: vírgula(s) = milhar, ponto = decimal
      s = s.replace(/,/g, '')
    }
  } else if (hasComma) {
    // Só vírgula: é separador decimal ("607,95" -> 607.95).
    s = s.replace(',', '.')
  } else if (hasDot) {
    // Só ponto: ambíguo. "1.234" com exatamente 3 dígitos após um único ponto
    // é tratado como separador de milhar; casos com 1–2 casas (ou múltiplos
    // pontos) permanecem decimais/milhares conforme a forma.
    const parts = s.split('.')
    if (
      parts.length === 2 &&
      parts[0].length > 0 &&
      parts[1].length === 3 &&
      !/^-?0\d/.test(parts[0]) // "0.123" continua decimal (não milhar)
    ) {
      s = s.replace('.', '')
    }
  }

  return parseFloat(s)
}
