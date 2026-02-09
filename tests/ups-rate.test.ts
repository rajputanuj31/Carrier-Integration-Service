import axios from 'axios';
import { ShippingService } from '../src/services/shipping.service';
import { CarrierRegistry } from '../src/carriers/carrier-registry';
import { UPSCarrierProvider } from '../src/carriers/ups/ups.provider';
import { CarrierCode, ServiceLevel, CarrierErrorCode } from '../src/index';
import { CarrierError } from '../src/errors';
import {
  createTestConfig,
  createSampleRateRequestWithService,
  createSampleShopRequest,
  createSampleRateRequest,
} from './helpers/test-utils';

import rateResponse from './fixtures/ups-rate-response.json';
import shopResponse from './fixtures/ups-shop-response.json';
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

function stubTokenThenRate(rateData: unknown) {
  mockPost
    // First call: OAuth token
    .mockResolvedValueOnce({ data: tokenResponse })
    // Second call: Rate API
    .mockResolvedValueOnce({ data: rateData });
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('UPS Rate Integration', () => {
  let service: ShippingService;

  beforeEach(() => {
    jest.clearAllMocks();
    setupAxiosMock();

    const config = createTestConfig();
    const registry = new CarrierRegistry();
    registry.register(new UPSCarrierProvider(config));
    service = new ShippingService(registry);
  });

  it('should build correct UPS request payload from domain RateRequest', async () => {
    stubTokenThenRate(rateResponse);

    const request = createSampleRateRequestWithService();
    await service.getRates(CarrierCode.UPS, request);

    // The second call to post is the rating API call
    const [url, payload] = mockPost.mock.calls[1];

    expect(url).toContain('/rating/v2409/Rate');
    expect(payload.RateRequest).toBeDefined();
    expect(payload.RateRequest.Shipment.ShipFrom.Address.City).toBe('TIMONIUM');
    expect(payload.RateRequest.Shipment.ShipTo.Address.City).toBe('Alpharetta');
    expect(payload.RateRequest.Shipment.ShipFrom.Address.PostalCode).toBe('21093');
    expect(payload.RateRequest.Shipment.ShipTo.Address.PostalCode).toBe('30005');
    expect(payload.RateRequest.Shipment.Service).toBeDefined();
    expect(payload.RateRequest.Shipment.Service.Code).toBe('03'); // Ground
    expect(payload.RateRequest.Shipment.Package.PackageWeight.Weight).toBe('1');
    expect(payload.RateRequest.Shipment.Package.Dimensions.Length).toBe('5');
  });

  it('should use Shop URL path when no serviceLevel is specified', async () => {
    stubTokenThenRate(shopResponse);

    const request = createSampleShopRequest();
    await service.getRates(CarrierCode.UPS, request);

    const [url, payload] = mockPost.mock.calls[1];
    expect(url).toContain('/rating/v2409/Shop');
    expect(payload.RateRequest.Shipment.Service).toBeUndefined();
  });

  it('should parse single-service Rate response into a RateQuote', async () => {
    stubTokenThenRate(rateResponse);

    const request = createSampleRateRequestWithService();
    const quotes = await service.getRates(CarrierCode.UPS, request);

    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toEqual({
      carrier: CarrierCode.UPS,
      serviceLevel: ServiceLevel.GROUND,
      serviceName: 'UPS Ground',
      totalCharge: 11.30,
      currency: 'USD',
      transitDays: undefined,
      guaranteed: false,
    });
  });

  it('should parse Shop response with multiple service quotes', async () => {
    stubTokenThenRate(shopResponse);

    const request = createSampleShopRequest();
    const quotes = await service.getRates(CarrierCode.UPS, request);

    expect(quotes).toHaveLength(3);

    // Ground
    expect(quotes[0].serviceLevel).toBe(ServiceLevel.GROUND);
    expect(quotes[0].totalCharge).toBe(12.50);
    expect(quotes[0].guaranteed).toBe(false);

    // 2nd Day Air
    expect(quotes[1].serviceLevel).toBe(ServiceLevel.SECOND_DAY_AIR);
    expect(quotes[1].totalCharge).toBe(24.75);
    expect(quotes[1].transitDays).toBe(2);
    expect(quotes[1].guaranteed).toBe(true);

    // Next Day Air
    expect(quotes[2].serviceLevel).toBe(ServiceLevel.NEXT_DAY_AIR);
    expect(quotes[2].totalCharge).toBe(45.99);
    expect(quotes[2].transitDays).toBe(1);
    expect(quotes[2].guaranteed).toBe(true);
  });

  it('should validate input and reject invalid requests before calling API', async () => {
    const invalidRequest = {
      origin: {
        street: [], // Empty street array is invalid
        city: '',
        stateProvince: '',
        postalCode: '',
        countryCode: '',
      },
      destination: {
        street: ['200 Elm Street'],
        city: 'Alpharetta',
        stateProvince: 'GA',
        postalCode: '30005',
        countryCode: 'US',
      },
      packages: [],
    } as any;

    await expect(
      service.getRates(CarrierCode.UPS, invalidRequest),
    ).rejects.toThrow(CarrierError);

    await expect(
      service.getRates(CarrierCode.UPS, invalidRequest),
    ).rejects.toMatchObject({
      code: CarrierErrorCode.VALIDATION_ERROR,
    });

    // Axios should never have been called
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('should include all quotes with correct currency', async () => {
    stubTokenThenRate(shopResponse);

    const quotes = await service.getRates(
      CarrierCode.UPS,
      createSampleShopRequest(),
    );

    quotes.forEach((quote) => {
      expect(quote.carrier).toBe(CarrierCode.UPS);
      expect(quote.currency).toBe('USD');
      expect(typeof quote.totalCharge).toBe('number');
      expect(quote.totalCharge).toBeGreaterThan(0);
    });
  });
});
