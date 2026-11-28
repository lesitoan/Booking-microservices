import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { CreateQuoteUseCase, GetQuoteUseCase } from '../../application/use-cases/quote.use-case';
import type { roomQuote } from '../../contracts/inventory';
import type { Quote } from '../../domain/catalog';

@Injectable()
export class QuotesService {
  constructor(
    private readonly createQuote: CreateQuoteUseCase,
    private readonly readQuote: GetQuoteUseCase,
  ) {}

  quote(ownerId: string, input: z.infer<typeof roomQuote>): Promise<Quote> {
    return this.createQuote.execute(ownerId, input);
  }

  getQuote(id: string, ownerId: string): Promise<Quote & { ownerId: string }> {
    return this.readQuote.execute(id, ownerId);
  }
}
