-- Users can be disabled; token_version invalidates existing JWTs
-- (bumped on password change, reset, disable).
ALTER TABLE users ADD COLUMN active        boolean     NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN token_version integer     NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN updated_at    timestamptz NOT NULL DEFAULT now();

CREATE TABLE roles (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    description text NOT NULL DEFAULT '',
    permissions text[] NOT NULL DEFAULT '{}',
    is_system   boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX roles_name_key ON roles (lower(name));

CREATE TABLE user_roles (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);
CREATE INDEX user_roles_role_idx ON user_roles (role_id);

-- Built-in roles. "admin" holds every permission implicitly (its list stays empty).
INSERT INTO roles (name, description, permissions, is_system) VALUES
    ('admin', 'Full access to everything, including users and roles.', '{}', true),
    ('user',  'Default role for new accounts.', '{dashboard.view,verify.use}', true);

-- Accounts that existed before roles (the seeded admin) become admins.
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u CROSS JOIN roles r WHERE r.name = 'admin';
