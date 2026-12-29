import type { KanbanCard } from '@/types/kanban'
import { KANBAN_STATUS_TO_LABEL } from '@/components/kanban/kanban-columns'
import { formatDateBR } from '@/lib/formatters'
import { Button } from '@/components/ui/button'
import {
  Pencil,
  Trash2,
  GripVertical,
  User,
  CalendarClock,
  CheckSquare,
  Gavel,
  Link2,
} from 'lucide-react'

interface KanbanCardItemProps {
  card: KanbanCard
  canManage: boolean
  isDragging: boolean
  onDragStart: (id: string | null) => void
  onEdit: (card: KanbanCard) => void
  onDelete: (card: KanbanCard) => void
}

export function KanbanCardItem({
  card,
  canManage,
  isDragging,
  onDragStart,
  onEdit,
  onDelete,
}: KanbanCardItemProps) {
  const done = card.status === 'concluido'
  const subtasksTotal = card.subtasks.length
  const subtasksDone = card.subtasks.filter((s) => s.done).length
  const openSubtasks = card.subtasks.filter((s) => !s.done).slice(0, 3)

  // Etapas já atingidas (do histórico), na ordem das colunas
  const visitedStages = card.status_history.filter((h) => h.date)

  return (
    <article
      draggable={canManage}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', card.id)
        e.dataTransfer.effectAllowed = 'move'
        onDragStart(card.id)
      }}
      onDragEnd={() => onDragStart(null)}
      className={`group bg-white rounded-xl border border-slate-200 p-3 shadow-sm transition-all ${
        isDragging ? 'opacity-40 rotate-1' : 'hover:shadow-md'
      } ${done ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start gap-2">
        {canManage && (
          <span
            className="text-slate-300 group-hover:text-slate-400 mt-0.5 cursor-grab"
            aria-hidden="true"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3
            className={`text-sm font-semibold text-slate-800 leading-snug ${
              done ? 'line-through text-slate-500' : ''
            }`}
          >
            {card.title}
          </h3>
          {card.description && (
            <p
              className={`text-xs text-slate-500 mt-1 whitespace-pre-line ${
                done ? 'line-through text-slate-400' : ''
              }`}
            >
              {card.description}
            </p>
          )}

          {/* Responsável */}
          {card.responsible && (
            <p className="flex items-center gap-1 mt-2 text-[11px] text-slate-600">
              <User className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="font-medium">{card.responsible}</span>
            </p>
          )}

          {/* Prazo */}
          {card.due_date && (
            <p
              className={`flex items-center gap-1 mt-1 text-[11px] ${
                done ? 'text-slate-400' : 'text-amber-700'
              }`}
            >
              <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />
              Prazo: {formatDateBR(card.due_date)}
            </p>
          )}

          {/* Decisão */}
          {card.decision && (
            <p className="flex items-start gap-1 mt-1 text-[11px] text-emerald-700">
              <Gavel className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="font-medium">Decisão:</span> {card.decision}
              </span>
            </p>
          )}

          {/* Subtarefas: contador + primeiras pendentes */}
          {subtasksTotal > 0 && (
            <div className="mt-2 space-y-1">
              <p
                className="flex items-center gap-1 text-[11px] font-medium text-slate-500"
                aria-label={`${subtasksDone} de ${subtasksTotal} subtarefas concluídas`}
              >
                <CheckSquare className="w-3 h-3 shrink-0" aria-hidden="true" />
                {subtasksDone}/{subtasksTotal} subtarefas
              </p>
              {openSubtasks.map((st) => (
                <p key={st.id} className="text-[11px] text-slate-400 truncate pl-4">
                  • {st.title}
                </p>
              ))}
            </div>
          )}

          {/* Links (coisas para comprar, referências...) */}
          {card.links.length > 0 && (
            <ul className="mt-2 space-y-1" aria-label="Links do card">
              {card.links.map((l) => (
                <li key={l.id} className="flex items-center gap-1 text-[11px] min-w-0">
                  <Link2 className="w-3 h-3 text-indigo-500 shrink-0" aria-hidden="true" />
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 hover:text-indigo-800 hover:underline underline-offset-2 truncate min-w-0"
                    title={l.url}
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          )}

          {/* Linha do tempo: data de entrada em cada etapa */}
          {visitedStages.length > 0 && (
            <div
              className="mt-2 pt-2 border-t border-slate-100 space-y-0.5"
              aria-label="Histórico de passagem pelas etapas"
            >
              {visitedStages.map((h) => (
                <p key={h.status} className="text-[10px] text-slate-400 flex items-center gap-1">
                  <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0" aria-hidden="true" />
                  {KANBAN_STATUS_TO_LABEL[h.status]}: {formatDateBR(h.date)}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {canManage && (
        <div className="flex items-center gap-1 mt-2 pt-2 border-t border-slate-100">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] text-slate-500 hover:text-indigo-600"
            onClick={() => onEdit(card)}
          >
            <Pencil className="w-3 h-3 mr-1" />
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] text-slate-500 hover:text-rose-600"
            onClick={() => onDelete(card)}
          >
            <Trash2 className="w-3 h-3 mr-1" />
            Excluir
          </Button>
        </div>
      )}
    </article>
  )
}
