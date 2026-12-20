-- Migration 14: Add missing lookup and foreign-key indexes for User and CurationCandidate
CREATE INDEX IF NOT EXISTS idx_user_session_id ON shortbox."user" (sessionid);
CREATE INDEX IF NOT EXISTS idx_user_name ON shortbox."user" (name);
CREATE INDEX IF NOT EXISTS idx_curation_candidate_fk_issue ON shortbox.curation_candidate (fk_issue);
