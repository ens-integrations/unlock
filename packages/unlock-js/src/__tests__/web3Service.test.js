import Web3Service from '../web3Service'
import PublicLockVersions from '../PublicLock'
import networks from '@unlock-protocol/networks'
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { chainId, setupTest, setupLock } from './helpers/integration'
import nodeSetup from './setup/prepare-eth-node-for-unlock'
import locks from './helpers/fixtures/locks'
import { ethers } from 'ethers'

var web3Service = new Web3Service(networks)
const lock = {
  address: '0xe6A85e67905d41A479A32FF59892861351c825E8',
  network: 10,
}

describe('Web3Service', () => {
  describe('versions', () => {
    const versionSpecificLockMethods = ['getLock']
    it.each(versionSpecificLockMethods)(
      'should invoke the implementation of the corresponding version of %s',
      async (method) => {
        expect.assertions(3)
        const args = [lock.address, lock.network]
        const result = {
          unlockContractAddress: networks[lock.network].unlockAddress,
        }
        const version = {
          [method](_args) {
            // Needs to be a function because it is bound to web3Service
            expect(this).toBe(web3Service)
            expect(_args).toBe(...args)
            return result
          },
        }
        web3Service.getUnlockContract = vi.fn(() => ({
          locks: vi.fn(() => ({ deployed: true })),
        }))
        web3Service.lockContractAbiVersion = vi.fn(() => version)
        const r = await web3Service[method](...args)
        expect(r).toBe(result)
      }
    )

    // for each supported version, let's make sure it implements all methods
    it.each(Object.keys(PublicLockVersions))(
      'should implement all the required methods',
      (versionNumber) => {
        expect.assertions(1)
        const version = PublicLockVersions[versionNumber]
        versionSpecificLockMethods.forEach((method) => {
          expect(version[method]).toBeInstanceOf(Function)
        })
      }
    )
  })

  describe('Lock validation', () => {
    it.each(Object.keys(PublicLockVersions))(
      'getLock validation on public lock %s',
      async () => {
        expect.assertions(2)
        const service = new Web3Service(networks)
        service.getUnlockContract = vi.fn(() => ({
          locks: vi.fn(() => ({ deployed: true })),
        }))
        // Fake implementation of getLock
        const version = {
          getLock: (_args) => {
            return {
              unlockContractAddress: networks[lock.network].unlockAddress,
            }
          },
        }
        service.lockContractAbiVersion = vi.fn(() => version)

        const response = await service.getLock(lock.address, 10)
        expect(response.address).toBe(lock.address)
        const notFromUnlockFactoryContract = async () => {
          service.getUnlockContract = vi.fn(() => ({
            locks: vi.fn(() => ({ deployed: false })),
          }))
          const response = await service.getLock(
            '0xAfC5356c67853fC8045586722fE6a253023039eB',
            10
          )
          return response
        }
        await expect(notFromUnlockFactoryContract).rejects.toThrow()
      }
    )
  })

  describe('recoverAccountFromSignedData', () => {
    it('returns the signing address', async () => {
      expect.hasAssertions()

      const data = 'hello world'
      const account = '0x14791697260E4c9A71f18484C9f997B308e59325'
      const signature =
        '0xddd0a7290af9526056b4e35a077b9a11b513aa0028ec6c9880948544508f3c63' +
        '265e99e47ad31bb2cab9646c504576b3abc6939a1710afc08cbf3034d73214b8' +
        '1c'

      const returnedAddress = await web3Service.recoverAccountFromSignedData(
        data,
        signature
      )

      expect(returnedAddress).toBe(account)
    })
  })

  describe('resolveName', () => {
    const address = '0xAaAdEED4c0B861cB36f4cE006a9C90BA2E43fdc2'
    const ens = new ethers.Interface([
      'function requireResolver(bytes) view returns ((bytes name, uint256 offset, bytes32 node, address resolver, bool extended))',
      'function addr(bytes32) view returns (address)',
      'error ResolverNotFound(bytes name)',
    ])

    // Only the RPC responses are faked, so that these tests cover what ethers does with them
    const resolveWith = (respond) => {
      const service = new Web3Service(networks)
      const provider = new ethers.JsonRpcProvider('http://localhost', 1, {
        staticNetwork: true,
        batchMaxCount: 1,
      })
      provider._send = async ({ id, params }) => [
        { id, ...respond(params[0].data.slice(0, 10)) },
      ]
      service.providerForNetwork = () => provider
      return (name) => service.resolveName(name)
    }

    const resolverFor = (record) => (selector) => {
      if (selector === ens.getFunction('requireResolver').selector) {
        return {
          result: ens.encodeFunctionResult('requireResolver', [
            ['0x', 0, ethers.ZeroHash, networks[1].unlockAddress, false],
          ]),
        }
      }
      return { result: ens.encodeFunctionResult('addr', [record]) }
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('returns the address of a name', async () => {
      expect.assertions(1)
      const resolveName = resolveWith(resolverFor(address))
      expect(await resolveName('julien.eth')).toEqual({
        input: 'julien.eth',
        name: 'julien.eth',
        address,
        type: 'name',
      })
    })

    it('returns an error for a name without a resolver', async () => {
      expect.assertions(1)
      const resolveName = resolveWith(() => ({
        error: {
          code: 3,
          message: 'execution reverted',
          data: ens.encodeErrorResult('ResolverNotFound', ['0x00']),
        },
      }))
      expect(await resolveName('unregistered.eth')).toEqual({
        input: 'unregistered.eth',
        name: 'unregistered.eth',
        address: null,
        type: 'error',
      })
    })

    it.each([
      ['without an address', 'empty.eth'],
      ['which is malformed', 'bad name.eth'],
    ])('returns an error for a name %s', async (_, name) => {
      expect.assertions(1)
      const resolveName = resolveWith(resolverFor(ethers.ZeroAddress))
      expect(await resolveName(name)).toMatchObject({
        address: null,
        type: 'error',
      })
    })

    it('does not report a failed lookup as an unknown name', async () => {
      expect.assertions(2)
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      const resolveName = resolveWith(() => ({
        error: { code: -32005, message: 'Rate limit exceeded' },
      }))
      expect(await resolveName('julien.eth')).toBe('')
      expect(log).toHaveBeenCalledTimes(1)
    })
  })
})
