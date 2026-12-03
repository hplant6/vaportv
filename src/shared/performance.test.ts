import { describe, expect, it } from 'vitest'
import { classifyMachine, PRESETS, presetFor } from './performance'

describe('presetFor', () => {
  it('names the preset the controls match', () => {
    expect(presetFor(PRESETS.fast)).toBe('fast')
    expect(presetFor(PRESETS.average)).toBe('average')
    expect(presetFor(PRESETS.slow)).toBe('slow')
  })
  it('is custom once one control differs', () => {
    expect(presetFor({ ...PRESETS.average, spinningConsoles: false })).toBe('custom')
  })
})

describe('classifyMachine', () => {
  const desktop = { cores: 32, memoryGB: 64 }
  it('calls a gaming graphics card fast', () => {
    expect(classifyMachine({ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 (0x00002C02) Direct3D11 vs_5_0 ps_5_0, D3D11)', ...desktop })).toBe('fast')
    expect(classifyMachine({ renderer: 'AMD Radeon RX 6800 XT (radeonsi, navi21, LLVM 17.0.6, DRM 3.54)', ...desktop })).toBe('fast')
  })
  it('calls a Steam Deck average', () => {
    expect(classifyMachine({ renderer: 'AMD Custom GPU 0405 (radeonsi, vangogh, LLVM 17.0.6, DRM 3.57)', cores: 8, memoryGB: 15 })).toBe('average')
  })
  it('calls software drawing and old Intel graphics slow', () => {
    expect(classifyMachine({ renderer: 'Google SwiftShader', ...desktop })).toBe('slow')
    expect(classifyMachine({ renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)', ...desktop })).toBe('slow')
    expect(classifyMachine({ renderer: 'Mesa Intel(R) HD Graphics 620 (KBL GT2)', cores: 4, memoryGB: 8 })).toBe('slow')
  })
  it('calls a fast card in a small machine average, and little memory slow', () => {
    expect(classifyMachine({ renderer: 'NVIDIA GeForce RTX 3060', cores: 6, memoryGB: 16 })).toBe('average')
    expect(classifyMachine({ renderer: 'NVIDIA GeForce RTX 3060', cores: 8, memoryGB: 4 })).toBe('slow')
  })
})
