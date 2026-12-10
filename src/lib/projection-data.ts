import type { Category, Transaction } from '@/types/database'
import {
  isInstallmentTransaction,
  isParentTransaction,
  isRecurringTransaction,
} from '@/lib/transaction-propagation'
import {
  DEFAULT_SCENARIO_ADJUSTMENTS,
  SCENARIO_IDS,
  type ProjectionTx,
  type ScenarioAdjustments,
} from '@/lib/projection'

const MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]
const STORAGE_KEY = 'projecao:cenarios'
const ADJUSTMENT_MIN = -100
const ADJUSTMENT_MAX = 300

const pad = (n: number) => String(n).padStart(2, '0')

/** Data local de hoje em YYYY-MM-DD (recalculada a cada montagem da tela). */
export function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "2026-03" → "mar/26" */
export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-')
  return `${MONTH_SHORT[Number(m) - 1] ?? m}/${y.slice(2)}`
}

/**
 * Converte lançamentos do banco em despesas normalizadas para o motor.
 * Usa a data de COMPRA (campo date) como competência; transações-pai de parcelamento
 * são excluídas (as parcelas filhas já representam o valor).
 */
export function toProjectionTxs(txs: Transaction[], categories: Category[]): ProjectionTx[] {
  const catMap = new Map<string, Category>()
  for (const c of categories) catMap.set(c.id, c)
  const out: ProjectionTx[] = []
  for (const t of txs) {
    if (t.type !== 'despesa') continue
    if (isParentTransaction(t)) continue
    const date = (t.date || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const isInstallment = isInstallmentTransaction(t)
    const isRecurring = !isInstallment && isRecurringTransaction(t)
    const cat = catMap.get(t.category_id)
    const seriesRoot =
      t.parent_transaction_id && t.parent_transaction_id !== t.id ? t.parent_transaction_id : t.id
    out.push({
      date,
      amount: Number(t.amount) || 0,
      categoryId: t.category_id || '',
      category: cat?.name ?? 'Sem categoria',
      categoryColor: cat?.color || '#94a3b8',
      isRecurring,
      isInstallment,
      seriesKey: isRecurring ? seriesRoot : '',
    })
  }
  return out
}

function isValidAdjustment(n: number): boolean {
  return Number.isFinite(n) && n >= ADJUSTMENT_MIN && n <= ADJUSTMENT_MAX
}

/** Lê os percentuais de cenário salvos neste navegador (valores inválidos caem no padrão). */
export function readStoredAdjustments(): ScenarioAdjustments {
  const out: ScenarioAdjustments = { ...DEFAULT_SCENARIO_ADJUSTMENTS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return out
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    for (const id of SCENARIO_IDS) {
      const v = Number(parsed?.[id])
      if (isValidAdjustment(v)) out[id] = v
    }
  } catch {
    // localStorage indisponível ou JSON corrompido: usa o padrão
  }
  return out
}

export function writeStoredAdjustments(adjustments: ScenarioAdjustments): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(adjustments))
  } catch {
    // sem persistência: a sessão atual continua funcionando
  }
}

export { isValidAdjustment }
