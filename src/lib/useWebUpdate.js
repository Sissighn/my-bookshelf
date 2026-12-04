import { useEffect } from 'react'
import { webBuild } from './webBuild'

export default function useWebUpdate(canReload) {
  useEffect(() => {
    if (!import.meta.env.PROD || import.meta.env.MODE === 'mac' || !canReload) return
    const installed = navigator.standalone || window.matchMedia('(display-mode: standalone)').matches
    if (!installed) return
    const running = webBuild(document.head.innerHTML)
    if (!running) return

    const controller = new AbortController()
    let checking = false
    async function check() {
      if (document.hidden || checking || document.querySelector('dialog[open]')) return
      checking = true
      try {
        const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) return
        const latest = webBuild(await response.text())
        if (latest && latest !== running && !controller.signal.aborted && !document.hidden && !document.querySelector('dialog[open]')) {
          window.location.reload()
        }
      } catch {
        // The current build remains usable when the device is offline.
      } finally {
        checking = false
      }
    }

    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      controller.abort()
      document.removeEventListener('visibilitychange', check)
    }
  }, [canReload])
}
