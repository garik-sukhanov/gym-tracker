import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { computeTargets, type Load, type Targets } from '../lib/targets'
import { dayKey } from '../lib/format'
import { nowIso } from '../lib/id'
import { toKg, trimNum, WEIGHT_STEP } from '../lib/units'
import type { Exercise } from '../types'

// Виджет вверху страницы упражнения: разминочный / рабочий / максимальный вес —
// факт последней тренировки и расчётная цель с учётом перерывов в тренировках.
export function WeightTargets({ exercise }: { exercise: Exercise }) {
  const t = useLiveQuery(
    async () => {
      const [exSets, all] = await Promise.all([
        db.sets.where('exerciseId').equals(exercise.id).filter((s) => s.deleted === 0).toArray(),
        db.sets.filter((s) => s.deleted === 0).toArray(),
      ])
      const allDays = [...new Set(all.map((s) => dayKey(s.performedAt)))]
      const m = exercise.multiplier || 1
      const step = toKg(WEIGHT_STEP[exercise.unit], exercise.unit) * m
      return computeTargets(exSets, allDays, step, !!exercise.bodyweight, dayKey(nowIso()))
    },
    [exercise.id, exercise.unit, exercise.multiplier, exercise.bodyweight],
  )

  if (t === undefined) return null

  if (t === null) {
    return (
      <section className="card">
        <h2 className="card__title">Веса</h2>
        <p className="muted small targets__note">
          Запиши подходы — здесь появятся разминочный, рабочий и максимальный вес с целью на
          следующую тренировку.
        </p>
      </section>
    )
  }

  const fmt = (l: Load | null) => (l ? loadLine(l, t, !!exercise.bodyweight) : '—')

  return (
    <section className="card">
      <div className="targets">
        <span />
        <span className="targets__head">Факт · {shortDay(t.lastDay)}</span>
        <span className="targets__head">Цель</span>

        <span className="targets__label">Разминка</span>
        <span className="targets__val">{fmt(t.warmup.actual)}</span>
        <span className="targets__val targets__val--plan">{fmt(t.warmup.plan)}</span>

        <span className="targets__label">Рабочий</span>
        <span className="targets__val">{fmt(t.working.actual)}</span>
        <span className="targets__val targets__val--plan">{fmt(t.working.plan)}</span>

        <span className="targets__label">Макс.</span>
        <span className="targets__val">{fmt(t.max.actual)}</span>
        <span className="targets__val targets__val--plan">{fmt(t.max.plan)}</span>
      </div>

      {t.penalty > 0 ? (
        <p className="small targets__note targets__note--warn">
          Перерыв {t.breakDays} дн. без тренировок — цели снижены на {Math.round(t.penalty * 100)}%.
          Возвращайся к прежним весам постепенно.
        </p>
      ) : t.stale ? (
        <p className="muted small targets__note">
          Упражнение давно не делал — цель без прибавки, сначала повтори прежний уровень.
        </p>
      ) : (
        <p className="muted small targets__note">
          Цель — +2,5% к силе. Если вес не набирается шагом тренажёра — тот же вес, +1 повтор.
        </p>
      )}

      <details className="small muted">
        <summary>Как считается</summary>
        <p className="targets__note">
          Факт — последняя тренировка: макс. — самый тяжёлый подход, рабочий — самый частый вес
          не легче 80% от макс., разминка — самый лёгкий подход. Сила — лучший расчётный 1ПМ
          (вес × (1 + повторы/30)) за последние 3 тренировки этого упражнения. Если с тех пор
          был перерыв без единой тренировки в зале: от 7 дней — −5%, от 14 — −10%, от 21 — −15%,
          от 42 — −20%. Без перерыва — +2,5%. Из этой силы обратно получаем вес на твоё число
          повторов; разминка — в той же доле от рабочего, что обычно (или 50% на 12 повторов).
        </p>
      </details>
    </section>
  )
}

function loadLine(l: Load, t: Targets, bodyweight: boolean): string {
  if (t.mode === 'reps') return `свой вес × ${l.reps}`
  const w = bodyweight ? (l.weight > 0 ? `+${trimNum(l.weight)}` : 'свой вес') : trimNum(l.weight)
  return `${w}${bodyweight && l.weight <= 0 ? '' : ' кг'} × ${l.reps}`
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}
