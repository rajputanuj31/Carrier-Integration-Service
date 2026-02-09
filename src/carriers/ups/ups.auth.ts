import { AxiosInstance } from 'axios';
import { CarrierError } from '../../errors';

interface TokenCache {
  accessToken: string;
  expiresAt: number; // epoch ms
}

/**
 * UPS OAuth 2.0 Client Credentials flow.
 *
 * Handles token acquisition, caching, and transparent refresh on expiry.
 * The caller never needs to manage tokens directly.
 */
export class UPSAuthClient {
  private cache: TokenCache | null = null;

  /** Refresh 60 seconds before actual expiry to avoid edge-case failures */
  private static readonly EXPIRY_BUFFER_MS = 60_000;

  constructor(
    private readonly httpClient: AxiosInstance,
    private readonly oauthUrl: string,
    private readonly clientId: string,
    private readonly clientSecret: string,
  ) {}

  /**
   * Returns a valid access token, fetching or refreshing as needed.
   * Cached tokens are reused until they're within the expiry buffer.
   */
  async getToken(): Promise<string> {
    if (this.cache && Date.now() < this.cache.expiresAt) {
      return this.cache.accessToken;
    }

    return this.fetchToken();
  }

  private async fetchToken(): Promise<string> {
    try {
      const credentials = Buffer.from(
        `${this.clientId}:${this.clientSecret}`,
      ).toString('base64');

      const response = await this.httpClient.post(
        this.oauthUrl,
        'grant_type=client_credentials',
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${credentials}`,
          },
        },
      );

      const { access_token, expires_in } = response.data;

      if (!access_token || !expires_in) {
        throw CarrierError.authFailed(
          'Invalid token response from UPS OAuth',
          response.data,
        );
      }

      // expires_in is in seconds; compute absolute expiry with buffer
      const expiresInMs = Number(expires_in) * 1000;
      this.cache = {
        accessToken: access_token,
        expiresAt: Date.now() + expiresInMs - UPSAuthClient.EXPIRY_BUFFER_MS,
      };

      return this.cache.accessToken;
    } catch (error) {
      // If it's already a CarrierError, rethrow
      if (error instanceof CarrierError) throw error;

      // Map HTTP errors to structured auth errors
      if (isAxiosError(error) && error.response) {
        throw CarrierError.authFailed(
          `UPS OAuth failed with status ${error.response.status}`,
          error.response.data,
        );
      }

      throw CarrierError.authFailed(
        'Failed to acquire UPS OAuth token',
        error,
      );
    }
  }

  /** Clear cached token -- useful for testing */
  clearCache(): void {
    this.cache = null;
  }
}

function isAxiosError(
  error: unknown,
): error is { response: { status: number; data: unknown } } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof (error as Record<string, unknown>).response === 'object'
  );
}
