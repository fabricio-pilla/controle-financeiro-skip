import { describe, it, expect } from 'vitest'
import { parseAmountInput } from './parse-amount-input'

describe('parseAmountInput', () => {
  it('converte vírgula decimal (607,95 -> 607.95)', () => {
    expect(parseAmountInput('607,95')).toBe(607.95)
  })

  it('mantém ponto decimal (607.95 -> 607.95)', () => {
    expect(parseAmountInput('607.95')).toBe(607.95)
  })

  it('converte formato pt-BR com milhar (1.234,56 -> 1234.56)', () => {
    expect(parseAmountInput('1.234,56')).toBe(1234.56)
  })

  it('trata ponto com 3 casas como milhar (1.234 -> 1234)', () => {
    expect(parseAmountInput('1.234')).toBe(1234)
  })

  it('trata ponto com 1-2 casas como decimal (1.5 -> 1.5, 1.23 -> 1.23)', () => {
    expect(parseAmountInput('1.5')).toBe(1.5)
    expect(parseAmountInput('1.23')).toBe(1.23)
  })

  it('não trata 0.123 como milhar (mantém decimal)', () => {
    expect(parseAmountInput('0.123')).toBe(0.123)
  })

  it('trata múltiplos pontos como milhares (1.234.567 -> 1234567)', () => {
    expect(parseAmountInput('1.234.567')).toBe(1234567)
  })

  it('ignora separadores de milhar com vírgula en-US (1,234.56 -> 1234.56)', () => {
    expect(parseAmountInput('1,234.56')).toBe(1234.56)
  })

  it('remove símbolo de moeda e espaços (R$ 1.234,56 -> 1234.56)', () => {
    expect(parseAmountInput('R$ 1.234,56')).toBe(1234.56)
    expect(parseAmountInput(' 607,95 ')).toBe(607.95)
  })

  it('mantém negativos e converte inteiros', () => {
    expect(parseAmountInput('-12,5')).toBe(-12.5)
    expect(parseAmountInput('607')).toBe(607)
    expect(parseAmountInput(42)).toBe(42)
  })

  it('retorna NaN para entradas inválidas ou vazias', () => {
    expect(parseAmountInput('')).toBeNaN()
    expect(parseAmountInput('   ')).toBeNaN()
    expect(parseAmountInput('abc')).toBeNaN()
    expect(parseAmountInput('R$')).toBeNaN()
    expect(parseAmountInput(null)).toBeNaN()
    expect(parseAmountInput(undefined)).toBeNaN()
  })

  it('lida com casos da prática do app', () => {
    expect(parseAmountInput('25,90')).toBe(25.9)
    expect(parseAmountInput('8000,00')).toBe(8000)
    expect(parseAmountInput('39,90')).toBe(39.9)
    expect(parseAmountInput('20000,00')).toBe(20000)
  })
})
