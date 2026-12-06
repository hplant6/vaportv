#!/bin/bash
# Opens steamtv once Gaming Mode's Steam UI is up, so the box boots into it.
# Run by steamtv-autostart.service; does nothing if steamtv is already open.
set -u

# pistonTV's non-Steam shortcut ids. pistonTV writes them to steam-shortcut.env each time
# Steam starts it (Steam passes them in), so this works whatever the shortcut's id is.
SHORTCUT_ENV="$HOME/.config/steamtv/steam-shortcut.env"
# shellcheck source=/dev/null
[ -f "$SHORTCUT_ENV" ] && . "$SHORTCUT_ENV"
GAME_ID=${STEAMTV_GAME_ID:-}
STEAM_UI_APPID=769
ATTEMPTS=3

log() { echo "steamtv-autostart: $*"; }

# The program was called steamtv before the rename; either is pistonTV.
steamtv_running() { pgrep '^(steamtv|vaportv)$' >/dev/null; }

# The shortcut's 32-bit app id (GAME_ID >> 32), for telling what's on screen.
STEAMTV_APPID=${STEAMTV_APPID:-}

# What's drawn on screen. (GAMESCOPE_FOCUSED_APP can stay on Steam's UI while
# steamtv is the app actually showing.)
steamtv_in_front() {
  DISPLAY=${DISPLAY:-:0} xprop -root GAMESCOPE_FOCUSED_APP_GFX 2>/dev/null | grep -qw "$STEAMTV_APPID"
}

# Steam picks which app is in front through this list on the root window. After a
# relaunch (not a fresh boot) it sometimes keeps its own UI on top; putting
# steamtv first brings it forward, and Steam rewrites the list on its next launch.
bring_to_front() {
  for _ in $(seq 15); do
    steamtv_in_front && return 0
    sleep 1
  done
  log "Steam kept its UI on top; bringing steamtv forward"
  # Cleared first: setting the value it already has isn't seen as a change.
  DISPLAY=${DISPLAY:-:0} xprop -root -remove GAMESCOPECTRL_BASELAYER_APPID
  DISPLAY=${DISPLAY:-:0} xprop -root -f GAMESCOPECTRL_BASELAYER_APPID 32c \
    -set GAMESCOPECTRL_BASELAYER_APPID "$STEAMTV_APPID,$STEAM_UI_APPID"
}

# Steam drops launch requests that arrive before its UI has finished starting.
# Gamescope lists the apps it can show; Steam's UI joins that list once it's ready.
steam_ui_ready() {
  DISPLAY=${DISPLAY:-:0} xprop -root GAMESCOPE_FOCUSABLE_APPS 2>/dev/null | grep -qw "$STEAM_UI_APPID"
}

if steamtv_running; then
  log "already running"
  exit 0
fi

if [ -z "$GAME_ID" ] || [ -z "$STEAMTV_APPID" ]; then
  log "pistonTV hasn't been opened from Steam yet, so its shortcut id isn't known; open it once from the library"
  exit 0
fi

# At boot Steam can take a while; once it has been up a few minutes (a deploy, a restart of
# pistonTV) its UI is either listed already or never will be until something launches.
steam_pid=$(pgrep -o -f 'ubuntu12_32/steam' || true)
steam_age=$(ps -o etimes= -p "${steam_pid:-0}" 2>/dev/null | tr -d ' ')
wait_s=120
[ "${steam_age:-0}" -gt 180 ] && wait_s=15
for _ in $(seq "$wait_s"); do
  steam_ui_ready && break
  sleep 1
done
# Not listed is no reason to give up: Steam sometimes leaves its UI out of the list after the
# app on screen closes, yet takes the launch all the same.
steam_ui_ready || log "Steam UI not listed after ${wait_s}s; launching anyway"
# Let the UI settle; a launch in its first moments is sometimes ignored.
sleep 3

for attempt in $(seq "$ATTEMPTS"); do
  log "launching (attempt $attempt)"
  steam -ifrunning "steam://rungameid/$GAME_ID" >/dev/null 2>&1
  for _ in $(seq 30); do
    if steamtv_running; then
      log "started"
      bring_to_front
      exit 0
    fi
    sleep 1
  done
done
log "steamtv did not start"
exit 1
