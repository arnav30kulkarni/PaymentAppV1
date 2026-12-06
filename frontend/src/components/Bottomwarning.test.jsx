import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Bottomwarning from './Bottomwarning'

describe('Bottomwarning', () => {
  it('renders a router link when `to` is given', () => {
    render(
      <MemoryRouter>
        <Bottomwarning text="No account?" linktext="Sign up" to="/signup" />
      </MemoryRouter>
    )

    expect(screen.getByText('No account?')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup')
  })

  it('renders a button when only `onClick` is given', async () => {
    const onClick = vi.fn()
    render(
      <MemoryRouter>
        <Bottomwarning text="Forgot?" linktext="Reset" onClick={onClick} />
      </MemoryRouter>
    )

    await userEvent.click(screen.getByRole('button', { name: 'Reset' }))

    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
