import { RateRequest, ServiceLevel, WeightUnit, DimensionUnit } from '../../src/types';
import { Config } from '../../src/config';

/**
 * A valid sample rate request for testing.
 */
export function createSampleRateRequest(
  overrides: Partial<RateRequest> = {},
): RateRequest {
  return {
    origin: {
      street: ['100 Main Street'],
      city: 'TIMONIUM',
      stateProvince: 'MD',
      postalCode: '21093',
      countryCode: 'US',
    },
    destination: {
      street: ['200 Elm Street'],
      city: 'Alpharetta',
      stateProvince: 'GA',
      postalCode: '30005',
      countryCode: 'US',
    },
    packages: [
      {
        weight: { value: 1, unit: WeightUnit.LBS },
        dimensions: { length: 5, width: 5, height: 5, unit: DimensionUnit.IN },
      },
    ],
    ...overrides,
  };
}

/**
 * Sample rate request with a specific service level (triggers Rate mode).
 */
export function createSampleRateRequestWithService(): RateRequest {
  return createSampleRateRequest({ serviceLevel: ServiceLevel.GROUND });
}

/**
 * Sample rate request without service level (triggers Shop mode).
 */
export function createSampleShopRequest(): RateRequest {
  return createSampleRateRequest();
}

/**
 * Test config (does not read from env).
 */
export function createTestConfig(): Config {
  return {
    ups: {
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      accountNumber: 'TEST123',
      baseUrl: 'https://onlinetools.ups.com',
    },
  };
}
