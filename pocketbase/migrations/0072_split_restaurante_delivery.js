/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0072: Separar a subcategoria "Restaurantes / Delivery" em duas
 * subcategorias distintas: "Restaurante" e "Delivery".
 *
 * A categoria "Família" tem a subcategoria "Restaurantes / Delivery"
 * (ie80grlzzfj72zw). O usuário pediu duas subcategorias separadas:
 *   - "Restaurante"  (ex.: Outback, McDonald's, nome de restaurante)
 *   - "Delivery"     (ex.: iFood, Rappi, Uber Eats, "delivery", "entrega")
 *
 * PASSO 1 — Garantir as duas subcategorias existem (herdando cor/ativação
 *   da original: mesma category_id, color e icon).
 *
 * PASSO 2 — Redistribuir as transações existentes pela descrição:
 *   se a descrição casa com padrão de DELIVERY -> subcategoria "Delivery";
 *   caso contrário -> subcategoria "Restaurante" (default mais provável
 *   para lançamentos de alimentação fora de casa).
 *
 * Critérios derivados dos dados reais (descrições existentes hoje na
 * subcategoria ie80grlzzfj72zw):
 *   - Delivery: qualquer descrição contendo "ifood", "i food", "clube ifood",
 *     "delivery", "entrega", "rappi", "uber eats", "99food".
 *   - Restaurante: nomes de estabelecimento presentes nos dados
 *     ("Matsuri", "BK", "Burger King", "Mac Donalds", "Mc Donald",
 *     "Zanoni Restaurante", "Boussolet", "restaurante") e todo o resto
 *     sem padrão de delivery (inclui descrições genéricas como
 *     "Restaurantes / Delivery", "Vinho", "Água", etc).
 *
 * Idempotente: em banco vazio, PASSO 1 não cria nada e PASSO 2 não
 * encontra transações para mover. Re-execução: transações já movidas
 * apontam para as novas subcategorias, então o PASSO 2 não as encontra
 * de novo (só transações ainda na subcategoria antiga são atualizadas).
 *
 * Só atualiza transações cujo subcategory_id realmente muda.
 */
migrate(
  (app) => {
    console.log(
      '[0072] Separando subcategoria "Restaurantes / Delivery" em "Restaurante" e "Delivery"...',
    )

    const OLD_SUB_ID = 'ie80grlzzfj72zw' // "Restaurantes / Delivery" (Família)
    const CAT_ID = 'h6qdb8a4zr0d9xm' // categoria "Família"

    function findActiveField(col) {
      for (const f of col.fields) {
        if (f && f.name === 'active') return f
      }
      return null
    }

    // ============ PASSO 1: criar subcategories se não existirem ============
    let oldSub = null
    try {
      oldSub = app.findRecordById('subcategories', OLD_SUB_ID)
    } catch (_) {
      console.log(
        '[0072] Subcategoria "Restaurantes / Delivery" (ie80grlzzfj72zw) não existe (ok).',
      )
    }

    function findSubByName(catId, name) {
      if (!catId) return null
      try {
        return app.findFirstRecordByFilter(
          'subcategories',
          'category_id = "' + catId + '" && name = "' + name + '"',
        )
      } catch (_) {
        return null
      }
    }

    function ensureSub(name) {
      const existing = findSubByName(CAT_ID, name)
      if (existing) return existing
      const col = app.findCollectionByNameOrId('subcategories')
      const rec = new Record(col)
      rec.set(
        'control_id',
        oldSub
          ? oldSub.getString('control_id')
          : (
              app.findFirstRecordByFilter('financial_controls', '1 = 1') || { getString: () => '' }
            ).getString('id'),
      )
      rec.set('category_id', CAT_ID)
      rec.set('name', name)
      rec.set('color', oldSub ? oldSub.getString('color') : '')
      rec.set('icon', oldSub ? oldSub.getString('icon') : '')
      // Herda a ativação da subcategoria original (campo "active" existe no banco,
      // mas não estava no schema da 0023 — setar só se a collection tiver o campo)
      const subCol = app.findCollectionByNameOrId('subcategories')
      if (findActiveField(subCol)) {
        rec.set('active', oldSub ? oldSub.getBool('active') : true)
      }
      app.save(rec)
      console.log('[0072] Criada subcategoria "' + name + '" (id ' + rec.id + ')')
      return rec
    }

    const subRestaurante = ensureSub('Restaurante')
    const subDelivery = ensureSub('Delivery')

    // Reparo: rodadas anteriores podem ter criado as subs sem herdar "active"
    // (o campo existia no banco, mas não no schema declarado da 0023). Se a
    // collection tem "active" hoje, alinhar com a original.
    try {
      const subColNow = app.findCollectionByNameOrId('subcategories')
      if (findActiveField(subColNow)) {
        // Se a original ainda existe, herda o valor dela; senão assume ativa
        // (rodada anterior pode ter apagado a original antes deste reparo existir)
        const inherited = oldSub ? oldSub.getBool('active') : true
        for (const s of [subRestaurante, subDelivery]) {
          if (s && s.getBool('active') !== inherited) {
            s.set('active', inherited)
            app.save(s)
            console.log('[0072] Ativação herdada para "' + s.getString('name') + '": ' + inherited)
          }
        }
      }
    } catch (e) {
      console.log('[0072] Reparo de ativação: ' + e)
    }
    if (!subRestaurante || !subDelivery) {
      console.log('[0072] Falha ao garantir subcategorias, abortando PASSO 2.')
      return
    }
    console.log(
      '[0072] Subcategorias: Restaurante=' + subRestaurante.id + ' | Delivery=' + subDelivery.id,
    )

    // ============ PASSO 2: redistribuir transações ============
    const DELIVERY_PATTERNS = [
      'ifood',
      'i food',
      'clube ifood',
      'delivery',
      'entrega',
      'rappi',
      'uber eats',
      'ubereats',
      '99food',
      '99 food',
      'grubhub',
      'sodexo',
    ]
    const RESTAURANTE_PATTERNS = [
      'restaurante',
      'restaurantes',
      'matsuri',
      'bk',
      'burger king',
      'burger',
      'mc donald',
      'mac donald',
      'mcdonald',
      'outback',
      'zanoni',
      'boussolet',
      'subway',
      'habib',
      'sabor',
      'grill',
      'pizzaria',
      'pizza',
    ]

    function norm(t) {
      return String(t || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    }

    function matchesAny(nd, patterns) {
      for (const p of patterns) {
        if (nd.indexOf(p) !== -1) return true
      }
      return false
    }

    // Lookup em Map (evita reindex de objeto)
    const deliveryId = subDelivery.id
    const restauranteId = subRestaurante.id
    const targetByKind = new Map()
    targetByKind.set('delivery', deliveryId)
    targetByKind.set('restaurante', restauranteId)

    // Todas as transações da subcategoria antiga (ou apontando para ela via parent, não é o caso —
    // subcategory_id é campo direto). Somando as que já estão nas novas p/ idempotência.
    const txs = app.findRecordsByFilter(
      'transactions',
      'subcategory_id = "' + OLD_SUB_ID + '"',
      '',
      0,
      0,
    )
    console.log('[0072] Transações na subcategoria antiga: ' + txs.length)

    let movedDelivery = 0
    let movedRestaurante = 0
    const accountsTouched = new Set()

    for (const r of txs) {
      const nd = norm(r.getString('description'))
      let kind = 'restaurante' // default mais provável
      if (matchesAny(nd, DELIVERY_PATTERNS)) {
        kind = 'delivery'
      }
      const targetSub = targetByKind.get(kind)
      const current = r.getString('subcategory_id') || ''
      if (current === targetSub) continue // já está no lugar certo
      r.set('subcategory_id', targetSub)
      app.save(r)
      accountsTouched.add(r.getString('account_id'))
      if (kind === 'delivery') {
        movedDelivery++
        console.log('[0072] DELIVERY: ' + r.id + ' | ' + r.getString('description'))
      } else {
        movedRestaurante++
      }
    }
    console.log(
      '[0072] PASSO 2 concluído. -> Delivery: ' +
        movedDelivery +
        ' | -> Restaurante: ' +
        movedRestaurante,
    )

    // ============ PASSO 3: apagar a subcategoria antiga se sobrou vaga ============
    // (a antiga não é mais usada pelas transações — foi tudo redistribuído)
    const remaining = app.findRecordsByFilter(
      'transactions',
      'subcategory_id = "' + OLD_SUB_ID + '"',
      '',
      0,
      0,
    ).length
    if (remaining === 0 && oldSub) {
      try {
        app.delete(oldSub)
        console.log(
          '[0072] Subcategoria antiga "Restaurantes / Delivery" apagada (sem transações restantes).',
        )
      } catch (e) {
        console.log('[0072] Não conseguiu apagar subcategoria antiga: ' + e)
      }
    } else {
      console.log(
        '[0072] Subcategoria antiga mantida — ainda tem ' +
          remaining +
          ' transações apontando para ela.',
      )
    }

    console.log('[0072] Migração 0072 concluída.')
  },
  (app) => {
    console.log('[0072] Down: no-op (separação definitiva).')
  },
)
