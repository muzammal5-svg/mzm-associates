-- Keep the cause-list view subject to the querying user's table RLS policies.
ALTER VIEW public.v_cause_list SET (security_invoker = true);

-- Firm owners may manage profiles in their firm only. Platform superadmins
-- retain the explicit platform-wide access required by the admin console.
DROP POLICY IF EXISTS "admin manages profiles" ON public.profiles;
CREATE POLICY "admin manages profiles" ON public.profiles FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR (firm_id = public.current_firm_id() AND public.is_owner())
  )
  WITH CHECK (
    public.is_super_admin()
    OR (firm_id = public.current_firm_id() AND public.is_owner())
  );
