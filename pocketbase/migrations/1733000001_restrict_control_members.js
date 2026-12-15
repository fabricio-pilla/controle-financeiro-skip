// pocketbase/migrations/1733000001_restrict_control_members.js
// Segurança: a coleção control_members tinha listRule e viewRule públicos (""),
// expondo os dados de membros de todas as empresas a qualquer visitante.
// Esta migration restringe listagem e visualização a:
// - o dono do controle (financial_controls.owner_id), ou
// - um membro cadastrado (user_id) no mesmo controle.
// Idempotente: se as regras já estiverem restritas, não faz nada.
// O rollback mantém a mesma regra restrita (não reabre o acesso público).

const RESTRICTED_RULE =
  "@request.auth.id != '' && (control_id.owner_id = @request.auth.id || @collection.control_members.control_id ?= control_id && @collection.control_members.user_id ?= @request.auth.id)"

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('control_members')

    if (collection.listRule === RESTRICTED_RULE && collection.viewRule === RESTRICTED_RULE) {
      return
    }

    collection.listRule = RESTRICTED_RULE
    collection.viewRule = RESTRICTED_RULE

    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('control_members')

    if (collection.listRule === RESTRICTED_RULE && collection.viewRule === RESTRICTED_RULE) {
      return
    }

    collection.listRule = RESTRICTED_RULE
    collection.viewRule = RESTRICTED_RULE

    app.save(collection)
  },
)
