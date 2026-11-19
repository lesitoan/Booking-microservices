import { Module } from '@nestjs/common';
import { WebhookService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
@Module({ controllers: [WebhooksController], providers: [WebhookService] })
export class WebhooksModule {}
