import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const home = mkdtempSync(join(tmpdir(), 'vtv-local-'))
const videos = join(home, 'Videos')
const drive = join(home, 'drive', 'Films')
let config: Record<string, unknown> = {}

vi.mock('electron', () => ({ app: { getPath: (name: string) => (name === 'videos' ? videos : home) } }))
vi.mock('../config', () => ({
  loadConfig: async () => config,
  saveConfig: async (patch: Record<string, unknown>) => {
    config = { ...config, ...patch }
  }
}))
// No ffmpeg or mpv here: no stills are made.
vi.mock('../library/emulators', () => ({ flatpakInstalled: () => false }))
vi.mock('./externalPlayer', () => ({ MPV: 'io.mpv.Mpv' }))
vi.mock('node:child_process', async (orig) => ({
  ...(await orig<typeof import('node:child_process')>()),
  execFile: (_c: string, _a: string[], _o: unknown, done: (err: Error | null) => void) => done(new Error('no ffmpeg'))
}))

const local = await import('./localVideos')

function file(path: string): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, 'x')
}

beforeAll(() => {
  file(join(videos, 'Heat (1995)', 'Heat.1995.1080p.BluRay.mkv'))
  file(join(videos, 'Heat (1995)', 'poster.jpg'))
  file(join(videos, 'Heat (1995)', 'Heat-sample.mkv'))
  file(join(videos, 'Severance', 'Season 1', 'Severance.S01E01.mkv'))
  file(join(videos, 'Severance', 'Season 1', 'Severance.S01E02.mkv'))
  file(join(videos, 'Severance', 'Season 2', 'Severance.S02E01.mkv'))
  file(join(videos, 'Severance', 'poster.jpg'))
  file(join(videos, 'notes.txt'))
  file(join(drive, 'Arrival.2016.mkv'))
})

describe('local videos', () => {
  it('reads ~/Videos as a library of films and shows, extras left out', async () => {
    const libs = await local.libraries()
    expect(libs).toEqual([{ source: 'local', id: expect.any(String), name: 'Videos', type: 'mixed' }])
    const page = await local.libraryPage(libs[0].id, 'name', false, 0, 60)
    expect(page.total).toBe(2)
    expect(page.items.map((i) => [i.kind, i.title, i.subtitle])).toEqual([
      ['movie', 'Heat', '1995'],
      ['series', 'Severance', '3 episodes']
    ])
    expect(page.items[0].cover).toMatch(/^steamtv-media:\/\/local\/image\//)
    expect(page.items[1].cover).toMatch(/^steamtv-media:\/\/local\/image\//)
  })

  it('adds a folder as its own library, and counts each', async () => {
    const folders = await local.addFolder(drive)
    expect(folders.map((f) => [f.name, f.builtIn, f.movies, f.shows, f.episodes])).toEqual([
      ['Videos on this TV', true, 1, 1, 3],
      ['Films', false, 1, 0, 0]
    ])
    expect((await local.libraries()).map((l) => l.name)).toEqual(['Videos', 'Films'])
  })

  it('gives a show its seasons, and the episode to watch next', async () => {
    const show = (await local.libraryPage((await local.libraries())[0].id, 'name', false, 0, 60)).items[1]
    const page = await local.show(show.id)
    expect(page.seasons.map((s) => [s.name, s.unwatched])).toEqual([
      ['Season 1', 2],
      ['Season 2', 1]
    ])
    expect(page.next?.subtitle).toBe('S1 · E1')
    const firstSeason = await local.episodes(show.id, page.seasons[0].id)
    expect(firstSeason.map((e) => e.subtitle)).toEqual(['S1 · E1', 'S1 · E2'])
  })

  it('keeps how far in: part-way is Continue watching, near the end is watched and brings Next up', async () => {
    const show = (await local.libraryPage((await local.libraries())[0].id, 'name', false, 0, 60)).items[1]
    const [first] = await local.episodes(show.id, `${show.id}:1`)
    await local.report(first.id, 'progress', 600, 1800)
    let lists = await local.lists()
    expect(lists.continueWatching.map((i) => i.id)).toEqual([first.id])
    expect(lists.continueWatching[0].progress).toBeCloseTo(1 / 3)
    await local.report(first.id, 'stop', 1750, 1800)
    lists = await local.lists()
    expect(lists.continueWatching).toEqual([])
    expect(lists.nextUp.map((i) => i.subtitle)).toEqual(['S1 · E2'])
    expect((await local.details(first.id)).watched).toBe(true)
  })

  it('marks favorites and a whole show watched', async () => {
    const show = (await local.libraryPage((await local.libraries())[0].id, 'name', false, 0, 60)).items[1]
    await local.setFavorite(show.id, true)
    expect((await local.lists()).favorites.map((i) => i.title)).toEqual(['Severance'])
    await local.setWatched(show.id, true)
    expect((await local.details(show.id)).watched).toBe(true)
    expect((await local.libraryPage((await local.libraries())[0].id, 'name', true, 0, 60)).items.map((i) => i.title)).toEqual(['Heat'])
  })

  it('serves only files the scan found, with byte ranges', async () => {
    const heat = (await local.libraryPage((await local.libraries())[0].id, 'name', false, 0, 60)).items[0]
    const whole = await local.serve(new URL(`steamtv-media://local/video/${heat.id}`), null)
    expect(whole.status).toBe(200)
    const part = await local.serve(new URL(`steamtv-media://local/video/${heat.id}`), 'bytes=0-0')
    expect(part.status).toBe(206)
    expect(part.headers.get('Content-Range')).toBe('bytes 0-0/1')
    expect((await local.serve(new URL('steamtv-media://local/video/nope'), null)).status).toBe(404)
  })

  it('stops showing a removed folder', async () => {
    await local.removeFolder(drive)
    expect((await local.libraries()).map((l) => l.name)).toEqual(['Videos'])
  })
})
