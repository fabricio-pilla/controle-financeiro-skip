import pb from '@/lib/pocketbase/client'
import type { KanbanCard, KanbanStatus } from '@/types/kanban'

const COLLECTION = 'kanban_cards'

export interface KanbanCardInput {
  title: string
  description?: string
  status: KanbanStatus
}

const mapCard = (r: any): KanbanCard => ({
  id: r.id,
  control_id: r.control_id,
  title: r.title || '',
  description: r.description || '',
  status: (r.status || 'ideias') as KanbanStatus,
  sort: typeof r.sort === 'number' ? r.sort : 0,
  active: r.active !== false,
  created: r.created || '',
  updated: r.updated || '',
})

export const kanbanService = {
  /** Lista os cards ativos de um controle. */
  async list(controlId: string): Promise<KanbanCard[]> {
    const recs = await pb.collection(COLLECTION).getFullList({
      filter: `control_id="${controlId}" && active=true`,
      sort: 'sort,created',
    })
    return recs.map(mapCard)
  },

  /** Cria um novo card no controle, na coluna informada (padrão: Ideias). */
  async create(controlId: string, data: KanbanCardInput): Promise<KanbanCard> {
    const siblings = await pb.collection(COLLECTION).getFullList({
      filter: `control_id="${controlId}" && status="${data.status}" && active=true`,
      sort: '-sort',
      fields: 'sort',
    })
    const maxSort = siblings.length > 0 ? Number(siblings[0].sort) || 0 : -1
    const rec = await pb.collection(COLLECTION).create({
      control_id: controlId,
      title: data.title.trim(),
      description: (data.description || '').trim(),
      status: data.status,
      sort: maxSort + 1,
      active: true,
    })
    return mapCard(rec)
  },

  /** Atualiza título/descrição/status/ordem de um card. */
  async update(
    cardId: string,
    data: Partial<KanbanCardInput> & { sort?: number },
  ): Promise<KanbanCard> {
    const payload: Record<string, unknown> = {}
    if (data.title !== undefined) payload.title = data.title.trim()
    if (data.description !== undefined) payload.description = data.description.trim()
    if (data.status !== undefined) payload.status = data.status
    if (data.sort !== undefined) payload.sort = Math.floor(Number(data.sort) || 0)
    const rec = await pb.collection(COLLECTION).update(cardId, payload)
    return mapCard(rec)
  },

  /** Move um card para outra coluna, recalculando a ordem dentro da coluna destino. */
  async move(
    controlId: string,
    cardId: string,
    newStatus: KanbanStatus,
    newIndex: number,
  ): Promise<KanbanCard> {
    const siblings = await pb.collection(COLLECTION).getFullList({
      filter: `control_id="${controlId}" && status="${newStatus}" && active=true && id!="${cardId}"`,
      sort: 'sort,created',
    })
    const targetSort = Math.max(0, Math.min(newIndex, siblings.length))
    // Insere o card na posição pedida: abre espaço nos irmãos e persiste tudo.
    const updates: Promise<unknown>[] = []
    const finalSort = targetSort
    for (let i = 0; i < siblings.length; i++) {
      const s = siblings[i]
      const newSort = i >= finalSort ? i + 1 : i
      updates.push(pb.collection(COLLECTION).update(s.id, { sort: newSort }))
    }
    // Persiste o card movido
    updates.push(pb.collection(COLLECTION).update(cardId, { status: newStatus, sort: finalSort }))
    await Promise.all(updates)
    return pb.collection(COLLECTION).getOne(cardId).then(mapCard)
  },

  /** Soft delete (active=false), padrão do projeto. */
  async delete(cardId: string): Promise<void> {
    await pb.collection(COLLECTION).update(cardId, { active: false })
  },
}
