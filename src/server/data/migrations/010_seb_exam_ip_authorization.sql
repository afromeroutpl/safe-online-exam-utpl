ALTER TABLE seb_exam_sessions ADD COLUMN authorized_ip_address INET;
UPDATE seb_exam_sessions SET authorized_ip_address = initial_ip_address;
ALTER TABLE seb_exam_sessions ALTER COLUMN authorized_ip_address SET NOT NULL;
ALTER TABLE seb_exam_session_events ADD COLUMN authorized_by TEXT,
    ADD COLUMN previous_ip_address INET;
