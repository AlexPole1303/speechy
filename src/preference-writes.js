import { useMemo, useSyncExternalStore } from 'react'
import { api } from './api'

const byAccount = new Map()

// Keep a pending choice visible if the learner returns to Settings before the write finishes.
function writerFor(userId) {
  if (byAccount.has(userId)) return byAccount.get(userId)
  const listeners = new Set()
  const queue = []
  let running = false
  let snapshot = { pending: {}, error: '', notice: '' }

  function publish(patch) {
    snapshot = { ...snapshot, ...patch }
    for (const listener of listeners) listener()
  }
  function release() {
    if (!running && !listeners.size && byAccount.get(userId) === writer) byAccount.delete(userId)
  }
  const writer = {
    snapshot: () => snapshot,
    subscribe(listener) {
      if (!byAccount.has(userId)) byAccount.set(userId, writer)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        release()
      }
    },
    clearFeedback() {
      if (snapshot.notice || snapshot.error) publish({ notice: '', error: '' })
    },
    async write(action, changes, refresh) {
      publish({ pending: { ...snapshot.pending, ...changes }, error: '', notice: '' })
      const last = queue.at(-1)
      if (last?.action === action) Object.assign(last.changes, changes)
      else queue.push({ action, changes: { ...changes } })
      if (running) return

      running = true
      try {
        while (queue.length) {
          const job = queue.shift()
          let failure
          try {
            await api(job.action, job.changes)
            const confirmed = await refresh()
            if (confirmed?.user?.id !== userId) {
              queue.length = 0
              publish({ pending: {}, notice: '', error: '' })
              return
            }
          } catch (reason) {
            failure = reason
            if (reason.status === 401) {
              queue.length = 0
              publish({ pending: {}, notice: '', error: reason.message })
              return
            }
          }
          const settled = Object.keys(job.changes).filter(
            (key) => !queue.some((next) => Object.hasOwn(next.changes, key))
          )
          if (!settled.length) continue
          const pending = { ...snapshot.pending }
          for (const key of settled) delete pending[key]
          publish({
            pending,
            ...(failure
              ? { error: failure.message, notice: '' }
              : { notice: queue.length ? '' : 'Сохранено' }),
          })
        }
      } finally {
        running = false
        release()
      }
    },
  }
  byAccount.set(userId, writer)
  return writer
}

export function usePreferenceWrites(userId) {
  const writer = useMemo(() => writerFor(userId), [userId])
  return [writer, useSyncExternalStore(writer.subscribe, writer.snapshot)]
}
