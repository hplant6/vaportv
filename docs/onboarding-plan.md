# Onboarding: plan (2026-12-09)

Henry's brief: a series of slides you click through or dismiss, each one **working** (you connect the
thing right there, not just read about it):

1. Connect a scraper (art for your games)
2. Connect your video library (a share)
3. Connect your music library
4. Connect Claude Code: ideally one button that installs it, running the commands in the in-app
   Terminal, then signs in

## What already exists (reuse, don't rebuild)

| Slide | Working part today | Where |
|---|---|---|
| Scraper | SteamGridDB key prompt: QR code + steps + key entry; asked once on first launch | `components/KeyPrompt.tsx` |
| Video | Video sources: folders (this TV, USB/SD, a network share) and Emby/Jellyfin sign-in | `components/VideoSources.tsx` |
| Music | Music sources: network shares (rclone, no root, fetched on first use), folders | `music/MusicSources.tsx`, `main/shares.ts` |
| Claude | Installed/signed-in checks; sign-in from a phone via QR (`claude auth login` behind a LAN page) | `main/claude.ts`, `main/claudeLogin.ts` |
| Terminal | A shell on the TV (pty + xterm.js), controller-driven | `components/TerminalApp.tsx`, `main/terminal.ts` |
| First run | Welcome tour (button guide + weather place), then the SteamGridDB prompt | `components/Welcome.tsx`, `KeyPrompt.tsx` |

## The flow

One window (`Onboarding.tsx`, the modal convention: `.modal-backdrop` + `.open`), five slides, a row of
dots for where you are:

0. **Welcome**: the controls (today's Welcome tour, shortened to one slide) and the weather place.
1. **Art for your games**: the SteamGridDB key, embedded (QR to get one on your phone, paste it).
   Later the same slide gains ScreenScraper (see open questions).
2. **Your videos**: the Video sources screen, embedded: add a share / folder, or sign in to
   Emby/Jellyfin.
3. **Your music**: the Music sources screen, embedded: add a network share or folder.
4. **Claude**: Install → Sign in → Done (below).

Every slide:
- shows its state at the top: **Connected** (with what: "2 shares", "Emby: Living room") or
  **Not set up yet**, checked live, so a box that already has it just says so;
- has **Next** (or **Skip** while it isn't set up) and **Back**; **B** closes the whole thing
  ("You can finish this any time in Settings → General → Set up");
- does its connecting inside the slide; a sub-window it opens (keyboard, share sign-in) comes back
  to the slide when done.

The last slide ends on **Done**: Home, with the setup checklist (already built, `setup-checklist`)
showing whatever was skipped.

## Claude slide in detail

State machine, re-checked each time the slide shows:

1. **Not installed** → button **Install Claude Code**. It opens the Terminal inside the slide
   (`TerminalApp` with a command to run) and types and runs Anthropic's installer:
   `curl -fsSL https://claude.ai/install.sh | bash`. You watch it work; the command is shown before
   the button, nothing runs until you press it. When the shell exits 0 and `~/.local/bin/claude`
   exists, the slide moves on. A failure leaves the Terminal open with the error and a **Try
   again**.
2. **Installed, not signed in** → the existing phone sign-in (QR to a page on the home network, paste
   the code), embedded in the slide.
3. **Signed in** → "Claude's ready" and **Talk to Claude** (opens the Claude app) or **Done**.

Needs: `terminal.ts` to start a shell running a given command (today it only starts an interactive
shell), and an exit code back to the page. Network down: say so before starting.

## Who sees it

- **New installs**: after the intro video, instead of today's Welcome tour + SteamGridDB prompt.
- **Existing boxes**: not forced; offered once as a card on Home ("Set up the rest of pistonTV"),
  and always in Settings → General → **Set up**.
- `config.onboarding`: `{ seen: boolean, skipped: string[] }`, so Settings can reopen at the first
  unfinished slide.

## Build order

1. The window: slides, dots, Next/Back/Skip/B, state badges, Settings → General → Set up. (Slides 1–3
   embed the existing screens as they are.)
2. Slides 1–3 wired, each badge from the real state.
3. Terminal: run-a-command mode with exit status. Claude slide: install → sign in → done.
4. First-run swap (replaces Welcome + KeyPrompt on new installs), the Home card for existing boxes.
5. Screenshots of every slide in pistonTV and Slate; a fresh-config run end to end; the box.

## Decided (Henry, 2026-12-09)

- **Scraper slide: SteamGridDB now** (the key prompt that works today); ScreenScraper.fr joins the same
  slide once it's built.
- **Welcome tour folds in** as the first slide (controls + weather place), one flow.
- **Claude install runs in the visible in-app Terminal**, in the slide: you watch the commands run.

## Status (2026-12-09)

Built: `components/Onboarding.tsx` replaces the welcome tour on new installs (the same `welcomeSeen` flag,
so boxes that have seen the tour don't get it) and stands in for the first-launch SteamGridDB window.
Settings → Help → **Set up pistonTV** opens it again. Terminal: `openTerminal(from, run)` types a command in,
`TERMINAL_CLOSE_EVENT` / `TERMINAL_CLOSED_EVENT`. `shares:add` takes `video: true` to add the share as a
Video folder too.

Not done yet: the one-time Home card for existing boxes; the Install Claude Code run checked end to end on the
box (the installer's `pistonTV: install finished (N)` line is what the slide watches for).
