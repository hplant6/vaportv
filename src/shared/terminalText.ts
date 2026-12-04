// Reading the Terminal app's screen.

/** Whether the line the cursor's on is asking for a password (sudo's, ssh's, passwd's). */
export function asksForPassword(line: string): boolean {
  return /(password|passphrase)[^:]*:\s*$/i.test(line)
}
