/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0071: Limpeza das duplicatas do "Seguro Vida" (valor antigo R$ 203,13).
 *
 * Contexto: a série recorrente "Seguro Vida" (Seguros) tem semente 5sjixiekwe6mlab
 * no valor CORRETO de R$ 265,80 (paga, set/2026, conta Santander Fabrício Crédito).
 * Uma geração de 08/11/2026 recriou a série com o valor ANTIGO R$ 203,13: de dez/2026
 * a nov/2027 cada mês passou a ter DUAS ocorrências na mesma conta (compra dia 17,
 * pagamento dia 18) — uma de 265,80 (criada 03/11, correta) e uma de 203,13 (criada
 * 08/11, duplicata).
 *
 * PASSO 1 — Apagar as ocorrências FUTURAS (data >= 01/12/2026) de "Seguro Vida"
 *   com valor 203,13. Só toca em registro NÃO pago; as ocorrências de 265,80,
 *   nov/2026 e todo o histórico pago ficam intactas.
 *
 * PASSO 2 — Defensiva/idempotência: desarmar (is_recurring=false, recurring=false,
 *   recurrence_type='', recurrence_period='') qualquer "Seguro Vida" de 203,13
 *   NÃO paga com data anterior ao corte que ainda tenha flags de recorrência,
 *   para que o gerador nunca mais a use como semente. (Hoje não existe nenhuma —
 *   o passo é no-op, mas torna a migration auto-curativa se reaparecer.)
 *
 * PASSO 3 — Recalcular o saldo das contas afetadas com a MESMA convenção do app
 *   (skipCloud.recomputeAccountsBalances: ignora pai consolidado de parcelamento;
 *   conta credito: despesa soma / receita subtrai; demais: receita soma / despesa
 *   subtrai).
 *
 * Idempotente: rodada uma segunda vez, não encontra nada a apagar nem a desarmar
 * e o recálculo de saldo chega ao mesmo valor.
 */

migrate(
  (app) => {
    console.log('[0071] Iniciando limpeza das duplicatas do Seguro Vida (203,13)...')

    const CUTOFF = '2026-12-01'
    const OLD_AMOUNT = 203.13

    function norm(t) {
      return String(t || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    }

    function isOldAmount(r) {
      const amt = Math.round((r.getFloat('amount') || 0) * 100) / 100
      return Math.abs(amt - OLD_AMOUNT) < 0.005
    }

    function isSeguroVida(r) {
      return norm(r.getString('description')) === 'seguro vida'
    }

    function dayOnly(d) {
      const s = String(d || '').trim()
      return s.length >= 10 ? s.substring(0, 10) : s
    }

    // ============ PASSO 1: apagar ocorrências futuras do valor antigo ============
    const all = app.findRecordsByFilter('transactions', '1 = 1', '+date', 0, 0)
    console.log('[0071] Total de transações carregadas: ' + all.length)

    const removed = new Set()
    const accountsTouched = new Set()
    for (const r of all) {
      if (!isSeguroVida(r)) continue
      if (!isOldAmount(r)) continue
      if (r.getBool('paid')) continue
      const d = dayOnly(r.getString('date'))
      if (!d || d < CUTOFF) continue
      accountsTouched.add(r.getString('account_id'))
      app.delete(r)
      removed.add(r.id)
      console.log('[0071] APAGADO: ' + r.id + ' | ' + d + ' | ' + r.getString('description'))
    }
    console.log('[0071] PASSO 1 concluído. Apagados: ' + removed.size)

    // ============ PASSO 2: desarmar sementes antigas remanescentes (defensiva) ============
    let disarmed = 0
    for (const r of all) {
      if (removed.has(r.id)) continue
      if (!isSeguroVida(r)) continue
      if (!isOldAmount(r)) continue
      if (r.getBool('paid')) continue
      const d = dayOnly(r.getString('date'))
      if (d && d >= CUTOFF) continue // já apagadas no passo 1
      const hasFlags =
        r.getBool('is_recurring') ||
        r.getBool('recurring') ||
        r.getString('recurrence_type') !== '' ||
        r.getString('recurrence_period') !== ''
      if (!hasFlags) continue
      r.set('is_recurring', false)
      r.set('recurring', false)
      r.set('recurrence_type', '')
      r.set('recurrence_period', '')
      app.save(r)
      disarmed++
      accountsTouched.add(r.getString('account_id'))
      console.log('[0071] DESARMADA semente antiga: ' + r.id + ' | ' + d)
    }
    console.log('[0071] PASSO 2 concluído. Sementes desarmadas: ' + disarmed)

    // ============ PASSO 3: recalcular saldo das contas afetadas ============
    // Mesma convenção do app (recomputeAccountsBalances no frontend).
    for (const accId of accountsTouched) {
      if (!accId) continue
      let acc = null
      try {
        acc = app.findRecordById('accounts', accId)
      } catch (_) {
        console.log('[0071] Conta ' + accId + ' não existe (ok).')
        continue
      }
      const txs = app.findRecordsByFilter('transactions', 'account_id = "' + accId + '"', '', 0, 0)
      let balance = 0
      for (const tx of txs) {
        const num = tx.getInt('installment_number')
        const tot = tx.getInt('installment_total')
        // Pai consolidado de parcelamento não entra no saldo (convenção do app)
        if ((num === 0 || num === undefined) && tot > 0) continue
        const amt = tx.getFloat('amount') || 0
        const type = tx.getString('type')
        if (acc.getString('type') === 'credito') {
          balance += type === 'despesa' ? amt : -amt
        } else {
          balance += type === 'receita' ? amt : -amt
        }
      }
      balance = Math.round(balance * 100) / 100
      acc.set('balance', balance)
      app.save(acc)
      console.log('[0071] Saldo recalculado para conta ' + acc.getString('name') + ': ' + balance)
    }

    console.log('[0071] Migração 0071 concluída.')
  },
  (app) => {
    console.log('[0071] Down: no-op (limpeza definitiva).')
  },
)
