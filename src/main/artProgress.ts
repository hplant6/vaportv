import type { ArtProgress } from '../shared/types'

// How the background artwork downloads are getting on, for the indicator in the corner
// (components/ArtProgress.tsx): each download loop (a console's covers, Steam shortcuts'
// art, artist photos) says how many it has to get and ticks them off; the page hears the
// sum. Only things that need downloading count, so a library that's all cached shows nothing.

interface Job {
  label: string
  total: number
  done: number
}

const jobs = new Map<string, Job>()
/** Jobs finished while others still run: kept in the counts, so the bar never goes backwards. */
let finished = { done: 0, total: 0 }
/** What the last job to tick was getting, for the indicator's second line. */
let latest = ''
let send: ((progress: ArtProgress) => void) | null = null
let timer: ReturnType<typeof setTimeout> | null = null

/** Where progress goes (the window). */
export function onArtProgress(sink: (progress: ArtProgress) => void): void {
  send = sink
}

export function artProgress(): ArtProgress {
  let total = finished.total
  let done = finished.done
  for (const job of jobs.values()) {
    total += job.total
    done += Math.min(job.done, job.total)
  }
  return { active: jobs.size > 0, done, total, label: jobs.size ? latest : '' }
}

/** Tells the page, at most a few times a second (a cached cover ticks off in a moment). */
function report(now = false): void {
  if (!send) return
  if (now) {
    if (timer) clearTimeout(timer)
    timer = null
    send(artProgress())
    return
  }
  timer ??= setTimeout(() => {
    timer = null
    send?.(artProgress())
  }, 250)
}

/**
 * A download loop starting: `total` things to get, for `label` ("SNES", "Artist photos").
 * Nothing to get, nothing shown. The handle ticks them off and ends it (end even when it
 * failed partway, so the indicator doesn't stay up).
 */
export function startArtJob(id: string, label: string, total: number): { tick: () => void; add: (n: number) => void; end: () => void } {
  const job: Job = { label, total, done: 0 }
  if (total > 0) {
    jobs.set(id, job)
    latest = label
    report(true)
  }
  return {
    tick: () => {
      job.done++
      latest = label
      report()
    },
    add: (n: number) => {
      job.total += n
      if (!jobs.has(id) && job.total > 0) jobs.set(id, job)
      latest = label
      report()
    },
    end: () => {
      if (jobs.get(id) !== job) return
      jobs.delete(id)
      if (jobs.size) {
        finished = { done: finished.done + Math.min(job.done, job.total), total: finished.total + job.total }
        report()
      } else {
        finished = { done: 0, total: 0 }
        report(true)
      }
    }
  }
}
