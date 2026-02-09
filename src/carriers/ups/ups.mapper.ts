import {
  RateRequest,
  RateQuote,
  CarrierCode,
  ServiceLevel,
  WeightUnit,
  DimensionUnit,
} from '../../types';
import {
  UPSRateRequest,
  UPSRateResponse,
  UPSRatedShipment,
  UPSAddress,
} from './ups.types';

// ─── Service Code Lookup ─────────────────────────────────────────────────────

/** Maps our domain ServiceLevel to UPS service code */
const SERVICE_LEVEL_TO_UPS_CODE: Record<ServiceLevel, string> = {
  [ServiceLevel.NEXT_DAY_AIR]: '01',
  [ServiceLevel.SECOND_DAY_AIR]: '02',
  [ServiceLevel.GROUND]: '03',
  [ServiceLevel.WORLDWIDE_EXPRESS]: '07',
  [ServiceLevel.WORLDWIDE_EXPEDITED]: '08',
  [ServiceLevel.STANDARD]: '11',
  [ServiceLevel.THREE_DAY_SELECT]: '12',
  [ServiceLevel.WORLDWIDE_SAVER]: '65',
};

/** Reverse map: UPS service code -> domain ServiceLevel */
const UPS_CODE_TO_SERVICE_LEVEL: Record<string, ServiceLevel> = Object.entries(
  SERVICE_LEVEL_TO_UPS_CODE,
).reduce(
  (acc, [level, code]) => {
    acc[code] = level as ServiceLevel;
    return acc;
  },
  {} as Record<string, ServiceLevel>,
);

/** UPS service code -> human-readable name */
const UPS_SERVICE_NAMES: Record<string, string> = {
  '01': 'UPS Next Day Air',
  '02': 'UPS 2nd Day Air',
  '03': 'UPS Ground',
  '07': 'UPS Worldwide Express',
  '08': 'UPS Worldwide Expedited',
  '11': 'UPS Standard',
  '12': 'UPS 3 Day Select',
  '65': 'UPS Worldwide Saver',
};

// ─── Weight & Dimension Unit Mapping ─────────────────────────────────────────

const WEIGHT_UNIT_TO_UPS: Record<WeightUnit, { Code: string; Description: string }> = {
  [WeightUnit.LBS]: { Code: 'LBS', Description: 'Pounds' },
  [WeightUnit.KGS]: { Code: 'KGS', Description: 'Kilograms' },
};

const DIM_UNIT_TO_UPS: Record<DimensionUnit, { Code: string; Description: string }> = {
  [DimensionUnit.IN]: { Code: 'IN', Description: 'Inches' },
  [DimensionUnit.CM]: { Code: 'CM', Description: 'Centimeters' },
};

// ─── Domain -> UPS Request ───────────────────────────────────────────────────

function mapAddress(addr: RateRequest['origin']): UPSAddress {
  return {
    AddressLine: addr.street,
    City: addr.city,
    StateProvinceCode: addr.stateProvince,
    PostalCode: addr.postalCode,
    CountryCode: addr.countryCode,
  };
}

export function toUPSRateRequest(
  request: RateRequest,
  accountNumber: string,
): UPSRateRequest {
  const packages = request.packages.map((pkg) => ({
    PackagingType: { Code: '02', Description: 'Package' },
    Dimensions: {
      UnitOfMeasurement: DIM_UNIT_TO_UPS[pkg.dimensions.unit],
      Length: String(pkg.dimensions.length),
      Width: String(pkg.dimensions.width),
      Height: String(pkg.dimensions.height),
    },
    PackageWeight: {
      UnitOfMeasurement: WEIGHT_UNIT_TO_UPS[pkg.weight.unit],
      Weight: String(pkg.weight.value),
    },
  }));

  const shipment: UPSRateRequest['RateRequest']['Shipment'] = {
    Shipper: {
      Name: 'Shipper',
      ShipperNumber: accountNumber,
      Address: mapAddress(request.origin),
    },
    ShipTo: {
      Name: 'Recipient',
      Address: mapAddress(request.destination),
    },
    ShipFrom: {
      Name: 'Shipper',
      Address: mapAddress(request.origin),
    },
    Package: packages.length === 1 ? packages[0] : packages,
    PaymentDetails: {
      ShipmentCharge: [
        {
          Type: '01',
          BillShipper: { AccountNumber: accountNumber },
        },
      ],
    },
  };

  // Only set Service if a specific service level was requested (Rate mode).
  // Omitting Service triggers Shop mode (all available services).
  if (request.serviceLevel) {
    const code = SERVICE_LEVEL_TO_UPS_CODE[request.serviceLevel];
    shipment.Service = {
      Code: code,
      Description: UPS_SERVICE_NAMES[code] ?? request.serviceLevel,
    };
  }

  if (packages.length > 1) {
    shipment.NumOfPieces = String(packages.length);
  }

  return {
    RateRequest: {
      Request: {
        TransactionReference: {
          CustomerContext: 'Rating Request',
        },
      },
      Shipment: shipment,
    },
  };
}

/**
 * Returns the URL request option based on whether a specific service was requested.
 * - "Rate" if a serviceLevel is provided (single service rate)
 * - "Shop" if no serviceLevel (returns rates for all available services)
 */
export function getRequestOption(request: RateRequest): string {
  return request.serviceLevel ? 'Rate' : 'Shop';
}

// ─── UPS Response -> Domain ──────────────────────────────────────────────────

export function fromUPSRateResponse(raw: UPSRateResponse): RateQuote[] {
  const ratedShipments = Array.isArray(raw.RateResponse.RatedShipment)
    ? raw.RateResponse.RatedShipment
    : [raw.RateResponse.RatedShipment];

  return ratedShipments.map(mapRatedShipment);
}

function mapRatedShipment(shipment: UPSRatedShipment): RateQuote {
  const serviceCode = shipment.Service.Code;
  const serviceLevel =
    UPS_CODE_TO_SERVICE_LEVEL[serviceCode] ?? ServiceLevel.GROUND;

  return {
    carrier: CarrierCode.UPS,
    serviceLevel,
    serviceName:
      UPS_SERVICE_NAMES[serviceCode] ?? shipment.Service.Description,
    totalCharge: parseFloat(shipment.TotalCharges.MonetaryValue),
    currency: shipment.TotalCharges.CurrencyCode,
    transitDays: shipment.GuaranteedDelivery
      ? parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10)
      : undefined,
    guaranteed: !!shipment.GuaranteedDelivery,
  };
}
