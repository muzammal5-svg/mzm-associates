-- Add tenant identity and Super Admin replies to the existing feedback workflow.
ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS firm_id UUID REFERENCES public.firms(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admin_reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS replied_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_feedback_firm_id ON public.feedback(firm_id);

DROP POLICY IF EXISTS "users_read_own_feedback" ON public.feedback;
DROP POLICY IF EXISTS "users_insert_own_feedback" ON public.feedback;
DROP POLICY IF EXISTS "admins_read_all_feedback" ON public.feedback;
DROP POLICY IF EXISTS "admins_update_feedback" ON public.feedback;

CREATE POLICY "feedback_read_own_or_super_admin"
  ON public.feedback
  FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR (
      user_id = auth.uid()
      AND (firm_id = public.current_firm_id() OR firm_id IS NULL)
    )
  );

CREATE POLICY "feedback_insert_own_firm"
  ON public.feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND firm_id = public.current_firm_id()
    AND status = 'new'
    AND admin_reply IS NULL
    AND replied_at IS NULL
    AND replied_by IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.firm_id = public.feedback.firm_id
        AND p.full_name = public.feedback.name
        AND COALESCE(p.email, auth.jwt()->>'email', '') = public.feedback.email
    )
  );

CREATE POLICY "feedback_update_super_admin"
  ON public.feedback
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
