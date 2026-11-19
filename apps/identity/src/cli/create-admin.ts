import { randomBytes } from 'node:crypto';
import { registration } from '../contracts/identity';
import { sqlCode } from '../platform/db';
import { ApiError } from '../platform/http';
import { UsersRepository } from '../modules/auth/users.repository';
import { IdentityDatabase } from '../modules/database/identity-database';

async function main(): Promise<void> {
  const [email, ...nameParts] = process.argv.slice(2);
  const input = registration.safeParse({
    email,
    displayName: nameParts.join(' '),
    password: randomBytes(24).toString('base64url'),
  });
  if (!input.success) {
    process.stderr.write('Provide a valid Admin email and display name.\n');
    process.exitCode = 1;
    return;
  }

  const { data: account } = input;
  const database = new IdentityDatabase();
  try {
    await new UsersRepository(database).createAdmin(
      account.email,
      account.displayName,
      account.password,
    );
  } finally {
    await database.onApplicationShutdown();
  }
  process.stdout.write(JSON.stringify({ email: account.email, password: account.password }) + '\n');
}

void main().catch((error) => {
  const message =
    error instanceof ApiError
      ? error.message
      : 'Admin creation failed (' + String(sqlCode(error) ?? 'configuration') + ').';
  process.stderr.write(message + '\n');
  process.exitCode = 1;
});
