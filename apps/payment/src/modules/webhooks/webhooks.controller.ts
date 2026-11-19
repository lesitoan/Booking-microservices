import { Body, Controller, Headers, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PlainResponse } from '../../platform/nest-http';
import { WebhookService } from './webhooks.service';
@Controller()
export class WebhooksController {
  constructor(private readonly payments: WebhookService) {}
  @Post('webhooks/sepay')
  @PlainResponse()
  async webhook(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.payments.webhook(body, authorization, response.locals.correlationId);
    response.status(result.status).json({ success: result.success });
  }
}
