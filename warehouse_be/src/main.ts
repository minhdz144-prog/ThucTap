import { API_CONFIG, SWAGGER_CONFIG } from './common/constant';

import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ProtectGuard } from './common/protect/protect.guard';
import { PrismaService } from './modules/modules-system/prisma/prisma.service';

// Enable JSON.stringify support for Prisma BigInt fields
(BigInt.prototype as any).toJSON = function () {
  const intVal = Number(this);
  return Number.isSafeInteger(intVal) ? intVal : this.toString();
};

let cachedApp: any;

async function createApp() {
  if (!process.env.ACCESS_TOKEN_SECRET || !process.env.REFRESH_TOKEN_SECRET)
    throw new Error(
      'ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET are required',
    );
  const app = await NestFactory.create(AppModule, {
    logger: [...API_CONFIG.LOG_LEVELS],
  });
  const reflector = app.get(Reflector);

  app.enableCors({
    origin: true,
    methods: [...API_CONFIG.CORS_METHODS],
    allowedHeaders: [...API_CONFIG.CORS_HEADERS],
    credentials: true,
  });

  app.setGlobalPrefix(API_CONFIG.PREFIX);

  app.useGlobalGuards(new ProtectGuard(reflector, app.get(PrismaService)));

  const config = new DocumentBuilder()
    .setTitle(SWAGGER_CONFIG.TITLE)
    .setDescription(SWAGGER_CONFIG.DESCRIPTION)
    .setVersion(SWAGGER_CONFIG.VERSION)
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        in: 'header',
        name: 'Authorization',
      },
      SWAGGER_CONFIG.SECURITY_SCHEME,
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(API_CONFIG.DOCS_PATH, app, document, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: SWAGGER_CONFIG.SITE_TITLE,
    customJs: [
      'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.10.5/swagger-ui-bundle.js',
      'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.10.5/swagger-ui-standalone-preset.js',
    ],
    customCssUrl: [
      'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.10.5/swagger-ui.css',
    ],
  });

  await app.init();
  return app;
}

// Local dev
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  createApp().then(async (app) => {
    const port = process.env.PORT ?? API_CONFIG.DEFAULT_PORT;
    await app.listen(port, () => {
      Logger.log(`Server running on http://localhost:${port}`, 'Bootstrap');
      Logger.log(
        `Swagger UI running on http://localhost:${port}/api-docs`,
        'Bootstrap',
      );
    });
  });
}

// Vercel serverless handler
export default async (req: any, res: any) => {
  if (!cachedApp) {
    cachedApp = await createApp();
  }
  return cachedApp.getHttpAdapter().getInstance()(req, res);
};
