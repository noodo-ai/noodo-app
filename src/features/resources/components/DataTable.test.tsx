// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ManualTable } from '../types'
import { DataTable } from './DataTable'

afterEach(cleanup)

it('exposes manual cell values and restores focus after keyboard save or cancel', () => {
  const resource: ManualTable = {
    id: 'costs', kind: 'table', mode: 'manual', name: 'Costs', updatedAt: 0,
    columns: [{ name: 'Amount', type: 'number' }], rows: [[10]], calculations: [],
  }
  const onChange = vi.fn(() => true)
  render(<DataTable data={resource} resource={resource} expanded onChange={onChange} />)

  const cell = () => screen.getByRole('button', { name: 'Edit Amount, row 1: 10' })
  fireEvent.click(cell())
  let editor = screen.getByRole('textbox', { name: 'Amount, row 1' })
  fireEvent.change(editor, { target: { value: '20' } })
  fireEvent.keyDown(editor, { key: 'Enter' })
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ type: 'cell', row: 1, column: 'Amount', value: '20' })
  expect(document.activeElement).toBe(cell())

  fireEvent.click(cell())
  editor = screen.getByRole('textbox', { name: 'Amount, row 1' })
  fireEvent.change(editor, { target: { value: '30' } })
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(cell())
})
