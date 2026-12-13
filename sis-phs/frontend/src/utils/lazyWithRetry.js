import { lazy } from 'react'

const CHUNK_RELOAD_GUARD_KEY = 'sisphs:chunk-reload-ts'
const CHUNK_RELOAD_COOLDOWN_MS = 15000

const CHUNK_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'loading chunk',
  'chunkloaderror',
  'unable to preload css for',
]

/**
 * Checks whether an error was caused by a failed dynamic ES module or chunk load
 * (commonly triggered after a new deployment invalidates old hashed assets, or on flaky networks).
 */
export function isChunkLoadError(error) {
  if (!error) return false
  const name = String(error?.name || '').toLowerCase()
  const message = String(error?.message || error || '').toLowerCase()

  if (name === 'chunkloaderror') return true
  return CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern))
}

export function clearChunkRecoveryGuard() {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_GUARD_KEY)
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
}

/**
 * Triggers a single guarded page reload to fetch the latest index.html and asset manifest.
 * Returns true if a reload was initiated, or false if already reloaded recently (prevents infinite loops).
 */
export function attemptChunkRecoveryReload() {
  try {
    const now = Date.now()
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || 0)

    if (lastReload && now - lastReload < CHUNK_RELOAD_COOLDOWN_MS) {
      return false
    }

    sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now))
  } catch {
    // If sessionStorage is unavailable, avoid risking an infinite reload loop.
    return false
  }

  window.location.reload()
  return true
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Drop-in replacement for React.lazy that retries transient chunk fetch failures once,
 * then performs a guarded full-page reload on deployment-skew chunk errors before surfacing to ErrorBoundary.
 */
export function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      const mod = await importer()
      clearChunkRecoveryGuard()
      return mod
    } catch (firstError) {
      if (!isChunkLoadError(firstError)) {
        throw firstError
      }

      // Brief retry in case of transient mobile/field network interruption.
      await wait(400)

      try {
        const mod = await importer()
        clearChunkRecoveryGuard()
        return mod
      } catch (retryError) {
        if (isChunkLoadError(retryError) && attemptChunkRecoveryReload()) {
          // Keep Suspense pending while browser navigates/reloads so ErrorBoundary doesn't flash.
          return new Promise(() => {})
        }
        throw retryError
      }
    }
  })
}
