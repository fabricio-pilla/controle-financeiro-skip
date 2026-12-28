migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('kanban_cards')

    // 1) Novos campos (idempotente: só adiciona se ainda não existirem)
    if (!col.fields.getByName('responsible')) {
      col.fields.add(new TextField({ name: 'responsible', max: 120 }))
    }
    if (!col.fields.getByName('due_date')) {
      col.fields.add(new DateField({ name: 'due_date' }))
    }
    if (!col.fields.getByName('decision')) {
      col.fields.add(new TextField({ name: 'decision', max: 2000 }))
    }
    if (!col.fields.getByName('subtasks')) {
      col.fields.add(new JSONField({ name: 'subtasks', maxSize: 2000000 }))
    }
    if (!col.fields.getByName('status_history')) {
      col.fields.add(new JSONField({ name: 'status_history', maxSize: 2000000 }))
    }
    app.save(col)

    // 2) Backfill retroativo: cada card existente recebe, para o status atual,
    //    a data de entrada retroativa. Para cards criados antes desta migration,
    //    a data de entrada no status inicial é a própria data de criação do card
    //    (o campo 'created' é o único momento conhecido). Para cards que já
    //    mudaram de coluna, usamos a data da última atualização como data de
    //    entrada no status atual (aproximação, já que o histórico não existia).
    const cards = app.findRecordsByFilter('kanban_cards', '', '', 10000, 0)
    const statusLabels = {
      ideias: 'Ideias',
      em_discussao: 'Em discussão',
      decidido: 'Decidido',
      em_andamento: 'Em andamento',
      concluido: 'Concluído',
    }
    const isoDay = (dt) => {
      // PocketBase DateTime -> string "YYYY-MM-DD HH:mm:ss.SSSZ"
      const raw = typeof dt === 'string' ? dt : String(dt)
      return raw.split(/[T\s]/)[0]
    }
    for (const card of cards) {
      const rawHistory = JSON.parse(card.getString('status_history') || 'null') ?? null
      if (rawHistory && Array.isArray(rawHistory) && rawHistory.length > 0) continue

      const status = card.getString('status')
      const createdDay = isoDay(card.getDateTime('created'))
      const updatedRaw = String(card.getDateTime('updated') || '')
      const updatedDay = isoDay(updatedRaw)

      const history = [
        { status: 'ideias', date: createdDay, retroactive: true },
        {
          status: status,
          date: status === 'ideias' ? createdDay : updatedDay || createdDay,
          retroactive: true,
        },
      ]
      // Remove duplicado quando status === 'ideias'
      const finalHistory = status === 'ideias' ? [history[0]] : history

      card.set('status_history', JSON.stringify(finalHistory))
      app.save(card)
    }

    console.log('[1733000002] kanban_cards: campos novos + backfill status_history concluídos')
  },
  (app) => {
    const col = app.findCollectionByNameOrId('kanban_cards')
    for (const name of ['responsible', 'due_date', 'decision', 'subtasks', 'status_history']) {
      const f = col.fields.getByName(name)
      if (f) col.fields.removeByName(name)
    }
    app.save(col)
  },
)
