# ⚡ Run Database Migrations on Supabase

## 🚀 Quick Fix - Feedback Table Missing

**Problem**: Feedback table doesn't exist in Supabase - causing API errors.

**Solution**: Run SQL migration in Supabase SQL Editor

---

## Steps:

### 1. Go to Supabase Dashboard
```
https://app.supabase.com/project/zxxpsvhlekemgccrcwtg/sql/new
```

### 2. Copy & Paste This SQL:

```sql
-- Create feedback table
CREATE TABLE IF NOT EXISTS feedback (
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

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_feedback_user_id ON feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);

-- Enable RLS
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "users_read_own_feedback" ON feedback;
DROP POLICY IF EXISTS "users_insert_own_feedback" ON feedback;
DROP POLICY IF EXISTS "admins_read_all_feedback" ON feedback;
DROP POLICY IF EXISTS "admins_update_feedback" ON feedback;
DROP POLICY IF EXISTS "anonymous_insert_feedback" ON feedback;

-- Policy: Anonymous can insert (for public feedback)
CREATE POLICY "anonymous_insert_feedback"
  ON feedback
  FOR INSERT
  WITH CHECK (true);

-- Policy: Users can read their own feedback
CREATE POLICY "users_read_own_feedback"
  ON feedback
  FOR SELECT
  USING (auth.uid() = user_id OR auth.jwt()->>'role' IN ('admin', 'super_admin'));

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

DROP TRIGGER IF EXISTS trigger_feedback_updated_at ON feedback;
CREATE TRIGGER trigger_feedback_updated_at
BEFORE UPDATE ON feedback
FOR EACH ROW
EXECUTE FUNCTION update_feedback_timestamp();
```

### 3. Click "Run" (or Cmd+Enter)

### 4. Verify Table Created
```sql
SELECT * FROM feedback LIMIT 1;
-- Should return empty table (0 rows)
```

---

## ✅ Done!

Feedback table is now created with:
- ✓ All columns (id, user_id, name, email, subject, message, suggestions, status)
- ✓ Indexes for performance
- ✓ RLS policies for security
- ✓ Auto-updated timestamp

---

## 🧪 Test Form Now

1. Go to: http://localhost:3000/feedback
2. Fill form:
   - Name: Test
   - Email: test@example.com
   - Subject: Test
   - Message: Test message
3. Click Send
4. Should succeed! ✅

---

## 📊 Check Results

**In Supabase Dashboard**:
```
https://app.supabase.com/project/zxxpsvhlekemgccrcwtg/editor/18639
```

Should see feedback table with your test data!

