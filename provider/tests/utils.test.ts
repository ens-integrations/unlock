import { describe, test, expect } from 'vitest'
import { isNameResolutionRequest } from '../src/utils'

const universalResolver = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe'

describe('isNameResolutionRequest', () => {
  const buildRequest = (data: string) => ({
    id: 1,
    jsonrpc: '2.0',
    method: 'eth_call',
    params: [{ to: universalResolver, data }],
  })

  test.each([
    ['requireResolver(bytes)', '0xc285238a'],
    ['reverse(bytes,uint256)', '0x5d78a217'],
  ])('detects Universal Resolver %s calls on mainnet', (_, data) => {
    expect(isNameResolutionRequest(buildRequest(data), '1')).toBe(true)
  })

  test('ignores other Universal Resolver calls and networks', () => {
    expect(isNameResolutionRequest(buildRequest('0x12345678'), '1')).toBe(false)
    expect(isNameResolutionRequest(buildRequest('0xc285238a'), '8453')).toBe(
      false
    )
  })
})
