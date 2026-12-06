import { describe, expect, it } from 'vitest'
import { cleanTitle, isExtra, parseVideoPath } from './localVideoNames'

describe('cleanTitle', () => {
  it('drops the release tags and keeps the year', () => {
    expect(cleanTitle('Heat.1995.1080p.BluRay.x264-GROUP')).toEqual({ title: 'Heat', year: 1995 })
    expect(cleanTitle('Heat (1995)')).toEqual({ title: 'Heat', year: 1995 })
    expect(cleanTitle('The_Matrix_[1999]_720p')).toEqual({ title: 'The Matrix', year: 1999 })
  })

  it('keeps a year that is the whole title, and a title-year before the real one', () => {
    expect(cleanTitle('1917')).toEqual({ title: '1917' })
    expect(cleanTitle('2001 A Space Odyssey (1968)')).toEqual({ title: '2001 A Space Odyssey', year: 1968 })
  })

  it('leaves a plain name alone', () => {
    expect(cleanTitle('Home movie')).toEqual({ title: 'Home movie' })
  })
})

describe('parseVideoPath', () => {
  it('reads a film', () => {
    expect(parseVideoPath('Heat (1995)/Heat.1995.1080p.mkv')).toEqual({ kind: 'movie', title: 'Heat', year: 1995 })
    expect(parseVideoPath('Birthday party.mp4')).toEqual({ kind: 'movie', title: 'Birthday party' })
  })

  it('names a film from its folder when the file is only tags', () => {
    expect(parseVideoPath('Arrival (2016)/1080p.mkv')).toEqual({ kind: 'movie', title: 'Arrival', year: 2016 })
  })

  it('reads SxxEyy and NxNN episodes', () => {
    expect(parseVideoPath('The.Office.US.S02E05.Halloween.720p.WEB.mkv')).toEqual({ kind: 'episode', show: 'The Office US', season: 2, episode: 5, episodeTitle: 'Halloween' })
    expect(parseVideoPath('the.office.2x05.mkv')).toMatchObject({ kind: 'episode', show: 'the office', season: 2, episode: 5 })
  })

  it('takes the show from its folder when the file is only SxxEyy', () => {
    expect(parseVideoPath('Severance/Season 1/S01E03.mkv')).toMatchObject({ kind: 'episode', show: 'Severance', season: 1, episode: 3 })
    expect(parseVideoPath('Severance (2022)/S01E03.mkv')).toMatchObject({ kind: 'episode', show: 'Severance', season: 1, episode: 3, year: 2022 })
  })

  it('reads numbered files in a season folder', () => {
    expect(parseVideoPath('The Office/Season 2/05 - Halloween.mkv')).toEqual({ kind: 'episode', show: 'The Office', season: 2, episode: 5, episodeTitle: 'Halloween' })
    expect(parseVideoPath('Bluey/S3/Episode 12.mp4')).toMatchObject({ kind: 'episode', show: 'Bluey', season: 3, episode: 12 })
  })
})

describe('isExtra', () => {
  it('leaves out samples, trailers and extras folders', () => {
    expect(isExtra('Heat (1995)/Heat-sample.mkv')).toBe(true)
    expect(isExtra('Heat (1995)/Extras/Making of.mkv')).toBe(true)
    expect(isExtra('Heat (1995)/Heat.mkv')).toBe(false)
  })
})
