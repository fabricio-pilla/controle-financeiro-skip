import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '@/lib/formatters'
import { formatMonthLabel } from '@/lib/projection-data'
import type { ProjectionResult } from '@/lib/projection'

const TOP_N = 6
const OTHERS_KEY = '__outras'
const OTHERS_COLOR = '#94a3b8'

interface ProjectionCategoryChartProps {
  result: ProjectionResult
}

export function ProjectionCategoryChart({ result }: ProjectionCategoryChartProps) {
  const top = useMemo(() => result.categories.slice(0, TOP_N), [result.categories])
  const restIds = useMemo(
    () => result.categories.slice(TOP_N).map((c) => c.id),
    [result.categories],
  )
  const data = useMemo(
    () =>
      result.projection.slice(0, result.horizonMonths).map((p) => {
        const row: Record<string, string | number> = { label: formatMonthLabel(p.month) }
        top.forEach((c) => {
          row[c.id] = Math.round((p.byCategory[c.id] ?? 0) * 100) / 100
        })
        row[OTHERS_KEY] =
          Math.round(restIds.reduce((s, id) => s + (p.byCategory[id] ?? 0), 0) * 100) / 100
        return row
      }),
    [result.projection, result.horizonMonths, top, restIds],
  )
  const grandTotal = result.categories.reduce((s, c) => s + c.projectedTotal, 0)

  return (
    <div className="space-y-4">
      <div
        className="h-[300px] w-full"
        role="img"
        aria-label="Gráfico de barras empilhadas com a projeção de custos por categoria no horizonte escolhido"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid
              strokeDasharray="3 3"
              className="stroke-slate-200 dark:stroke-slate-700"
            />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
            <YAxis
              tickFormatter={(v) => formatCurrency(Number(v))}
              tick={{ fontSize: 11 }}
              width={110}
            />
            <Tooltip formatter={(value, name) => [formatCurrency(Number(value)), String(name)]} />
            <Legend />
            {top.map((c) => (
              <Bar
                key={c.id}
                dataKey={c.id}
                name={c.name}
                stackId="cat"
                fill={c.color}
                isAnimationActive={false}
              />
            ))}
            {restIds.length > 0 && (
              <Bar
                dataKey={OTHERS_KEY}
                name="Outras"
                stackId="cat"
                fill={OTHERS_COLOR}
                isAnimationActive={false}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
          Impacto por categoria no horizonte
        </h3>
        {result.categories.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma categoria com valor projetado.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {result.categories.map((c) => {
              const share =
                grandTotal > 0 ? Math.round((c.projectedTotal / grandTotal) * 1000) / 10 : 0
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-block w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="tabular-nums text-right shrink-0">
                    {formatCurrency(c.projectedTotal)}{' '}
                    <span className="text-slate-500">({share.toLocaleString('pt-BR')}%)</span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
