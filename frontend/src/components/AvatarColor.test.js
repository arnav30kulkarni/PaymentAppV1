import { describe, it, expect, vi } from 'vitest'
import GetRandomColor from './AvatarColor'

describe('GetRandomColor', () => {
  it('returns a tailwind background class', () => {
    expect(GetRandomColor()).toMatch(/^bg-[a-z]+-500$/)
  })

  it('returns the first color when Math.random is 0', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(GetRandomColor()).toBe('bg-red-500')
  })

  it('returns the last color when Math.random is just under 1', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    expect(GetRandomColor()).toBe('bg-teal-500')
  })
})
