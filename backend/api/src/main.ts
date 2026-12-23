import "reflect-metadata";
import { existsSync } from "node:fs";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { fileURLToPath } from "node:url";
import { StandardSchemaValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";

const localEnv = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
if (process.env.CRMS_USE_SYSTEM_CA === "true") {
  setDefaultCACertificates([...getCACertificates("default"), ...getCACertificates("system")]);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser("json", { limit: "400kb" });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  const openApiConfig = new DocumentBuilder().setTitle("CRMS API").setVersion("1.0").build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, openApiConfig));
  app.enableShutdownHooks();
  await app.listen(process.env.API_PORT ?? 4000);
}

await bootstrap();
