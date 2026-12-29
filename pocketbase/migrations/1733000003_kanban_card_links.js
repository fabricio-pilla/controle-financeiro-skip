migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('kanban_cards')

    // Campo novo para os links do card (label + url). Idempotente.
    if (!col.fields.getByName('links')) {
      col.fields.add(new JSONField({ name: 'links', maxSize: 2000000 }))
    }
    app.save(col)

    console.log('[1733000003] kanban_cards: campo links adicionado')
  },
  (app) => {
    const col = app.findCollectionByNameOrId('kanban_cards')
    const f = col.fields.getByName('links')
    if (f) col.fields.removeByName('links')
    app.save(col)
  },
)
