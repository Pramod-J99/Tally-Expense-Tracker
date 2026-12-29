-- Existing users keep their credentials and all existing financial records.
ALTER TABLE app_users ADD COLUMN google_subject VARCHAR(255);
ALTER TABLE app_users ADD CONSTRAINT uk_user_google_subject UNIQUE (google_subject);
