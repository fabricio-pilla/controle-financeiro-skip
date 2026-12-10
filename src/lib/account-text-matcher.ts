import type { Account } from '@/types/database'
import { stripAccents } from '@/lib/nlp-parser'

/**
 * Pré-seleção de conta/cartão no lançamento com IA.
 *
 * Quando o texto digitado pelo usuário menciona o nome de uma conta cadastrada
 * (ou parte dele, tolerando acento e caixa), a conta correspondente é sugerida
 * para pré-seleção no modal. Caso nenhuma conta case — ou caso o trecho casa
 * igualmente bem com mais de uma conta (ambíguo) — retorna null e a escolha
 * fica manual.
 */

/** Menor token considerado na divisão de um nome de conta (evita ruído). */
const MIN_TOKEN_LENGTH = 3

/** Pontuação de um nome completo de conta aparecendo no texto. */
const SCORE_FULL_NAME = 100
/** Pontuação por token do nome que casou com o texto. */
const SCORE_TOKEN = 10

interface TokenizedAccount {
  account: Account
  /** Nome completo normalizado (sem acento, minúsculo). */
  fullName: string
  /** Tokens do nome normalizado, sem stopwords. */
  tokens: string[]
}

const STOP_TOKENS = new Set([
  'credito',
  'debito',
  'conta',
  'cartao',
  'corrente',
  'poupanca',
  'dinheiro',
  'carteira',
  'pix',
  'principal',
  'conjunta',
  'the',
  'de',
  'do',
  'da',
  'e',
])

function tokenizeAccount(account: Account): TokenizedAccount {
  const fullName = stripAccents(account.name.toLowerCase())
  const tokens = fullName
    .split(/[\s/&+-]+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= MIN_TOKEN_LENGTH && !STOP_TOKENS.has(t))
  return { account, fullName, tokens }
}

/** Texto entre separadores de palavra (letras, acentos normalizados já removidos, dígitos). */
const WORD_REGEX = /[a-z0-9]+/g

function tokenizeText(normalizedText: string): string[] {
  return normalizedText.match(WORD_REGEX) || []
}

/**
 * Encontra a conta mais bem suportada pelo texto, ou null.
 *
 * - Nome completo da conta aparecendo no texto vale muito mais que tokens soltos.
 * - Cada token distinto do nome encontrado no texto soma suporte.
 * - Empate (mesma pontuação) entre duas contas = ambíguo = null.
 */
export function matchAccountFromText(text: string, accounts: Account[]): Account | null {
  if (!text || !text.trim() || accounts.length === 0) return null

  const candidates = accounts.filter((a) => a.active !== false)
  if (candidates.length === 0) return null

  const normalizedText = stripAccents(text.toLowerCase())
  const textWords = new Set(tokenizeText(normalizedText))
  if (textWords.size === 0) return null

  const scored: Array<{ account: Account; score: number }> = []

  for (const account of candidates) {
    const { fullName, tokens } = tokenizeAccount(account)
    let score = 0

    // 1. Nome completo da conta aparece no texto (fora de palavra maior)
    if (fullName.length > 0) {
      const escaped = fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(normalizedText)) {
        score += SCORE_FULL_NAME
      }
    }

    // 2. Tokens do nome da conta presentes no texto (como palavra inteira)
    const matchedTokens = new Set(tokens.filter((tok) => textWords.has(tok)))
    if (matchedTokens.size > 0) {
      score += matchedTokens.size * SCORE_TOKEN
      // Bônus se TODOS os tokens distintivos do nome casaram
      if (tokens.length > 0 && matchedTokens.size === tokens.length) {
        score += SCORE_TOKEN
      }
    }

    if (score > 0) {
      scored.push({ account, score })
    }
  }

  if (scored.length === 0) return null

  const best = Math.max(...scored.map((s) => s.score))
  const top = scored.filter((s) => s.score === best)
  // Ambíguo: duas ou mais contas casam igualmente bem -> deixar a escolha manual
  if (top.length > 1) return null
  return top[0].account
}
