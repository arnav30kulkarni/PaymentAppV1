import { describe, it, expect } from 'vitest'
import api from './api'

describe('api client', () => {
  it('is an axios instance with a baseURL', () => {
    expect(api.defaults.baseURL).toBeTruthy()
    expect(typeof api.get).toBe('function')
    expect(typeof api.post).toBe('function')
  })
})
