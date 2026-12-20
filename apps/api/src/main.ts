import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';

import { AppModule } from './app.module';
import {
  AllExceptionsFilter,
  AuditSink,
  Clock,
  LoggingInterceptor,
  TransformInterceptor,
  requestIdMiddleware,
} from './common';
import {
  API_PREFIX,
  JSON_BODY_LIMIT,
  SWAGGER_PATH,
  createCorsOptions,
  type Env,
} from './config';

/**
 * Boot the HTTP server: global pipes/filters/interceptors, CORS, Swagger, and graceful shutdown.
 */
async function bootstrap(): Promise<void> {
  // Discord signs the bytes it sent, so the interaction guard needs them unparsed. Nest keeps a
  // copy on `request.rawBody` only when this is on.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Must be the first thing in the stack: middleware runs before guards, so a request a guard
  // rejects still carries an id into the error body and the response header.
  app.use(requestIdMiddleware);

  // Replaces Express's 100kb default, which the formation announcement's screenshots exceed. It
  // registers a parser named `jsonParser`, and Nest skips its own default for any parser already
  // applied by name — so this is a replacement, not a second parser in front of the first. `rawBody`
  // survives: `useBodyParser` reads it back off the options passed to `create` above, which is what
  // keeps the Discord signature guard able to see the bytes Discord signed.
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });

  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(
    new AllExceptionsFilter(app.get(Clock), app.get(AuditSink)),
  );
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(app.get(Reflector)),
  );
  app.enableCors(
    createCorsOptions(
      config.get('WEB_ORIGIN', { infer: true }),
      config.get('WEB_PREVIEW_PROJECT', { infer: true }),
    ),
  );
  app.enableShutdownHooks();

  const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';

  if (!isProduction) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Guild Manager API')
        .setDescription('API điểm danh và quản lý bang hội')
        .setVersion('1.0')
        .build(),
    );
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }

  const port = config.get('PORT', { infer: true });
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`API đang chạy tại http://localhost:${port}/${API_PREFIX}`);

  if (!isProduction) {
    logger.log(`Swagger UI: http://localhost:${port}/${SWAGGER_PATH}`);
  }
}

void bootstrap();
