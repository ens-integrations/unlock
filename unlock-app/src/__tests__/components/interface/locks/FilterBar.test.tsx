import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react'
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
  const setup = (filterKey: string) => {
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
    const type = (text: string) =>
      fireEvent.change(container.querySelector('input[placeholder]')!, {
        target: { value: text },
      })
    return { setFilters, type }
  }

  afterEach(() => {
    cleanup()
    vi.mocked(ensProvider.resolveName).mockReset()
  })

  it.each([
    ['owner', 'vitalik.eth', address],
    ['owner', 'ensfairy.xyz', address],
    ['email', 'ensfairy.xyz', 'ensfairy.xyz'],
    ['email', 'vitalik.eth', 'vitalik.eth'],
    ['email', ' user@example.com ', 'user@example.com'],
    ['tokenId', ' 123', '123'],
    ['transactionHash', '0xabc ', '0xabc'],
  ])('searches by %s for %s with %s', async (filterKey, text, query) => {
    expect.assertions(1)
    vi.mocked(ensProvider.resolveName).mockResolvedValue(address)
    const { setFilters, type } = setup(filterKey)
    type(text)
    await waitFor(
      () => {
        if (!setFilters.mock.lastCall?.[0].query) throw new Error('no search')
      },
      { timeout: 5000 }
    )
    expect(setFilters.mock.lastCall?.[0]).toMatchObject({ filterKey, query })
  })

  it('ignores the answer for a name which was still being typed', async () => {
    expect.assertions(4)
    const answers: Record<string, (address: string | null) => void> = {}
    vi.mocked(ensProvider.resolveName).mockImplementation(
      (name) =>
        new Promise((answer) => {
          answers[name as string] = answer
        })
    )
    const lookupOf = (name: string) =>
      waitFor(
        () => {
          if (!answers[name]) throw new Error('no lookup')
        },
        { timeout: 5000 }
      )
    const { setFilters, type } = setup('owner')
    type('vitalik.et')
    await lookupOf('vitalik.et')
    type('vitalik.eth')
    await lookupOf('vitalik.eth')

    await act(async () => answers['vitalik.eth'](address))
    expect(setFilters).toHaveBeenCalledTimes(1)
    expect(setFilters.mock.lastCall?.[0].query).toBe(address)
    await act(async () => answers['vitalik.et'](null))
    expect(setFilters).toHaveBeenCalledTimes(1)
    expect(setFilters.mock.lastCall?.[0].query).toBe(address)
  })
})
