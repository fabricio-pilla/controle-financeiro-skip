/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 0075: Criar a subcategoria "Clube" dentro da categoria "Família"
 * e mover para ela todos os lançamentos cuja descrição contém "Country Club".
 *
 * Precedente: migration 0072 (separação Restaurante/Delivery) — mesmo padrão:
 *   - PASSO 1: garantir a subcategoria existe (idempotente: procura por
 *     name + category_id; se achar, reusa; se achar inativa, reativa).
 *     Herda color/icon/active da subcategoria de origem dos lançamentos
 *     ("Lazer", 9femmjoozbninta) — igual às irmãs da categoria Família —
 *     com fallback para a categoria.
 *   - PASSO 2: redistribuir as transações pela descrição
 *     (case-insensitive: "Country Club", "Country club fabricio", ...).
 *     Só atualiza registros cujo subcategory_id realmente muda.
 *
 * Idempotente: em banco vazio não encontra a categoria "Família" nem
 * transações "Country Club" — no-op. Re-execução: transações já movidas
 * apontam para "Clube" e não são tocadas de novo.
 *
 * A subcategoria de origem ("Lazer") NÃO é apagada: outras transações
 * continuam nela.
 */
migrate(
  (app) => {
    console.log('[0075] Criando subcategoria "Clube" (Família) e movendo "Country Club"...')

    const ORIGIN_SUB_ID = '9femmjoozbninta' // "Lazer" (Família) — onde os Country Club estão hoje

    function findActiveField(col) {
      for (const f of col.fields) {
        if (f && f.name === 'active') return f
      }
      return null
    }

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
      // Fallback defensivo: categoria conhecida da 0072
      try {
        cat = app.findRecordById('categories', 'h6qdb8a4zr0d9xm')
      } catch (_e) {
        cat = null
      }
    }
    if (!cat) {
      console.log('[0075] Categoria "Família" não existe — no-op (banco sem seed).')
      return
    }
    const CAT_ID = cat.id
    console.log('[0075] Categoria Família: ' + CAT_ID)

    // Subcategoria de origem (para herdar color/icon/active) — pode não existir
    let originSub = null
    try {
      originSub = app.findRecordById('subcategories', ORIGIN_SUB_ID)
    } catch (_) {
      originSub = null
    }

    // ============ PASSO 1: garantir a subcategoria "Clube" ============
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

    function hasSubWithName(catId, name) {
      try {
        const rows = app.findRecordsByFilter(
          'subcategories',
          'category_id = "' + catId + '" && name = "' + name + '"',
          '',
          1,
          0,
        )
        return rows.length > 0
      } catch (_) {
        return false
      }
    }

    let subClube = findSubByName(CAT_ID, 'Clube')
    if (subClube) {
      console.log('[0075] Subcategoria "Clube" já existe (id ' + subClube.id + ') — reutilizando.')
      // Reativa se estiver inativa
      const subCol = app.findCollectionByNameOrId('subcategories')
      if (findActiveField(subCol) && !subClube.getBool('active')) {
        subClube.set('active', true)
        app.save(subClube)
        console.log('[0075] Subcategoria "Clube" reativada.')
      }
    } else if (!hasSubWithName(CAT_ID, 'Clube')) {
      const col = app.findCollectionByNameOrId('subcategories')
      const rec = new Record(col)
      rec.set('control_id', cat.getString('control_id'))
      rec.set('category_id', CAT_ID)
      rec.set('name', 'Clube')
      // Herda cor/ícone da subcategoria de origem (igual às irmãs da Família);
      // sem origem, herda da categoria
      rec.set('color', originSub ? originSub.getString('color') : cat.getString('color'))
      rec.set('icon', originSub ? originSub.getString('icon') : cat.getString('icon'))
      const subCol = app.findCollectionByNameOrId('subcategories')
      if (findActiveField(subCol)) {
        rec.set('active', true)
      }
      app.save(rec)
      subClube = rec
      console.log('[0075] Criada subcategoria "Clube" (id ' + rec.id + ')')
    }
    if (!subClube) {
      console.log('[0075] Falha ao garantir a subcategoria "Clube", abortando PASSO 2.')
      return
    }
    const clubSubId = subClube.id

    // ============ PASSO 2: mover transações "Country Club" ============
    const txs = app.findRecordsByFilter('transactions', 'description ~ "country club"', '', 0, 0)
    console.log('[0075] Transações com "Country Club" na descrição: ' + txs.length)

    let moved = 0
    for (const r of txs) {
      // Confirmação case/acento-insensível em JS (o filtro ~ já é LIKE, mas garantimos)
      if (norm(r.getString('description')).indexOf('country club') === -1) continue
      const current = r.getString('subcategory_id') || ''
      if (current === clubSubId) continue // já está no lugar certo
      r.set('subcategory_id', clubSubId)
      app.save(r)
      moved++
      if (moved <= 5) console.log('[0075] MOVIDO: ' + r.id + ' | ' + r.getString('description'))
    }
    console.log('[0075] PASSO 2 concluído. Transações movidas para "Clube": ' + moved)
    console.log('[0075] Migração 0075 concluída.')
  },
  (app) => {
    console.log('[0075] Down: no-op (movimentação definitiva).')
  },
)
