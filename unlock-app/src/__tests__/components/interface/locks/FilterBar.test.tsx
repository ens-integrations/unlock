import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApprovalStatus,
  ExpirationStatus,
  FilterBar,
} from '~/components/interface/locks/Manage/elements/FilterBar'
import ensProvider from '~/utils/ensProvider'

vi.mock('~/utils/ensProvider', () => ({
  default: { resolveName: vi.fn() },
}))

const address = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

describe('FilterBar', () => {
  afterEach(() => {
    cleanup()
  })

  it.each([
    ['owner', 'vitalik.eth', address],
    ['owner', 'ensfairy.xyz', address],
    ['email', 'ensfairy.xyz', 'ensfairy.xyz'],
    ['email', 'vitalik.eth', 'vitalik.eth'],
  ])('searches by %s for %s with %s', async (filterKey, text, query) => {
    expect.assertions(1)
    vi.mocked(ensProvider.resolveName).mockResolvedValue(address)
    const setFilters = vi.fn()
    const { getByText, container } = render(
      <FilterBar
        filters={{
          query: '',
          filterKey,
          expiration: ExpirationStatus.ALL,
          approval: ApprovalStatus.MINTED,
        }}
        setFilters={setFilters}
        setPage={vi.fn()}
      />
    )
    fireEvent.click(getByText('Search'))
    fireEvent.change(container.querySelector('input[placeholder]')!, {
      target: { value: text },
    })
    await waitFor(
      () => {
        if (!setFilters.mock.lastCall?.[0].query) throw new Error('no search')
      },
      { timeout: 5000 }
    )
    expect(setFilters.mock.lastCall?.[0]).toMatchObject({ filterKey, query })
  })
})
