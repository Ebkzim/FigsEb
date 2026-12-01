import { describe, expect, it } from 'vitest'
import { baseName, formatBytes, formatSeconds, formatTime } from '../src'

describe('format', () => {
  it('formats time', () => {
    expect(formatTime(0)).toBe('0:00.0')
    expect(formatTime(65_430)).toBe('1:05.4')
    expect(formatTime(-5)).toBe('0:00.0')
    expect(formatSeconds(9_960)).toBe('10.0 s')
  })

  it('formats bytes in lowercase units', () => {
    expect(formatBytes(512)).toBe('512 b')
    expect(formatBytes(84 * 1024)).toBe('84 kb')
    expect(formatBytes(3.5 * 1024 * 1024)).toBe('3.5 mb')
  })

  it('builds safe file stems', () => {
    expect(baseName('Meu Gato Ação.PNG')).toBe('meu-gato-acao')
    expect(baseName('../../etc/passwd')).toBe('passwd')
    expect(baseName('.png')).toBe('png')
    expect(baseName('***')).toBe('figurinha')
  })
})
