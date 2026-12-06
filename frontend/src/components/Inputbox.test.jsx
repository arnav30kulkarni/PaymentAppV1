import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Inputbox from './Inputbox'

describe('Inputbox', () => {
  it('renders the label and placeholder', () => {
    render(<Inputbox label="Email" placeholder="you@example.com" />)

    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument()
  })

  it('defaults to a text input and respects the type prop', () => {
    const { rerender } = render(<Inputbox placeholder="field" />)
    expect(screen.getByPlaceholderText('field')).toHaveAttribute('type', 'text')

    rerender(<Inputbox placeholder="field" type="password" />)
    expect(screen.getByPlaceholderText('field')).toHaveAttribute('type', 'password')
  })

  it('calls onChange as the user types', async () => {
    const onChange = vi.fn()
    render(<Inputbox placeholder="field" onChange={onChange} />)

    await userEvent.type(screen.getByPlaceholderText('field'), 'abc')

    expect(onChange).toHaveBeenCalledTimes(3)
  })
})
