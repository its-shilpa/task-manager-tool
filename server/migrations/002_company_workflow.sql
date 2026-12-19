-- Company workflow: teams, team roles, task history, chat, notifications.
--
-- A "team" is a department, a project or a group. Manager and team lead are
-- roles INSIDE a team (team_members.role), not account types. One person can
-- lead one project and be a normal member of another.
--
-- The (id, company_id) foreign keys make the database itself refuse to link
-- records that belong to two different companies.

-- Users: force a password change after a temporary password, and allow old
-- sessions to be cancelled (the number is stored inside each login token).
ALTER TABLE users
    ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT users_id_company_key UNIQUE (id, company_id);

-- Teams
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('department', 'project', 'group')),
    name VARCHAR(120) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT teams_id_company_key UNIQUE (id, company_id)
);

CREATE UNIQUE INDEX idx_teams_unique_name
    ON teams (company_id, kind, LOWER(name)) WHERE NOT is_archived;

CREATE TABLE team_members (
    team_id UUID NOT NULL,
    user_id UUID NOT NULL,
    company_id UUID NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'member'
        CHECK (role IN ('manager', 'team_lead', 'member')),
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (team_id, user_id),
    FOREIGN KEY (team_id, company_id) REFERENCES teams (id, company_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id, company_id) REFERENCES users (id, company_id)
);

CREATE INDEX idx_team_members_user ON team_members (user_id);

-- Tasks: new -> accepted -> active (in progress) -> completed | failed
ALTER TABLE tasks DROP CONSTRAINT tasks_status_check;
ALTER TABLE tasks
    ADD CONSTRAINT tasks_status_check
        CHECK (status IN ('new', 'accepted', 'active', 'completed', 'failed')),
    ADD COLUMN team_id UUID,
    ADD COLUMN priority VARCHAR(10) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    ADD COLUMN completed_at TIMESTAMPTZ,
    ADD CONSTRAINT tasks_id_company_key UNIQUE (id, company_id),
    ADD CONSTRAINT tasks_team_same_company
        FOREIGN KEY (team_id, company_id) REFERENCES teams (id, company_id),
    ADD CONSTRAINT tasks_assignee_same_company
        FOREIGN KEY (assigned_to, company_id) REFERENCES users (id, company_id);

CREATE INDEX idx_tasks_team_id ON tasks (team_id);

-- Comments and automatic history of one task
CREATE TABLE task_activity (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('created', 'status', 'assigned', 'edited', 'comment')),
    body TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_activity_task ON task_activity (task_id, id);

-- Chat: a message goes either to a team or to one person
CREATE TABLE messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id),
    sender_id UUID NOT NULL REFERENCES users(id),
    team_id UUID,
    recipient_id UUID,
    body TEXT NOT NULL,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    reply_to_id BIGINT REFERENCES messages(id) ON DELETE SET NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT messages_one_destination CHECK (num_nonnulls(team_id, recipient_id) = 1),
    FOREIGN KEY (team_id, company_id) REFERENCES teams (id, company_id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_id, company_id) REFERENCES users (id, company_id)
);

CREATE INDEX idx_messages_team ON messages (team_id, id DESC) WHERE team_id IS NOT NULL;
CREATE INDEX idx_messages_direct
    ON messages (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id), id DESC)
    WHERE recipient_id IS NOT NULL;
CREATE INDEX idx_messages_unread ON messages (recipient_id) WHERE read_at IS NULL;

-- Bell notifications
CREATE TABLE notifications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    text VARCHAR(300) NOT NULL,
    link VARCHAR(200),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications (user_id, id DESC);
