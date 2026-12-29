import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ensProvider from '~/utils/ensProvider'
import { getAddressForName } from '../../hooks/useNameResolver'

vi.mock('~/utils/ensProvider', () => ({
  default: { resolveName: vi.fn() },
}))

const resolveName = vi.mocked(ensProvider.resolveName)
const address = '0xAaAdEED4c0B861cB36f4cE006a9C90BA2E43fdc2'

describe('getAddressForName', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resolveName.mockReset()
  })

  it.each(['vitalik.eth', ' VITALIK.ETH ', 'ensfairy.xyz', 'jesse.base.eth'])(
    'resolves %s',
    async (name) => {
      expect.assertions(2)
      resolveName.mockResolvedValue(address)
      expect(await getAddressForName(name)).toBe(address)
      expect(resolveName).toHaveBeenCalledWith(name.trim())
    }
  )

  it.each([address, 'user@example.com', 'some text', ''])(
    'returns %s without a lookup',
    async (value) => {
      expect.assertions(2)
      expect(await getAddressForName(value)).toBe(value)
      expect(resolveName).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['unknown.eth', ''],
    ['unknown.xyz', 'unknown.xyz'],
  ])('turns %s into "%s" when it has no address', async (name, expected) => {
    expect.assertions(1)
    resolveName.mockResolvedValue(null)
    expect(await getAddressForName(name)).toBe(expected)
  })

  it.each([
    ['unknown.eth', ''],
    ['unknown.xyz', 'unknown.xyz'],
  ])(
    'logs %s and returns "%s" when the lookup throws',
    async (name, expected) => {
      expect.assertions(2)
      resolveName.mockRejectedValue(new Error('ResolverNotFound'))
      expect(await getAddressForName(name)).toBe(expected)
      expect(console.error).toHaveBeenCalledWith(
        `We could not resolve ENS address for ${name}`
      )
    }
  )
})
