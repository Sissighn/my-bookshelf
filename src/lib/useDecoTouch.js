import { useEffect, useRef, useState } from 'react'

function placementAt(x, y) {
  const element = document.elementFromPoint(x, y)?.closest('[data-shelf-item], [data-shelf-end]')
  if (!element) return null
  if (element.hasAttribute('data-shelf-end')) return { id: null, side: 'after' }
  const rect = element.getBoundingClientRect()
  return { id: element.dataset.shelfItem, side: x < rect.left + rect.width / 2 ? 'before' : 'after' }
}

export default function useDecoTouch(onDrop) {
  const gesture = useRef(null)
  const suppressClick = useRef(null)
  const [drag, setDrag] = useState(null)
  const dragging = Boolean(drag)

  useEffect(() => {
    if (!dragging) return
    let frame

    function scrollAtEdge() {
      const position = gesture.current?.position
      if (position) {
        const { x, y } = position
        const edge = 64
        const bottom = window.visualViewport?.height ?? window.innerHeight
        const speed = y < edge ? -(edge - y) / 5 : Math.max(0, y - (bottom - edge)) / 5
        if (speed) {
          const previous = window.scrollY
          window.scrollBy(0, Math.round(speed))
          if (window.scrollY !== previous) {
            const target = placementAt(x, y)
            setDrag((current) => current && { ...current, target })
          }
        }
      }
      frame = requestAnimationFrame(scrollAtEdge)
    }

    frame = requestAnimationFrame(scrollAtEdge)
    return () => cancelAnimationFrame(frame)
  }, [dragging])

  function bind(source) {
    return {
      onPointerDown(event) {
        suppressClick.current = null
        if (!event.isPrimary || !['touch', 'pen'].includes(event.pointerType)) return
        gesture.current = { source, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      },
      onPointerMove(event) {
        const active = gesture.current
        if (!active || active.pointerId !== event.pointerId) return
        const { clientX: x, clientY: y } = event
        if (!active.moved && Math.hypot(x - active.x, y - active.y) < 9) return

        active.moved = true
        active.position = { x, y }
        setDrag({ source: active.source, x, y, target: placementAt(x, y) })
      },
      onPointerUp(event) {
        const active = gesture.current
        if (!active || active.pointerId !== event.pointerId) return
        gesture.current = null
        setDrag(null)
        if (!active.moved) return

        suppressClick.current = event.currentTarget
        const target = placementAt(event.clientX, event.clientY)
        if (target) onDrop(active.source, target)
      },
      onPointerCancel(event) {
        if (gesture.current?.pointerId !== event.pointerId) return
        gesture.current = null
        setDrag(null)
      },
      onClickCapture(event) {
        if (event.detail === 0 || suppressClick.current !== event.currentTarget) return
        suppressClick.current = null
        event.preventDefault()
        event.stopPropagation()
      },
    }
  }

  return { bind, drag }
}
