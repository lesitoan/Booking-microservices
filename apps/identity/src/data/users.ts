import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
import type { Pool } from 'pg';
import { sqlCode, transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { sessionSeconds, type User } from '../core/identity';

type StoredUser = User & { passwordHash: string };
const record = 'id, email, display_name AS "displayName", role';
const wrapHash = (password: string) => hash(password, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const makeToken = () => randomBytes(32).toString('base64url');

export class Users {
  private readonly unknownPasswordHash = wrapHash(randomBytes(32).toString('hex'));

  constructor(readonly db: Pool) {}

  async seed(email: string, password: string, displayName: string, role: User['role']): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const result = await this.db.query<{ role: User['role'] }>('SELECT role FROM users WHERE email=$1', [normalized]);
    if (result.rows[0]) {
      if (result.rows[0].role !== role) throw new Error('Configured seed identity role conflicts with an existing user');
      return;
    }
    await this.db.query(
      'INSERT INTO users(id,email,display_name,password_hash,role) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING',
      [randomUUID(), normalized, displayName, await wrapHash(password), role],
    );
    const current = await this.db.query<{ role: User['role'] }>('SELECT role FROM users WHERE email=$1', [normalized]);
    if (current.rows[0]?.role !== role) throw new Error('Configured seed identity role conflicts with an existing user');
  }

  async register(email: string, displayName: string, password: string): Promise<User> {
    try {
      return (await this.db.query<User>(
        'INSERT INTO users(id,email,display_name,password_hash,role) VALUES ($1,$2,$3,$4,$5) RETURNING ' + record,
        [randomUUID(), email, displayName, await wrapHash(password), 'CUSTOMER'],
      )).rows[0];
    } catch (error) {
      if (sqlCode(error) === '23505') throw new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered.');
      throw error;
    }
  }

  async get(id: string): Promise<User> {
    const { rows } = await this.db.query<User>('SELECT ' + record + ' FROM users WHERE id=$1', [id]);
    if (!rows[0]) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    return rows[0];
  }

  async login(email: string, password: string): Promise<{ user: User; refresh: string; maxAge: number }> {
    const { rows } = await this.db.query<StoredUser>(
      'SELECT ' + record + ',password_hash AS "passwordHash" FROM users WHERE email=$1', [email],
    );
    const found = rows[0];
    const valid = await verify(found?.passwordHash ?? await this.unknownPasswordHash, password);
    if (!found || !valid) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is invalid.');
    const { passwordHash: _hash, ...user } = found;
    const refresh = makeToken();
    const family = randomUUID();
    await transaction(this.db, async client => {
      await client.query('INSERT INTO refresh_families(id,user_id,expires_at) VALUES ($1,$2,clock_timestamp()+$3*interval \'1 second\')',
        [family, user.id, sessionSeconds]);
      await client.query('INSERT INTO refresh_tokens(token_hash,family_id) VALUES ($1,$2)', [tokenHash(refresh), family]);
      await client.query("INSERT INTO identity_audit(action,user_id,family_id) VALUES ('LOGIN',$1,$2)", [user.id, family]);
    });
    return { user, refresh, maxAge: sessionSeconds * 1000 };
  }

  async rotate(previous: string, revoke: boolean): Promise<{ user: User; refresh: string; maxAge: number } | null> {
    const previousHash = tokenHash(previous);
    return transaction(this.db, async client => {
      const token = (await client.query<{ family_id: string }>('SELECT family_id FROM refresh_tokens WHERE token_hash=$1', [previousHash])).rows[0];
      if (!token) return null;
      const { rows } = await client.query<{ user_id: string; revoked_at: Date | null }>(
        'SELECT user_id,revoked_at FROM refresh_families WHERE id=$1 FOR UPDATE', [token.family_id],
      );
      const family = rows[0];
      if (!family || family.revoked_at) return null;
      const state = (await client.query<{ used_at: Date | null; milliseconds: number }>(
        'SELECT t.used_at, floor(extract(epoch FROM (f.expires_at-clock_timestamp()))*1000)::integer AS milliseconds ' +
        'FROM refresh_tokens t JOIN refresh_families f ON f.id=t.family_id WHERE t.token_hash=$1', [previousHash],
      )).rows[0];
      if (revoke || state.used_at) {
        await client.query('UPDATE refresh_families SET revoked_at=clock_timestamp() WHERE id=$1', [token.family_id]);
        await client.query('INSERT INTO identity_audit(action,user_id,family_id) VALUES ($1,$2,$3)',
          [revoke ? 'LOGOUT' : 'REFRESH_REUSE', family.user_id, token.family_id]);
        return null;
      }
      if (state.milliseconds <= 0) return null;
      const refresh = makeToken();
      await client.query('UPDATE refresh_tokens SET used_at=clock_timestamp() WHERE token_hash=$1', [previousHash]);
      await client.query('INSERT INTO refresh_tokens(token_hash,family_id) VALUES ($1,$2)', [tokenHash(refresh), token.family_id]);
      const user = (await client.query<User>('SELECT ' + record + ' FROM users WHERE id=$1', [family.user_id])).rows[0];
      return { user, refresh, maxAge: state.milliseconds };
    });
  }
}
