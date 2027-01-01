import { env } from './config.js';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import { hashPassword } from './auth.js';

export type RegisteredAccount = {
  user: { id: string; email: string; name: string };
  workspace: { id: string; organizationId: string; name: string; slug: string; role: 'owner' };
};

function database() {
  const url = env('DATABASE_URL')?.trim();
  if (!url) throw new Error('Registration requires persistent database storage');
  return postgres(url, {
    max: 1,
    prepare: env('AIVY_DB_PREPARE') !== 'false',
    idle_timeout: 10,
    connect_timeout: 15,
    ssl: env('DATABASE_SSL') === 'disable' ? false : 'require'
  });
}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, ' ').slice(0, 120);
}

function cleanEmail(value: string) {
  return value.trim().toLowerCase().slice(0, 254);
}

export async function registerAccount(nameInput: string, emailInput: string, password: string, verificationHash: string): Promise<RegisteredAccount> {
  const name = cleanName(nameInput);
  const email = cleanEmail(emailInput);
  const sql = database();
  try {
    const userId = `user-${randomUUID()}`;
    const organizationId = `org-${randomUUID()}`;
    const workspaceId = `ws-${randomUUID()}`;
    const slugBase = email.split('@')[0]!.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'workspace';
    const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
    const organizationName = `${name} Workspace`;
    const workspaceName = `${name} · Personal`;
    const passwordHash = hashPassword(password);

    await sql.begin(async tx => {
      const verified = await tx`update aivy_auth_challenges set consumed_at=now() where token_hash=${verificationHash}
        and purpose='email_verification' and email=${email} and delivery_channel='email'
        and consumed_at is null and expires_at>now() returning token_hash`;
      if (!verified.length) throw new Error('EMAIL_VERIFICATION_REQUIRED');
      const duplicate = await tx<{ id: string }[]>`select id from aivy_users where email=${email} limit 1`;
      if (duplicate.length) throw new Error('EMAIL_EXISTS');
      await tx`insert into aivy_users (id,email,name,password_hash,email_verified_at) values (${userId},${email},${name},${passwordHash},now())`;
      await tx`insert into aivy_organizations (id,name,slug) values (${organizationId},${organizationName},${slug})`;
      await tx`insert into aivy_workspaces (id,organization_id,name,slug) values (${workspaceId},${organizationId},${workspaceName},${slug})`;
      await tx`insert into aivy_memberships (user_id,workspace_id,role) values (${userId},${workspaceId},'owner')`;
      await tx`insert into aivy_audit_events (id,workspace_id,user_id,action,target_type,target_id) values (${randomUUID()},${workspaceId},${userId},'auth.register.success','user',${userId})`;
    });

    return {
      user: { id: userId, email, name },
      workspace: { id: workspaceId, organizationId, name: workspaceName, slug, role: 'owner' }
    };
  } finally {
    await sql.end({ timeout: 3 });
  }
}
