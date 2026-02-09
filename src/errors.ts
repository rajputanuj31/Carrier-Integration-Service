export enum CarrierErrorCode {
  AUTH_FAILED = 'AUTH_FAILED',
  RATE_LIMITED = 'RATE_LIMITED',
  TIMEOUT = 'TIMEOUT',
  CARRIER_API_ERROR = 'CARRIER_API_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  MALFORMED_RESPONSE = 'MALFORMED_RESPONSE',
  CARRIER_NOT_FOUND = 'CARRIER_NOT_FOUND',
  UNKNOWN = 'UNKNOWN',
}

export class CarrierError extends Error {
  public readonly code: CarrierErrorCode;
  public readonly httpStatus?: number;
  public readonly carrier?: string;
  public readonly retryable: boolean;
  public readonly details?: unknown;

  constructor(params: {
    code: CarrierErrorCode;
    message: string;
    httpStatus?: number;
    carrier?: string;
    retryable?: boolean;
    details?: unknown;
  }) {
    super(params.message);
    this.name = 'CarrierError';
    this.code = params.code;
    this.httpStatus = params.httpStatus;
    this.carrier = params.carrier;
    this.retryable = params.retryable ?? false;
    this.details = params.details;
  }

  // ─── Factory methods ───────────────────────────────────────────────────

  static authFailed(message: string, details?: unknown): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.AUTH_FAILED,
      message,
      httpStatus: 401,
      retryable: false,
      details,
    });
  }

  static rateLimited(carrier: string, details?: unknown): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.RATE_LIMITED,
      message: `Rate limit exceeded for ${carrier}`,
      httpStatus: 429,
      carrier,
      retryable: true,
      details,
    });
  }

  static timeout(carrier: string): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.TIMEOUT,
      message: `Request to ${carrier} timed out`,
      carrier,
      retryable: true,
    });
  }

  static apiError(
    carrier: string,
    httpStatus: number,
    message: string,
    details?: unknown,
  ): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.CARRIER_API_ERROR,
      message,
      httpStatus,
      carrier,
      retryable: httpStatus >= 500,
      details,
    });
  }

  static malformedResponse(carrier: string, details?: unknown): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.MALFORMED_RESPONSE,
      message: `Malformed response from ${carrier}`,
      carrier,
      retryable: false,
      details,
    });
  }

  static validationError(details: unknown): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.VALIDATION_ERROR,
      message: 'Request validation failed',
      retryable: false,
      details,
    });
  }

  static carrierNotFound(carrierCode: string): CarrierError {
    return new CarrierError({
      code: CarrierErrorCode.CARRIER_NOT_FOUND,
      message: `Carrier "${carrierCode}" is not registered`,
      retryable: false,
    });
  }
}
