CREATE INDEX IF NOT EXISTS saved_words_user_recent
  ON speechy_web.saved_words(user_id,saved_at DESC,word_id);
CREATE INDEX IF NOT EXISTS completed_conversations_user_recent
  ON speechy_web.attempts(user_id,created_at DESC,id)
  WHERE kind='conversation' AND finished;
