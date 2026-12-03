import { MUSCLE_GROUPS, FILTER_CARDIO, FILTER_UNTAGGED } from '../lib/muscles'

interface Props {
  query: string
  onQuery: (q: string) => void
  chips: string[]
  onChips: (c: string[]) => void
}

const CHIPS: { key: string; label: string }[] = [
  ...MUSCLE_GROUPS,
  { key: FILTER_CARDIO, label: 'Кардио' },
  { key: FILTER_UNTAGGED, label: 'Без группы' },
]

// Поиск по названию + чипсы групп мышц. Можно выбрать несколько чипсов.
export function ExerciseFilter({ query, onQuery, chips, onChips }: Props) {
  function toggle(key: string) {
    onChips(chips.includes(key) ? chips.filter((c) => c !== key) : [...chips, key])
  }

  return (
    <div className="filter">
      <div className="search">
        <input
          className="field search__input"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Поиск упражнения"
          aria-label="Поиск по названию"
        />
        {query && (
          <button type="button" className="search__clear" aria-label="Очистить" onClick={() => onQuery('')}>
            ✕
          </button>
        )}
      </div>
      <div className="chips" role="group" aria-label="Группы мышц">
        {chips.length > 0 && (
          <button type="button" className="chip chip--reset" onClick={() => onChips([])}>
            Все
          </button>
        )}
        {CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={chips.includes(c.key) ? 'chip is-active' : 'chip'}
            aria-pressed={chips.includes(c.key)}
            onClick={() => toggle(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// Чипсы-выбор групп мышц в форме упражнения.
export function MusclePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  function toggle(key: string) {
    onChange(value.includes(key) ? value.filter((c) => c !== key) : [...value, key])
  }
  return (
    <div className="chips chips--wrap" role="group" aria-label="Группы мышц">
      {MUSCLE_GROUPS.map((g) => (
        <button
          key={g.key}
          type="button"
          className={value.includes(g.key) ? 'chip is-active' : 'chip'}
          aria-pressed={value.includes(g.key)}
          onClick={() => toggle(g.key)}
        >
          {g.label}
        </button>
      ))}
    </div>
  )
}
