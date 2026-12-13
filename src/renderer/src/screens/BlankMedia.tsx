import { useState } from 'react'
import { NavBar, type Screen } from '../components/NavBar'
import { keepCaseFor } from '../components/keepCase'
import { isCardboard } from '../components/cardboardBox'
import { isClamshell } from '../components/segaClamshell'
import { ListView, type FilterList, type ListSelected } from './ListView'

// Dev only (Henry 2026-12-13): every blank case at once, as the list view shows a game, film or album with no cover,
// each in its system's scene. Open it with the steamtv:open-screen event, detail 'blanks'.

interface Blank {
  id: string
  title: string
  /** The list view's case kind: a system's id, 'media' (a tape) or 'music' (a record). */
  kind: string
  /** Which look it shows. */
  look: string
  /** A tape's sleeve. */
  sleeve?: string
}

const SYSTEMS: [string, string][] = [
  ['ps2', 'PlayStation 2'], ['ps3', 'PlayStation 3'], ['ps4', 'PlayStation 4'], ['psp', 'PSP'], ['psvita', 'PS Vita'],
  ['xbox', 'Xbox'], ['xbox360', 'Xbox 360'], ['gamecube', 'GameCube'], ['wii', 'Wii'], ['wiiu', 'Wii U'],
  ['switch', 'Switch'], ['nds', 'Nintendo DS'], ['n3ds', 'Nintendo 3DS'], ['steam', 'Steam'],
  ['psx', 'PlayStation'], ['saturn', 'Saturn'], ['segacd', 'Sega CD'], ['dreamcast', 'Dreamcast'], ['neogeocd', 'Neo Geo CD'], ['pcfx', 'PC-FX'],
  ['nes', 'NES'], ['snes', 'Super NES'], ['n64', 'Nintendo 64'], ['gb', 'Game Boy'], ['gbc', 'Game Boy Color'],
  ['gba', 'Game Boy Advance'], ['lynx', 'Atari Lynx'], ['atari7800', 'Atari 7800'], ['jaguar', 'Atari Jaguar'],
  ['tg16', 'TurboGrafx-16'], ['gamegear', 'Game Gear'],
  ['genesis', 'Genesis'], ['sega32x', '32X'], ['mastersystem', 'Master System'], ['neogeo', 'Neo Geo']
]

function lookOf(kind: string): string {
  if (isClamshell(kind)) return 'Clamshells'
  if (isCardboard(kind)) return 'Cardboard boxes'
  const model = keepCaseFor(kind)?.model
  return model === 'jewel' ? 'Jewel cases' : model === 'vhs' ? 'VHS sleeves' : 'DVD cases'
}

// The tapes' titles pick their sleeve (by a hash of the title): these four land on each of the four.
const TAPES: [string, string][] = [
  ['Home Movies', 'Polaroid'],
  ['Saturday Morning', 'Rainbow'],
  ['Mixtape', 'Sony'],
  ['Recorded Off TV', 'T-120']
]

const BLANKS: Blank[] = [
  ...SYSTEMS.map(([kind, name]) => ({ id: kind, title: name, kind, look: lookOf(kind) })),
  ...TAPES.map(([title, sleeve]) => ({ id: `tape:${title}`, title, kind: 'media', look: 'VHS sleeves', sleeve })),
  { id: 'record', title: 'An album', kind: 'music', look: 'Records' }
]

const LOOKS = ['DVD cases', 'Jewel cases', 'Cardboard boxes', 'Clamshells', 'VHS sleeves', 'Records']

function useBlankSelected(item: Blank | null): ListSelected {
  return {
    facts: item ? [item.look, item.sleeve ?? item.kind] : [],
    blankCase: true,
    caseKind: item?.kind ?? '',
    media: null,
    soloBoard: false,
    attrs: {},
    open: () => undefined
  }
}

export function BlankMedia({ onNavigate }: { onNavigate: (screen: Screen) => void }) {
  const [list, setList] = useState('all')
  const lists: FilterList[] = [
    { id: 'all', name: 'All', count: BLANKS.length },
    ...LOOKS.map((look) => ({ id: look, name: look, count: BLANKS.filter((b) => b.look === look).length, section: look === 'DVD cases' ? 'Case' : undefined }))
  ]
  const items = list === 'all' ? [...BLANKS].sort((a, b) => LOOKS.indexOf(a.look) - LOOKS.indexOf(b.look)) : BLANKS.filter((b) => b.look === list)
  return (
    <div className="page list-layout">
      <NavBar active="blanks" onNavigate={onNavigate} />
      <ListView
        placeKey={`blanks:${list}`}
        tab="blanks"
        items={items}
        useSelected={useBlankSelected}
        consoleName="Blank media"
        empty="Nothing here."
        lists={lists}
        list={list}
        onList={setList}
        menus={[]}
        noFavorites
      />
    </div>
  )
}
