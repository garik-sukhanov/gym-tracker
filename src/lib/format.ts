import type { WorkoutSet } from '../types'
import { trimNum } from './units'

export function dayKey(iso: string): string {
  return iso.slice(0, 10)
}

// Основная строка подхода. Для упражнений со своим весом вес — это отягощение
// сверх собственного: «+15 кг × 10», а пустой/нулевой вес — «Свой вес × 10».
export function setMainLine(s: WorkoutSet): string {
  if (isCardioSet(s)) return cardioLine(s.speed ?? null, s.durationMin ?? null)
  const reps = s.reps ?? '—'
  if (s.bodyweight) {
    const w = s.weight ?? 0
    return w > 0 ? `+${trimNum(w)} кг × ${reps}` : `Свой вес × ${reps}`
  }
  return `${s.weight ?? '—'} кг × ${reps}`
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Кардио-подход: есть скорость или время (вес у кардио не пишется).
export function isCardioSet(s: WorkoutSet): boolean {
  return s.speed != null || s.durationMin != null
}

// «10 км/ч · 30 мин · ≈5 км». Дистанцию считаем, только если есть оба значения.
export function cardioLine(speed: number | null, durationMin: number | null): string {
  const parts: string[] = []
  parts.push(speed != null ? `${trimNum(speed)} км/ч` : '— км/ч')
  parts.push(durationMin != null ? `${trimNum(durationMin)} мин` : '— мин')
  if (speed != null && durationMin != null && speed > 0 && durationMin > 0) {
    parts.push(`≈${trimNum(Math.round(((speed * durationMin) / 60) * 10) / 10)} км`)
  }
  return parts.join(' · ')
}
