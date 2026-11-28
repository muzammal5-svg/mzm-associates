CREATE OR REPLACE FUNCTION public.update_hearing(
  p_hearing_id UUID,
  p_current_proceeding TEXT,
  p_next_proceeding TEXT,
  p_next_date DATE,
  p_serial_no TEXT DEFAULT NULL,
  p_judge_name TEXT DEFAULT NULL,
  p_court_no TEXT DEFAULT NULL
)
RETURNS public.hearings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_current public.hearings%ROWTYPE;
  v_new public.hearings%ROWTYPE;
  v_firm_id UUID;
  v_hearing_firm_id UUID;
  v_case_id UUID;
  v_case_firm_id UUID;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Karachi')::DATE;
  v_is_super_admin BOOLEAN := public.is_super_admin();
BEGIN
  IF auth.uid() IS NULL OR public.current_role() NOT IN ('super_admin', 'admin', 'lawyer') THEN
    RAISE EXCEPTION 'You are not allowed to update hearings.';
  END IF;

  SELECT h.* INTO v_current
  FROM public.hearings h
  JOIN public.cases c ON c.id = h.case_id
  WHERE h.id = p_hearing_id
    AND (c.firm_id = public.current_firm_id() OR v_is_super_admin)
  FOR UPDATE OF h, c;
  IF NOT FOUND THEN
    SELECT h.firm_id, h.case_id, c.firm_id
    INTO v_hearing_firm_id, v_case_id, v_case_firm_id
    FROM public.hearings h
    LEFT JOIN public.cases c ON c.id = h.case_id
    WHERE h.id = p_hearing_id;

    RAISE LOG 'update_hearing lookup failed: user_id=%, role=%, active_firm_id=%, hearing_id=%, hearing_firm_id=%, case_id=%, case_firm_id=%, is_super_admin=%',
      auth.uid(), public.current_role(), public.current_firm_id(), p_hearing_id,
      v_hearing_firm_id, v_case_id, v_case_firm_id, v_is_super_admin;
    RAISE EXCEPTION 'Hearing not found in your firm.';
  END IF;

  SELECT c.firm_id INTO v_firm_id
  FROM public.cases c
  WHERE c.id = v_current.case_id;
  IF NOT v_is_super_admin AND NOT public.write_access(v_firm_id) THEN
    RAISE EXCEPTION 'Your firm does not currently have permission to update hearings.';
  END IF;
  IF p_current_proceeding IS NULL OR btrim(p_current_proceeding) = '' THEN
    RAISE EXCEPTION 'Current proceeding is required.';
  END IF;
  IF p_next_date IS NULL OR p_next_date <= v_current.hearing_date THEN
    RAISE EXCEPTION 'Next date must be after the current hearing date.';
  END IF;

  UPDATE public.hearings
  SET firm_id = v_firm_id,
      current_proceeding = p_current_proceeding,
      serial_no = COALESCE(NULLIF(p_serial_no, ''), v_current.serial_no)
  WHERE id = v_current.id;

  INSERT INTO public.hearings (
    case_id, firm_id, hearing_date, next_date, next_proceeding,
    current_proceeding, judge_name, court_no, created_by
  ) VALUES (
    v_current.case_id, v_firm_id, v_today, p_next_date,
    NULLIF(p_next_proceeding, ''), NULL,
    COALESCE(NULLIF(p_judge_name, ''), v_current.judge_name),
    COALESCE(NULLIF(p_court_no, ''), v_current.court_no),
    auth.uid()
  )
  RETURNING * INTO v_new;

  PERFORM public.generate_reminders(v_firm_id, v_today);
  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.update_hearing(UUID, TEXT, TEXT, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_hearing(UUID, TEXT, TEXT, DATE, TEXT, TEXT, TEXT) TO authenticated;
