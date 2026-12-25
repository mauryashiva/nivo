import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import {
  AssetInUse,
  CredentialsRejected,
  InventoryConflict,
  MissingRecord,
  ProviderFailure,
  StaleVariant,
} from '@/common/errors';

function mapped(error: unknown): [number, string] {
  if (error instanceof StaleVariant)
    return [409, 'Inventory changed. Close and reopen this editor to review the latest values.'];
  if (error instanceof InventoryConflict)
    return [409, 'Price or stock changed. Refresh your bag and try again.'];
  if (error instanceof AssetInUse) return [409, 'File is in use.'];
  if (error instanceof CredentialsRejected)
    return [401, 'Check your email, password and account confirmation.'];
  if (error instanceof MissingRecord) return [404, 'Item not found.'];
  if (error instanceof ProviderFailure) return [503, 'Service unavailable. Try again later.'];
  if (error instanceof ZodError) return [400, 'Please check your input.'];
  if (error instanceof HttpException && error.getStatus() < 500)
    return [error.getStatus(), error.message];
  return [500, 'Something went wrong. Please try again.'];
}
@Catch()
export class ExceptionFilterHttp implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = res.getHeader('X-Request-Id');
    const [status, message] = mapped(error);
    if (status >= 500)
      Logger.error({ requestId, status, type: error instanceof Error ? error.name : 'Unknown' }, 'API');
    res.status(status).json({ message, requestId });
  }
}
