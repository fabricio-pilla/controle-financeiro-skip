export type KanbanStatus = 'ideias' | 'em_discussao' | 'decidido' | 'em_andamento' | 'concluido'

/** Uma subtarefa de um card do Kanban. */
export interface KanbanCardSubtask {
  id: string
  title: string
  done: boolean
}

/** Um link salvo em um card do Kanban (ex.: coisa para comprar). */
export interface KanbanCardLink {
  id: string
  label: string
  url: string
}

/** Registro de quando o card entrou em uma etapa (coluna). */
export interface KanbanStatusEntry {
  status: KanbanStatus | string
  /** Data (YYYY-MM-DD) em que o card entrou na etapa. */
  date: string
  /** Marcado quando a data foi preenchida retroativamente pela migration. */
  retroactive?: boolean
}

export interface KanbanCard {
  id: string
  control_id: string
  title: string
  description: string
  status: KanbanStatus
  sort: number
  active: boolean
  responsible: string
  due_date: string
  decision: string
  subtasks: KanbanCardSubtask[]
  links: KanbanCardLink[]
  status_history: KanbanStatusEntry[]
  created: string
  updated: string
}

export const KANBAN_COLUMNS: { id: KanbanStatus; label: string; color: string }[] = [
  { id: 'ideias', label: 'Ideias', color: 'text-violet-600 bg-violet-50 border-violet-200' },
  {
    id: 'em_discussao',
    label: 'Em discussão',
    color: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  { id: 'decidido', label: 'Decidido', color: 'text-blue-600 bg-blue-50 border-blue-200' },
  {
    id: 'em_andamento',
    label: 'Em andamento',
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    id: 'concluido',
    label: 'Concluído',
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
]
