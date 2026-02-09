import { CarrierCode, RateRequest, RateQuote, RateRequestSchema } from '../types';
import { CarrierError } from '../errors';
import { CarrierRegistry } from '../carriers/carrier-registry';

/**
 * Public-facing shipping service.
 *
 * This is the single entry point callers use. It validates input,
 * looks up the correct carrier provider, and delegates.
 * Callers never interact with UPS (or any carrier) types directly.
 */
export class ShippingService {
  constructor(private readonly registry: CarrierRegistry) {}

  /**
   * Get rate quotes for a shipment from the specified carrier.
   *
   * @param carrierCode - Which carrier to use (e.g. CarrierCode.UPS)
   * @param request - Normalized rate request
   * @returns Array of rate quotes from the carrier
   * @throws CarrierError on validation failure, carrier errors, etc.
   */
  async getRates(
    carrierCode: CarrierCode,
    request: RateRequest,
  ): Promise<RateQuote[]> {
    // 1. Validate input before any external call
    const validation = RateRequestSchema.safeParse(request);
    if (!validation.success) {
      throw CarrierError.validationError(validation.error.issues);
    }

    // 2. Look up carrier provider (throws if not registered)
    const provider = this.registry.get(carrierCode);

    // 3. Delegate to carrier
    return provider.getRates(validation.data);
  }
}
