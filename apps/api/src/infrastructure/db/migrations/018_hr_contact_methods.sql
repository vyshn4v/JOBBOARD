CREATE TABLE IF NOT EXISTS hr_contact_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hr_contact_id UUID NOT NULL REFERENCES hr_contacts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hr_contact_methods_kind_chk CHECK (kind IN ('email', 'phone')),
  CONSTRAINT hr_contact_methods_value_nonempty_chk CHECK (BTRIM(value) <> '')
);

CREATE INDEX IF NOT EXISTS hr_contact_methods_hr_kind_order_idx
  ON hr_contact_methods (hr_contact_id, kind, is_primary DESC, sort_order ASC, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS hr_contact_methods_user_email_lower_uidx
  ON hr_contact_methods (user_id, LOWER(value))
  WHERE kind = 'email';

CREATE UNIQUE INDEX IF NOT EXISTS hr_contact_methods_hr_phone_lower_uidx
  ON hr_contact_methods (hr_contact_id, LOWER(value))
  WHERE kind = 'phone';

CREATE INDEX IF NOT EXISTS hr_contact_methods_value_trgm_idx
  ON hr_contact_methods USING gin (value gin_trgm_ops);

INSERT INTO hr_contact_methods (user_id, hr_contact_id, kind, value, is_primary, sort_order)
SELECT h.user_id, h.id, 'email', BTRIM(h.email), TRUE, 0
FROM hr_contacts h
WHERE h.email IS NOT NULL AND BTRIM(h.email) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO hr_contact_methods (user_id, hr_contact_id, kind, value, is_primary, sort_order)
SELECT h.user_id, h.id, 'phone', BTRIM(h.phone), TRUE, 0
FROM hr_contacts h
WHERE h.phone IS NOT NULL AND BTRIM(h.phone) <> ''
ON CONFLICT DO NOTHING;
