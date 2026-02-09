/**
 * UPS-specific API types matching the UPS Rating API v2409 OpenAPI spec.
 * These types never leak outside the UPS module -- they are mapped to/from
 * domain types via the mapper.
 */

// ─── Request Types ───────────────────────────────────────────────────────────

export interface UPSAddress {
  AddressLine: string[];
  City: string;
  StateProvinceCode: string;
  PostalCode: string;
  CountryCode: string;
}

export interface UPSShipper {
  Name: string;
  ShipperNumber: string;
  Address: UPSAddress;
}

export interface UPSShipTo {
  Name: string;
  Address: UPSAddress;
}

export interface UPSShipFrom {
  Name: string;
  Address: UPSAddress;
}

export interface UPSService {
  Code: string;
  Description: string;
}

export interface UPSDimensions {
  UnitOfMeasurement: { Code: string; Description: string };
  Length: string;
  Width: string;
  Height: string;
}

export interface UPSPackageWeight {
  UnitOfMeasurement: { Code: string; Description: string };
  Weight: string;
}

export interface UPSPackage {
  PackagingType: { Code: string; Description: string };
  Dimensions: UPSDimensions;
  PackageWeight: UPSPackageWeight;
}

export interface UPSRateRequest {
  RateRequest: {
    Request: {
      TransactionReference: {
        CustomerContext: string;
      };
    };
    Shipment: {
      Shipper: UPSShipper;
      ShipTo: UPSShipTo;
      ShipFrom: UPSShipFrom;
      Service?: UPSService;
      Package: UPSPackage | UPSPackage[];
      PaymentDetails: {
        ShipmentCharge: Array<{
          Type: string;
          BillShipper: { AccountNumber: string };
        }>;
      };
      NumOfPieces?: string;
    };
  };
}

// ─── Response Types ──────────────────────────────────────────────────────────

export interface UPSCharges {
  CurrencyCode: string;
  MonetaryValue: string;
}

export interface UPSRatedShipment {
  Service: UPSService;
  TotalCharges: UPSCharges;
  BillingWeight?: {
    UnitOfMeasurement: { Code: string; Description: string };
    Weight: string;
  };
  GuaranteedDelivery?: {
    BusinessDaysInTransit: string;
  };
  RatedPackage?: unknown;
}

export interface UPSRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: string;
        Description: string;
      };
    };
    RatedShipment: UPSRatedShipment | UPSRatedShipment[];
  };
}

// ─── Error Types ─────────────────────────────────────────────────────────────

export interface UPSErrorResponse {
  response: {
    errors: Array<{
      code: string;
      message: string;
    }>;
  };
}

// ─── Auth Types ──────────────────────────────────────────────────────────────

export interface UPSTokenResponse {
  access_token: string;
  token_type: string;
  issued_at: string;
  expires_in: string;
}
