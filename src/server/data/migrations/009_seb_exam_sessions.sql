
CREATE TABLE seb_exam_sessions (
    id UUID PRIMARY KEY,
    canvas_issuer TEXT NOT NULL,
    canvas_user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    content_id TEXT NOT NULL,
    session_token_hash TEXT NOT NULL,
    initial_ip_address INET NOT NULL,
    last_ip_address INET NOT NULL,
    ip_change_count INTEGER NOT NULL DEFAULT 0,
    user_agent TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    disconnected_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    released_by TEXT,
    release_reason TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT seb_exam_sessions_status_chk
        CHECK (status IN (
            'PENDING',
            'ACTIVE',
            'DISCONNECTED',
            'COMPLETED',
            'RELEASED'
        )),

    CONSTRAINT seb_exam_sessions_ip_count_chk
        CHECK (ip_change_count >= 0),

    CONSTRAINT seb_exam_sessions_token_hash_chk
        CHECK (session_token_hash ~ '^[a-f0-9]{64}$')
);

CREATE UNIQUE INDEX seb_exam_sessions_exclusive_idx
    ON seb_exam_sessions (
        canvas_issuer,
        canvas_user_id,
        course_id,
        content_id
    )
    WHERE status IN (
        'PENDING',
        'ACTIVE',
        'DISCONNECTED'
    );

CREATE INDEX seb_exam_sessions_heartbeat_idx
    ON seb_exam_sessions (last_heartbeat_at)
    WHERE status = 'ACTIVE';

CREATE INDEX seb_exam_sessions_course_content_idx
    ON seb_exam_sessions (
        canvas_issuer,
        course_id,
        content_id
    );

CREATE TABLE seb_exam_session_events (
    id BIGSERIAL PRIMARY KEY,
    exam_session_id UUID NOT NULL
        REFERENCES seb_exam_sessions(id),
    event_type TEXT NOT NULL,
    ip_address INET,
    user_agent TEXT,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX seb_exam_session_events_session_idx
    ON seb_exam_session_events (
        exam_session_id,
        created_at DESC
    );
