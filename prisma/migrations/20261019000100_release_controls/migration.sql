-- Additive only. No existing financial data is rewritten or removed.
ALTER TABLE users ADD COLUMN "deletionStartedAt" TIMESTAMP(3);
CREATE TABLE account_deletion_requests (
  id UUID PRIMARY KEY, "userId" UUID NOT NULL UNIQUE,
  status VARCHAR(16) NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','CANCELLED','PROCESSING','COMPLETED')),
  version INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3), "cancelledAt" TIMESTAMP(3), "completedAt" TIMESTAMP(3), "lastError" VARCHAR(24), "authOrigin" VARCHAR(255),
  CHECK(status <> 'PROCESSING' OR "startedAt" IS NOT NULL),
  CHECK(status <> 'COMPLETED' OR "completedAt" IS NOT NULL),
  CHECK(status <> 'CANCELLED' OR "cancelledAt" IS NOT NULL)
);
CREATE INDEX account_deletion_requests_status_requested_idx ON account_deletion_requests(status,"requestedAt");
CREATE TABLE request_rate_limits (
  key CHAR(64) PRIMARY KEY, count INTEGER NOT NULL CHECK(count > 0 AND count <= 1000000),
  "resetAt" TIMESTAMP(3) NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX request_rate_limits_reset_idx ON request_rate_limits("resetAt");
ALTER TABLE account_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_rate_limits ENABLE ROW LEVEL SECURITY;

-- Pair with the operator's advisory lock. An in-flight verified session must not
-- recreate a profile after Auth deletion/application purging has begun.
CREATE FUNCTION prevent_deleted_account_reprovision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.id::text, 0));
  IF EXISTS(SELECT 1 FROM account_deletion_requests WHERE "userId"=NEW.id AND status IN ('PROCESSING','COMPLETED')) THEN
    RAISE EXCEPTION 'Account deletion is in progress';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_prevent_deleted_reprovision BEFORE INSERT ON users
FOR EACH ROW EXECUTE FUNCTION prevent_deleted_account_reprovision();
