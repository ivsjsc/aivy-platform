import { createApp } from './app.js';
import { registerWebApp } from './static.js';

const app = await createApp();
if (process.env.NODE_ENV === 'production' || process.env.AIVY_WEB_DIST) await registerWebApp(app);
await app.listen({ port: Number(process.env.PORT || 8787), host: '0.0.0.0' });
