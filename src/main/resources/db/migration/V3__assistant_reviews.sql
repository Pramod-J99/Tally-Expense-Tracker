CREATE TABLE reviewed_batches (
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  review_id VARCHAR(36) NOT NULL,
  item_count INTEGER NOT NULL,
  PRIMARY KEY (user_id, review_id)
);

CREATE TABLE assistant_goals (
  user_id BIGINT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  title VARCHAR(60) NOT NULL,
  target NUMERIC(12,2) NOT NULL CHECK (target > 0),
  saved NUMERIC(12,2) NOT NULL CHECK (saved >= 0 AND saved <= target),
  contribution NUMERIC(12,2) NOT NULL CHECK (contribution > 0),
  currency VARCHAR(3) NOT NULL
);
