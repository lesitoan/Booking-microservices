import type {
  PaymentCommandRepositoryPort,
  WebhookDecoderPort,
} from '../ports/payment-command.port';
import type { PaymentGatewayPort } from '../ports/payment-provider.port';
import type { PaymentUnitOfWorkPort } from '../ports/unit-of-work.port';

export class ProcessWebhookUseCase {
  constructor(
    private readonly gateway: PaymentGatewayPort,
    private readonly decodeWebhook: WebhookDecoderPort,
    private readonly repository: PaymentCommandRepositoryPort,
    private readonly uow: PaymentUnitOfWorkPort,
  ) {}

  async execute(
    rawBody: unknown,
    authorization: string | undefined,
    correlationId: string,
  ): Promise<{ status: number; success: boolean }> {
    if (!this.gateway.authenticates(authorization)) {
      return { status: 401, success: false };
    }
    let transfer;
    try {
      transfer = this.decodeWebhook(rawBody);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        typeof (error as { status: unknown }).status === 'number'
      ) {
        return { status: (error as { status: number }).status, success: false };
      }
      throw error;
    }
    try {
      const success = await this.uow.runInTransaction((tx) =>
        this.repository.receiveTransfer(tx, transfer, this.gateway, correlationId),
      );
      return { status: 201, success };
    } catch {
      process.stderr.write(
        JSON.stringify({
          level: 'warn',
          service: 'payment',
          code: 'WEBHOOK_RETRY',
          correlationId,
        }) + '\n',
      );
      return { status: 503, success: false };
    }
  }
}
