import { Injectable } from '@nestjs/common';
import { ProcessWebhookUseCase } from '../../application/use-cases/process-webhook.use-case';

@Injectable()
export class WebhookService {
  constructor(private readonly processWebhook: ProcessWebhookUseCase) {}

  webhook(body: unknown, authorization: string | undefined, correlationId: string) {
    return this.processWebhook.execute(body, authorization, correlationId);
  }
}
