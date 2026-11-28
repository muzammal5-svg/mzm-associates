CREATE OR REPLACE FUNCTION public.decide_case_from_hearing(
  p_case_id UUID,
  p_hearing_id UUID DEFAULT NULL,
  p_hearing_date DATE DEFAULT NULL,
  p_current_proceeding TEXT DEFAULT NULL,
  p_outcome public.case_outcome DEFAULT NULL,
  p_serial_no TEXT DEFAULT NULL,
  p_judge_name TEXT DEFAULT NULL,
  p_court_no TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_case public.cases%ROWTYPE;
  v_hearing public.hearings%ROWTYPE;
  v_is_super_admin BOOLEAN := public.is_super_admin();
BEGIN
  IF auth.uid() IS NULL OR public.current_role() NOT IN ('super_admin', 'admin', 'lawyer') THEN
    RAISE EXCEPTION 'You are not allowed to decide cases.';
  END IF;
  IF p_hearing_date IS NULL THEN
    RAISE EXCEPTION 'Hearing date is required.';
  END IF;
  IF p_current_proceeding IS NULL OR btrim(p_current_proceeding) = '' THEN
    RAISE EXCEPTION 'Final proceeding is required.';
  END IF;

  SELECT c.* INTO v_case
  FROM public.cases c
  WHERE c.id = p_case_id
    AND c.deleted_at IS NULL
    AND (c.firm_id = public.current_firm_id() OR v_is_super_admin)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Case not found in your firm.';
  END IF;
  IF v_case.status <> 'running' THEN
    RAISE EXCEPTION 'This case is already decided.';
  END IF;
  IF NOT v_is_super_admin AND NOT public.write_access(v_case.firm_id) THEN
    RAISE EXCEPTION 'Your firm does not currently have permission to decide cases.';
  END IF;

  IF p_hearing_id IS NOT NULL THEN
    SELECT h.* INTO v_hearing
    FROM public.hearings h
    WHERE h.id = p_hearing_id
      AND h.case_id = p_case_id
      AND h.firm_id = v_case.firm_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Hearing not found in your firm.';
    END IF;

    UPDATE public.hearings
    SET hearing_date = p_hearing_date,
        current_proceeding = btrim(p_current_proceeding),
        next_date = NULL,
        next_proceeding = NULL,
        serial_no = COALESCE(NULLIF(btrim(p_serial_no), ''), v_hearing.serial_no),
        judge_name = COALESCE(NULLIF(btrim(p_judge_name), ''), v_hearing.judge_name),
        court_no = COALESCE(NULLIF(btrim(p_court_no), ''), v_hearing.court_no)
    WHERE id = v_hearing.id;
  ELSE
    INSERT INTO public.hearings (
      case_id, firm_id, hearing_date, current_proceeding,
      serial_no, judge_name, court_no, created_by
    ) VALUES (
      v_case.id, v_case.firm_id, p_hearing_date, btrim(p_current_proceeding),
      NULLIF(btrim(p_serial_no), ''),
      NULLIF(btrim(p_judge_name), ''),
      NULLIF(btrim(p_court_no), ''),
      auth.uid()
    );
  END IF;

  UPDATE public.cases
  SET status = 'decided',
      decision_date = p_hearing_date,
      outcome = p_outcome,
      decision_notes = btrim(p_current_proceeding)
  WHERE id = v_case.id;

  PERFORM public.close_case_reminders(v_case.id);
  RETURN v_case.id;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_case_from_hearing(UUID, UUID, DATE, TEXT, public.case_outcome, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_case_from_hearing(UUID, UUID, DATE, TEXT, public.case_outcome, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
