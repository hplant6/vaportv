import { describe, expect, it } from 'vitest'
import { pickChunks, pickMovie, pickVariant } from './steamTrailers'

const BASE = 'https://video.example/store_trailers/620/1/abc/hls_264_master.m3u8'

describe('Steam trailers', () => {
  it('picks the stream nearest 480p', () => {
    const master = [
      '#EXTM3U',
      '#EXT-X-STREAM-INF:BANDWIDTH=2600000,RESOLUTION=940x528,AUDIO="audio"',
      'hls_264_0_video.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=854x480,AUDIO="audio"',
      'hls_264_1_video.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=640x360,AUDIO="audio"',
      'hls_264_2_video.m3u8'
    ].join('\n')
    expect(pickVariant(master, BASE)).toBe('https://video.example/store_trailers/620/1/abc/hls_264_1_video.m3u8')
  })

  it('takes the header and the first 36 seconds of chunks', () => {
    const lines = ['#EXTM3U', '#EXT-X-MAP:URI="dash_h264/init-stream0.m4s"']
    for (let i = 1; i <= 30; i++) lines.push('#EXTINF:3', `dash_h264/chunk-stream0-${String(i).padStart(5, '0')}.m4s`)
    const { init, chunks } = pickChunks(lines.join('\n'), BASE)
    expect(init).toBe('https://video.example/store_trailers/620/1/abc/dash_h264/init-stream0.m4s')
    expect(chunks).toHaveLength(12)
    expect(chunks[11]).toMatch(/chunk-stream0-00012\.m4s$/)
  })

  it('prefers the highlighted trailer', () => {
    expect(pickMovie([{ id: 1, hls_h264: 'a' }, { id: 2, highlight: true, hls_h264: 'b' }])?.id).toBe(2)
    expect(pickMovie([{ id: 1 }, { id: 3, hls_h264: 'c' }])?.id).toBe(3)
    expect(pickMovie([])).toBeUndefined()
  })
})
