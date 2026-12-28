import type { KanbanCard } from '@/types/kanban'
import type { KanbanColumnDef } from '@/components/kanban/kanban-columns'
import { KanbanCardItem } from '@/components/kanban/KanbanCardItem'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'

interface KanbanColumnProps {
  column: KanbanColumnDef
  cards: KanbanCard[]
  canManage: boolean
  isDragOver: boolean
  draggingCardId: string | null
  onDragOverCol: (col: KanbanColumnDef['id'] | null) => void
  onDropCard: (col: KanbanColumnDef['id']) => void
  onCardDragStart: (id: string | null) => void
  onEdit: (card: KanbanCard) => void
  onDelete: (card: KanbanCard) => void
  onCreateCard?: (col: KanbanColumnDef['id']) => void
}

export function KanbanColumn({
  column,
  cards,
  canManage,
  isDragOver,
  draggingCardId,
  onDragOverCol,
  onDropCard,
  onCardDragStart,
  onEdit,
  onDelete,
  onCreateCard,
}: KanbanColumnProps) {
  return (
    <section
      aria-label={`Coluna ${column.label}`}
      className={`flex flex-col rounded-2xl border p-3 min-h-[320px] transition-colors ${
        isDragOver ? 'bg-indigo-50/80 border-indigo-400' : 'bg-slate-50 border-slate-200'
      }`}
      onDragOver={(e) => {
        e.preventDefault()
        onDragOverCol(column.id)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) onDragOverCol(null)
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDropCard(column.id)
      }}
    >
      <header className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${column.dot}`} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-700 truncate">{column.label}</h2>
          <span
            className="text-[11px] font-semibold text-slate-400 bg-slate-200/70 rounded-full px-2 py-0.5 tabular-nums"
            aria-label={`${cards.length} cards na coluna ${column.label}`}
          >
            {cards.length}
          </span>
        </div>
        {canManage && onCreateCard && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-slate-400 hover:text-indigo-600"
            aria-label={`Novo card na coluna ${column.label}`}
            onClick={() => onCreateCard(column.id)}
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
        )}
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto">
        {cards.map((card) => (
          <KanbanCardItem
            key={card.id}
            card={card}
            canManage={canManage}
            isDragging={draggingCardId === card.id}
            onDragStart={onCardDragStart}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
        {cards.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-8 px-2">
            Nenhum card aqui. Arraste um card para esta coluna.
          </p>
        )}
      </div>
    </section>
  )
}
