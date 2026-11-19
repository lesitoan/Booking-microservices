import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PlainResponse } from '../../../../packages/technical/nest-http';
import { GatewayService } from './proxy';

@Controller()
@PlainResponse()
export class GatewayController {
  constructor(private readonly gateway: GatewayService) {}
  @All('{*path}')
  forward(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.gateway.forward(request, response);
  }
}
