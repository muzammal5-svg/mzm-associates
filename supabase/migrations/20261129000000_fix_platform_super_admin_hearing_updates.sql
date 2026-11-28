CREATE OR REPLACE FUNCTION public.generate_reminders(
  p_firm_id UUID DEFAULT NULL,
  p_today DATE DEFAULT NULL
)
RETURNS TABLE (
  processed_cases INT,
  created_reminders INT,
  closed_reminders INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := COALESCE(p_today, (NOW() AT TIME ZONE 'Asia/Karachi')::DATE);
  v_case RECORD;
  v_user RECORD;
  v_reminder_id UUID;
  v_days_left INT;
  v_days_before INT;
  v_urgency reminder_urgency;
  v_created INT := 0;
  v_closed INT := 0;
  v_processed INT := 0;
  v_inserted INT;
  v_was_new BOOLEAN;
BEGIN
  IF auth.role() = 'anon'
     OR (auth.uid() IS NOT NULL AND (
       p_firm_id IS NULL
       OR (
         p_firm_id IS DISTINCT FROM public.current_firm_id()
         AND NOT public.is_super_admin()
       )
     )) THEN
    RAISE EXCEPTION 'You may generate reminders only for your own firm.';
  END IF;

  UPDATE public.reminders r
  SET status = 'dismissed', acted_at = NOW()
  WHERE r.status = 'upcoming'
    AND (p_firm_id IS NULL OR r.firm_id = p_firm_id)
    AND (
      r.next_date IS DISTINCT FROM (
        SELECT h.next_date FROM public.hearings h WHERE h.id = r.hearing_id
      )
      OR r.next_date IS NULL
      OR r.next_date < v_today
      OR r.next_date > v_today + COALESCE(
        (SELECT np.remind_days_before FROM public.notification_preferences np WHERE np.user_id = r.user_id),
        (SELECT f.default_remind_days_before FROM public.firms f WHERE f.id = r.firm_id),
        10
      )
      OR NOT EXISTS (
        SELECT 1 FROM public.cases c
        WHERE c.id = r.case_id AND c.status = 'running'
          AND c.deleted_at IS NULL AND c.firm_id = r.firm_id
      )
      OR NOT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = r.user_id AND p.is_active = TRUE
          AND p.role IN ('super_admin', 'admin', 'lawyer')
      )
      OR NOT EXISTS (
        SELECT 1
        FROM public.hearings latest
        WHERE latest.id = r.hearing_id
          AND latest.case_id = r.case_id
          AND latest.id = (
            SELECT h2.id
            FROM public.hearings h2
            WHERE h2.case_id = r.case_id
            ORDER BY h2.hearing_date DESC, h2.created_at DESC, h2.id DESC
            LIMIT 1
          )
      )
    );
  GET DIAGNOSTICS v_closed = ROW_COUNT;

  FOR v_case IN
    SELECT c.id AS case_id, c.firm_id, c.case_ref_no,
           c.plaintiff_name, c.defendant_name, c.From,
           h.id AS hearing_id, h.next_date,
           COALESCE(h.court_no, c.court_no) AS court_no
    FROM public.cases c
    JOIN LATERAL (
      SELECT h1.id, h1.next_date, h1.court_no
      FROM public.hearings h1
      WHERE h1.case_id = c.id
      ORDER BY h1.hearing_date DESC, h1.created_at DESC, h1.id DESC
      LIMIT 1
    ) h ON TRUE
    WHERE c.status = 'running'
      AND c.deleted_at IS NULL
      AND h.next_date BETWEEN v_today AND v_today + 30
      AND (p_firm_id IS NULL OR c.firm_id = p_firm_id)
  LOOP
    v_processed := v_processed + 1;
    v_days_left := v_case.next_date - v_today;

    FOR v_user IN
      SELECT p.id AS user_id,
             COALESCE(np.remind_days_before, f.default_remind_days_before, 10) AS days_before,
             COALESCE(np.notify_reminders, TRUE) AS notify_reminders
      FROM public.profiles p
      JOIN public.firms f ON f.id = p.firm_id
      LEFT JOIN public.notification_preferences np ON np.user_id = p.id
      WHERE p.firm_id = v_case.firm_id
        AND p.is_active = TRUE
        AND p.role IN ('super_admin', 'admin', 'lawyer')
    LOOP
      v_days_before := v_user.days_before;
      CONTINUE WHEN v_days_left > v_days_before;

      v_urgency := CASE
        WHEN v_days_left = 0 THEN 'critical'
        WHEN v_days_left <= 3 THEN 'high'
        WHEN v_days_left <= 7 THEN 'medium'
        ELSE 'low'
      END;

      SELECT NOT EXISTS (
        SELECT 1 FROM public.reminders existing
        WHERE existing.hearing_id = v_case.hearing_id
          AND existing.user_id = v_user.user_id
      ) INTO v_was_new;

      v_reminder_id := NULL;
      INSERT INTO public.reminders AS existing_reminder
        (firm_id, case_id, hearing_id, user_id, remind_date, next_date, status, urgency, acted_at)
      VALUES
        (v_case.firm_id, v_case.case_id, v_case.hearing_id, v_user.user_id,
         v_case.next_date - v_days_before, v_case.next_date, 'upcoming', v_urgency, NULL)
      ON CONFLICT (hearing_id, user_id) DO UPDATE
        SET remind_date = EXCLUDED.remind_date,
            next_date = EXCLUDED.next_date,
            urgency = EXCLUDED.urgency,
            status = CASE
              WHEN existing_reminder.next_date IS DISTINCT FROM EXCLUDED.next_date
                THEN 'upcoming'::reminder_status
              ELSE existing_reminder.status
            END,
            acted_at = CASE
              WHEN existing_reminder.next_date IS DISTINCT FROM EXCLUDED.next_date
                THEN NULL
              ELSE existing_reminder.acted_at
            END
      RETURNING id INTO v_reminder_id;
      GET DIAGNOSTICS v_inserted = ROW_COUNT;
      IF v_was_new AND v_inserted > 0 THEN
        v_created := v_created + 1;
      END IF;

      IF v_user.notify_reminders AND EXISTS (
        SELECT 1 FROM public.reminders active_reminder
        WHERE active_reminder.id = v_reminder_id
          AND active_reminder.status = 'upcoming'
      ) THEN
        INSERT INTO public.notifications
          (firm_id, user_id, title, body, type, ref_type, ref_id, dedupe_key)
        VALUES (
          v_case.firm_id, v_user.user_id,
          CASE
            WHEN v_days_left = 0 THEN 'Hearing today — ' || v_case.case_ref_no
            WHEN v_days_left = 1 THEN 'Hearing tomorrow — ' || v_case.case_ref_no
            WHEN v_days_left <= 3 THEN 'Hearing in ' || v_days_left || ' days — ' || v_case.case_ref_no
            ELSE 'Upcoming hearing — ' || v_case.case_ref_no
          END,
          v_case.plaintiff_name || ' vs ' || v_case.defendant_name ||
            ' · ' || TO_CHAR(v_case.next_date, 'DD Mon YYYY') ||
            COALESCE(' · ' || v_case.court_no, ''),
          'reminder', 'case', v_case.case_id,
          'reminder:' || v_reminder_id::TEXT || ':' || v_today::TEXT
        )
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
        UPDATE public.reminders SET last_notified_at = NOW() WHERE id = v_reminder_id;
      END IF;
    END LOOP;
  END LOOP;

  RETURN QUERY SELECT v_processed, v_created, v_closed;
END;
$$;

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
SET search_path = public
AS $$
DECLARE
  v_current public.hearings%ROWTYPE;
  v_new public.hearings%ROWTYPE;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Karachi')::DATE;
  v_is_super_admin BOOLEAN := public.is_super_admin();
BEGIN
  IF auth.uid() IS NULL OR public.current_role() NOT IN ('super_admin', 'admin', 'lawyer') THEN
    RAISE EXCEPTION 'You are not allowed to update hearings.';
  END IF;

  SELECT * INTO v_current
  FROM public.hearings
  WHERE id = p_hearing_id
    AND (firm_id = public.current_firm_id() OR v_is_super_admin)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hearing not found in your firm.';
  END IF;
  IF NOT v_is_super_admin AND NOT public.write_access(v_current.firm_id) THEN
    RAISE EXCEPTION 'Your firm does not currently have permission to update hearings.';
  END IF;
  IF p_current_proceeding IS NULL OR btrim(p_current_proceeding) = '' THEN
    RAISE EXCEPTION 'Current proceeding is required.';
  END IF;
  IF p_next_date IS NULL OR p_next_date <= v_current.hearing_date THEN
    RAISE EXCEPTION 'Next date must be after the current hearing date.';
  END IF;

  UPDATE public.hearings
  SET current_proceeding = p_current_proceeding,
      serial_no = COALESCE(NULLIF(p_serial_no, ''), v_current.serial_no)
  WHERE id = v_current.id;

  INSERT INTO public.hearings (
    case_id, firm_id, hearing_date, next_date, next_proceeding,
    current_proceeding, judge_name, court_no, created_by
  ) VALUES (
    v_current.case_id, v_current.firm_id, v_today, p_next_date,
    NULLIF(p_next_proceeding, ''), NULL,
    COALESCE(NULLIF(p_judge_name, ''), v_current.judge_name),
    COALESCE(NULLIF(p_court_no, ''), v_current.court_no),
    auth.uid()
  )
  RETURNING * INTO v_new;

  PERFORM public.generate_reminders(v_current.firm_id, v_today);
  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.update_hearing(UUID, TEXT, TEXT, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_hearing(UUID, TEXT, TEXT, DATE, TEXT, TEXT, TEXT) TO authenticated;
