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
 *
 * Precedência máxima: quando o texto contém o nome COMPLETO de uma conta
 * (todas as suas palavras, incluindo as genéricas/stop-words, presentes como
 * palavras inteiras), essa conta vence qualquer outra cujo nome seja apenas
 * parte do dela (prefixo). Ex.: texto com "Neon Fabricio Crédito" escolhe a
 * conta "Neon Fabricio Crédito" mesmo que "Neon Fabricio" também exista.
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Verifica se o texto contém TODAS as palavras do nome como palavras inteiras
 * e consecutivas, na mesma ordem do nome (substring por limite de palavra).
 * Inclui as palavras genéricas/stop-words: "Neon Fabricio Crédito" no texto
 * casa a conta "Neon Fabricio Crédito", não apenas "Neon Fabricio".
 */
function containsFullName(normalizedText: string, fullName: string): boolean {
  if (fullName.length === 0) return false
  const escaped = escapeRegExp(fullName)
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?![a-z0-9])`).test(normalizedText)
}

/**
 * Encontra a conta mais bem suportada pelo texto, ou null.
 *
 * - Texto contendo o nome COMPLETO de uma conta tem precedência máxima; entre
 *   nomes completos presentes, vence o mais longo (o outro é só prefixo).
 * - Sem nome completo, vale a pontuação por tokens: nome completo (sem
 *   stop-words) aparecendo no texto vale muito mais que tokens soltos, e cada
 *   token distinto do nome encontrado no texto soma suporte.
 * - Empate (mesma pontuação) entre duas contas = ambíguo = null.
 */
export function matchAccountFromText(text: string, accounts: Account[]): Account | null {
  if (!text || !text.trim() || accounts.length === 0) return null

  const candidates = accounts.filter((a) => a.active !== false)
  if (candidates.length === 0) return null

  const normalizedText = stripAccents(text.toLowerCase())
  const textWords = new Set(tokenizeText(normalizedText))
  if (textWords.size === 0) return null

  const tokenized = candidates.map((account) => {
    const t = tokenizeAccount(account)
    return { ...t, fullMatch: containsFullName(normalizedText, t.fullName) }
  })

  // 1. Precedência máxima: nome completo presente no texto (substring).
  const fullMatches = tokenized.filter((t) => t.fullMatch)
  if (fullMatches.length > 0) {
    // Entre as contas cujo nome completo aparece no texto, vence o nome mais
    // longo: a conta cujo nome é prefixo do nome de outra presente no texto perde.
    const bestLength = Math.max(...fullMatches.map((t) => t.fullName.length))
    const top = fullMatches.filter((t) => t.fullName.length === bestLength)
    if (top.length > 1) return null
    return top[0].account
  }

  // 2. Sem nome completo no texto: pontuação por tokens distintivos.
  const scored: Array<{ account: Account; score: number }> = []

  for (const { account, tokens } of tokenized) {
    let score = 0

    // Nome completo (sem stopwords) aparece no texto, fora de palavra maior.
    if (tokens.length > 0) {
      const escaped = escapeRegExp(tokens.join(' '))
      if (new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(normalizedText)) {
        score += SCORE_FULL_NAME
      }
    }

    // Tokens do nome da conta presentes no texto (como palavra inteira).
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
