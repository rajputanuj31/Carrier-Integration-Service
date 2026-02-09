import axios from 'axios';
import { UPSCarrierProvider } from '../src/carriers/ups/ups.provider';
import { CarrierCode, CarrierErrorCode } from '../src/index';
import { CarrierError } from '../src/errors';
import {
  createTestConfig,
  createSampleRateRequestWithService,
} from './helpers/test-utils';

import rateResponse from './fixtures/ups-rate-response.json';
import tokenResponse from './fixtures/ups-auth-token-response.json';

// ─── Stub Axios ──────────────────────────────────────────────────────────────

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

let mockPost: jest.Mock;

function setupAxiosMock() {
  mockPost = jest.fn();
  const mockInstance = {
    post: mockPost,
    get: jest.fn(),
    defaults: { headers: { common: {} } },
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  mockedAxios.create.mockReturnValue(mockInstance as any);
  return mockPost;
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('UPS Auth Token Lifecycle', () => {
  let provider: UPSCarrierProvider;
  const request = createSampleRateRequestWithService();

  beforeEach(() => {
    jest.clearAllMocks();
    setupAxiosMock();
    provider = new UPSCarrierProvider(createTestConfig());
  });

  it('should acquire a token on the first request', async () => {
    mockPost
      .mockResolvedValueOnce({ data: tokenResponse })
      .mockResolvedValueOnce({ data: rateResponse });

    await provider.getRates(request);

    // First call should be to OAuth endpoint
    const [tokenUrl, tokenBody, tokenConfig] = mockPost.mock.calls[0];
    expect(tokenUrl).toContain('/security/v1/oauth/token');
    expect(tokenBody).toBe('grant_type=client_credentials');
    expect(tokenConfig.headers['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
    expect(tokenConfig.headers.Authorization).toMatch(/^Basic /);

    // Verify Basic auth is base64(clientId:clientSecret)
    const base64Creds = tokenConfig.headers.Authorization.replace('Basic ', '');
    const decoded = Buffer.from(base64Creds, 'base64').toString();
    expect(decoded).toBe('test-client-id:test-client-secret');
  });

  it('should reuse cached token on subsequent requests', async () => {
    // First request: token + rate
    mockPost
      .mockResolvedValueOnce({ data: tokenResponse })
      .mockResolvedValueOnce({ data: rateResponse });

    await provider.getRates(request);
    expect(mockPost).toHaveBeenCalledTimes(2);

    // Second request: should reuse token, only rate call
    mockPost.mockResolvedValueOnce({ data: rateResponse });

    await provider.getRates(request);

    // Total calls: token(1) + rate(1) + rate(1) = 3
    // Token should NOT have been called a second time
    expect(mockPost).toHaveBeenCalledTimes(3);

    // Verify: calls[0] = token, calls[1] = rate, calls[2] = rate (no second token call)
    expect(mockPost.mock.calls[0][0]).toContain('/security/v1/oauth/token');
    expect(mockPost.mock.calls[1][0]).toContain('/rating/');
    expect(mockPost.mock.calls[2][0]).toContain('/rating/');
  });

  it('should refresh token when expired', async () => {
    // First request with a token that expires very quickly
    const shortLivedToken = {
      ...tokenResponse,
      expires_in: '1', // 1 second -- will be "expired" after buffer
    };

    mockPost
      .mockResolvedValueOnce({ data: shortLivedToken })
      .mockResolvedValueOnce({ data: rateResponse });

    await provider.getRates(request);
    expect(mockPost).toHaveBeenCalledTimes(2);

    // Second request: token should be expired (1s - 60s buffer = already expired)
    mockPost
      .mockResolvedValueOnce({ data: tokenResponse }) // New token
      .mockResolvedValueOnce({ data: rateResponse });

    await provider.getRates(request);

    // Should have fetched a new token
    expect(mockPost).toHaveBeenCalledTimes(4); // token + rate + token + rate
    expect(mockPost.mock.calls[2][0]).toContain('/security/v1/oauth/token');
  });

  it('should throw structured auth error on 401 from token endpoint', async () => {
    const axiosError = new Error('Request failed with status code 401') as any;
    axiosError.isAxiosError = true;
    axiosError.response = {
      status: 401,
      data: {
        response: {
          errors: [
            { code: '250003', message: 'Invalid Access License number' },
          ],
        },
      },
    };

    mockPost.mockRejectedValueOnce(axiosError);

    await expect(provider.getRates(request)).rejects.toThrow(CarrierError);
    await expect(provider.getRates(request)).rejects.toMatchObject({
      code: CarrierErrorCode.AUTH_FAILED,
      retryable: false,
    });
  });
});
