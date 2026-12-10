/**
 * Motor de projeção de custos (puro, sem I/O).
 *
 * Entrada: lançamentos de despesa já normalizados (ProjectionTx), com data de COMPRA (campo date).
 * Saída: histórico realizado, projeção mensal por componente e as premissas usadas (transparência).
 *
 * Regras:
 * - Realizado = lançamentos com data <= hoje. Meses completos formam a janela de médias/tendência.
 *   O mês atual aparece apenas como "parcial" (realizado até hoje) e não entra na projeção.
 * - Projeção (meses seguintes ao atual) = comprometidos cadastrados (data > hoje)
 *   + recorrências (valor da semente só após a última ocorrência já cadastrada)
 *   + estimativa variável (histórico sem recorrências nem parcelas, sem outliers, com tendência e cenário).
 * - Nada é projetado duas vezes: ocorrência cadastrada não recebe semente.
 */

export type ScenarioId = 'otimista' | 'realista' | 'pessimista'
export type ScenarioAdjustments = Record<ScenarioId, number>
export type TrendDirection = 'crescimento' | 'estabilidade' | 'redução'

export const SCENARIO_IDS: ScenarioId[] = ['otimista', 'realista', 'pessimista']
export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  otimista: 'Otimista',
  realista: 'Realista',
  pessimista: 'Pessimista',
}
/** Percentuais de ajuste dos cenários sobre a parte ESTIMADA (editáveis pelo usuário). */
export const DEFAULT_SCENARIO_ADJUSTMENTS: ScenarioAdjustments = {
  otimista: -10,
  realista: 0,
  pessimista: 15,
}
export const PROJECTION_MONTHS = 12
export const HISTORY_BACK_MONTHS = 24
export const MIN_HISTORY_MONTHS = 3
export const SEASONALITY_MIN_MONTHS = 24
export const OUTLIER_SIGMA = 2
export const OUTLIER_MIN_POINTS = 4
/** Fração da tendência aplicada à projeção (amortecimento para evitar extrapolação excessiva). */
export const TREND_DAMPING = 0.5
/** Variação mensal (%) abaixo/acima da qual a tendência é classificada como estabilidade. */
export const TREND_THRESHOLD_PCT = 2
const SEASONAL_MIN = 0.5
const SEASONAL_MAX = 1.5

export interface ProjectionTx {
  /** YYYY-MM-DD — data de COMPRA (competência) */
  date: string
  amount: number
  categoryId: string
  category: string
  categoryColor: string
  isRecurring: boolean
  isInstallment: boolean
  /** Chave da série (somente recorrências) */
  seriesKey: string
}

export interface ProjectionOptions {
  /** YYYY-MM-DD — data local de hoje */
  today: string
  historyMonths: number
  horizonMonths: number
  scenario: ScenarioId
  adjustments: ScenarioAdjustments
}

export interface HistoryPoint {
  month: string
  total: number
  partial: boolean
  byCategory: Record<string, number>
}

export interface ProjectionPoint {
  month: string
  committed: number
  recurring: number
  estimated: number
  total: number
  byCategory: Record<string, number>
}

export interface CategoryMeta {
  id: string
  name: string
  color: string
  projectedTotal: number
}

export interface OutlierNote {
  category: string
  month: string
  amount: number
  smoothedTo: number
}

export interface TrendInfo {
  slope: number
  intercept: number
  slopePct: number | null
  direction: TrendDirection
}

export interface SeasonalityInfo {
  applied: boolean
  reason: string
  indices: number[] | null
}

export interface ProjectionResult {
  sufficient: boolean
  currentMonth: string
  availableMonths: number
  /** Meses completos usados como janela (<= historyMonths pedido e <= availableMonths) */
  windowMonths: number
  historyRequested: number
  scenario: ScenarioId
  scenarioAdjustPct: number
  realizedCurrentMonth: number
  /** Janela de meses completos (antigo → novo) + mês atual parcial no fim */
  history: HistoryPoint[]
  /** PROJECTION_MONTHS meses seguintes; o gráfico usa o horizonte escolhido */
  projection: ProjectionPoint[]
  horizonMonths: number
  averages: { m3: number | null; m6: number | null; m12: number | null }
  nextMonth: number | null
  accumulated: { m3: number | null; m6: number | null; m12: number | null }
  histAverage: number | null
  projectedAverage: number | null
  growthPct: number | null
  trend: TrendInfo
  seasonality: SeasonalityInfo
  outliers: OutlierNote[]
  recurring: {
    series: number
    skippedNonMonthly: number
    registeredOccurrences: number
    projectedOccurrences: number
  }
  committed: { count: number; total: number }
  /** Categorias com projeção no horizonte, da de maior impacto para a de menor */
  categories: CategoryMeta[]
}

// ---------- utilidades de mês e estatística ----------

export function addMonthsKey(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Lista inclusiva de meses YYYY-MM entre from e to. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = []
  let cur = from
  let guard = 0
  while (cur <= to && guard < 1000) {
    out.push(cur)
    cur = addMonthsKey(cur, 1)
    guard++
  }
  return out
}

export function monthOfYear(ym: string): number {
  return Number(ym.slice(5, 7))
}

/** Intervalo de datas de compra a buscar: 24 meses antes até o fim do último mês projetado. */
export function getProjectionFetchRange(today: string): { start: string; end: string } {
  const cm = today.slice(0, 7)
  const startMonth = addMonthsKey(cm, -HISTORY_BACK_MONTHS)
  const endMonth = addMonthsKey(cm, PROJECTION_MONTHS)
  const [y, m] = endMonth.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { start: `${startMonth}-01`, end: `${endMonth}-${String(lastDay).padStart(2, '0')}` }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((s, v) => s + v, 0) / values.length
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Regressão linear simples y = intercept + slope * x, com x = índice (0..n-1). */
export function linearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length
  if (n === 0) return { slope: 0, intercept: 0 }
  if (n === 1) return { slope: 0, intercept: values[0] }
  const meanX = (n - 1) / 2
  const meanY = mean(values)
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (values[i] - meanY)
    den += (i - meanX) ** 2
  }
  const slope = den === 0 ? 0 : num / den
  return { slope, intercept: meanY - slope * meanX }
}

/**
 * Detecta meses atípicos (valor > média + OUTLIER_SIGMA × desvio padrão) e os suaviza
 * substituindo pela mediana dos meses normais. Séries curtas não são analisadas.
 */
export function cleanOutliers(values: number[]): { values: number[]; outlierIndexes: number[] } {
  if (values.length < OUTLIER_MIN_POINTS) return { values: [...values], outlierIndexes: [] }
  const mu = mean(values)
  const sd = Math.sqrt(mean(values.map((v) => (v - mu) ** 2)))
  if (sd === 0) return { values: [...values], outlierIndexes: [] }
  const threshold = mu + OUTLIER_SIGMA * sd
  const outlierIndexes: number[] = []
  values.forEach((v, i) => {
    if (v > threshold) outlierIndexes.push(i)
  })
  if (outlierIndexes.length === 0) return { values: [...values], outlierIndexes }
  const normal = values.filter((_, i) => !outlierIndexes.includes(i))
  if (normal.length === 0) return { values: [...values], outlierIndexes: [] }
  const med = median(normal)
  return {
    values: values.map((v, i) => (outlierIndexes.includes(i) ? med : v)),
    outlierIndexes,
  }
}

function addAmount(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount)
}

function addNested(map: Map<string, Map<string, number>>, k1: string, k2: string, amount: number) {
  let inner = map.get(k1)
  if (!inner) {
    inner = new Map<string, number>()
    map.set(k1, inner)
  }
  addAmount(inner, k2, amount)
}

function addToArray(map: Map<string, number[]>, key: string, index: number, amount: number) {
  let arr = map.get(key)
  if (!arr) {
    arr = new Array(PROJECTION_MONTHS).fill(0)
    map.set(key, arr)
  }
  arr[index] += amount
}

function computeSeasonality(
  monthly: Map<string, number>,
  months: string[],
  availableMonths: number,
): SeasonalityInfo {
  if (availableMonths < SEASONALITY_MIN_MONTHS) {
    return {
      applied: false,
      reason: `Histórico de ${availableMonths} meses; sazonalidade exige ${SEASONALITY_MIN_MONTHS} meses — ignorada`,
      indices: null,
    }
  }
  const avg = mean(months.map((m) => monthly.get(m) ?? 0))
  if (avg <= 0) {
    return {
      applied: false,
      reason: 'Sem despesas variáveis para calcular sazonalidade',
      indices: null,
    }
  }
  const indices = Array.from({ length: 12 }, (_, i) => {
    const vals = months.filter((m) => monthOfYear(m) === i + 1).map((m) => monthly.get(m) ?? 0)
    if (vals.length === 0) return 1
    return Math.min(SEASONAL_MAX, Math.max(SEASONAL_MIN, mean(vals) / avg))
  })
  return {
    applied: true,
    reason: `Índice por mês do ano calculado a partir de ${months.length} meses (limitado entre 0,5 e 1,5)`,
    indices,
  }
}

function emptyResult(
  opts: ProjectionOptions,
  currentMonth: string,
  availableMonths: number,
  realizedCurrentMonth: number,
): ProjectionResult {
  return {
    sufficient: false,
    currentMonth,
    availableMonths,
    windowMonths: 0,
    historyRequested: opts.historyMonths,
    scenario: opts.scenario,
    scenarioAdjustPct: opts.adjustments[opts.scenario] ?? 0,
    realizedCurrentMonth,
    history: [],
    projection: [],
    horizonMonths: opts.horizonMonths,
    averages: { m3: null, m6: null, m12: null },
    nextMonth: null,
    accumulated: { m3: null, m6: null, m12: null },
    histAverage: null,
    projectedAverage: null,
    growthPct: null,
    trend: { slope: 0, intercept: 0, slopePct: null, direction: 'estabilidade' },
    seasonality: { applied: false, reason: 'Histórico insuficiente', indices: null },
    outliers: [],
    recurring: {
      series: 0,
      skippedNonMonthly: 0,
      registeredOccurrences: 0,
      projectedOccurrences: 0,
    },
    committed: { count: 0, total: 0 },
    categories: [],
  }
}

interface SeriesState {
  categoryId: string
  lastMonth: string
  seedDate: string
  seed: number
  months: Set<string>
}

/** Calcula a projeção a partir dos lançamentos de despesa já normalizados. */
export function computeProjection(txs: ProjectionTx[], opts: ProjectionOptions): ProjectionResult {
  const cm = opts.today.slice(0, 7)
  const histEnd = addMonthsKey(cm, -1)
  const backMonths = monthRange(addMonthsKey(cm, -HISTORY_BACK_MONTHS), histEnd)
  const projMonths = monthRange(addMonthsKey(cm, 1), addMonthsKey(cm, PROJECTION_MONTHS))
  const horizonMonths = projMonths.slice(0, opts.horizonMonths)
  const horizonSet = new Set(horizonMonths)
  const scenarioPct = opts.adjustments[opts.scenario] ?? 0

  const past = txs.filter((t) => t.date <= opts.today)
  const future = txs.filter((t) => t.date > opts.today)

  let earliest = ''
  for (const t of past) {
    const m = t.date.slice(0, 7)
    if (!earliest || m < earliest) earliest = m
  }
  const availableMonths = earliest ? backMonths.filter((m) => m >= earliest).length : 0
  const realizedCurrentMonth = round2(
    past.filter((t) => t.date.slice(0, 7) === cm).reduce((s, t) => s + t.amount, 0),
  )
  if (availableMonths < MIN_HISTORY_MONTHS) {
    return emptyResult(opts, cm, availableMonths, realizedCurrentMonth)
  }

  // Agregados do realizado
  const catMeta = new Map<string, { name: string; color: string }>()
  for (const t of txs) {
    if (!catMeta.has(t.categoryId)) {
      catMeta.set(t.categoryId, { name: t.category, color: t.categoryColor })
    }
  }
  const catIds = Array.from(catMeta.keys())
  const totalByMonth = new Map<string, number>()
  const totalByCatMonth = new Map<string, Map<string, number>>()
  const varByCatMonth = new Map<string, Map<string, number>>()
  for (const t of past) {
    const m = t.date.slice(0, 7)
    addAmount(totalByMonth, m, t.amount)
    addNested(totalByCatMonth, t.categoryId, m, t.amount)
    if (!t.isRecurring && !t.isInstallment) addNested(varByCatMonth, t.categoryId, m, t.amount)
  }
  const catAt = (m: string): Record<string, number> => {
    const out: Record<string, number> = {}
    for (const id of catIds) {
      const v = totalByCatMonth.get(id)?.get(m) ?? 0
      if (v) out[id] = round2(v)
    }
    return out
  }

  // Janela efetiva
  const windowLen = Math.min(opts.historyMonths, availableMonths)
  const windowMonths = backMonths.slice(backMonths.length - windowLen)
  const windowTotals = windowMonths.map((m) => totalByMonth.get(m) ?? 0)
  const history: HistoryPoint[] = [
    ...windowMonths.map((m) => ({
      month: m,
      total: round2(totalByMonth.get(m) ?? 0),
      partial: false,
      byCategory: catAt(m),
    })),
    { month: cm, total: realizedCurrentMonth, partial: true, byCategory: catAt(cm) },
  ]

  // Sazonalidade (somente com 24 meses de histórico)
  const globalVar = new Map<string, number>()
  for (const inner of varByCatMonth.values()) {
    for (const [m, v] of inner) addAmount(globalVar, m, v)
  }
  const seasonality = computeSeasonality(globalVar, backMonths, availableMonths)
  const seasonalIdx = (m: string): number =>
    seasonality.applied && seasonality.indices ? seasonality.indices[monthOfYear(m) - 1] : 1

  // Recorrências: séries com ocorrências cadastradas recentes e cadência mensal
  const series = new Map<string, SeriesState>()
  for (const t of txs) {
    if (!t.isRecurring || !t.seriesKey) continue
    const m = t.date.slice(0, 7)
    let s = series.get(t.seriesKey)
    if (!s) {
      s = {
        categoryId: t.categoryId,
        lastMonth: m,
        seedDate: t.date,
        seed: t.amount,
        months: new Set(),
      }
      series.set(t.seriesKey, s)
    }
    s.months.add(m)
    if (m > s.lastMonth) s.lastMonth = m
    if (t.date > s.seedDate) {
      s.seedDate = t.date
      s.seed = t.amount
    }
  }
  let skippedNonMonthly = 0
  const activeSeries: SeriesState[] = []
  for (const s of series.values()) {
    if (s.lastMonth < histEnd) continue // encerrada: sem ocorrências nos últimos meses
    const evidence = [
      s.lastMonth,
      addMonthsKey(s.lastMonth, -1),
      addMonthsKey(s.lastMonth, -2),
    ].filter((m) => s.months.has(m)).length
    if (evidence < 2) {
      skippedNonMonthly++
      continue
    }
    activeSeries.push(s)
  }

  // Comprometidos cadastrados (data futura) e ocorrências de recorrência já cadastradas
  const committedTotal: number[] = new Array(PROJECTION_MONTHS).fill(0)
  const committedAt = new Map<string, number[]>()
  let registeredOccurrences = 0
  for (const t of future) {
    const j = projMonths.indexOf(t.date.slice(0, 7))
    if (j < 0) continue
    committedTotal[j] += t.amount
    addToArray(committedAt, t.categoryId, j, t.amount)
    if (t.isRecurring && horizonSet.has(t.date.slice(0, 7))) registeredOccurrences++
  }

  // Semente de recorrência só depois da última ocorrência cadastrada
  const recurringTotal: number[] = new Array(PROJECTION_MONTHS).fill(0)
  const recurringAt = new Map<string, number[]>()
  const recurringOcc: number[] = new Array(PROJECTION_MONTHS).fill(0)
  for (const s of activeSeries) {
    projMonths.forEach((m, j) => {
      if (m > s.lastMonth) {
        recurringTotal[j] += s.seed
        addToArray(recurringAt, s.categoryId, j, s.seed)
        recurringOcc[j]++
      }
    })
  }

  // Estimativa variável por categoria: outliers suavizados, regressão, tendência amortecida, cenário
  const scenarioFactor = 1 + scenarioPct / 100
  const estimatedTotal: number[] = new Array(PROJECTION_MONTHS).fill(0)
  const estimatedAt = new Map<string, number[]>()
  const outliers: OutlierNote[] = []
  for (const catId of catIds) {
    const vMap = varByCatMonth.get(catId)
    const raw = windowMonths.map((m) => vMap?.get(m) ?? 0)
    const cleaned = cleanOutliers(raw)
    for (const i of cleaned.outlierIndexes) {
      outliers.push({
        category: catMeta.get(catId)?.name ?? 'Sem categoria',
        month: windowMonths[i],
        amount: round2(raw[i]),
        smoothedTo: round2(cleaned.values[i]),
      })
    }
    const reg = linearRegression(cleaned.values)
    const fittedLast = reg.intercept + reg.slope * (windowLen - 1)
    projMonths.forEach((m, j) => {
      const level = Math.max(0, fittedLast + TREND_DAMPING * reg.slope * (j + 1))
      const v = level * seasonalIdx(m) * scenarioFactor
      addToArray(estimatedAt, catId, j, v)
      estimatedTotal[j] += v
    })
  }

  const projection: ProjectionPoint[] = projMonths.map((m, j) => {
    const byCategory: Record<string, number> = {}
    for (const catId of catIds) {
      const v =
        (committedAt.get(catId)?.[j] ?? 0) +
        (recurringAt.get(catId)?.[j] ?? 0) +
        (estimatedAt.get(catId)?.[j] ?? 0)
      if (v) byCategory[catId] = round2(v)
    }
    const total = committedTotal[j] + recurringTotal[j] + estimatedTotal[j]
    return {
      month: m,
      committed: round2(committedTotal[j]),
      recurring: round2(recurringTotal[j]),
      estimated: round2(estimatedTotal[j]),
      total: round2(total),
      byCategory,
    }
  })

  // Indicadores
  const averageLast = (k: number): number | null =>
    availableMonths >= k
      ? round2(mean(backMonths.slice(backMonths.length - k).map((m) => totalByMonth.get(m) ?? 0)))
      : null
  const sumFirst = (k: number): number =>
    round2(projection.slice(0, k).reduce((s, p) => s + p.total, 0))
  const histAverage = round2(mean(windowTotals))
  const horizonPoints = projection.slice(0, opts.horizonMonths)
  const projectedAverage = round2(mean(horizonPoints.map((p) => p.total)))
  const growthPct =
    histAverage > 0 ? Math.round((projectedAverage / histAverage - 1) * 1000) / 10 : null
  const trendReg = linearRegression(windowTotals)
  const trendMean = mean(windowTotals)
  const slopePct = trendMean > 0 ? Math.round((trendReg.slope / trendMean) * 1000) / 10 : null
  let direction: TrendDirection = 'estabilidade'
  if (slopePct !== null && slopePct > TREND_THRESHOLD_PCT) direction = 'crescimento'
  else if (slopePct !== null && slopePct < -TREND_THRESHOLD_PCT) direction = 'redução'

  const committedInHorizon = future.filter((t) => horizonSet.has(t.date.slice(0, 7)))
  const categories: CategoryMeta[] = catIds
    .map((id) => ({
      id,
      name: catMeta.get(id)?.name ?? 'Sem categoria',
      color: catMeta.get(id)?.color ?? '#94a3b8',
      projectedTotal: round2(horizonPoints.reduce((s, p) => s + (p.byCategory[id] ?? 0), 0)),
    }))
    .filter((c) => c.projectedTotal > 0)
    .sort((a, b) => b.projectedTotal - a.projectedTotal)

  return {
    sufficient: true,
    currentMonth: cm,
    availableMonths,
    windowMonths: windowLen,
    historyRequested: opts.historyMonths,
    scenario: opts.scenario,
    scenarioAdjustPct: scenarioPct,
    realizedCurrentMonth,
    history,
    projection,
    horizonMonths: opts.horizonMonths,
    averages: { m3: averageLast(3), m6: averageLast(6), m12: averageLast(12) },
    nextMonth: projection[0]?.total ?? null,
    accumulated: { m3: sumFirst(3), m6: sumFirst(6), m12: sumFirst(12) },
    histAverage,
    projectedAverage,
    growthPct,
    trend: {
      slope: round2(trendReg.slope),
      intercept: round2(trendReg.intercept),
      slopePct,
      direction,
    },
    seasonality,
    outliers,
    recurring: {
      series: activeSeries.length,
      skippedNonMonthly,
      registeredOccurrences,
      projectedOccurrences: recurringOcc.slice(0, opts.horizonMonths).reduce((s, n) => s + n, 0),
    },
    committed: {
      count: committedInHorizon.length,
      total: round2(committedInHorizon.reduce((s, t) => s + t.amount, 0)),
    },
    categories,
  }
}
