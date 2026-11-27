ALTER TABLE users
  ADD COLUMN session_version integer NOT NULL DEFAULT 0 CHECK (session_version >= 0),
  ADD COLUMN account_state text NOT NULL DEFAULT 'ACTIVE'
    CHECK (account_state IN ('ACTIVE', 'LOCKING', 'LOCKED', 'UNLOCKING')),
  ADD COLUMN account_version integer NOT NULL DEFAULT 0 CHECK (account_version >= 0);

ALTER TABLE identity_audit
  ADD COLUMN actor_user_id uuid REFERENCES users(id),
  ADD COLUMN reason text;

CREATE INDEX refresh_families_active_user ON refresh_families(user_id) WHERE revoked_at IS NULL;
