import { buildApp } from './app';

const app = buildApp({ logger: true });

await app.listen({
  host: process.env.HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 3000),
});
