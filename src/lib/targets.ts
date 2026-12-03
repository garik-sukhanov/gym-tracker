import type { WorkoutSet } from '../types'
import { dayKey } from './format'

// Цели для виджета «разминка / рабочий / максимальный».
//
// Как считается (коротко):
// 1. Факт — подходы последней тренировки этого упражнения:
//    макс. = самый тяжёлый подход; рабочий = самый частый вес среди подходов
//    не легче 80% от максимального; разминка = самый лёгкий подход легче 80%.
// 2. Сила = лучший расчётный 1ПМ (формула Эпли: вес × (1 + повторы/30))
//    за последние 3 тренировки упражнения.
// 3. Перерыв = самый длинный промежуток БЕЗ ЕДИНОЙ тренировки (любой) от первой
//    из этих 3 тренировок до сегодня. Неделя+ отдыха — минус 5%, 2 недели — 10%,
//    3 недели — 15%, 6+ недель — 20%. Без перерыва цель = +2,5% (один шаг прогрессии).
// 4. Из целевого 1ПМ обратно получаем веса: рабочий — на твоё обычное число повторов,
//    максимальный — на 3–5 повторов, разминка — в той же доле от рабочего, что и
//    в факте (если разминки не было — 50% рабочего на 12 повторов).
//    Веса округляются вниз до шага тренажёра. Если новый вес не набирается — цель
//    «тот же вес, +1 повтор» (двойная прогрессия).

export interface Load {
  weight: number // кг итог (для «своего веса» — отягощение)
  reps: number
}

export interface TargetRow {
  actual: Load | null
  plan: Load | null
}

export interface Targets {
  mode: 'weight' | 'reps' // reps — упражнение со своим весом без отягощения
  lastDay: string // дата последней тренировки упражнения (ISO подхода)
  warmup: TargetRow
  working: TargetRow
  max: TargetRow
  breakDays: number // самый длинный перерыв без тренировок, дней
  penalty: number // 0..0.2
  growth: number // 0 | 0.025
  stale: boolean // упражнение давно не делали (14+ дней), хотя в зал ходил
}

const BASE_DAYS = 3
const WORK_RATIO = 0.8
const GROWTH = 0.025

export function breakPenalty(daysOff: number): number {
  if (daysOff >= 42) return 0.2
  if (daysOff >= 21) return 0.15
  if (daysOff >= 14) return 0.1
  if (daysOff >= 7) return 0.05
  return 0
}

export function e1rm(w: number, r: number): number {
  return w * (1 + Math.min(r, 15) / 30)
}

function weightFor(oneRm: number, reps: number): number {
  return oneRm / (1 + Math.min(reps, 15) / 30)
}

function dayNum(day: string): number {
  return Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
}

/**
 * @param exSets   подходы этого упражнения (силовые)
 * @param allDays  дни (YYYY-MM-DD), когда была хоть одна тренировка — любое упражнение
 * @param step     шаг веса в кг (итог, с учётом множителя)
 * @param today    YYYY-MM-DD
 */
export function computeTargets(
  exSets: WorkoutSet[],
  allDays: string[],
  step: number,
  bodyweight: boolean,
  today: string,
): Targets | null {
  const live = exSets.filter((s) => s.deleted === 0 && s.reps != null && s.reps > 0)
  if (!live.length) return null

  const byDay = new Map<string, WorkoutSet[]>()
  for (const s of live) {
    const k = dayKey(s.performedAt)
    const arr = byDay.get(k)
    if (arr) arr.push(s)
    else byDay.set(k, [s])
  }
  const days = [...byDay.keys()].sort()
  const lastKey = days[days.length - 1]
  const lastSets = byDay.get(lastKey)!
  const lastDay = lastSets.reduce((m, s) => (s.performedAt > m ? s.performedAt : m), lastSets[0].performedAt)
  const baseKeys = days.slice(-BASE_DAYS)
  const baseSets = baseKeys.flatMap((k) => byDay.get(k)!)

  // Перерыв в тренировках вообще (любые упражнения) от первой базовой тренировки до сегодня.
  const from = baseKeys[0]
  const span = [...new Set(allDays.filter((d) => d >= from && d <= today).concat(baseKeys))].sort()
  if (span[span.length - 1] !== today) span.push(today)
  let maxGap = 0
  for (let i = 1; i < span.length; i++) maxGap = Math.max(maxGap, dayNum(span[i]) - dayNum(span[i - 1]))
  const breakDays = Math.max(0, maxGap - 1)
  const penalty = breakPenalty(breakDays)

  // Упражнение давно не делали, но в зал ходил — прибавку не закладываем.
  const stale = penalty === 0 && dayNum(today) - dayNum(lastKey) >= 14
  const growth = penalty === 0 && !stale ? GROWTH : 0
  const factor = penalty > 0 ? 1 - penalty : 1 + growth

  const actual = pickActual(lastSets)
  const extraMax = baseSets.reduce((m, s) => Math.max(m, s.weight ?? 0), 0)

  // Свой вес без отягощения — прогрессируем повторами.
  if (bodyweight && extraMax <= 0) {
    const repsPlan = (r: number) =>
      penalty > 0 ? Math.max(1, Math.floor(r * (1 - penalty))) : growth > 0 ? r + 1 : r
    const bestReps = baseSets.reduce((m, s) => Math.max(m, s.reps ?? 0), 0)
    // Рабочие повторы — медиана последней тренировки (макс. — лучший подход).
    const sorted = lastSets.map((s) => s.reps ?? 0).sort((a, b) => a - b)
    const workReps = sorted[Math.floor((sorted.length - 1) / 2)]
    actual.working = { weight: 0, reps: workReps }
    actual.warmup = null
    return {
      mode: 'reps',
      lastDay,
      warmup: { actual: actual.warmup, plan: { weight: 0, reps: Math.max(1, Math.round(workReps / 2)) } },
      working: { actual: actual.working, plan: { weight: 0, reps: repsPlan(workReps) } },
      max: { actual: actual.max, plan: { weight: 0, reps: repsPlan(bestReps) } },
      breakDays,
      penalty,
      growth,
      stale,
    }
  }

  const base = baseSets.reduce((m, s) => Math.max(m, e1rm(s.weight ?? 0, s.reps ?? 0)), 0)
  const target = base * factor
  const floorStep = (w: number) => Math.max(0, Math.floor(w / step + 1e-6) * step)

  const workReps = clamp(actual.working?.reps ?? 10, 1, 20)
  const maxReps = clamp(Math.min(actual.max?.reps ?? 5, 5), 1, 5)

  const plan = (reps: number, act: Load | null): Load => {
    const w = round2(floorStep(weightFor(target, reps)))
    // Прибавка меньше шага — держим вес и добавляем повтор.
    if (growth > 0 && act && w <= act.weight && act.reps >= reps) {
      return { weight: act.weight, reps: act.reps + 1 }
    }
    return { weight: w, reps }
  }

  const workingPlan = plan(workReps, actual.working)
  const maxPlan = plan(maxReps, actual.max)
  if (maxPlan.weight < workingPlan.weight) maxPlan.weight = workingPlan.weight
  // Разминка — в той же доле от рабочего, что и в факте (по умолчанию 50% на 12 повторов).
  const warmRatio =
    actual.warmup && actual.working && actual.working.weight > 0
      ? actual.warmup.weight / actual.working.weight
      : 0.5
  const warmPlan: Load = {
    weight: round2(floorStep(workingPlan.weight * warmRatio)),
    reps: actual.warmup?.reps ?? 12,
  }

  return {
    mode: 'weight',
    lastDay,
    warmup: { actual: actual.warmup, plan: warmPlan },
    working: { actual: actual.working, plan: workingPlan },
    max: { actual: actual.max, plan: maxPlan },
    breakDays,
    penalty,
    growth,
    stale,
  }
}

// Факт за одну тренировку: макс., рабочий (самый частый вес ≥ 80% макс.), разминка.
function pickActual(sets: WorkoutSet[]): { warmup: Load | null; working: Load | null; max: Load | null } {
  const loads = sets.map((s) => ({ weight: s.weight ?? 0, reps: s.reps ?? 0 }))
  let max = loads[0]
  for (const l of loads) {
    if (l.weight > max.weight || (l.weight === max.weight && l.reps > max.reps)) max = l
  }

  const heavy = loads.filter((l) => l.weight >= max.weight * WORK_RATIO)
  const freq = new Map<number, { count: number; reps: number }>()
  for (const l of heavy) {
    const f = freq.get(l.weight)
    if (f) {
      f.count++
      f.reps = Math.max(f.reps, l.reps)
    } else freq.set(l.weight, { count: 1, reps: l.reps })
  }
  let working: Load = max
  let bestCount = 0
  for (const [w, f] of freq) {
    if (f.count > bestCount || (f.count === bestCount && w > working.weight)) {
      bestCount = f.count
      working = { weight: w, reps: f.reps }
    }
  }

  const light = loads.filter((l) => l.weight < max.weight * WORK_RATIO)
  let warmup: Load | null = null
  for (const l of light) {
    if (!warmup || l.weight < warmup.weight || (l.weight === warmup.weight && l.reps > warmup.reps)) warmup = l
  }
  return { warmup, working, max }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}
