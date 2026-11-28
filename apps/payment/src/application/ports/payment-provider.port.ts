import type { Transfer, TransferConfiguration } from '../../domain/payment';

export const PAYMENT_GATEWAY_PORT = Symbol('PAYMENT_GATEWAY_PORT');
export const PAYMENT_PROVIDER_API_PORT = Symbol('PAYMENT_PROVIDER_API_PORT');

export type ProviderRefundCall = {
  providerId: string;
  state: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REJECTED';
};

export type ProviderRefundInput = {
  transactionId: string;
  bankAccountId: string;
  amount: string;
  key: string;
  providerId?: string;
};

export interface PaymentGatewayPort extends TransferConfiguration {
  authenticates: (header: string | undefined) => boolean;
  instruction: (amount: string, code: string, deadline: Date) => unknown;
}

export interface PaymentProviderApiPort {
  transactions(
    query: Record<string, string>,
  ): Promise<{ rows: Transfer[]; cursor: string | undefined }>;
  refund(input: ProviderRefundInput): Promise<ProviderRefundCall>;
}
