import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Balance from './Balance'

describe('Balance', () => {
  it('shows the label and the rupee amount', () => {
    render(<Balance value={1234.5} />)

    expect(screen.getByText('Balance:')).toBeInTheDocument()
    expect(screen.getByText(/₹\s*1234\.5/)).toBeInTheDocument()
  })
})
