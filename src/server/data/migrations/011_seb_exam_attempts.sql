ALTER TABLE seb_exam_sessions
    ADD COLUMN canvas_submission_id TEXT,
    ADD COLUMN canvas_attempt INTEGER,
    ADD COLUMN canvas_finished_at TIMESTAMPTZ,
    ADD CONSTRAINT seb_exam_attempt_binding_chk CHECK (
        (canvas_submission_id IS NULL AND canvas_attempt IS NULL AND canvas_finished_at IS NULL)
        OR (canvas_submission_id IS NOT NULL AND canvas_submission_id ~ '^[1-9][0-9]*$'
            AND canvas_attempt IS NOT NULL AND canvas_attempt > 0)
    ),
    ADD CONSTRAINT seb_exam_finished_status_chk CHECK (
        canvas_finished_at IS NULL OR status = 'COMPLETED'
    );
