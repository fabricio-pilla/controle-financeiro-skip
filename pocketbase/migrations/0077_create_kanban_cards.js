migrate(
  (app) => {
    // 1) Cria a coleção kanban_cards (só se ainda não existir)
    let col
    try {
      col = app.findCollectionByNameOrId('kanban_cards')
    } catch (_) {
      col = null
    }

    if (!col) {
      const controlsColId = app.findCollectionByNameOrId('financial_controls').id
      col = new Collection({
        name: 'kanban_cards',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= control_id && @collection.control_members.user_id ?= @request.auth.id)",
        viewRule:
          "@request.auth.id != '' && (control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= control_id && @collection.control_members.user_id ?= @request.auth.id)",
        createRule:
          "@request.auth.id != '' && @request.body.control_id != '' && (@request.body.control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= @request.body.control_id && @collection.control_members.user_id ?= @request.auth.id)",
        updateRule:
          "@request.auth.id != '' && (control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= control_id && @collection.control_members.user_id ?= @request.auth.id)",
        deleteRule:
          "@request.auth.id != '' && (control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= control_id && @collection.control_members.user_id ?= @request.auth.id)",
        fields: [
          {
            name: 'control_id',
            type: 'relation',
            required: true,
            system: false,
            collectionId: controlsColId,
            cascadeDelete: true,
            minSelect: 1,
            maxSelect: 1,
          },
          { name: 'title', type: 'text', required: true, system: false, min: 1, max: 200 },
          { name: 'description', type: 'text', required: false, system: false, max: 2000 },
          {
            name: 'status',
            type: 'select',
            required: true,
            system: false,
            values: ['ideias', 'em_discussao', 'decidido', 'em_andamento', 'concluido'],
            maxSelect: 1,
          },
          { name: 'sort', type: 'number', required: false, system: false, onlyInt: true },
          { name: 'active', type: 'bool', required: false, system: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_kanban_cards_control ON kanban_cards (control_id)',
          'CREATE INDEX idx_kanban_cards_control_status ON kanban_cards (control_id, status)',
        ],
      })
      app.save(col)
    }

    // 2) Seed idempotente: os dois cards reais da família, vinculados a cada
    //    controle financeiro existente (encontrado dinamicamente, sem id fixo).
    const titleKeys = ['clube country', 'consórcio de r$ 200 mil']
    const norm = (s) => s.toLowerCase()

    const controls = app.findRecordsByFilter('financial_controls', '', '', 500, 0)
    for (const c of controls) {
      const controlId = c.id
      // já existe card com esses títulos neste controle? (idempotência)
      let hasClube = false
      let hasConsorcio = false
      const existing = app.findRecordsByFilter(
        'kanban_cards',
        `control_id="${controlId}"`,
        '',
        500,
        0,
      )
      for (const e of existing) {
        const t = norm(e.getString('title') || '')
        if (t === titleKeys[0]) hasClube = true
        if (t === titleKeys[1]) hasConsorcio = true
      }

      if (!hasClube) {
        const r = new Record(app.findCollectionByNameOrId('kanban_cards'))
        r.set('control_id', controlId)
        r.set('title', 'Clube Country')
        r.set(
          'description',
          'Analisar o custo mensal atual do clube e o que a família realmente usa. Decidir se vamos continuar pagando ou cancelar.',
        )
        r.set('status', 'em_discussao')
        r.set('sort', 0)
        r.set('active', true)
        app.save(r)
      }

      if (!hasConsorcio) {
        const r = new Record(app.findCollectionByNameOrId('kanban_cards'))
        r.set('control_id', controlId)
        r.set('title', 'Consórcio de R$ 200 mil')
        r.set(
          'description',
          'Avaliar o valor das parcelas e a taxa de administração, comparando com outras formas de investimento antes de comprar.',
        )
        r.set('status', 'ideias')
        r.set('sort', 0)
        r.set('active', true)
        app.save(r)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('kanban_cards')
      app.delete(col)
    } catch (_) {
      // já não existe
    }
  },
)
