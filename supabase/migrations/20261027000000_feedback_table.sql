-- Create feedback table
CREATE TABLE feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  suggestions TEXT,
  status TEXT DEFAULT 'new' CHECK (status IN ('new', 'read', 'responded')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index on user_id for faster queries
CREATE INDEX idx_feedback_user_id ON feedback(user_id);
CREATE INDEX idx_feedback_created_at ON feedback(created_at DESC);
CREATE INDEX idx_feedback_status ON feedback(status);

-- Enable RLS
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read their own feedback
CREATE POLICY "users_read_own_feedback"
  ON feedback
  FOR SELECT
  USING (auth.uid() = user_id OR auth.jwt()->>'role' = 'admin' OR auth.jwt()->>'role' = 'super_admin');

-- Policy: Users can insert their own feedback
CREATE POLICY "users_insert_own_feedback"
  ON feedback
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Admins can read all feedback
CREATE POLICY "admins_read_all_feedback"
  ON feedback
  FOR SELECT
  USING (auth.jwt()->>'role' IN ('admin', 'super_admin'));

-- Policy: Admins can update feedback status
CREATE POLICY "admins_update_feedback"
  ON feedback
  FOR UPDATE
  USING (auth.jwt()->>'role' IN ('admin', 'super_admin'));

-- Create trigger to update updated_at
CREATE OR REPLACE FUNCTION update_feedback_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_feedback_updated_at
BEFORE UPDATE ON feedback
FOR EACH ROW
EXECUTE FUNCTION update_feedback_timestamp();
