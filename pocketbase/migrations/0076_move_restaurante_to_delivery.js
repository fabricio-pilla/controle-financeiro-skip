/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0076: Mover todos os lançamentos da subcategoria "Restaurante"
 * (categoria "Família") para a subcategoria "Delivery" (mesma categoria).
 *
 * Precedente: migrations 0072/0075 — mesmo padrão:
 *   - Localiza as subcategorias "Restaurante" e "Delivery" pelo NOME
 *     (case/acento-insensível) dentro da categoria "Família" — sem id fixo.
 *   - Atualiza TODAS as transações com subcategory_id = "Restaurante":
 *     parcelas futuras, ocorrências recorrentes geradas e transações-mãe
 *     (parent_transaction_id) — basta filtrar pelo campo subcategory_id,
 *     que cobre tudo. Só salva registros que de fato mudam (idempotente).
 *   - NÃO apaga a subcategoria "Restaurante": ela continua existindo e
 *     selecionável nos modais — apenas fica sem transações.
 *   - Sem recálculo de saldo: mover entre subcategorias da MESMA categoria
 *     não altera valores de conta/saldo (padrão das migrations 0072/0075,
 *     que também só reclassificam).
 *
 * Idempotente: em banco vazio não encontra as subcategorias — no-op.
 * Re-execução: transações já movidas apontam para "Delivery" e não são
 * tocadas de novo.
 */
migrate(
  (app) => {
    console.log('[0076] Movendo lançamentos "Restaurante" -> "Delivery" (Família)...')

    function norm(t) {
      return String(t || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    }

    // ============ PASSO 0: localizar a categoria "Família" ============
    let cat = null
    try {
      cat = app.findFirstRecordByFilter('categories', 'name = "Família"')
    } catch (_) {
      try {
        cat = app.findFirstRecordByFilter('categories', 'name = "Familia"')
      } catch (_e) {
        cat = null
      }
    }
    if (!cat) {
      console.log('[0076] Categoria "Família" não existe — no-op (banco sem seed).')
      return
    }
    const CAT_ID = cat.id
    console.log('[0076] Categoria Família: ' + CAT_ID)

    // ============ PASSO 1: localizar as subcategorias pelo nome ============
    const subs = app.findRecordsByFilter(
      'subcategories',
      'category_id = "' + CAT_ID + '"',
      '',
      0,
      0,
    )

    // Lookup com Map (nunca objeto {} indexado por variável)
    const byNormName = new Map()
    for (const s of subs) {
      byNormName.set(norm(s.getString('name')), s)
    }

    const restSub = byNormName.get('restaurante') || null
    const deliSub = byNormName.get('delivery') || null

    if (!restSub) {
      console.log('[0076] Subcategoria "Restaurante" (Família) não existe — no-op.')
      return
    }
    if (!deliSub) {
      console.log('[0076] Subcategoria "Delivery" (Família) não existe — no-op.')
      return
    }
    if (restSub.id === deliSub.id) {
      console.log('[0076] "Restaurante" e "Delivery" são o mesmo registro — no-op.')
      return
    }
    console.log('[0076] Subcategorias: Restaurante=' + restSub.id + ' | Delivery=' + deliSub.id)

    // ============ PASSO 2: mover TODAS as transações de Restaurante p/ Delivery ============
    const txs = app.findRecordsByFilter(
      'transactions',
      'subcategory_id = "' + restSub.id + '"',
      '',
      0,
      0,
    )
    console.log('[0076] Transações com subcategory_id = Restaurante: ' + txs.length)

    // Índice de ids das transações a mover (Map), para log de mães/parcelas
    const txIds = new Map()
    for (const r of txs) {
      txIds.set(r.id, true)
    }

    let moved = 0
    for (const r of txs) {
      const current = r.getString('subcategory_id') || ''
      if (current !== restSub.id) continue // defesa extra: só o que de fato muda
      if (current === deliSub.id) continue // idempotência
      r.set('subcategory_id', deliSub.id)
      app.save(r)
      moved++
      if (moved <= 5) {
        console.log(
          '[0076] MOVIDO: ' +
            r.id +
            ' | ' +
            r.getString('description') +
            (r.getString('parent_transaction_id')
              ? ' (filha de ' + r.getString('parent_transaction_id') + ')'
              : ''),
        )
      }
    }
    console.log('[0076] Transações movidas para "Delivery": ' + moved)

    // ============ PASSO 3: verificação ============
    let remaining = 0
    try {
      const left = app.findRecordsByFilter(
        'transactions',
        'subcategory_id = "' + restSub.id + '"',
        '',
        0,
        0,
      )
      remaining = left.length
    } catch (_e) {
      remaining = -1
    }
    console.log('[0076] Transações restantes em "Restaurante": ' + remaining)
    if (remaining > 0) {
      throw new Error('[0076] Falhou: ' + remaining + ' transações ainda em "Restaurante".')
    }
    console.log('[0076] Migração 0076 concluída.')
  },
  (app) => {
    console.log('[0076] Down: no-op (movimentação definitiva).')
  },
)
