import { CarrierCode, RateRequest, RateQuote } from '../types';

/**
 * Core abstraction for any shipping carrier.
 *
 * To add a new carrier (e.g. FedEx), create a class that implements
 * this interface and register it with the CarrierRegistry.
 */
export interface CarrierProvider {
  readonly code: CarrierCode;

  /** Fetch rate quotes for a shipment */
  getRates(request: RateRequest): Promise<RateQuote[]>;

  // Future operations can be added here without breaking existing carriers:
  // getTracking?(trackingNumber: string): Promise<TrackingResult>;
  // purchaseLabel?(request: LabelRequest): Promise<Label>;
  // validateAddress?(address: Address): Promise<AddressValidationResult>;
}
