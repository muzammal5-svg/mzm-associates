"use client";

import { Suspense, useState, useCallback, useEffect, useRef } from "react";
import { useSearchParams, useRouter }   from "next/navigation";
import { useTranslation }               from "react-i18next";
import { useForm, Controller }          from "react-hook-form";
import { zodResolver }                  from "@hookform/resolvers/zod";
import { z }                            from "zod";
import { AlertTriangle }                from "lucide-react";

import { AppShell }            from "@/components/layout/AppShell";
import { RouteGuard }          from "@/components/shared/RouteGuard";
import { MutatingButton }      from "@/components/shared/MutatingButton";
import { Card }                from "@/components/ui/Card";
import { Input }               from "@/components/ui/Input";
import { Select }              from "@/components/ui/Select";
import { DatePicker }          from "@/components/ui/DatePicker";
import { Textarea }            from "@/components/ui/Textarea";
import { Button }              from "@/components/ui/Button";
import { QueryErrorState }  from "@/components/ui/QueryErrorState";
import { PageLoader }      from "@/components/ui/LoadingSpinner";
import { ClientSearchSelect }  from "@/components/cases/ClientSearchSelect";
import { useAuth }             from "@/providers/AuthProvider";
import { useToast }            from "@/components/ui/Toast";
import { useCaseTypes }        from "@/hooks/useCaseTypes";
import { useCourts }           from "@/hooks/useCourts";
import { useClient }           from "@/hooks/useClients";
import { useCase, useCaseHearings, useCreateCase, useUpdateCase, checkDuplicateRefNo } from "@/hooks/useCases";
import { useSaveCaseHearingDetails } from "@/hooks/useHearings";
import { todayKarachi }        from "@/lib/utils";
import {
  getPartyConfigForFromRole,
  getFromRoleSuggestions,
  getMappedFromRole,
  getCaseTypeDisplayName,
} from "@/lib/caseTypeConfig";
import { mapClientToParty, type AutoPartyValue } from "@/lib/casePartyMapping";
import type { Client }         from "@/types/supabase";

// ─── Schema ───────────────────────────────────────────────────────────────────
const schema = z.object({
  client_id:          z.string().min(1, "Please select a client"),
  case_ref_no:        z.string().max(80).optional().or(z.literal("")),
  plaintiff_name:     z.string().min(1, "Primary party name is required").max(200),
  defendant_name:     z.string().min(1, "Opposing party name is required").max(200),
  From:               z.string().min(1, "From / representing is required").max(100),
  case_type_id:       z.string().min(1, "Case type is required"),
  offence:            z.string().max(300).optional().or(z.literal("")),
  court_no:           z.string().max(100).optional().or(z.literal("")),
  // fresh_diary replaces judge_name on the New Case form (stored as cases.judge_name)
  fresh_diary:        z.string().optional().or(z.literal("")),
  current_proceeding: z.string().max(2000).optional().or(z.literal("")),
  // First hearing
  serial_no:          z.string().max(20).optional().or(z.literal("")),
  next_date:          z.string().optional(),
  next_proceeding:    z.string().max(500).optional().or(z.literal("")),
});

const DEFAULT_COURT_SUGGESTIONS = [
  "Judicial Magistrate East",
  "Judicial Magistrate West",
  "District & Sessions Court Islamabad",
  "Senior Civil Judge Islamabad",
  "Civil Judge / Judicial Magistrate",
  "Islamabad High Court",
  "Lahore High Court",
  "Supreme Court of Pakistan",
  "Family Court",
  "Consumer Court",
  "Banking Court",
  "Anti-Terrorism Court (ATC)",
  "Special Court (Central)",
  "Accountability Court (NAB)",
];

type FormData = z.infer<typeof schema>;

// ─── Page ─────────────────────────────────────────────────────────────────────
function NewCasePage() {
  const { t, i18n } = useTranslation();
  const router      = useRouter();
  const params      = useSearchParams();
  const toast       = useToast();
  const { profile } = useAuth();

  const editCaseId = params.get("editId");
  const prefilledClientId = params.get("clientId");
  const { data: editCase, isLoading: editCaseLoading, isError: editCaseError, refetch: refetchEditCase } = useCase(editCaseId);
  const {
    data: caseHearings = [],
    isLoading: hearingsLoading,
    isError: hearingsError,
    refetch: refetchHearings,
  } = useCaseHearings(editCaseId);
  const latestHearing = caseHearings[0] ?? null;

  const { data: caseTypes = [], isError: caseTypesError, refetch: refetchCaseTypes }  = useCaseTypes();
  const { data: courts    = [], isError: courtsError, refetch: refetchCourts } = useCourts();
  const createCase                = useCreateCase();
  const updateCase                = useUpdateCase(editCaseId ?? "");
  const saveHearingDetails        = useSaveCaseHearingDetails();

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [customCols, setCustomCols] = useState<string[]>([]);
  const prefillApplied = useRef<string | null>(null);
  const autoPartyRef = useRef<AutoPartyValue | null>(null);

  const {
    register, handleSubmit, watch, control, setValue, getValues, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      From:            "Plaintiff",
      client_id:       prefilledClientId ?? "",
      fresh_diary:     editCaseId ? "" : todayKarachi(),
    },
  });

  const clientId = watch("client_id");
  const { data: prefilledClient, isLoading: clientLoading, isError: clientError, refetch: refetchClient } =
    useClient(clientId || prefilledClientId);

  const prevCaseTypeIdRef = useRef("");
  useEffect(() => {
    if (!editCaseId) {
      const newModeKey = `new:${prefilledClientId ?? ""}`;
      if (prefillApplied.current === newModeKey) return;
      reset({
        client_id: prefilledClientId ?? "",
        case_ref_no: "",
        plaintiff_name: "",
        defendant_name: "",
        From: "Plaintiff",
        case_type_id: "",
        offence: "",
        court_no: "",
        fresh_diary: todayKarachi(),
        current_proceeding: "",
        serial_no: "",
        next_date: "",
        next_proceeding: "",
      });
      autoPartyRef.current = null;
      setSelectedClient(null);
      setCustomCols([]);
      prevCaseTypeIdRef.current = "";
      prefillApplied.current = newModeKey;
      return;
    }
    if (!editCase || editCase.id !== editCaseId || hearingsLoading ||
      prefillApplied.current === `edit:${editCaseId}`) return;

    const sourceProceeding = latestHearing?.current_proceeding ?? editCase.description ?? "";
    const proceedingParts = sourceProceeding.split("\n\n");
    const currentProceeding = proceedingParts.shift() ?? "";

    reset({
      client_id: editCase.client_id,
      case_ref_no: editCase.case_ref_no ?? "",
      plaintiff_name: editCase.plaintiff_name,
      defendant_name: editCase.defendant_name,
      From: String(editCase.representing ?? "Plaintiff"),
      case_type_id: editCase.case_type_id,
      offence: editCase.offence ?? "",
      court_no: latestHearing?.court_no ?? editCase.court_no ?? "",
      fresh_diary: latestHearing?.hearing_date ??
        (/^\d{4}-\d{2}-\d{2}$/.test(editCase.judge_name ?? "") ? editCase.judge_name! : ""),
      current_proceeding: currentProceeding,
      serial_no: latestHearing?.serial_no ?? "",
      next_date: latestHearing?.next_date ?? "",
      next_proceeding: latestHearing?.next_proceeding ?? "",
    });
    autoPartyRef.current = null;
    setCustomCols(proceedingParts.length ? [proceedingParts.join("\n\n")] : []);
    prevCaseTypeIdRef.current = editCase.case_type_id;
    prefillApplied.current = `edit:${editCaseId}`;
  }, [editCaseId, prefilledClientId, editCase, hearingsLoading, latestHearing, reset]);

  const caseTypeId   = watch("case_type_id");
  const currentFrom  = watch("From");
  const selectedType = caseTypes.find(ct => ct.id === caseTypeId);
  const needsOffence = selectedType?.requires_offence ?? false;

  // ── Dynamic party labels derived from selected case type ──────────────────
  const partyConfig     = getPartyConfigForFromRole(currentFrom);
  const fromSuggestions = getFromRoleSuggestions(selectedType?.name);

  const syncPartySelection = useCallback((client: Client | null, fromRole = getValues("From")) => {
    const typeName = caseTypes.find(type => type.id === getValues("case_type_id"))?.name;
    const mapped = mapClientToParty({
      plaintiff_name: getValues("plaintiff_name") ?? "",
      defendant_name: getValues("defendant_name") ?? "",
    }, client, fromRole, typeName, autoPartyRef.current);
    autoPartyRef.current = mapped.auto;
    if (mapped.values.plaintiff_name !== getValues("plaintiff_name")) {
      setValue("plaintiff_name", mapped.values.plaintiff_name, { shouldValidate: true });
    }
    if (mapped.values.defendant_name !== getValues("defendant_name")) {
      setValue("defendant_name", mapped.values.defendant_name, { shouldValidate: true });
    }
  }, [caseTypes, getValues, setValue]);

  // Resolve async client prefill after both the case reset and client query settle.
  useEffect(() => {
    const client = selectedClient?.id === clientId ? selectedClient
      : prefilledClient?.id === clientId ? prefilledClient : null;
    if (client) syncPartySelection(client, currentFrom);
  }, [clientId, currentFrom, selectedClient, prefilledClient, syncPartySelection]);

  // Track previous case type to intelligently remap From role and sync parties
  useEffect(() => {
    if (!caseTypeId) return;
    const prevId = prevCaseTypeIdRef.current;
    if (prevId === caseTypeId) return;
    prevCaseTypeIdRef.current = caseTypeId;

    const prevType = caseTypes.find(ct => ct.id === prevId);
    const nextType = caseTypes.find(ct => ct.id === caseTypeId);
    const prevTypeName = prevType?.name ?? "";
    const nextTypeName = nextType?.name ?? "";

    const remapped = getMappedFromRole(currentFrom, prevTypeName, nextTypeName);
    if (remapped !== currentFrom) {
      setValue("From", remapped, { shouldValidate: true });
    }

    const client = selectedClient?.id === getValues("client_id") ? selectedClient
      : prefilledClient?.id === getValues("client_id") ? prefilledClient : null;
    if (client) syncPartySelection(client, remapped);
  }, [caseTypeId, caseTypes, currentFrom, editCaseId, getValues, prefilledClient, selectedClient, setValue, syncPartySelection]);

  const checkRefNo = useCallback(async (refNo: string) => {
    if (!refNo.trim()) {
      setDupWarning(null);
      return;
    }
    try {
      const dup = await checkDuplicateRefNo(refNo, profile?.firm_id ?? null, editCaseId ?? undefined);
      setDupWarning(
        dup ? `Case "${dup.case_ref_no}" already exists: ${dup.plaintiff_name} vs ${dup.defendant_name}` : null
      );
    } catch (error) {
      toast.error(t("common.error"), error instanceof Error ? error.message : "Could not check the case reference.");
    }
  }, [editCaseId, profile?.firm_id, toast, t]);

  async function onSubmit(data: FormData) {
    if (!profile) return;
    if (!editCaseId && data.next_date && data.next_date < todayKarachi()) {
      setError("next_date", { message: "Next date cannot be in the past" });
      return;
    }

    try {
      const refNo = (data.case_ref_no ?? "").trim();
      const customColsText = customCols.map(c => c.trim()).filter(Boolean);
      const combinedProceeding = [
        data.current_proceeding?.trim(),
        customColsText.length > 0 ? customColsText.join("\n") : "",
      ].filter(Boolean).join("\n\n");

      const hasFirstHearing = Boolean(
        data.serial_no?.trim() ||
        data.next_date?.trim() ||
        data.next_proceeding?.trim()
      );

      if (editCaseId) {
        if (!editCase) throw new Error("Case not found in your firm.");

        const caseJudgeIsFreshDiary = /^\d{4}-\d{2}-\d{2}$/.test(editCase.judge_name ?? "");
        await updateCase.mutateAsync({
          client_id: data.client_id,
          case_ref_no: refNo,
          plaintiff_name: data.plaintiff_name.trim(),
          defendant_name: data.defendant_name.trim(),
          representing: data.From,
          case_type_id: data.case_type_id,
          offence: needsOffence ? (data.offence || null) : null,
          court_no: data.court_no || null,
          judge_name: caseJudgeIsFreshDiary || !editCase.judge_name
            ? data.fresh_diary || null
            : editCase.judge_name,
          description: combinedProceeding || null,
        });

        const hasHearingDetails = Boolean(
          data.serial_no?.trim() ||
          data.current_proceeding?.trim() ||
          data.next_date?.trim() ||
          data.next_proceeding?.trim()
        );
        if (latestHearing || hasHearingDetails) {
          await saveHearingDetails.mutateAsync({
            caseId: editCaseId,
            hearingId: latestHearing?.id,
            hearingDate: data.fresh_diary || latestHearing?.hearing_date || todayKarachi(),
            serialNo: data.serial_no ?? "",
            currentProceeding: combinedProceeding,
            nextDate: data.next_date ?? "",
            nextProceeding: data.next_proceeding ?? "",
            courtNo: data.court_no ?? "",
          });
        }

        toast.success(t("common.caseUpdated"));
        router.push(`/cases/view?id=${editCaseId}`);
        return;
      }

      const newCase = await createCase.mutateAsync({
        firm_id:        profile.firm_id,
        client_id:      data.client_id,
        case_ref_no:    refNo,
        plaintiff_name: data.plaintiff_name.trim(),
        defendant_name: data.defendant_name.trim(),
        From:           data.From,
        // fresh_diary maps to judge_name column (diary date stored as text)
        judge_name:     data.fresh_diary   || undefined,
        court_no:       data.court_no      || undefined,
        case_type_id:   data.case_type_id,
        offence:        needsOffence ? (data.offence || undefined) : undefined,
        // current_proceeding for the New Case maps to description column
        description:    combinedProceeding || undefined,
        assigned_to:    profile.id,
        created_by:     profile.id,
        first_hearing:  hasFirstHearing ? {
          hearing_date:    data.fresh_diary || todayKarachi(),
          serial_no:       data.serial_no?.trim()       || undefined,
          next_date:       data.next_date        || undefined,
          next_proceeding: data.next_proceeding?.trim()  || undefined,
        } : undefined,
      });
      toast.success(t("cases.new"), refNo ? `${refNo} created.` : "Case created.");
      router.push(`/cases/view?id=${newCase.id}`);
    } catch (err: unknown) {
      toast.error(t("common.error"), err instanceof Error ? err.message : "Failed to save.");
    }
  }

  const caseTypeOptions = caseTypes.map(ct => ({
    value: ct.id,
    label: getCaseTypeDisplayName(ct.name, i18n.language),
  }));
  const courtOptions    = courts.map(c  => ({ value: c.name, label: c.name }));

  if (editCaseId && (editCaseLoading || hearingsLoading || clientLoading)) {
    return <AppShell showBack><PageLoader /></AppShell>;
  }
  if (editCaseId && editCaseError) {
    return <AppShell showBack><QueryErrorState onRetry={() => void refetchEditCase()} /></AppShell>;
  }
  if (editCaseId && hearingsError) {
    return <AppShell showBack><QueryErrorState onRetry={() => void refetchHearings()} /></AppShell>;
  }
  if (editCaseId && !editCase) {
    return <AppShell showBack><p className="text-danger text-sm">{t("common.caseNotFound")}</p></AppShell>;
  }

  return (
    <AppShell pageTitle={editCaseId ? t("cases.edit") : t("cases.new")} showBack>
      {clientError && <QueryErrorState onRetry={() => void refetchClient()} />}
      {caseTypesError && <QueryErrorState onRetry={() => void refetchCaseTypes()} />}
      {courtsError && <QueryErrorState onRetry={() => void refetchCourts()} />}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-2xl mx-auto space-y-5">

        {/* ── Client ── */}
        <Card>
          <h2 className="text-sm font-semibold text-navy-400 uppercase tracking-wider mb-3">{t("clients.title")}</h2>
          <div className="space-y-1.5">
            <label className="label">{t("clients.title")} <span className="text-danger ms-0.5">*</span></label>
            <Controller
              name="client_id"
              control={control}
              render={({ field }) => (
                <ClientSearchSelect
                  value={selectedClient ?? prefilledClient ?? null}
                  onChange={c => {
                    setSelectedClient(c);
                    field.onChange(c?.id ?? "");
                    autoPartyRef.current = c ? autoPartyRef.current : null;
                    if (c) syncPartySelection(c, getValues("From"));
                  }}
                  error={errors.client_id?.message}
                />
              )}
            />
          </div>
        </Card>

        {/* ── Case Details ── */}
        <Card>
          <h2 className="text-sm font-semibold text-navy-400 uppercase tracking-wider mb-3">{t("cases.caseDetails")}</h2>
          <div className="space-y-4">

            <Input
              label={t("cases.caseNo")}
              error={errors.case_ref_no?.message}
              placeholder="WP-1234/2024"
              {...register("case_ref_no", {
                onBlur: e => checkRefNo(e.target.value),
              })}
            />

            {dupWarning && (
              <div className="flex items-start gap-2 bg-yellow-50 border border-yellow-200 rounded-xl p-3">
                <AlertTriangle className="w-4 h-4 text-warning flex-shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-800">{dupWarning}</p>
              </div>
            )}

            <Select
              label={t("cases.caseType")} required
              options={caseTypeOptions}
              placeholder={t("common.allTypes")}
              error={errors.case_type_id?.message}
              {...register("case_type_id")}
            />

            {/* Custom columns rendered above the "+ Add column" button */}
            {customCols.map((v, i) => (
              <div key={i} className="p-3 rounded-xl bg-navy-50 border border-navy-100">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-navy-700 uppercase tracking-wider">
                    Write Down the Column {customCols.length > 1 ? `#${i + 1}` : ""}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomCols((c) => c.filter((_, idx) => idx !== i))}
                    className="text-xs text-danger hover:underline font-medium"
                  >
                    {t("common.remove") || "Remove"}
                  </button>
                </div>
                <Input
                  value={v}
                  onChange={(e) => setCustomCols((c) => c.map((x, idx) => (idx === i ? e.target.value : x)))}
                />
              </div>
            ))}

            <div>
              <button
                type="button"
                onClick={() => setCustomCols((c) => [...c, ""])}
                className="px-3 py-1.5 rounded-lg bg-gold/10 border border-gold text-gold text-xs font-medium hover:bg-gold/20"
              >
                + Add column
              </button>
            </div>

            {/* Offence — only for criminal types */}
            {needsOffence && (
              <Input
                label={t("cases.offence")}
                placeholder="e.g. Section 302 PPC"
                error={errors.offence?.message}
                {...register("offence")}
              />
            )}

            {/* Dynamic "From" field — suggestions sync with selected case type */}
            <div className="space-y-1.5">
              <Input
                label={t("cases.From")}
                required
                placeholder={t("cases.fromPlaceholder") || "e.g. Plaintiff, Defendant, Petitioner, Respondent, Appellant..."}
                error={errors.From?.message}
                list="from-quick-suggestions"
                {...register("From", {
                  onChange: (event) => {
                    const client = selectedClient?.id === getValues("client_id") ? selectedClient
                      : prefilledClient?.id === getValues("client_id") ? prefilledClient : null;
                    if (client) syncPartySelection(client, event.target.value);
                  },
                })}
              />
              <datalist id="from-quick-suggestions">
                {fromSuggestions.map(s => <option key={s} value={s} />)}
              </datalist>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-muted">{t("common.suggestions", "Suggestions:")}</span>
                {fromSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setValue("From", suggestion, { shouldValidate: true });
                      const client = selectedClient?.id === getValues("client_id") ? selectedClient
                        : prefilledClient?.id === getValues("client_id") ? prefilledClient : null;
                      if (client) syncPartySelection(client, suggestion);

                    }}
                    className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-all ${
                      currentFrom === suggestion
                        ? "bg-navy text-white border-navy shadow-xs"
                        : "bg-slate-50 text-navy-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic party fields — labels update dynamically with case type */}
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label={`${partyConfig.primaryEn} (${partyConfig.primaryUr})`}
                required
                placeholder={partyConfig.primaryPlaceholder ?? `${partyConfig.primaryEn} Name`}
                error={errors.plaintiff_name?.message}
                {...register("plaintiff_name", { onChange: () => {
                  if (autoPartyRef.current?.field === "plaintiff_name" && getValues("plaintiff_name") !== autoPartyRef.current.name) autoPartyRef.current = null;
                } })}
              />
              <Input
                label={`${partyConfig.secondaryEn} (${partyConfig.secondaryUr})`}
                required
                placeholder={partyConfig.secondaryPlaceholder ?? `${partyConfig.secondaryEn} Name`}
                error={errors.defendant_name?.message}
                {...register("defendant_name", { onChange: () => {
                  if (autoPartyRef.current?.field === "defendant_name" && getValues("defendant_name") !== autoPartyRef.current.name) autoPartyRef.current = null;
                } })}
              />
            </div>

            {/* Court and Fresh Diary in 2-column grid */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Input
                  label={t("cases.court")}
                  placeholder={t("common.allCourts")}
                  list="court-options"
                  {...register("court_no")}
                />
                <datalist id="court-options">
                  {Array.from(new Set([
                    ...courtOptions.map((c) => c.value),
                    ...DEFAULT_COURT_SUGGESTIONS,
                  ])).map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <DatePicker
                label={t("cases.freshDiary")}
                placeholder="Fresh Diary"
                error={errors.fresh_diary?.message}
                {...register("fresh_diary")}
              />
            </div>

            {/* Current Proceeding — replaces Description */}
            <Textarea
              label={t("cases.currentProceedingCase")}
              rows={3}
              placeholder={t("cases.currentProceedingPlaceholder") || "Current proceeding / today's order or notice..."}
              error={errors.current_proceeding?.message}
              {...register("current_proceeding")}
            />
          </div>
        </Card>

        {/* ── First Hearing Entry (optional) ── */}
        <Card>
          <h2 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
            {t("cases.firstHearing")} <span className="text-navy-400 font-normal">({t("common.optional")})</span>
          </h2>
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label={t("hearings.serialNo")}
                placeholder="14"
                {...register("serial_no")}
              />
              <DatePicker
                label={t("hearings.nextDate")}
                error={errors.next_date?.message}
                {...register("next_date")}
              />
            </div>
            <Textarea
              label={t("hearings.nextProceeding")}
              rows={2}
              placeholder={t("common.nextProceedingPlaceholder")}
              {...register("next_proceeding")}
            />
            <p className="text-xs text-navy-400">
              {t("common.reminderAutoNote")}
            </p>
          </div>
        </Card>

        {/* ── Actions ── */}
        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={() => router.back()} className="flex-1">
            {t("common.cancel")}
          </Button>
          <MutatingButton
            type="submit"
            loading={isSubmitting || createCase.isPending || updateCase.isPending || saveHearingDetails.isPending}
            className="flex-1"
          >
            {t("common.save")}
          </MutatingButton>
        </div>

      </form>
    </AppShell>
  );
}

export default function NewCaseRoute() {
  return (
    <RouteGuard allowedRoles={["admin", "lawyer", "super_admin"]}>
      <Suspense><NewCasePage /></Suspense>
    </RouteGuard>
  );
}
