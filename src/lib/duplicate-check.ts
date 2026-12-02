import { Transaction, TransactionType } from '@/types/database'
import { skipCloud } from '@/lib/skip-cloud'

export interface DuplicateCandidate {
  id: string
  description: string
  amount: number
  /** "YYYY-MM-DD" — data de COMPRA do lançamento existente */
  purchaseDate: string
  accountName?: string
}

/**
 * Busca no SERVIDOR lançamentos que já existem com valor idêntico (mesmos centavos)
 * na mesma data de COMPRA (campo date), do mesmo tipo e da mesma conta.
 * Busca server-side para alcançar meses não carregados no cache local.
 */
export async function findDuplicateTransactions(params: {
  companyId: string
  amount: number
  /** "YYYY-MM-DD" — data de compra do novo lançamento */
  purchaseDate: string
  type: TransactionType
  accountId?: string
  /** Ignorar o próprio registro em edições */
  excludeTransactionId?: string
}): Promise<DuplicateCandidate[]> {
  const { companyId, amount, purchaseDate, type, accountId, excludeTransactionId } = params

  if (!companyId || !purchaseDate || !Number.isFinite(amount)) return []

  // Valor idêntico em centavos: comparação exata com 2 casas
  const exactAmount = Math.round(Number(amount) * 100) / 100
  if (!Number.isFinite(exactAmount) || exactAmount <= 0) return []

  // Mesma data de COMPRA (campo date) — o alerta de duplicado compara a compra, não o pagamento
  const candidates = await skipCloud.getTransactions(companyId, {
    purchaseStartDate: purchaseDate,
    purchaseEndDate: purchaseDate,
  })

  return candidates
    .filter((t) => {
      if (excludeTransactionId && t.id === excludeTransactionId) return false
      if (t.type !== type) return false
      // Mesma conta (quando fornecida)
      if (accountId && t.account_id && t.account_id !== accountId) return false
      // Reforço: a data de compra do existente tem que ser o próprio dia comparado
      const buyDate = (t.date || '').substring(0, 10)
      if (!buyDate || buyDate !== purchaseDate.substring(0, 10)) return false
      const txAmount = Math.round(Number(t.amount) * 100) / 100
      return Math.abs(txAmount - exactAmount) < 0.005
    })
    .map((t) => ({
      id: t.id,
      description: t.description || '',
      amount: Math.round(Number(t.amount) * 100) / 100,
      purchaseDate: (t.date || purchaseDate).substring(0, 10),
      accountName: t.account?.name,
    }))
}
