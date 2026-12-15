import { describe, expect, it } from 'vitest'
import { PHASE_LABELS } from './phaseOrder'

describe('phaseOrder', () => {
  it('labels phases 1 through 6', () => {
    expect(PHASE_LABELS).toEqual(['Ph 1', 'Ph 2', 'Ph 3', 'Ph 4', 'Ph 5', 'Ph 6'])
  })
})
