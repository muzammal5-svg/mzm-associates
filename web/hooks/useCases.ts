"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db, insert, update, supabaseRaw } from "@/lib/supabase/client";
import { todayKarachi } from "@/lib/utils";
import { useAuth } from "@/providers/AuthProvider";
import type { Case, CaseStatus, CaseOutcome, CaseNote, TablesUpdate } from "@/types/supabase";

// ─── List / filter ────────────────────────────────────────────────────────────

export interface CasesFilter {
  status?:   CaseStatus | "all";
  search?:   string;
  clientId?: string;
  caseId?:   string;
  outcome?:  CaseOutcome | "";
  decisionYear?: string;
  caseTypeId?: string;
  courtNo?:  string;
  page?:     number;
  pageSize?: number;
}

const PAGE_SIZE = 20;

export function useCases(filter: CasesFilter = {}) {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  const {
    status = "all", search = "", clientId, caseId, outcome = "",
    decisionYear = "", caseTypeId, courtNo = "", page = 1, pageSize = PAGE_SIZE,
  } = filter;
  const from = (page - 1) * pageSize;
  const to   = from + pageSize - 1;

  return useQuery({
    queryKey: ["cases", status, search, clientId, caseId, outcome, decisionYear, caseTypeId, courtNo, page, pageSize, user?.id ?? null, firmId],
    queryFn: async () => {
      let q = db.cases()
        .select(
          "*, case_type:case_types(id,name,requires_offence), client:clients(id,full_name,phone)",
          { count: "exact" }
        )
        .is("deleted_at", null)
        .eq("firm_id", firmId!)
        .order("created_at", { ascending: false })
        .range(from, to);

      if (status !== "all") q = q.eq("status", status);
      if (clientId)          q = q.eq("client_id", clientId);
      if (caseId)            q = q.eq("id", caseId);
      if (outcome)           q = q.eq("outcome", outcome);
      if (decisionYear) {
        const nextYear = String(Number(decisionYear) + 1);
        q = q.gte("decision_date", `${decisionYear}-01-01`).lt("decision_date", `${nextYear}-01-01`);
      }
      if (caseTypeId)        q = q.eq("case_type_id", caseTypeId);
      if (courtNo.trim())    q = q.ilike("court_no", `%${courtNo.trim()}%`);
      if (search.trim()) {
        const s = `%${search.trim()}%`;
        q = q.or(
          `case_ref_no.ilike.${s},plaintiff_name.ilike.${s},defendant_name.ilike.${s}`
        );
      }

      const { data, error, count } = await q;
      if (error) throw error;
      return {
        cases:      (data as Case[]) ?? [],
        total:      count ?? 0,
        page,
        pageSize,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      };
    },
    enabled: !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60,
    placeholderData: (prev, previousQuery) =>
      previousQuery?.queryKey[previousQuery.queryKey.length - 2] === (user?.id ?? null) &&
      previousQuery?.queryKey[previousQuery.queryKey.length - 1] === firmId
        ? prev
        : undefined,
  });
}

// ─── Single case ─────────────────────────────────────────────────────────────

export function useCase(id: string | null) {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["case", id, user?.id ?? null, firmId],
    queryFn: async () => {
      const { data, error } = await db.cases()
        .select(`
          *,
          case_type:case_types(id,name,requires_offence),
          client:clients(id,full_name,phone,cnic,city),
          assigned_lawyer:profiles!cases_assigned_to_fkey(id,full_name,role)
        `)
        .eq("id", id!)
        .eq("firm_id", firmId!)
        .is("deleted_at", null)
        .single();
      if (error) throw error;
      return data as Case;
    },
    enabled: !!id && !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 2,
  });
}

// ─── Hearings for a case ──────────────────────────────────────────────────────

export function useCaseHearings(caseId: string | null) {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["case-hearings", caseId, user?.id ?? null, firmId],
    queryFn: async () => {
      const { data, error } = await db.hearings()
        .select("*")
        .eq("case_id", caseId!)
        .eq("firm_id", firmId!)
        .order("hearing_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!caseId && !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 2,
  });
}

// ─── Case notes ───────────────────────────────────────────────────────────────

export function useCaseNotes(caseId: string | null) {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["case-notes", caseId, user?.id ?? null, firmId],
    queryFn: async () => {
      const { data, error } = await db.caseNotes()
        .select("*, author:profiles(full_name)")
        .eq("case_id", caseId!)
        .eq("firm_id", firmId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as CaseNote[]) ?? [];
    },
    enabled: !!caseId && !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60,
  });
}

// ─── Duplicate ref_no check ───────────────────────────────────────────────────

export async function checkDuplicateRefNo(
  refNo: string,
  firmId: string | null,
  excludeId?: string
): Promise<Case | null> {
  if (!refNo?.trim() || !firmId) return null;
  let q = supabaseRaw
    .from("cases")
    .select("id,case_ref_no,plaintiff_name,defendant_name")
    .eq("case_ref_no", refNo.trim())
    .eq("firm_id", firmId)
    .is("deleted_at", null)
    .limit(1);
  if (excludeId) q = q.neq("id", excludeId);
  const { data, error } = await q;
  if (error) throw error;
  return (data as Case[])?.[0] ?? null;
}

// ─── Create case + first hearing ─────────────────────────────────────────────

export interface NewCasePayload {
  firm_id:        string;
  client_id:      string;
  case_ref_no?:   string;
  plaintiff_name: string;
  defendant_name: string;
  From:           string;
  /**
   * judge_name stores the "Fresh Diary" date value on the New Case form.
   * On Edit Case it stores the Judge / Bench text. Both map to cases.judge_name column.
   */
  judge_name?:    string;
  court_no?:      string;
  case_type_id:   string;
  offence?:       string;
  /**
   * description stores the "Current Proceeding" text on the New Case form.
   * Maps cleanly to cases.description column.
   */
  description?:   string;
  assigned_to?:   string;
  created_by:     string;
  // First hearing
  first_hearing?: {
    serial_no?:        string;
    next_date?:        string;
    next_proceeding?:  string;
    hearing_date?:     string;
  };
}

export function useCreateCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: NewCasePayload) => {
      const { first_hearing, ...caseData } = payload;
      const { data, error } = await supabaseRaw.rpc("create_case_with_first_hearing", {
        p_case: {
          ...caseData,
          case_ref_no: caseData.case_ref_no?.trim() ?? "",
        },
        p_first_hearing: first_hearing ?? null,
      });
      if (error) throw error;
      return data as Case;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["cause-list"] });
      qc.invalidateQueries({ queryKey: ["dashboard-counts"] });
      qc.invalidateQueries({ queryKey: ["today-hearings-preview"] });
    },
  });
}

// ─── Update case ─────────────────────────────────────────────────────────────

export function useUpdateCase(id: string) {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (payload: TablesUpdate<"cases">) => {
      if (!profile?.firm_id) {
        throw new Error("Your account is not linked to a firm.");
      }

      if (payload.client_id) {
        const { data: client, error: clientError } = await db.clients()
          .select("id")
          .eq("id", payload.client_id)
          .eq("firm_id", profile.firm_id)
          .maybeSingle();
        if (clientError) throw clientError;
        if (!client) throw new Error("Selected client not found in your firm.");
      }

      const { data: updatedCase, error } = await supabaseRaw
        .from("cases")
        .update(payload)
        .eq("id", id)
        .eq("firm_id", profile.firm_id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!updatedCase) throw new Error("Case not found in your firm.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["case",  id] });
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["cause-list"] });
    },
  });
}

// ─── Soft delete ─────────────────────────────────────────────────────────────

export function useSoftDeleteCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await update.case_(id, { deleted_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["cause-list"] });
      qc.invalidateQueries({ queryKey: ["dashboard-counts"] });
    },
  });
}

// ─── Add case note ────────────────────────────────────────────────────────────

export function useAddCaseNote(caseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { firm_id: string; body: string; created_by: string }) => {
      const { data, error } = await insert.caseNote({ ...payload, case_id: caseId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["case-notes", caseId] }),
  });
}

export function useDeleteCaseNote(caseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (noteId: string) => {
      const { error } = await supabaseRaw.from("case_notes").delete().eq("id", noteId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["case-notes", caseId] }),
  });
}
