import type { KanbanStatus } from '@/types/kanban'

export interface KanbanColumnDef {
  id: KanbanStatus
  label: string
  dot: string // cor do indicador
}

export const KANBAN_COLUMNS: KanbanColumnDef[] = [
  { id: 'ideias', label: 'Ideias', dot: 'bg-amber-400' },
  { id: 'em_discussao', label: 'Em discussão', dot: 'bg-sky-400' },
  { id: 'decidido', label: 'Decidido', dot: 'bg-violet-400' },
  { id: 'em_andamento', label: 'Em andamento', dot: 'bg-indigo-500' },
  { id: 'concluido', label: 'Concluído', dot: 'bg-emerald-500' },
]

export const KANBAN_STATUS_TO_LABEL: Record<KanbanStatus, string> = KANBAN_COLUMNS.reduce(
  (acc, c) => ({ ...acc, [c.id]: c.label }),
  {} as Record<KanbanStatus, string>,
)
