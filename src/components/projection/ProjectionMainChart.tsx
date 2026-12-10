import { useMemo } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '@/lib/formatters'
import { formatMonthLabel } from '@/lib/projection-data'
import type { ProjectionResult } from '@/lib/projection'

interface Row {
  label: string
  realizado?: number
  projetado?: number
  tendencia: number
}

const COST_COLOR = '#ef4444'
const HATCH_ID = 'projecao-hachura'

/** Valor da linha de tendência no índice x (mesmo eixo usado pela regressão). */
function trendAt(r: ProjectionResult, x: number): number {
  const v = r.trend.intercept + r.trend.slope * x
  return Math.max(0, Math.round(v * 100) / 100)
}

function buildRows(r: ProjectionResult): Row[] {
  const rows: Row[] = []
  r.history.forEach((h, i) => {
    rows.push({
      label: h.partial ? `${formatMonthLabel(h.month)} (parcial)` : formatMonthLabel(h.month),
      realizado: h.total,
      tendencia: trendAt(r, i),
    })
  })
  r.projection.slice(0, r.horizonMonths).forEach((p, j) => {
    rows.push({
      label: formatMonthLabel(p.month),
      projetado: p.total,
      tendencia: trendAt(r, r.windowMonths + 1 + j),
    })
  })
  return rows
}

interface ProjectionMainChartProps {
  result: ProjectionResult
}

export function ProjectionMainChart({ result }: ProjectionMainChartProps) {
  const data = useMemo(() => buildRows(result), [result])
  return (
    <div
      className="h-[320px] w-full"
      role="img"
      aria-label="Gráfico de custos: meses realizados em área sólida e meses projetados em área hachurada tracejada, com linha de tendência"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
          <defs>
            <pattern
              id={HATCH_ID}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke={COST_COLOR}
                strokeWidth="2"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
          <YAxis
            tickFormatter={(v) => formatCurrency(Number(v))}
            tick={{ fontSize: 11 }}
            width={110}
          />
          <Tooltip formatter={(value, name) => [formatCurrency(Number(value)), String(name)]} />
          <Legend />
          <Area
            type="monotone"
            dataKey="realizado"
            name="Realizado"
            stroke={COST_COLOR}
            strokeWidth={2}
            fill={COST_COLOR}
            fillOpacity={0.25}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="projetado"
            name="Projetado"
            stroke={COST_COLOR}
            strokeWidth={2}
            strokeDasharray="6 4"
            fill={`url(#${HATCH_ID})`}
            fillOpacity={1}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="tendencia"
            name="Tendência"
            stroke="#64748b"
            strokeWidth={1.5}
            strokeDasharray="2 3"
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
