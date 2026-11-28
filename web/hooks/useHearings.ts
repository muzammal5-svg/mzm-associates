"use client";

import {
  useQuery, useMutation, useQueryClient,
} from "@tanstack/react-query";
import { db, supabaseRaw } from "@/lib/supabase/client";
import { fetchHearingFilterOptions } from "@/lib/hearingFilterOptions.mjs";
import { useAuth } from "@/providers/AuthProvider";
import {
  HearingDecisionFallbackError,
  isMissingDecisionHearingRpc,
} from "@/lib/hearingErrors";
import type { CaseOutcome, CauseListRow, Hearing } from "@/types/supabase";
import type { TablesUpdate } from "@/types/supabase";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CauseListFilter {
  date?:          string | null;   // ISO date; null = all dates (running cases view)
  status?:        "running" | "decided"; // case_status filter
  search?:        string;          // party name / case ref / client
  courtNo?:       string;
  judgeFilter?:   string;
  caseTypeId?:    string;
  From?:          string;
  nextDateFrom?:  string;          // ISO date
  nextDateTo?:    string;          // ISO date
  latestOnly?:    boolean;         // when true: is_latest_hearing = true
  caseId?:        string;
  page?:          number;
  pageSize?:      number;
  sortBy?:        "serial_no" | "hearing_date" | "next_date" | "case_ref_no";
  sortDir?:       "asc" | "desc";
}

// ─── Cause list query ─────────────────────────────────────────────────────────

const PAGE_SIZE = 25;

export function useCauseList(filter: CauseListFilter = {}) {
  const { user, profile, profileLoading } = useAuth();
  const {
    date,
    status = "running",
    search       = "",
    courtNo      = "",
    judgeFilter  = "",
    caseTypeId   = "",
    From = "",
    nextDateFrom = "",
    nextDateTo   = "",
    latestOnly   = false,
    caseId       = "",
    page         = 1,
    pageSize     = PAGE_SIZE,
    sortBy       = "serial_no",
    sortDir      = "asc",
  } = filter;

  const from = (page - 1) * pageSize;
  const to   = from + pageSize - 1;

  const causeListQuery = useQuery({
    queryKey: ["cause-list", user?.id ?? null, profile?.firm_id ?? null, filter],
    enabled: !!user?.id && !!profile?.firm_id && !profileLoading,
    queryFn: async () => {
      let q = db.causeList()
        .select("*", { count: "exact" })
        .eq("firm_id", profile!.firm_id!)
        .order(sortBy, { ascending: sortDir === "asc", nullsFirst: false })
        .range(from, to);

      // Date filter — show cases whose hearing_date OR next_date matches the selected date
      if (date !== null && date !== undefined) {
        q = q.or(`hearing_date.eq.${date},next_date.eq.${date}`);
      }

      if (status)        q = q.eq("case_status", status);
      if (latestOnly)   q = q.eq("is_latest_hearing", true);
      if (caseId)        q = q.eq("case_id", caseId);
      if (courtNo)       q = q.eq("hearing_court_no", courtNo);
      if (caseTypeId)    q = q.eq("case_type_id", caseTypeId);
      if (From)          q = q.eq("representing", From);
      if (nextDateFrom)  q = q.gte("next_date",        nextDateFrom);
      if (nextDateTo)    q = q.lte("next_date",        nextDateTo);

      if (search.trim()) {
        const s = `%${search.trim()}%`;
        q = q.or(
          `plaintiff_name.ilike.${s},defendant_name.ilike.${s},case_ref_no.ilike.${s},client_name.ilike.${s}`
        );
      }

      if (judgeFilter.trim()) {
        q = q.ilike("hearing_judge", `%${judgeFilter.trim()}%`);
      }

      const { data, error, count } = await q;
      if (error) throw error;
      return {
        rows:       (data as CauseListRow[]) ?? [],
        total:      count ?? 0,
        page,
        pageSize,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      };
    },
    staleTime: 1000 * 60 * 2,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === user?.id &&
      previousQuery?.queryKey[2] === (profile?.firm_id ?? null)
        ? previousData
        : undefined,
  });

  return {
    ...causeListQuery,
    isLoading: causeListQuery.isLoading || profileLoading,
  };
}

// ─── Quick serial/proceeding update (inline edit on today's list) ─────────────

export function useQuickUpdateHearing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      hearingId,
      serialNo,
      currentProceeding,
      courtNo,
    }: {
      hearingId:          string;
      serialNo?:          string;
      currentProceeding?: string;
      courtNo?:           string;
    }) => {
      const payload: TablesUpdate<"hearings"> = {};
      if (serialNo          !== undefined) payload.serial_no          = serialNo;
      if (currentProceeding !== undefined) payload.current_proceeding = currentProceeding;
      if (courtNo           !== undefined) payload.court_no           = courtNo;
      const { error } = await supabaseRaw
        .from("hearings")
        .update(payload)
        .eq("id", hearingId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cause-list"] });
      qc.invalidateQueries({ queryKey: ["case-hearings"] });
    },
  });
}

export interface SaveCaseHearingDetailsPayload {
  caseId: string;
  hearingId?: string;
  hearingDate: string;
  serialNo: string;
  currentProceeding: string;
  nextDate: string;
  nextProceeding: string;
  courtNo: string;
}

export function useSaveCaseHearingDetails() {
  const qc = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (p: SaveCaseHearingDetailsPayload) => {
      if (!profile?.firm_id) {
        throw new Error("Your account is not linked to a firm.");
      }

      const { data: caseRow, error: caseError } = await db.cases()
        .select("id")
        .eq("id", p.caseId)
        .eq("firm_id", profile.firm_id)
        .maybeSingle();
      if (caseError) throw caseError;
      if (!caseRow) throw new Error("Case not found in your firm.");

      const payload = {
        hearing_date: p.hearingDate,
        serial_no: p.serialNo.trim() || null,
        current_proceeding: p.currentProceeding.trim() || null,
        next_date: p.nextDate || null,
        next_proceeding: p.nextProceeding.trim() || null,
        court_no: p.courtNo.trim() || null,
      };

      if (p.hearingId) {
        const { data, error } = await supabaseRaw
          .from("hearings")
          .update(payload)
          .eq("id", p.hearingId)
          .eq("case_id", p.caseId)
          .eq("firm_id", profile.firm_id)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Hearing not found in your firm.");
      } else {
        const { error } = await supabaseRaw
          .from("hearings")
          .insert({
            ...payload,
            case_id: p.caseId,
            firm_id: profile.firm_id,
            created_by: profile.id,
          });
        if (error) throw error;
      }
    },
    onSuccess: (_data, p) => {
      qc.invalidateQueries({ queryKey: ["case-hearings", p.caseId] });
      qc.invalidateQueries({ queryKey: ["cause-list"] });
      qc.invalidateQueries({ queryKey: ["case", p.caseId] });
      qc.invalidateQueries({ queryKey: ["activity-log", p.caseId] });
      qc.invalidateQueries({ queryKey: ["today-hearings-preview"] });
      qc.invalidateQueries({ queryKey: ["dashboard-counts"] });
    },
  });
}

// ─── Update Hearing: complete current + create new ────────────────────────────

export interface UpdateHearingPayload {
  /** The hearing row being completed */
  currentHearingId?: string;
  caseId:            string;
  hearingDate:       string;
  /** What happened at TODAY's hearing (written to current row) */
  currentProceeding: string;
  serialNo?:         string;

  /** New hearing details */
  nextDate?:         string;   // required for running cases
  nextProceeding?:   string;
  judgeChange?:      string;
  courtChange?:      string;
  decisionStatus:    "running" | "decided_won" | "decided" | "decided_lost";
}

async function saveDecisionUsingTables(
  p: UpdateHearingPayload,
  firmId: string,
  userId: string,
  outcome: CaseOutcome | null
) {
  const decisionNotes = p.currentProceeding.trim();
  const { data: caseRow, error: caseReadError } = await db.cases()
    .select("id,status,decision_date,outcome,decision_notes")
    .eq("id", p.caseId)
    .eq("firm_id", firmId)
    .maybeSingle();
  if (caseReadError) throw caseReadError;
  if (!caseRow) throw new Error("Case not found in your firm.");

  const alreadySaved = caseRow.status === "decided"
    && caseRow.decision_date === p.hearingDate
    && caseRow.outcome === outcome
    && caseRow.decision_notes === decisionNotes;
  if (caseRow.status !== "running" && !alreadySaved) {
    throw new Error("This case is already decided.");
  }

  if (!alreadySaved) {
    if (p.currentHearingId) {
      const { data: hearing, error: hearingReadError } = await db.hearings()
        .select("id,serial_no,judge_name,court_no")
        .eq("id", p.currentHearingId)
        .eq("case_id", p.caseId)
        .eq("firm_id", firmId)
        .maybeSingle();
      if (hearingReadError) throw hearingReadError;
      if (!hearing) throw new Error("Hearing not found in your firm.");

      const hearingUpdate: TablesUpdate<"hearings"> = {
        hearing_date: p.hearingDate,
        current_proceeding: decisionNotes,
        next_date: null,
        next_proceeding: null,
        serial_no: p.serialNo?.trim() || hearing.serial_no,
        judge_name: p.judgeChange?.trim() || hearing.judge_name,
        court_no: p.courtChange?.trim() || hearing.court_no,
      };
      const { data: updatedHearing, error: hearingUpdateError } = await supabaseRaw
        .from("hearings")
        .update(hearingUpdate)
        .eq("id", p.currentHearingId)
        .eq("case_id", p.caseId)
        .eq("firm_id", firmId)
        .select("id")
        .maybeSingle();
      if (hearingUpdateError) throw hearingUpdateError;
      if (!updatedHearing) throw new Error("Hearing not found in your firm.");
    } else {
      const { error: hearingInsertError } = await supabaseRaw.from("hearings").insert({
        case_id: p.caseId,
        firm_id: firmId,
        hearing_date: p.hearingDate,
        current_proceeding: decisionNotes,
        serial_no: p.serialNo?.trim() || null,
        judge_name: p.judgeChange?.trim() || null,
        court_no: p.courtChange?.trim() || null,
        created_by: userId,
      });
      if (hearingInsertError) throw hearingInsertError;
    }

    const { data: updatedCase, error: caseUpdateError } = await supabaseRaw
      .from("cases")
      .update({
        status: "decided",
        decision_date: p.hearingDate,
        outcome,
        decision_notes: decisionNotes,
      })
      .eq("id", p.caseId)
      .eq("firm_id", firmId)
      .eq("status", "running")
      .select("id")
      .maybeSingle();
    if (caseUpdateError || !updatedCase) {
      throw new HearingDecisionFallbackError("case");
    }
  }

  const { error: reminderError } = await supabaseRaw.from("reminders")
    .update({ status: "dismissed", acted_at: new Date().toISOString() })
    .eq("case_id", p.caseId)
    .eq("firm_id", firmId)
    .eq("user_id", userId)
    .eq("status", "upcoming");
  if (reminderError) {
    throw new HearingDecisionFallbackError("reminders");
  }
}

export function useUpdateHearing() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (p: UpdateHearingPayload) => {
      if (!profile?.firm_id) {
        throw new Error("Your account is not linked to a firm.");
      }

      if (p.decisionStatus !== "running") {
        const outcome: CaseOutcome | null =
          p.decisionStatus === "decided_won" ? "won"
            : p.decisionStatus === "decided_lost" ? "lost"
              : null;
        const { error } = await supabaseRaw.rpc("decide_case_from_hearing", {
          p_case_id: p.caseId,
          p_hearing_id: p.currentHearingId ?? null,
          p_hearing_date: p.hearingDate,
          p_current_proceeding: p.currentProceeding,
          p_outcome: outcome,
          p_serial_no: p.serialNo ?? null,
          p_judge_name: p.judgeChange ?? null,
          p_court_no: p.courtChange ?? null,
        });
        if (error) {
          if (!isMissingDecisionHearingRpc(error)) throw error;
          if (process.env.NODE_ENV === "development") {
            console.warn("[UpdateHearing] Decision RPC missing from schema cache; using firm-scoped table updates.", error);
          }
          await saveDecisionUsingTables(p, profile.firm_id, profile.id, outcome);
        }
        return;
      }

      if (!p.nextDate) {
        throw new Error("Next date is required for a running case.");
      }

      if (!p.currentHearingId) {
        const { data: caseRow, error: caseError } = await db.cases()
          .select("id")
          .eq("id", p.caseId)
          .eq("firm_id", profile.firm_id)
          .maybeSingle();
        if (caseError) throw caseError;
        if (!caseRow) throw new Error("Case not found in your firm.");

        const { error } = await supabaseRaw.from("hearings").insert({
          case_id: p.caseId,
          firm_id: profile.firm_id,
          hearing_date: p.hearingDate,
          serial_no: p.serialNo?.trim() || null,
          current_proceeding: p.currentProceeding.trim(),
          next_date: p.nextDate,
          next_proceeding: p.nextProceeding?.trim() || null,
          judge_name: p.judgeChange?.trim() || null,
          court_no: p.courtChange?.trim() || null,
          created_by: profile.id,
        });
        if (error) throw error;
        return;
      }

      // 1. Complete current hearing row with proceeding notes
      const { data, error } = await supabaseRaw.rpc("update_hearing", {
        p_hearing_id: p.currentHearingId,
        p_current_proceeding: p.currentProceeding,
        p_next_proceeding: p.nextProceeding ?? "",
        p_next_date: p.nextDate,
        ...(p.serialNo !== undefined ? { p_serial_no: p.serialNo } : {}),
        ...(p.judgeChange !== undefined ? { p_judge_name: p.judgeChange } : {}),
        ...(p.courtChange !== undefined ? { p_court_no: p.courtChange } : {}),
      });
      if (error) throw error;
      return data as Hearing;
    },
    onSettled: (_data, _error, p) => {
      qc.invalidateQueries({ queryKey: ["cause-list"] });
      qc.invalidateQueries({ queryKey: ["case-hearings",  p.caseId] });
      qc.invalidateQueries({ queryKey: ["case", p.caseId] });
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["today-hearings-preview"] });
      qc.invalidateQueries({ queryKey: ["dashboard-counts"] });
      qc.invalidateQueries({ queryKey: ["reminders"] });
      qc.invalidateQueries({ queryKey: ["activity-log", p.caseId] });
    },
  });
}

// ─── Distinct filter values (for dropdowns) ───────────────────────────────────

export function useCauseListFilterOptions() {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["cause-list-filter-options", user?.id ?? null, firmId],
    queryFn: () => fetchHearingFilterOptions(supabaseRaw, firmId!),
    enabled: !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 10,
  });
}