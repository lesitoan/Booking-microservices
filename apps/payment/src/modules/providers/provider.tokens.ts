import {
  PAYMENT_GATEWAY_PORT,
  PAYMENT_PROVIDER_API_PORT,
  type PaymentGatewayPort,
  type PaymentProviderApiPort,
} from '../../application/ports/payment-provider.port';

export const PAYMENT_PROVIDER = PAYMENT_GATEWAY_PORT;
export const PAYMENT_PROVIDER_API = PAYMENT_PROVIDER_API_PORT;
export type PaymentProvider = PaymentGatewayPort;
export type PaymentProviderApi = PaymentProviderApiPort;
