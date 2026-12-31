import { AddressesController } from '@/modules/addresses/addresses.controller';
import { AdminAuthController, AdminController } from '@/modules/admin/admin.controller';
import { AdminGuard, AdminService } from '@/modules/admin/admin.service';
import { ProductsController } from '@/modules/catalog/products.controller';
import { CleanupService } from '@/modules/files/cleanup.service';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { artVersion } from '@nivo/types';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { SocketUpdates } from '@/adapters/live/websocket';
import { ProvidersModule } from '@/adapters/providers.module';
import { ExceptionFilterHttp } from '@/common/exception.filter';
import { artDirectory } from '@/config/art';
import type { Settings } from '@/config/environment';
import { AuthController } from '@/modules/auth/auth.controller';
import { AuthService } from '@/modules/auth/auth.service';
import { CatalogController } from '@/modules/catalog/catalog.controller';
import { FilesController } from '@/modules/files/files.controller';
import { StorageService } from '@/modules/files/storage.service';
import { JobsController } from '@/modules/jobs/jobs.controller';
import { JobsService } from '@/modules/jobs/jobs.service';
import { LiveController } from '@/modules/live/live.controller';
import { LiveService } from '@/modules/live/live.service';
import { OrdersController } from '@/modules/orders/orders.controller';
import { AdminPaymentsController, PaymentsController } from '@/modules/payments/payments.controller';
import { PaymentsService } from '@/modules/payments/payments.service';

@Module({})
class AppModule {}
export async function createApp(settings: Settings) {
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: AppModule,
      imports: [
        ProvidersModule.register(settings),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 300 }]),
      ],
      controllers: [
        LiveController,
        ProductsController,
        AdminAuthController,
        AdminController,
        AuthController,
        AddressesController,
        CatalogController,
        OrdersController,
        JobsController,
        PaymentsController,
        AdminPaymentsController,
        FilesController,
      ],
      providers: [
        SocketUpdates,
        LiveService,
        CleanupService,
        JobsService,
        PaymentsService,
        AdminGuard,
        AdminService,
        AuthService,
        StorageService,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    },
    {
      abortOnError: false,
      logger: settings.NODE_ENV === 'test' ? false : ['warn', 'error', 'log'],
      bodyParser: false,
    },
  );
  app.setGlobalPrefix('api');
  if (settings.vercel) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    '/api/art',
    express.static(artDirectory, {
      maxAge: '1d',
      index: false,
      setHeaders(res) {
        const versioned = res.req.query.v === artVersion;
        const seconds = versioned ? 31536000 : 86400;
        res.setHeader('Cache-Control', `public, max-age=${seconds}${versioned ? ', immutable' : ''}`);
        res.setHeader('CDN-Cache-Control', `public, max-age=${seconds}`);
      },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Request-Id', randomUUID());
    res.setHeader('Cache-Control', 'private, no-store');
    // This exact server callback authenticates the raw request bytes instead of a browser cookie.
    if (req.method === 'POST' && req.path === '/api/payments/webhook') return next();
    const admin = /^\/api\/admin(?:\/|$)/i.test(req.path);
    if (
      admin &&
      ((req.headers['x-nivo-request'] !== '1' &&
        !(req.method === 'GET' && req.path.startsWith('/api/admin/files/'))) ||
        (req.headers.origin && !settings.ADMIN_ORIGINS.includes(req.headers.origin)) ||
        (req.headers.referer &&
          !settings.ADMIN_ORIGINS.some((origin) => req.headers.referer?.startsWith(`${origin}/`))))
    ) {
      res.status(403).json({ message: 'Open the admin panel to continue.' });
      return;
    }
    if (
      !['GET', 'HEAD'].includes(req.method) &&
      (!req.headers.origin ||
        !settings.WEB_ORIGINS.includes(req.headers.origin) ||
        req.headers['x-nivo-request'] !== '1')
    ) {
      res.status(403).json({ message: 'Untrusted request origin.' });
      return;
    }
    next();
  });
  app.use(
    ['/api/files', '/api/admin/files'],
    express.raw({ type: 'application/octet-stream', limit: settings.UPLOAD_MAX_BYTES }),
  );
  app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '256kb' }));
  app.use('/api/admin/products', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '48kb' }));
  app.useGlobalFilters(new ExceptionFilterHttp());
  app.get(SocketUpdates).attach(app.getHttpServer());
  return app;
}
export async function serve(settings: Settings) {
  const app = await createApp(settings);
  if (!settings.serverless) app.enableShutdownHooks();
  await app.listen(settings.PORT, settings.HOST);
  Logger.log(`API listening on port ${settings.PORT}${settings.demo ? ' (disposable local demo)' : ''}`);
}
