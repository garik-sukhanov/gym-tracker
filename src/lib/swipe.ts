import { useRef, type TouchEvent } from 'react'

// Свайп вправо = «назад». Экран едет за пальцем; если сдвинули дальше порога —
// вызываем onBack, иначе возвращаем на место. Вертикальная прокрутка не мешает:
// жест захватываем, только когда движение явно горизонтальное.
const THRESHOLD = 80

export function useSwipeBack(onBack: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const mode = useRef<'idle' | 'swipe' | 'scroll'>('idle')
  const el = useRef<HTMLDivElement | null>(null)

  function setShift(px: number, animate: boolean) {
    const node = el.current
    if (!node) return
    node.style.transition = animate ? 'transform 0.2s ease, opacity 0.2s ease' : 'none'
    node.style.transform = px ? `translateX(${px}px)` : ''
    node.style.opacity = px ? String(Math.max(0.4, 1 - px / 400)) : ''
  }

  function onTouchStart(e: TouchEvent) {
    // Не перехватываем жесты в горизонтально прокручиваемых блоках (чипсы, таблицы).
    const target = e.target as HTMLElement
    if (target.closest('.chips, .stats-table, input, textarea')) {
      start.current = null
      return
    }
    const t = e.touches[0]
    start.current = { x: t.clientX, y: t.clientY }
    mode.current = 'idle'
  }

  function onTouchMove(e: TouchEvent) {
    if (!start.current) return
    const t = e.touches[0]
    const dx = t.clientX - start.current.x
    const dy = t.clientY - start.current.y
    if (mode.current === 'idle') {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
      mode.current = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5 ? 'swipe' : 'scroll'
    }
    if (mode.current === 'swipe') setShift(Math.max(0, dx), false)
  }

  function onTouchEnd(e: TouchEvent) {
    if (!start.current || mode.current !== 'swipe') {
      start.current = null
      return
    }
    const dx = e.changedTouches[0].clientX - start.current.x
    start.current = null
    mode.current = 'idle'
    if (dx > THRESHOLD) {
      setShift(window.innerWidth, true)
      window.setTimeout(onBack, 180)
    } else {
      setShift(0, true)
    }
  }

  return { ref: el, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd }
}
