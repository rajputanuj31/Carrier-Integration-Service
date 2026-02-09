import axios, { AxiosInstance, AxiosError } from 'axios';
import { CarrierProvider } from '../carrier.interface';
import { CarrierCode, RateRequest, RateQuote } from '../../types';
import { CarrierError } from '../../errors';
import { Config } from '../../config';
import { UPSAuthClient } from './ups.auth';
import { UPSRateResponse } from './ups.types';
import {
  toUPSRateRequest,
  fromUPSRateResponse,
  getRequestOption,
} from './ups.mapper';

const API_VERSION = 'v2409';
const TIMEOUT_MS = 30_000;

/**
 * UPS carrier provider implementation.
 *
 * Wires together auth, request mapping, HTTP calls, response parsing,
 * and error handling for the UPS Rating API.
 */
export class UPSCarrierProvider implements CarrierProvider {
  readonly code = CarrierCode.UPS;
  private readonly authClient: UPSAuthClient;
  private readonly httpClient: AxiosInstance;
  private readonly accountNumber: string;

  constructor(config: Config, httpClient?: AxiosInstance) {
    this.accountNumber = config.ups.accountNumber;

    this.httpClient = httpClient ?? axios.create({
      baseURL: config.ups.baseUrl,
      timeout: TIMEOUT_MS,
      headers: { 'Content-Type': 'application/json' },
    });

    const oauthUrl = `${config.ups.baseUrl}/security/v1/oauth/token`;
    this.authClient = new UPSAuthClient(
      this.httpClient,
      oauthUrl,
      config.ups.clientId,
      config.ups.clientSecret,
    );
  }

  async getRates(request: RateRequest): Promise<RateQuote[]> {
    try {
      // 1. Get auth token (cached or fresh)
      const token = await this.authClient.getToken();

      // 2. Map domain request to UPS request format
      const upsRequest = toUPSRateRequest(request, this.accountNumber);

      // 3. Determine Rate vs Shop based on whether serviceLevel is specified
      const requestOption = getRequestOption(request);
      const url = `/api/rating/${API_VERSION}/${requestOption}`;

      // 4. Make the API call
      const response = await this.httpClient.post<UPSRateResponse>(url, upsRequest, {
        headers: {
          Authorization: `Bearer ${token}`,
          transId: `txn-${Date.now()}`,
          transactionSrc: 'carrier-integration-service',
        },
      });

      // 5. Validate response has expected structure
      if (!response.data?.RateResponse?.RatedShipment) {
        throw CarrierError.malformedResponse('UPS', response.data);
      }

      // 6. Map UPS response to domain RateQuote[]
      return fromUPSRateResponse(response.data);
    } catch (error) {
      // If it's already a CarrierError, rethrow
      if (error instanceof CarrierError) throw error;

      // Map Axios errors to structured CarrierErrors
      if (this.isAxiosError(error)) {
        throw this.mapAxiosError(error);
      }

      throw new CarrierError({
        code: 'UNKNOWN' as any,
        message: `Unexpected error from UPS: ${error instanceof Error ? error.message : String(error)}`,
        carrier: 'UPS',
      });
    }
  }

  private mapAxiosError(error: AxiosError): CarrierError {
    // Network timeout
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return CarrierError.timeout('UPS');
    }

    // No response received (network error)
    if (!error.response) {
      return CarrierError.timeout('UPS');
    }

    const { status, data } = error.response;

    // Rate limiting
    if (status === 429) {
      return CarrierError.rateLimited('UPS', data);
    }

    // Auth failure
    if (status === 401) {
      return CarrierError.authFailed('UPS authentication failed', data);
    }

    // Extract UPS error message if available
    const upsMessage = this.extractUPSErrorMessage(data);
    const message = upsMessage || `UPS API returned HTTP ${status}`;

    return CarrierError.apiError('UPS', status, message, data);
  }

  private extractUPSErrorMessage(data: unknown): string | null {
    try {
      const err = data as { response?: { errors?: Array<{ message?: string }> } };
      return err?.response?.errors?.[0]?.message ?? null;
    } catch {
      return null;
    }
  }

  private isAxiosError(error: unknown): error is AxiosError {
    return (
      typeof error === 'object' &&
      error !== null &&
      'isAxiosError' in error &&
      (error as AxiosError).isAxiosError === true
    );
  }

  /** Expose auth client for testing purposes */
  getAuthClient(): UPSAuthClient {
    return this.authClient;
  }
}
