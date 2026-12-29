import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AirdropInternalForm } from '~/components/interface/members/airdrop/AirdropManualForm'
import ensProvider from '~/utils/ensProvider'

vi.mock('~/utils/ensProvider', () => ({
  default: { resolveName: vi.fn() },
}))
vi.mock('~/hooks/useAuthenticate', () => ({ useAuthenticate: vi.fn() }))
vi.mock('~/utils/resolvers', () => ({ onResolveName: vi.fn() }))
vi.mock('~/utils/withConfig', () => ({
  useConfig: () => ({ networks: { 1: {} } }),
}))
vi.mock('~/utils/withWeb3Service', () => ({
  useWeb3Service: () => ({ totalKeys: async () => 0 }),
}))

const resolveName = vi.mocked(ensProvider.resolveName)
const account = '0xAaAdEED4c0B861cB36f4cE006a9C90BA2E43fdc2'
const manager = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

describe('AirdropInternalForm key manager', () => {
  // Lookups which were started, answered by the test when it wants to
  let lookups: { name: string; answer: (address: string | null) => void }[]

  const setup = () => {
    const add = vi.fn()
    const form = render(
      <AirdropInternalForm
        add={add}
        list={[]}
        lock={{ address: account, network: 1 } as any}
        defaultValues={{
          wallet: account,
          manager: account,
          count: 1,
          neverExpire: true,
        }}
      />
    )
    const input = form.getByLabelText('Key Manager') as HTMLInputElement
    const type = (text: string) => {
      for (let end = 1; end <= text.length; end++) {
        fireEvent.change(input, { target: { value: text.slice(0, end) } })
      }
    }
    const answer = (address: string | null) =>
      act(async () => lookups.forEach((lookup) => lookup.answer(address)))
    const submit = () => fireEvent.click(form.getByText('Add recipient'))
    return { add, input, type, answer, submit }
  }

  beforeEach(() => {
    lookups = []
    resolveName.mockImplementation(
      (name) =>
        new Promise((answer) => {
          lookups.push({ name: name as string, answer })
        })
    )
  })

  afterEach(() => {
    cleanup()
    resolveName.mockReset()
  })

  it.each(['vitalik.eth', 'jesse.base.eth', 'ensfairy.xyz'])(
    'looks up %s once, when the field is left',
    async (name) => {
      expect.assertions(4)
      const { input, type, answer } = setup()
      type(name)
      await answer(manager)
      expect(input.value).toBe(name)
      expect(lookups).toEqual([])

      fireEvent.blur(input)
      await answer(manager)
      expect(lookups.map((lookup) => lookup.name)).toEqual([name])
      expect(input.value).toBe(manager)
    }
  )

  it('does not overwrite what was typed during a lookup', async () => {
    expect.assertions(1)
    const { input, type, answer } = setup()
    type('vitalik.eth')
    fireEvent.blur(input)
    type('nick.eth')
    await answer(manager)
    expect(input.value).toBe('nick.eth')
  })

  it.each([
    ['with an address', manager, manager],
    ['without an address', null, 'vitalik.eth'],
  ])(
    'resolves a name %s when the form is submitted from the field',
    async (_, address, expected) => {
      expect.assertions(2)
      const { add, type, answer, submit } = setup()
      type('vitalik.eth')
      submit()
      await waitFor(() => {
        if (!lookups.length) throw new Error('not submitted yet')
      })
      await answer(address)
      expect(lookups).toHaveLength(1)
      expect(add.mock.lastCall?.[0].manager).toBe(expected)
    }
  )

  it('does not set the manager of the next recipient', async () => {
    expect.assertions(3)
    const { add, input, type, submit } = setup()
    type('vitalik.eth')
    fireEvent.blur(input)
    submit()
    await waitFor(() => {
      if (lookups.length !== 2) throw new Error('not submitted yet')
    })
    await act(async () => lookups[1].answer(manager))
    expect(add.mock.lastCall?.[0].manager).toBe(manager)
    expect(input.value).toBe(account)
    await act(async () => lookups[0].answer(manager))
    expect(input.value).toBe(account)
  })
})
