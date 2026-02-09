import axios from 'axios';
import { UPSCarrierProvider } from '../src/carriers/ups/ups.provider';
import { CarrierErrorCode } from '../src/index';
import { CarrierError } from '../src/errors';
import {
  createTestConfig,
  createSampleRateRequestWithService,
} from './helpers/test-utils';

import tokenResponse from './fixtures/ups-auth-token-response.json';
import errorResponses from './fixtures/ups-error-responses.json';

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

function createAxiosError(
  status: number,
  data: unknown,
  code?: string,
): Error & { isAxiosError: boolean; response?: any; code?: string } {
  const error = new Error(`Request failed with status code ${status}`) as any;
  error.isAxiosError = true;
  error.response = { status, data };
  if (code) error.code = code;
  return error;
}

function stubTokenSuccess() {
  mockPost.mockResolvedValueOnce({ data: tokenResponse });
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('UPS Error Handling', () => {
  let provider: UPSCarrierProvider;
  const request = createSampleRateRequestWithService();

  beforeEach(() => {
    jest.clearAllMocks();
    setupAxiosMock();
    provider = new UPSCarrierProvider(createTestConfig());
  });

  it('should handle 400 Bad Request with UPS error body', async () => {
    stubTokenSuccess();
    mockPost.mockRejectedValueOnce(
      createAxiosError(400, errorResponses.badRequest),
    );

    try {
      await provider.getRates(request);
      fail('Expected CarrierError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CarrierError);
      const carrierError = error as CarrierError;
      expect(carrierError.code).toBe(CarrierErrorCode.CARRIER_API_ERROR);
      expect(carrierError.httpStatus).toBe(400);
      expect(carrierError.carrier).toBe('UPS');
      expect(carrierError.retryable).toBe(false);
      expect(carrierError.message).toContain(
        'The requested service is unavailable between the selected locations',
      );
    }
  });

  it('should handle 429 Rate Limit Exceeded as retryable', async () => {
    stubTokenSuccess();
    mockPost.mockRejectedValueOnce(
      createAxiosError(429, errorResponses.rateLimited),
    );

    try {
      await provider.getRates(request);
      fail('Expected CarrierError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CarrierError);
      const carrierError = error as CarrierError;
      expect(carrierError.code).toBe(CarrierErrorCode.RATE_LIMITED);
      expect(carrierError.httpStatus).toBe(429);
      expect(carrierError.retryable).toBe(true);
    }
  });

  it('should handle 500 Internal Server Error as retryable', async () => {
    stubTokenSuccess();
    mockPost.mockRejectedValueOnce(
      createAxiosError(500, errorResponses.serverError),
    );

    try {
      await provider.getRates(request);
      fail('Expected CarrierError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CarrierError);
      const carrierError = error as CarrierError;
      expect(carrierError.code).toBe(CarrierErrorCode.CARRIER_API_ERROR);
      expect(carrierError.httpStatus).toBe(500);
      expect(carrierError.retryable).toBe(true);
    }
  });

  it('should handle network timeout (ECONNABORTED)', async () => {
    stubTokenSuccess();

    const timeoutError = new Error('timeout of 30000ms exceeded') as any;
    timeoutError.isAxiosError = true;
    timeoutError.code = 'ECONNABORTED';
    timeoutError.response = undefined;

    mockPost.mockRejectedValueOnce(timeoutError);

    try {
      await provider.getRates(request);
      fail('Expected CarrierError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CarrierError);
      const carrierError = error as CarrierError;
      expect(carrierError.code).toBe(CarrierErrorCode.TIMEOUT);
      expect(carrierError.retryable).toBe(true);
      expect(carrierError.message).toContain('timed out');
    }
  });

  it('should handle malformed/unparseable response', async () => {
    stubTokenSuccess();

    // Return a response that doesn't have the expected structure
    mockPost.mockResolvedValueOnce({
      data: { unexpected: 'garbage data', notRateResponse: true },
    });

    try {
      await provider.getRates(request);
      fail('Expected CarrierError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CarrierError);
      const carrierError = error as CarrierError;
      expect(carrierError.code).toBe(CarrierErrorCode.MALFORMED_RESPONSE);
      expect(carrierError.carrier).toBe('UPS');
      expect(carrierError.retryable).toBe(false);
    }
  });
});
