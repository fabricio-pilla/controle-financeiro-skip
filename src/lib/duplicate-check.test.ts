import { describe, it, expect, vi, beforeEach } from 'vitest'
import { findDuplicateTransactions } from './duplicate-check'
import { skipCloud } from './skip-cloud'
import type { Transaction } from '@/types/database'

vi.mock('./skip-cloud', () => ({
  skipCloud: {
    getTransactions: vi.fn(),
  },
}))

const mkTx = (over: Partial<Transaction>): Transaction =>
  ({
    type: 'despesa',
    date: '2026-11-15',
    payment_date: '2026-11-20',
    amount: 100,
    account_id: 'acc1',
    ...over,
  }) as Transaction

const mockedGet = vi.mocked(skipCloud.getTransactions)

describe('findDuplicateTransactions — comparação pela data de COMPRA', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedGet.mockResolvedValue([])
  })

  it('alerta quando valor idêntico no mesmo dia de compra (mesmo com pagamento diferente)', async () => {
    mockedGet.mockResolvedValue([
      mkTx({ date: '2026-11-15', payment_date: '2026-12-20', amount: 100 }),
    ])
    const dups = await findDuplicateTransactions({
      companyId: 'c1',
      amount: 100,
      purchaseDate: '2026-11-15',
      type: 'despesa',
      accountId: 'acc1',
    })
    expect(dups).toHaveLength(1)
    expect(dups[0].purchaseDate).toBe('2026-11-15')
    expect(dups[0].amount).toBe(100)
  })

  it('não alerta quando a compra é em outro dia, mesmo que o pagamento caia no mesmo dia', async () => {
    mockedGet.mockResolvedValue([
      mkTx({ date: '2026-11-10', payment_date: '2026-11-20', amount: 100 }),
    ])
    const dups = await findDuplicateTransactions({
      companyId: 'c1',
      amount: 100,
      purchaseDate: '2026-11-20',
      type: 'despesa',
      accountId: 'acc1',
    })
    expect(dups).toHaveLength(0)
  })

  it('ignora valores diferentes, tipo diferente, conta diferente e o próprio registro em edição', async () => {
    mockedGet.mockResolvedValue([
      mkTx({ amount: 99.99, date: '2026-11-15' }),
      mkTx({ type: 'receita', date: '2026-11-15' }),
      mkTx({ account_id: 'acc2', date: '2026-11-15' }),
      mkTx({ id: 'self', date: '2026-11-15' }),
    ])
    const dups = await findDuplicateTransactions({
      companyId: 'c1',
      amount: 100,
      purchaseDate: '2026-11-15',
      type: 'despesa',
      accountId: 'acc1',
      excludeTransactionId: 'self',
    })
    expect(dups).toHaveLength(0)
  })

  it('consulta o servidor filtrando pela data de compra informada', async () => {
    await findDuplicateTransactions({
      companyId: 'c1',
      amount: 50,
      purchaseDate: '2026-11-15',
      type: 'despesa',
    })
    expect(mockedGet).toHaveBeenCalledWith('c1', {
      purchaseStartDate: '2026-11-15',
      purchaseEndDate: '2026-11-15',
    })
  })

  it('retorna vazio sem bloquear quando a busca no servidor falha (fail-open)', async () => {
    mockedGet.mockRejectedValue(new Error('rede caiu'))
    const dups = await findDuplicateTransactions({
      companyId: 'c1',
      amount: 100,
      purchaseDate: '2026-11-15',
      type: 'despesa',
      accountId: 'acc1',
    })
    expect(dups).toEqual([])
  })
})
