import pb from '@/lib/pocketbase/client'
import type {
  KanbanCard,
  KanbanCardLink,
  KanbanCardSubtask,
  KanbanStatus,
  KanbanStatusEntry,
} from '@/types/kanban'

const COLLECTION = 'kanban_cards'

export interface KanbanCardInput {
  title: string
  description?: string
  status: KanbanStatus
  responsible?: string
  due_date?: string
  decision?: string
  subtasks?: KanbanCardSubtask[]
  links?: KanbanCardLink[]
}

const todayLocalDateStr = (): string => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Normaliza a data gravada em status_history para YYYY-MM-DD. */
const normalizeHistoryDay = (raw: string): string => (raw || '').split(/[T\s]/)[0]

/**
 * Constrói a lista de entradas de histórico garantindo uma entrada por etapa
 * (sem duplicatas) e, opcionalmente, registrando a entrada em um novo status.
 */
export const buildStatusHistory = (
  current: KanbanStatusEntry[] | null | undefined,
  newStatus?: KanbanStatus,
): KanbanStatusEntry[] => {
  const map = new Map<KanbanStatus, KanbanStatusEntry>()
  const list = Array.isArray(current) ? current : []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object' || !entry.status) continue
    const existing = map.get(entry.status as KanbanStatus)
    const day = normalizeHistoryDay(String(entry.date || ''))
    if (!existing) {
      map.set(entry.status as KanbanStatus, { status: entry.status, date: day })
    } else if (day < existing.date) {
      // mantém a data mais antiga (primeira passagem pela etapa)
      map.set(entry.status as KanbanStatus, { status: entry.status, date: day })
    }
  }
  if (newStatus && !map.has(newStatus)) {
    map.set(newStatus, { status: newStatus, date: todayLocalDateStr() })
  }
  // Preserva a ordem das colunas
  const order: KanbanStatus[] = ['ideias', 'em_discussao', 'decidido', 'em_andamento', 'concluido']
  return order.filter((s) => map.has(s)).map((s) => map.get(s) as KanbanStatusEntry)
}

const parseSubtasks = (raw: unknown): KanbanCardSubtask[] => {
  if (Array.isArray(raw)) return raw as KanbanCardSubtask[]
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

const parseLinks = (raw: unknown): KanbanCardLink[] => {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    if (raw.trim() === '' || raw === 'null') return []
    try {
      parsed = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter(
    (l): l is KanbanCardLink =>
      !!l && typeof l === 'object' && typeof (l as any).url === 'string' && (l as any).url !== '',
  )
}

const parseStatusHistory = (raw: unknown): KanbanStatusEntry[] => {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    if (raw.trim() === '' || raw === 'null') return []
    try {
      parsed = JSON.parse(raw)
    } catch {
      return []
    }
  }
  return Array.isArray(parsed)
    ? parsed.filter(
        (e): e is KanbanStatusEntry =>
          !!e && typeof e === 'object' && 'status' in (e as Record<string, unknown>),
      )
    : []
}

const mapCard = (r: any): KanbanCard => ({
  id: r.id,
  control_id: r.control_id,
  title: r.title || '',
  description: r.description || '',
  status: (r.status || 'ideias') as KanbanStatus,
  sort: typeof r.sort === 'number' ? r.sort : 0,
  active: r.active !== false,
  responsible: r.responsible || '',
  due_date: r.due_date ? String(r.due_date).split(/[T\s]/)[0] : '',
  decision: r.decision || '',
  subtasks: parseSubtasks(r.subtasks),
  links: parseLinks(r.links),
  status_history: parseStatusHistory(r.status_history),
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
      responsible: (data.responsible || '').trim(),
      due_date: data.due_date ? data.due_date : '',
      decision: (data.decision || '').trim(),
      subtasks: JSON.stringify(data.subtasks || []),
      links: JSON.stringify(data.links || []),
      status_history: JSON.stringify(buildStatusHistory(null, data.status)),
    })
    return mapCard(rec)
  },

  /** Atualiza título/descrição/status/ordem/responsável/prazo/decisão/subtarefas de um card. */
  async update(
    cardId: string,
    data: Partial<KanbanCardInput> & { sort?: number },
  ): Promise<KanbanCard> {
    const payload: Record<string, unknown> = {}
    if (data.title !== undefined) payload.title = data.title.trim()
    if (data.description !== undefined) payload.description = data.description.trim()
    if (data.responsible !== undefined) payload.responsible = data.responsible.trim()
    if (data.due_date !== undefined) payload.due_date = data.due_date
    if (data.decision !== undefined) payload.decision = data.decision.trim()
    if (data.subtasks !== undefined) payload.subtasks = JSON.stringify(data.subtasks)
    if (data.links !== undefined) payload.links = JSON.stringify(data.links)
    if (data.status !== undefined) {
      payload.status = data.status
      // Ao mudar de status pela edição, também registra a entrada no histórico.
      const current = await pb.collection(COLLECTION).getOne(cardId)
      const history = parseStatusHistory(current.status_history)
      if (!history.some((h) => h.status === data.status)) {
        payload.status_history = JSON.stringify(buildStatusHistory(history, data.status))
      }
    }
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

    // Histórico: registra a entrada na nova coluna (só quando é uma mudança real)
    const current = await pb.collection(COLLECTION).getOne(cardId)
    const history = parseStatusHistory(current.status_history)
    const historyPayload: Record<string, unknown> = {}
    if (current.status !== newStatus && !history.some((h) => h.status === newStatus)) {
      historyPayload.status_history = JSON.stringify(buildStatusHistory(history, newStatus))
    } else if (current.status === newStatus && history.length === 0) {
      // Card antigo sem histórico: preenche retroativamente
      historyPayload.status_history = JSON.stringify(buildStatusHistory(history, newStatus))
    }

    // Persiste o card movido
    updates.push(
      pb
        .collection(COLLECTION)
        .update(cardId, { status: newStatus, sort: finalSort, ...historyPayload }),
    )
    await Promise.all(updates)
    return pb.collection(COLLECTION).getOne(cardId).then(mapCard)
  },

  /** Soft delete (active=false), padrão do projeto. */
  async delete(cardId: string): Promise<void> {
    await pb.collection(COLLECTION).update(cardId, { active: false })
  },
}
