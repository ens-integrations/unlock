import { describe, test, expect } from 'vitest'
import { isNameResolutionRequest } from '../src/utils'

const universalResolver = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe'

describe('isNameResolutionRequest', () => {
  const buildRequest = (data: string, to = universalResolver) => ({
    id: 1,
    jsonrpc: '2.0',
    method: 'eth_call',
    params: [{ to, data }],
  })

  test.each([
    ['requireResolver(bytes)', '0xc285238a'],
    ['reverse(bytes,uint256)', '0x5d78a217'],
  ])('detects Universal Resolver %s calls on mainnet', (_, data) => {
    expect(isNameResolutionRequest(buildRequest(data), '1')).toBe(true)
  })

  test('detects resolve(bytes,bytes) calls to any resolver on mainnet only', () => {
    const resolver = '0x1234567890123456789012345678901234567890'
    const request = buildRequest('0x9061b923', resolver)
    expect(isNameResolutionRequest(request, '1')).toBe(true)
    expect(isNameResolutionRequest(request, '8453')).toBe(false)
    expect(isNameResolutionRequest(request, '137')).toBe(false)
  })

  test('ignores other Universal Resolver calls and networks', () => {
    expect(isNameResolutionRequest(buildRequest('0x12345678'), '1')).toBe(false)
    expect(isNameResolutionRequest(buildRequest('0xc285238a'), '8453')).toBe(
      false
    )
  })
})
