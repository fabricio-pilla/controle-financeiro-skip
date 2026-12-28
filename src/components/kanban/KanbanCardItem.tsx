import type { KanbanCard } from '@/types/kanban'
import { Button } from '@/components/ui/button'
import { Pencil, Trash2, GripVertical } from 'lucide-react'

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
