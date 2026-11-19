import type { SePayApi } from './data/sepay-api';
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
export const PAYMENT_PROVIDER_API = Symbol('PAYMENT_PROVIDER_API');
export type PaymentProviderApi = Pick<SePayApi, 'transactions' | 'refund'>;
