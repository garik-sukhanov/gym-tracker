import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getExercise, softDeleteExercise, updateExercise } from '../db'
import { exerciseStats } from '../lib/stats'
import { ProgressChart, type ChartPoint } from '../components/ProgressChart'
import { formatDay } from '../lib/format'
import type { Exercise, WorkoutSet } from '../types'
import { ExerciseFilter } from '../components/ExerciseFilter'
import { WeightTargets } from '../components/WeightTargets'
import { filterExercises, kindOf, exerciseMeta as meta } from '../lib/muscles'
import { cardioLine } from '../lib/format'

interface Props {
  onLog: (id: string) => void
  onCreate: () => void
  onEdit: (ex: Exercise) => void
  onRebind: (id: string) => void
}

export function ManageScreen({ onLog, onCreate, onEdit, onRebind }: Props) {
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [chips, setChips] = useState<string[]>([])

  const exercises = useLiveQuery(async () => {
    const all = await db.exercises.filter((e) => e.deleted === 0).toArray()
    all.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    return all
  }, [])

  if (selected) {
    return (
      <ExerciseDetail
        exerciseId={selected}
        onBack={() => setSelected(null)}
        onLog={onLog}
        onEdit={onEdit}
        onRebind={onRebind}
      />
    )
  }

  return (
    <div className="screen">
      <button type="button" className="btn btn--primary" onClick={onCreate}>
        + Новое упражнение
      </button>

      {exercises && exercises.length > 0 && (
        <ExerciseFilter query={query} onQuery={setQuery} chips={chips} onChips={setChips} />
      )}

      {!exercises || exercises.length === 0 ? (
        <p className="muted small">
          Упражнений пока нет. Отсканируй QR или создай вручную (гантели, свободные веса).
        </p>
      ) : filterExercises(exercises, query, chips).length === 0 ? (
        <p className="muted small">Ничего не найдено.</p>
      ) : (
        <ul className="picklist picklist--cards">
          {filterExercises(exercises, query, chips).map((e) => (
            <li key={e.id}>
              <button type="button" className="picklist__item" onClick={() => setSelected(e.id)}>
                <span className="picklist__col">
                  <span className="picklist__name">{e.name}</span>
                  <span className="muted small">{meta(e)}</span>
                </span>
                <span className="picklist__chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}


interface DetailProps {
  exerciseId: string
  onBack: () => void
  onLog: (id: string) => void
  onEdit: (ex: Exercise) => void
  onRebind: (id: string) => void
}

function ExerciseDetail({ exerciseId, onBack, onLog, onEdit, onRebind }: DetailProps) {
  const exercise = useLiveQuery(() => getExercise(exerciseId), [exerciseId])
  const sets = useLiveQuery(
    async () => {
      const all = await db.sets
        .where('exerciseId')
        .equals(exerciseId)
        .filter((s) => s.deleted === 0)
        .toArray()
      return all
    },
    [exerciseId],
    [] as WorkoutSet[],
  )

  if (exercise === undefined) {
    return (
      <div className="screen">
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          ‹ Назад
        </button>
        <p className="muted small">Упражнение не найдено.</p>
      </div>
    )
  }

  const stats = exerciseStats(sets)
  const recent = [...stats].reverse()
  const points: ChartPoint[] = stats.map((s) => ({
    label: shortDay(s.date),
    value: s.maxWeight,
  }))
  const best = stats.reduce((m, s) => Math.max(m, s.maxWeight), 0)
  const bestE1rm = stats.reduce((m, s) => Math.max(m, s.e1rm), 0)

  async function unbind() {
    await updateExercise(exerciseId, { qrCode: null, machineNumber: null })
  }

  async function remove() {
    if (!window.confirm(`Удалить «${exercise!.name}»? Подходы останутся в журнале.`)) return
    await softDeleteExercise(exerciseId)
    onBack()
  }

  return (
    <div className="screen">
      <button type="button" className="btn btn--ghost" onClick={onBack}>
        ‹ Все упражнения
      </button>

      <section className="card">
        <div className="card__head">
          <h2 className="card__title card__title--lg">{exercise.name}</h2>
          {exercise.machineNumber != null && <span className="badge">№{exercise.machineNumber}</span>}
        </div>
        <p className="muted small">{meta(exercise)}</p>
        <div className="btn-grid">
          <button type="button" className="btn btn--primary" onClick={() => onLog(exerciseId)}>
            Запись
          </button>
          <button type="button" className="btn" onClick={() => onEdit(exercise)}>
            Изменить
          </button>
          <button type="button" className="btn" onClick={() => onRebind(exerciseId)}>
            Привязать QR
          </button>
          {exercise.qrCode && (
            <button type="button" className="btn" onClick={unbind}>
              Отвязать QR
            </button>
          )}
          <button type="button" className="btn btn--danger" onClick={remove}>
            Удалить
          </button>
        </div>
      </section>

      {kindOf(exercise) === 'strength' && sets.length > 0 && <WeightTargets exercise={exercise} />}

      {kindOf(exercise) === 'cardio' ? (
        <CardioStats sets={sets} />
      ) : stats.length === 0 ? (
        <section className="card">
          <p className="muted small">Ещё нет записанных подходов.</p>
        </section>
      ) : (
        <>
          <section className="card">
            <h2 className="card__title">Прогресс веса</h2>
            <ProgressChart points={points} />
            <div className="stat-row">
              <div className="stat">
                <span className="stat__num">{best}</span>
                <span className="muted small">макс. вес, кг</span>
              </div>
              <div className="stat">
                <span className="stat__num">{bestE1rm}</span>
                <span className="muted small">оценка 1ПМ, кг</span>
              </div>
              <div className="stat">
                <span className="stat__num">{stats.length}</span>
                <span className="muted small">тренировок</span>
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card__title">По датам</h2>
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Макс. вес</th>
                  <th>Повт.</th>
                  <th>Тоннаж</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr key={s.day}>
                    <td>{formatDay(s.date)}</td>
                    <td>{s.maxWeight} кг</td>
                    <td>{s.topReps || '—'}</td>
                    <td>{s.volume} кг</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
}

// Кардио: график скорости и таблица по датам (скорость, время, дистанция).
function CardioStats({ sets }: { sets: WorkoutSet[] }) {
  const cardio = sets.filter((s) => s.speed != null || s.durationMin != null)
  if (!cardio.length) {
    return (
      <section className="card">
        <p className="muted small">Ещё нет записанных подходов.</p>
      </section>
    )
  }
  const byDay = new Map<string, WorkoutSet[]>()
  for (const s of cardio) {
    const k = s.performedAt.slice(0, 10)
    const arr = byDay.get(k)
    if (arr) arr.push(s)
    else byDay.set(k, [s])
  }
  const days = [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, arr]) => {
      const speed = arr.reduce((m, s) => Math.max(m, s.speed ?? 0), 0)
      const minutes = arr.reduce((m, s) => m + (s.durationMin ?? 0), 0)
      const km = arr.reduce((m, s) => m + ((s.speed ?? 0) * (s.durationMin ?? 0)) / 60, 0)
      return { day, date: arr[0].performedAt, speed, minutes, km: Math.round(km * 10) / 10 }
    })
  const points: ChartPoint[] = days.map((d) => ({ label: shortDay(d.date), value: d.speed }))
  const best = days.reduce((m, d) => Math.max(m, d.speed), 0)
  const longest = days.reduce((m, d) => Math.max(m, d.minutes), 0)
  const last = cardio.reduce((m, s) => (s.performedAt > m.performedAt ? s : m), cardio[0])

  return (
    <>
      <section className="card">
        <h2 className="card__title">Скорость</h2>
        <ProgressChart points={points} unit="км/ч" />
        <div className="stat-row">
          <div className="stat">
            <span className="stat__num">{best}</span>
            <span className="muted small">макс. км/ч</span>
          </div>
          <div className="stat">
            <span className="stat__num">{longest}</span>
            <span className="muted small">макс. мин</span>
          </div>
          <div className="stat">
            <span className="stat__num">{days.length}</span>
            <span className="muted small">тренировок</span>
          </div>
        </div>
        <p className="muted small">Последний раз: {cardioLine(last.speed ?? null, last.durationMin ?? null)}</p>
      </section>

      <section className="card">
        <h2 className="card__title">По датам</h2>
        <table className="stats-table">
          <thead>
            <tr>
              <th>Дата</th>
              <th>Скорость</th>
              <th>Время</th>
              <th>Дист.</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day}>
                <td>{formatDay(d.date)}</td>
                <td>{d.speed || '—'} км/ч</td>
                <td>{d.minutes || '—'} мин</td>
                <td>{d.km ? `${d.km} км` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
