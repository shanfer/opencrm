import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { setupApp } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  const server: any = app.getHttpAdapter().getInstance();
  server.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  setupApp(app);
  app.enableCors({ origin: process.env.APP_URL || 'http://localhost:3000', credentials: true });

  const doc = new DocumentBuilder()
    .setTitle('OpenCRM API').setDescription('REST API. Authenticate via /api/auth/login (cookie). Mutating requests need header X-Requested-With: OpenCRM.')
    .setVersion('0.1.0').addCookieAuth('sid').build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, doc));

  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`OpenCRM API listening on :${port}  (docs: /api/docs)`);
}
bootstrap();
