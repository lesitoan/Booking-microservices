import {
  createPaymentGatewayStrategy,
  normalizeSePayWebhookPayload,
  paymentCodePattern,
} from '../../adapters/outbound/providers/payment-gateway.adapters';
import type { PaymentGatewayPort } from '../../application/ports/payment-provider.port';
import type { Transfer } from '../../domain/payment';

export const codePattern = paymentCodePattern;
export type ProviderSetup = PaymentGatewayPort;

export function providerSetup(): ProviderSetup {
  return createPaymentGatewayStrategy();
}

export function decodeWebhook(body: unknown): Transfer {
  return normalizeSePayWebhookPayload(body);
}
