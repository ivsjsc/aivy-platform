import { spawnSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
const result = spawnSync('deno',['run','--allow-all','tests/edge-transport.test.mjs'], {
  stdio:'inherit',
  env:{...process.env,NODE_ENV:'development',DATABASE_URL:'',AIVY_BOOTSTRAP_EMAIL:'qa@aivy.local',
    AIVY_BOOTSTRAP_PASSWORD_HASH:'scrypt$qa-salt$'+scryptSync('test-password-123','qa-salt',64).toString('hex'),
    AIVY_SESSION_SECRET:'local-test-secret-00000000000000000000', AIVY_AI_PROVIDER:'demo',
    AIVY_SKIP_BOOTSTRAP:'false', AIVY_ALLOWED_ORIGINS:'http://localhost:5173'}
});
if(result.error)throw result.error;
process.exit(result.status??1);
