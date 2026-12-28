export type KanbanStatus = 'ideias' | 'em_discussao' | 'decidido' | 'em_andamento' | 'concluido'

export interface KanbanCard {
  id: string
  control_id: string
  title: string
  description: string
  status: KanbanStatus
  sort: number
  active: boolean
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
