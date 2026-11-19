import { randomBytes } from 'node:crypto';
import { registration } from '../../../../packages/contracts/identity';
import { sqlCode } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { Users } from '../data/users';
import { IdentityDatabase } from '../data/identity-database';

async function main(): Promise<void> {
  const [email, ...nameParts] = process.argv.slice(2);
  const input = registration.safeParse({
    email, displayName: nameParts.join(' '), password: randomBytes(24).toString('base64url'),
  });
  if (!input.success) {
    process.stderr.write('Provide a valid Admin email and display name.\n');
    process.exitCode = 1;
    return;
  }

  const { data: account } = input;
  const database = new IdentityDatabase();
  try {
    await new Users(database).createAdmin(account.email, account.displayName, account.password);
  } finally {
    await database.onApplicationShutdown();
  }
  process.stdout.write(JSON.stringify({ email: account.email, password: account.password }) + '\n');
}

void main().catch(error => {
  const message = error instanceof ApiError ? error.message : 'Admin creation failed (' + String(sqlCode(error) ?? 'configuration') + ').';
  process.stderr.write(message + '\n');
  process.exitCode = 1;
});
