// Background programs pistonTV runs for itself (the virtual keyboard and controller). They're
// children of pistonTV like the games it launches, so closing "what pistonTV launched" must
// know to leave them be, and pistonTV quitting must take them with it: one left running
// (xprop's -spy, idle outside gamescope) keeps Steam's reaper for pistonTV alive, and Steam
// then won't start pistonTV again (AppError_16) until it's gone.

interface Helper {
  pid?: number
  on(event: 'exit', listener: () => void): unknown
  kill(signal?: NodeJS.Signals): boolean
}

const helpers = new Map<number, Helper>()

/** Notes a helper, and forgets it when it exits. */
export function ownHelper(child: Helper): void {
  const pid = child.pid
  if (pid === undefined) return
  helpers.set(pid, child)
  child.on('exit', () => helpers.delete(pid))
}

export const isOwnHelper = (pid: number): boolean => helpers.has(pid)

/** Stops every helper still running, as pistonTV quits. */
export function stopHelpers(): void {
  for (const child of helpers.values()) {
    try {
      child.kill('SIGTERM')
    } catch {
      // Already gone.
    }
  }
  helpers.clear()
}
