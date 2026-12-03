import type { Exercise, ExerciseKind } from '../types'
import { unitLabel } from './units'

// Группы мышц для разметки упражнений и фильтра-чипсов.
// Храним ключ (стабильный), показываем label. Порядок — как в списке чипсов.
export const MUSCLE_GROUPS = [
  { key: 'chest', label: 'Грудь' },
  { key: 'back', label: 'Спина' },
  { key: 'shoulders', label: 'Плечи' },
  { key: 'biceps', label: 'Бицепс' },
  { key: 'triceps', label: 'Трицепс' },
  { key: 'forearms', label: 'Предплечья' },
  { key: 'abs', label: 'Пресс' },
  { key: 'quads', label: 'Квадрицепс' },
  { key: 'hamstrings', label: 'Бицепс бедра' },
  { key: 'glutes', label: 'Ягодицы' },
  { key: 'calves', label: 'Икры' },
] as const

const LABELS = new Map<string, string>(MUSCLE_GROUPS.map((g) => [g.key, g.label]))

export function muscleLabel(key: string): string {
  return LABELS.get(key) ?? key
}

export function kindOf(e: Pick<Exercise, 'kind'>): ExerciseKind {
  return e.kind === 'cardio' ? 'cardio' : 'strength'
}

export function groupsOf(e: Pick<Exercise, 'muscleGroups'>): string[] {
  return Array.isArray(e.muscleGroups) ? e.muscleGroups : []
}

// Специальные чипсы фильтра помимо групп мышц.
export const FILTER_CARDIO = '__cardio'
export const FILTER_UNTAGGED = '__untagged'

// Поиск по подстроке названия (без учёта регистра и ё/е) + фильтр по выбранным чипсам.
// Несколько выбранных групп — «или»: показываем упражнения, где есть хотя бы одна из них.
export function filterExercises(list: Exercise[], query: string, chips: string[]): Exercise[] {
  const q = norm(query)
  return list.filter((e) => {
    if (q && !norm(e.name).includes(q)) return false
    if (chips.length === 0) return true
    const groups = groupsOf(e)
    return chips.some((c) => {
      if (c === FILTER_CARDIO) return kindOf(e) === 'cardio'
      if (c === FILTER_UNTAGGED) return groups.length === 0 && kindOf(e) !== 'cardio'
      return groups.includes(c)
    })
  })
}

function norm(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е').trim()
}

// Короткая строка-описание упражнения для списков.
export function exerciseMeta(e: Exercise): string {
  const parts: string[] = []
  const groups = groupsOf(e)
  if (groups.length) parts.push(groups.map(muscleLabel).join(', '))
  if (kindOf(e) === 'cardio') {
    parts.push('кардио')
  } else {
    parts.push(unitLabel(e.unit))
    if (e.multiplier > 1) parts.push(`×${e.multiplier}`)
    if (e.bodyweight) parts.push('свой вес')
  }
  parts.push(e.qrCode ? (e.machineNumber != null ? `QR №${e.machineNumber}` : 'QR') : 'без QR')
  return parts.join(' · ')
}
