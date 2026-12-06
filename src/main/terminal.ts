import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { homedir } from 'node:os'
import type { Writable } from 'node:stream'
import { ipcMain } from 'electron'
import { ownHelper } from './helpers'

// The Terminal app's shell (the renderer side is components/TerminalApp.tsx). A real terminal
// needs a pseudo-terminal, and Node has none without a native module; Python's pty module is
// on every SteamOS (pistonTV's virtual keys use Python too), so a small helper makes one, runs
// your login shell in it, and passes bytes both ways: stdin → the shell, the shell → stdout.
// Its fd 3 takes "cols rows" lines to resize the terminal.
// The shell keeps running while the Terminal screen is closed (a long command carries on); what
// it printed meanwhile is kept (the last MAX_KEPT bytes) and shown again when the screen opens.

const HELPER = String.raw`
import os, pty, select, signal, struct, fcntl, termios, sys
cols, rows = int(sys.argv[1]), int(sys.argv[2])
shell = os.environ.get('SHELL') or '/bin/bash'
pid, fd = pty.fork()
if pid == 0:
    os.chdir(os.path.expanduser('~'))
    os.execvp(shell, [shell, '-l'])
def size(c, r):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', r, c, 0, 0))
size(cols, rows)
ctl = b''
out = sys.stdout.buffer
while True:
    try:
        ready, _, _ = select.select([0, fd, 3], [], [])
    except InterruptedError:
        continue
    if fd in ready:
        try:
            data = os.read(fd, 65536)
        except OSError:
            break
        if not data:
            break
        out.write(data)
        out.flush()
    if 0 in ready:
        data = os.read(0, 65536)
        if not data:
            os.kill(pid, signal.SIGHUP)
            break
        os.write(fd, data)
    if 3 in ready:
        data = os.read(3, 1024)
        if not data:
            continue
        ctl += data
        while b'\n' in ctl:
            line, ctl = ctl.split(b'\n', 1)
            c, r = line.split()
            size(int(c), int(r))
            os.kill(pid, signal.SIGWINCH)
_, status = os.waitpid(pid, 0)
sys.exit(os.WEXITSTATUS(status) if os.WIFEXITED(status) else 1)
`

const MAX_KEPT = 256 * 1024

/** Keeps the last `max` characters of what's been added. */
export function keepTail(kept: string, added: string, max = MAX_KEPT): string {
  const all = kept + added
  return all.length > max ? all.slice(all.length - max) : all
}

let shell: ChildProcessWithoutNullStreams | null = null
let control: Writable | null = null
let kept = ''

export function registerTerminal(toWindow: (channel: string, ...args: unknown[]) => void, log: (line: string) => void): void {
  /** Starts the shell, or carries on with the one running: what it printed so far comes back. */
  ipcMain.handle('terminal:open', (_event, cols: number, rows: number) => {
    if (shell) {
      control?.write(`${Math.max(2, cols | 0)} ${Math.max(2, rows | 0)}\n`)
      return { kept, running: true }
    }
    const child = spawn('python3', ['-c', HELPER, String(Math.max(2, cols | 0)), String(Math.max(2, rows | 0))], {
      stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
      env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', HOME: homedir() }
    }) as unknown as ChildProcessWithoutNullStreams
    ownHelper(child)
    shell = child
    control = child.stdio[3] as Writable
    kept = ''
    log('terminal: shell started')
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (text: string) => {
      kept = keepTail(kept, text)
      toWindow('terminal:data', text)
    })
    child.stderr.on('data', (data: Buffer) => log(`terminal helper: ${data.toString().trim().slice(0, 200)}`))
    child.on('exit', (code) => {
      if (shell !== child) return
      shell = null
      control = null
      log(`terminal: shell ended (${code})`)
      toWindow('terminal:exit', code ?? 0)
    })
    child.on('error', (err) => log(`terminal: couldn't start (${err.message})`))
    return { kept: '', running: false }
  })
  ipcMain.on('terminal:input', (_event, data: string) => {
    shell?.stdin.write(data)
  })
  ipcMain.on('terminal:resize', (_event, cols: number, rows: number) => {
    control?.write(`${Math.max(2, cols | 0)} ${Math.max(2, rows | 0)}\n`)
  })
  /** Ends the shell (and whatever it's running). */
  ipcMain.on('terminal:end', () => {
    if (!shell) return
    shell.stdin.end()
    const child = shell
    setTimeout(() => child.exitCode === null && child.kill('SIGKILL'), 2000)
  })
}
