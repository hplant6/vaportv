import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  isGrid,
  listOrder,
  moveSection,
  SECTION_STYLES,
  sectionGroup,
  setHidden,
  setStyle,
  type SectionStyle,
  type TabSection,
} from "../../../shared/tabSections";
import type {
  BackdropStyle,
  LayoutTab,
  PlaylistRow,
} from "../../../shared/types";
import { BACKDROP_CHANGED_EVENT } from "../background/SeaBackground";
import { backdropCost, BACKDROPS, backdropName, CUSTOM_BACKDROP } from "./backdropChoices";
import {
  type Direction,
  focus,
  OWN_DIRECTION_EVENT,
  trap,
  useTrapCloseSlot,
} from "../input/focus";
import { play } from "../input/sounds";
import { HOME_CHANGED_EVENT } from "../screens/Settings";
import { OnScreenKeyboard } from "./Keyboard";
import { SortMenu, type SideList } from "./SideBar";
import { MoveIcon } from "./icons";
import { toast } from "./Toast";
import { setTabView, type TabLayout, useTabLayout, useTabView } from "../theme";

// A game tab's Customize window (the button at the bottom of its left bar): a row per section,
// in the order they stack down the page. Each row: its name (A picks it up; up and down move it;
// A or B puts it down), its style (a drop-down: Carousel or a grid), whether it shows
// (a switch), and, for a playlist, rename and delete (icon buttons; delete asks for a second
// press). The rows come in two groups, each moving only within itself: the lists pistonTV makes or
// brings in (All games, Recents, Favorites, Steam's collections, Arcade's systems), then the
// playlists made in pistonTV. Changes are kept as they're made.

interface Props {
  tab: LayoutTab | "apps";
  label: string;
  /** Every list the tab has, shown or not (games, or the Video tab's films and shows). */
  lists: SideList<unknown>[];
  sections: TabSection[];
  onSections: (sections: TabSection[]) => void;
  onPlaylistsChanged: () => void;
  onClose: () => void;
  /** Switches for the whole tab, above its sections (Music's plastic sleeves, hidden albums). */
  options?: {
    id: string;
    label: string;
    detail?: string;
    on: boolean;
    onToggle: () => void;
  }[];
  /** A tab's own pages, between Lists and Backdrop (Music's Player and Sources). */
  pages?: { id: string; name: string; content: ReactNode }[];
  /** Open on this page instead of Lists (Settings → Audio → Music sources). */
  startPage?: string;
}

/** What the tab's first group holds, under its heading. */
function libraryNote(tab: LayoutTab | "apps"): string {
  if (tab === "media") return "From your folders and media servers";
  if (tab === "music") return "From your music";
  return "Made by pistonTV";
}

/**
 * What a tab brings in (Steam's collections and non-Steam games, Arcade's systems): their own
 * heading in the library group, named as the left bar names them. Each starts hidden unless it
 * was switched on back when Settings chose them; the switch shows or hides it.
 */
const BROUGHT: Partial<Record<LayoutTab, { heading: string; note: string }>> = {
  steam: {
    heading: "From Steam",
    note: "Your Steam collections, and games added to Steam",
  },
  arcade: {
    heading: "Systems",
    note: "Each system’s games; All games has them all",
  },
};

/**
 * Scrolls a page's list so the row the cursor's on is in view, with a little room around it
 * (focus() doesn't scroll: see input/focus.ts). Measured on screen, so the stage's scale is undone.
 */
function revealFocused(event: React.FocusEvent<HTMLElement>): void {
  const list = event.currentTarget;
  const target = event.target as HTMLElement;
  const row =
    target.closest<HTMLElement>(".setting-row, .customize-row") ?? target;
  const box = list.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const scale = box.height / list.offsetHeight || 1;
  const room = 16;
  const top = (r.top - box.top) / scale;
  const bottom = (r.bottom - box.top) / scale;
  if (top < room) list.scrollTop += top - room;
  else if (bottom > list.clientHeight - room)
    list.scrollTop += bottom - list.clientHeight + room;
}

const LISTS_PAGE = { id: "lists", name: "Lists" };
const BACKDROP_PAGE = { id: "backdrop", name: "Backdrop" };
const VIEW_PAGE = { id: "view", name: "View" };

/**
 * Customize → View (Henry 2026-12-13): this tab in Sections (as now) or List, or the default (Settings → Theme →
 * Layout). Choosing List takes the tab there at once, the window closing with it.
 */
function ViewPage({ tab, label }: { tab: string; label: string }) {
  const own = useTabView(tab);
  const fallback = useTabLayout();
  const name = (l: TabLayout): string => (l === "list" ? "List" : "Sections");
  const choices: { id: TabLayout | null; name: string; detail: string }[] = [
    { id: null, name: "Same as default", detail: name(fallback) },
    { id: "sections", name: "Sections", detail: "Stacked rows and grids, with the left bar" },
    { id: "list", name: "List", detail: "One list, the game on the right" },
  ];
  return (
    <div className="customize-page">
      <p className="settings-help">
        How the {label} tab lays out, or the default for every tab (Settings → Theme → Layout).
      </p>
      <div className="customize-list" data-focus-memory={`customize-view-${tab}`} onFocus={revealFocused}>
        {choices.map((c) => {
          const selected = own === c.id;
          return (
            <button
              key={c.id ?? "default"}
              className={`setting-row${selected ? " on" : ""}`}
              tabIndex={-1}
              role="radio"
              aria-checked={selected}
              aria-label={c.name}
              data-focusable=""
              data-select-sound="move"
              onClick={() => setTabView(tab, c.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">{c.name}</span>
              <span className="setting-detail">{c.detail}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Customize → Backdrop: this tab's own backdrop, or the default (Settings → Backdrop, where each
 * one's options are). It changes behind the window as it's chosen.
 */
function BackdropPage({ tab, label }: { tab: LayoutTab | "apps"; label: string }) {
  const [state, setState] = useState<{
    own: BackdropStyle | null;
    fallback: BackdropStyle;
    custom: number;
  } | null>(null);
  useEffect(() => {
    window.steamtv
      .getSettings()
      .then((s) =>
        setState({
          own: s.tabBackdrops[tab] ?? null,
          fallback: s.backdrop,
          custom: s.customBackdrops.length,
        }),
      );
  }, [tab]);
  if (!state) return <div className="customize-page" />;
  const choose = (style: BackdropStyle | null): void => {
    if (style === state.own) return;
    setState({ ...state, own: style });
    window.steamtv
      .setTabBackdrop(tab, style)
      .then(() => window.dispatchEvent(new Event(BACKDROP_CHANGED_EVENT)));
  };
  const choices = [
    { id: null, name: "Same as default", detail: backdropName(state.fallback) },
    ...BACKDROPS.map((b) => ({ id: b.id, name: b.name, detail: backdropCost(b.id) })),
    ...(state.custom > 0 ? [{ ...CUSTOM_BACKDROP, detail: backdropCost("custom") }] : []),
  ];
  return (
    <div className="customize-page">
      <p className="settings-help">
        The {label} tab’s own backdrop, or the default. Each one’s options (time
        of day, colours) are in Settings → Backdrop.
      </p>
      <div
        className="customize-list cost-list"
        data-focus-memory={`customize-backdrop-${tab}`}
        onFocus={revealFocused}
      >
        {choices.map((c) => {
          const selected = state.own === c.id;
          return (
            <button
              key={c.id ?? "default"}
              className={`setting-row${selected ? " on" : ""}`}
              tabIndex={-1}
              role="radio"
              aria-checked={selected}
              aria-label={c.name}
              data-focusable=""
              data-select-sound="move"
              onClick={() => choose(c.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="setting-name display">{c.name}</span>
              {c.detail && <span className="setting-detail">{c.detail}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** About how tall the style drop-down is (four choices). */
const MENU_ROOM = 320;

const styleName = (style: TabSection["style"]): string =>
  SECTION_STYLES.find((s) => s.id === style)?.name ?? style;

const RENAME_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  </svg>
);

const DELETE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />
  </svg>
);

export function TabCustomize({
  tab,
  label,
  lists,
  sections,
  onSections,
  onPlaylistsChanged,
  onClose,
  options = [],
  pages: ownPages = [],
  startPage,
}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** The section picked up to move. */
  const [moving, setMoving] = useState<string | null>(null);
  const [naming, setNaming] = useState<PlaylistRow | null>(null);
  /** A playlist's Delete pressed once: the next press deletes it. */
  const [confirming, setConfirming] = useState<string | null>(null);
  /** The section whose style drop-down is open, and where its button is in the panel. */
  const [styleMenu, setStyleMenu] = useState<{
    id: string;
    top: number;
    left: number;
    width: number;
    height: number;
    up: boolean;
  } | null>(null);
  const [allPlaylists, setAllPlaylists] = useState<PlaylistRow[]>([]);
  const pages = [LISTS_PAGE, ...ownPages, VIEW_PAGE, BACKDROP_PAGE];
  const [page, setPage] = useState(startPage ?? "lists");
  const own = ownPages.find((p) => p.id === page);
  const api = window.steamtv.gamePlaylists;

  const refresh = (): void => {
    api.list().then(setAllPlaylists);
  };
  useEffect(refresh, []);

  // Opening: the cursor on the first row's name (or, opened on another page, on that page's name).
  useEffect(() => {
    if (naming) return;
    const first = panel.current?.querySelector<HTMLElement>(
      page === "lists" ? ".customize-name" : `#customize-page-${page}`,
    );
    if (first) focus(first);
    // Only on opening and after renaming.
  }, [naming]);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), 4000);
    return () => clearTimeout(timer);
  }, [confirming]);

  // B closes (or puts down what's picked up); while something's picked up, up and down move it.
  const closeSlot = useTrapCloseSlot();
  useEffect(() => {
    if (naming) return;
    const onBack = (): void => {
      // An open drop-down closes itself; so does a window opened from here (Sources → Copy music):
      // B is for whichever is on top.
      if (styleMenu || trap() !== panel.current) return;
      if (moving) setMoving(null);
      else onClose();
    };
    const onDirection = (event: Event): void => {
      const direction = (event as CustomEvent<Direction>).detail;
      if (!moving || (direction !== "up" && direction !== "down")) return;
      const next = moveSection(sections, moving, direction === "up" ? -1 : 1);
      if (next === sections) return;
      play("move");
      onSections(next);
    };
    closeSlot.current = onBack;
    window.addEventListener(OWN_DIRECTION_EVENT, onDirection);
    return () => {
      closeSlot.current = null;
      window.removeEventListener(OWN_DIRECTION_EVENT, onDirection);
    };
  }, [naming, moving, styleMenu, sections, onSections, onClose]);

  const changed = (): void => {
    refresh();
    onPlaylistsChanged();
    window.dispatchEvent(new Event(HOME_CHANGED_EVENT));
  };

  const reveal = (el: HTMLElement): void => {
    const list = box.current;
    const row = el.closest<HTMLElement>(".customize-row") ?? el;
    if (!list) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (
      row.offsetTop + row.offsetHeight >
      list.scrollTop + list.clientHeight
    )
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  };

  if (naming)
    return (
      <OnScreenKeyboard
        title={`Rename ${naming.name}`}
        initial={naming.name}
        onDone={(text) => {
          const name = text.trim();
          if (name && name !== naming.name)
            api.rename(naming.id, name).then(() => {
              toast(`Renamed to ${name}`);
              changed();
            });
          setNaming(null);
        }}
        onCancel={() => setNaming(null)}
      />
    );

  const chooseStyle = (section: TabSection, style: SectionStyle): void => {
    if (style === section.style) return;
    const grid = sections.find((s) => isGrid(s.style) && s.id !== section.id);
    onSections(setStyle(sections, section.id, style));
    if (isGrid(style))
      toast(
        grid
          ? `A grid goes at the bottom: ${lists.find((l) => l.id === grid.id)?.name ?? "the other"} is a carousel now`
          : "A grid goes at the bottom",
      );
  };

  const toggleShown = (section: TabSection): void => {
    const next = setHidden(sections, section.id, !section.hidden);
    if (!next) return toast("Something has to show on the tab");
    onSections(next);
  };

  // The drop-down hangs from its button, placed in the panel (the list scrolls, and would cut it off).
  const openStyleMenu = (section: TabSection, button: HTMLElement): void => {
    const el = panel.current;
    if (!el) return;
    const p = el.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    // The screen's measured as shown, but the app is laid out at 1080p and scaled up to fit the TV
    // (App's stage, ×2 on a 4K screen): back to the panel's own pixels, or the menu lands twice as far.
    const scale = p.width / el.offsetWidth || 1;
    // Upward when there isn't room for its four choices below.
    setStyleMenu({
      id: section.id,
      top: (b.top - p.top) / scale,
      left: (b.left - p.left) / scale,
      width: b.width / scale,
      height: b.height / scale,
      up: b.bottom + MENU_ROOM * scale > window.innerHeight,
    });
  };

  const remove = (playlist: PlaylistRow): void => {
    if (confirming !== playlist.id) {
      toast(`Press again to delete ${playlist.name}`);
      return setConfirming(playlist.id);
    }
    setConfirming(null);
    api.delete(playlist.id).then(() => {
      toast(`Deleted ${playlist.name}`);
      changed();
      const first =
        panel.current?.querySelector<HTMLElement>(".customize-name");
      if (first) focus(first);
    });
  };

  return (
    <div className="dialog-backdrop">
      <div
        className="dialog-panel customize-panel"
        ref={panel}
        data-focus-trap=""
        {...(moving ? { "data-own-directions": "" } : {})}
      >
        <h2 className="section-label display">Customize {label}</h2>
        <div className="customize-body">
          {/* The window's pages, down the left in their own box; resting on one shows it (as
              Settings' categories do). Up and down stay in the box. Right goes into the page,
              to what lines up best: the top name sits a little above the page's first row, so
              it lines up with nothing, and Right from it used to go nowhere. */}
          <nav
            className="customize-nav"
            aria-label="Customize"
            data-nav-scope=""
            data-nav-right="nearest:.customize-main [data-focusable]"
          >
            {pages.map((p) => (
              <button
                key={p.id}
                id={`customize-page-${p.id}`}
                className={`customize-nav-item display${page === p.id ? " active" : ""}`}
                tabIndex={-1}
                aria-current={page === p.id ? "page" : undefined}
                data-focusable=""
                data-select-sound="move"
                onFocus={() => setPage(p.id)}
                onClick={() => setPage(p.id)}
              >
                {p.name}
              </button>
            ))}
          </nav>
          {/* Left from anywhere on the page goes to the page's own name in the box, not whichever
              name is nearest. Only a layout-free wrapper, for the rule. */}
          <div
            className="customize-main"
            data-nav-left-out={`#customize-page-${page}`}
            data-nav-scope=""
          >
            {own ? (
              <div className="customize-page">
                <div
                  className="customize-list customize-own-page"
                  data-focus-memory={`customize-${tab}-${own.id}`}
                  onFocus={revealFocused}
                >
                  {own.content}
                </div>
              </div>
            ) : page === "backdrop" ? (
              <BackdropPage tab={tab} label={label} />
            ) : page === "view" ? (
              <ViewPage tab={tab} label={label} />
            ) : (
              <div className="customize-page">
                <p className="settings-help">
                  {moving
                    ? "Up and down to move it within its group, A to put it down."
                    : "A on a name picks it up to move it within its group. The sections stack down the tab in this order; a grid goes to the bottom."}
                </p>
                {options.length > 0 && (
                  <div className="customize-options">
                    {options.map((o) => (
                      <button
                        key={o.id}
                        className={`customize-option${o.on ? " on" : ""}`}
                        tabIndex={-1}
                        data-focusable=""
                        data-select-sound="move"
                        role="switch"
                        aria-checked={o.on}
                        onClick={o.onToggle}
                      >
                        <span className="customize-option-text">
                          <span className="customize-option-name display">
                            {o.label}
                          </span>
                          {o.detail && (
                            <span className="customize-option-detail">
                              {o.detail}
                            </span>
                          )}
                        </span>
                        <span className="toggle" aria-hidden="true">
                          <span className="toggle-knob" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="customize-list" ref={box}>
                  {listOrder(sections).map((section, i, ordered) => {
                    const list = lists.find((l) => l.id === section.id);
                    if (!list) return null;
                    // Each group's heading above its first row. What a tab brings in has one of its own where
                    // it's named (Steam, Arcade); elsewhere it goes on under the library's.
                    const brought = tab === "apps" ? undefined : BROUGHT[tab];
                    const kind = (id: string): string =>
                      !brought && sectionGroup(id) === "brought"
                        ? "library"
                        : sectionGroup(id);
                    const group = kind(section.id);
                    const heading =
                      ordered.findIndex(
                        (s) =>
                          kind(s.id) === group &&
                          lists.some((l) => l.id === s.id),
                      ) === i;
                    const headingRow = heading && (
                      <div key={`heading-${group}`} className="customize-group">
                        <h3 className="settings-heading display">
                          {group === "brought"
                            ? brought!.heading
                            : group === "library"
                              ? "Automatic"
                              : "Playlists"}
                        </h3>
                        <span className="customize-group-note">
                          {group === "brought"
                            ? brought!.note
                            : group === "library"
                              ? libraryNote(tab)
                              : "Made in pistonTV"}
                        </span>
                      </div>
                    );
                    const playlist = section.id.startsWith("playlist:")
                      ? allPlaylists.find(
                          (p) => `playlist:${p.id}` === section.id,
                        )
                      : undefined;
                    return [
                      headingRow,
                      <div
                        key={section.id}
                        className={`customize-row${moving === section.id ? " moving" : ""}${section.hidden ? " hidden" : ""}`}
                      >
                        <button
                          className="customize-name"
                          tabIndex={-1}
                          data-focusable=""
                          data-select-sound="move"
                          aria-pressed={moving === section.id}
                          onFocus={(e) => reveal(e.currentTarget)}
                          onClick={() =>
                            setMoving(moving === section.id ? null : section.id)
                          }
                        >
                          <MoveIcon className="customize-grip" />
                          {list.name}
                          <span className="customize-count">
                            {list.items.length}
                          </span>
                        </button>
                        <button
                          id={`customize-style-${section.id}`}
                          className={`customize-style${styleMenu?.id === section.id ? " open" : ""}`}
                          tabIndex={-1}
                          data-focusable=""
                          data-select-sound="move"
                          aria-haspopup="menu"
                          aria-expanded={styleMenu?.id === section.id}
                          onFocus={(e) => reveal(e.currentTarget)}
                          onClick={(e) =>
                            openStyleMenu(section, e.currentTarget)
                          }
                        >
                          <span>{styleName(section.style)}</span>
                          <span
                            className="side-bar-sort-arrow"
                            aria-hidden="true"
                          />
                        </button>
                        <button
                          className={`customize-shown${section.hidden ? "" : " on"}`}
                          tabIndex={-1}
                          data-focusable=""
                          data-select-sound="move"
                          role="switch"
                          aria-checked={!section.hidden}
                          onFocus={(e) => reveal(e.currentTarget)}
                          aria-label={`${list.name}: ${section.hidden ? "off" : "on"}`}
                          onClick={() => toggleShown(section)}
                        >
                          <span className="toggle" aria-hidden="true">
                            <span className="toggle-knob" />
                          </span>
                          {section.hidden ? "Off" : "On"}
                        </button>
                        {playlist ? (
                          <>
                            <button
                              className="customize-icon"
                              tabIndex={-1}
                              data-focusable=""
                              data-select-sound="move"
                              aria-label={`Rename ${playlist.name}`}
                              title="Rename"
                              onFocus={(e) => reveal(e.currentTarget)}
                              onClick={() => setNaming(playlist)}
                            >
                              {RENAME_ICON}
                            </button>
                            <button
                              className={`customize-icon${confirming === playlist.id ? " danger" : ""}`}
                              tabIndex={-1}
                              data-focusable=""
                              data-select-sound="move"
                              aria-label={
                                confirming === playlist.id
                                  ? `Press again to delete ${playlist.name}`
                                  : `Delete ${playlist.name}`
                              }
                              title="Delete"
                              onFocus={(e) => reveal(e.currentTarget)}
                              onClick={() => remove(playlist)}
                            >
                              {DELETE_ICON}
                            </button>
                          </>
                        ) : (
                          // Made by pistonTV or from the library: nothing to rename or delete, but the buttons
                          // stay (dimmed, and the cursor passes them by) so every row lines up the same.
                          <>
                            <button
                              className="customize-icon"
                              disabled
                              aria-hidden="true"
                              tabIndex={-1}
                            >
                              {RENAME_ICON}
                            </button>
                            <button
                              className="customize-icon"
                              disabled
                              aria-hidden="true"
                              tabIndex={-1}
                            >
                              {DELETE_ICON}
                            </button>
                          </>
                        )}
                      </div>,
                    ];
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
        {styleMenu &&
          (() => {
            const section = sections.find((x) => x.id === styleMenu.id);
            if (!section) return null;
            return (
              <div
                className={`customize-menu-anchor${styleMenu.up ? " up" : ""}`}
                style={{
                  top: styleMenu.top,
                  left: styleMenu.left,
                  width: styleMenu.width,
                  height: styleMenu.height,
                }}
              >
                <SortMenu
                  sort={section.style}
                  sorts={SECTION_STYLES}
                  buttonId={`customize-style-${section.id}`}
                  onPick={(style) => {
                    setStyleMenu(null);
                    chooseStyle(section, style as SectionStyle);
                  }}
                  onClose={() => setStyleMenu(null)}
                />
              </div>
            );
          })()}
      </div>
    </div>
  );
}
