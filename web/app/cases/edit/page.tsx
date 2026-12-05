"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslation }             from "react-i18next";
import { useForm, Controller }        from "react-hook-form";
import { useRef, useState }           from "react";
import { zodResolver }                from "@hookform/resolvers/zod";
import { z }                          from "zod";

import { AppShell }           from "@/components/layout/AppShell";
import { RouteGuard }         from "@/components/shared/RouteGuard";
import { MutatingButton }     from "@/components/shared/MutatingButton";
import { Card }               from "@/components/ui/Card";
import { Input }              from "@/components/ui/Input";
import { Select }             from "@/components/ui/Select";
import { DatePicker }         from "@/components/ui/DatePicker";
import { Textarea }           from "@/components/ui/Textarea";
import { Button }             from "@/components/ui/Button";
import { QueryErrorState }  from "@/components/ui/QueryErrorState";
import { PageLoader }         from "@/components/ui/LoadingSpinner";
import { useToast }           from "@/components/ui/Toast";
import { useCaseTypes }       from "@/hooks/useCaseTypes";
import { useCourts }          from "@/hooks/useCourts";
import { useCase, useUpdateCase } from "@/hooks/useCases";
import { useClient } from "@/hooks/useClients";
import { ClientSearchSelect } from "@/components/cases/ClientSearchSelect";
import type { Client } from "@/types/supabase";
import {
  getPartyConfigForFromRole,
  getFromRoleSuggestions,
  getCaseTypeDisplayName,
} from "@/lib/caseTypeConfig";
import { mapClientToParty, type AutoPartyValue } from "@/lib/casePartyMapping";

const schema = z.object({
  client_id:      z.string().min(1, "Please select a client"),
  case_ref_no:     z.string().max(80).optional().or(z.literal("")),
  plaintiff_name:  z.string().min(1),
  defendant_name:  z.string().min(1),
  From:            z.string().min(1).max(100),
  case_type_id:    z.string().min(1),
  offence:         z.string().optional().or(z.literal("")),
  court_no:        z.string().optional().or(z.literal("")),
  fresh_diary:     z.string().optional().or(z.literal("")),
  description:     z.string().optional().or(z.literal("")),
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

function EditCasePage() {
  const { t, i18n } = useTranslation();
  const router   = useRouter();
  const params   = useSearchParams();
  const toast    = useToast();
  const id       = params.get("id") ?? "";

  const { data: c, isLoading, isError: caseError, refetch: refetchCase } = useCase(id || null);
  const { data: caseTypes = [], isError: caseTypesError, refetch: refetchCaseTypes } = useCaseTypes();
  const { data: courts    = [], isError: courtsError, refetch: refetchCourts } = useCourts();
  const updateCase = useUpdateCase(id);
  const initializedCaseId = useRef<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const autoPartyRef = useRef<AutoPartyValue | null>(null);

  const {
    register, handleSubmit, watch, control, setValue, getValues, reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { From: "Plaintiff" },
  });

  const clientId = watch("client_id");
  const { data: fetchedClient } = useClient(clientId);

  useEffect(() => {
    if (!c) return;
    if (initializedCaseId.current === c.id) return;
    initializedCaseId.current = c.id;
    autoPartyRef.current = null;
    setSelectedClient(null);
    reset({
      client_id:      c.client_id,
      case_ref_no:    c.case_ref_no,
      plaintiff_name: c.plaintiff_name,
      defendant_name: c.defendant_name,
      From:           String(c.representing ?? c.From ?? "Plaintiff"),
      case_type_id:   c.case_type_id,
      offence:        c.offence ?? "",
      court_no:       c.court_no ?? "",
      fresh_diary:    /^\d{4}-\d{2}-\d{2}$/.test(c.judge_name ?? "") ? c.judge_name! : "",
      description:    c.description ?? "",
    });
  }, [c, reset]);

  const caseTypeId    = watch("case_type_id");
  const currentFrom   = watch("From");
  const selectedType  = caseTypes.find(ct => ct.id === caseTypeId);
  const needsOffence  = selectedType?.requires_offence ?? false;

  // ── Dynamic party labels derived from selected case type ──────────────────
  const partyConfig    = getPartyConfigForFromRole(currentFrom);
  const fromSuggestions = getFromRoleSuggestions(selectedType?.name);

  function syncPartySelection(client: Client | null, role = getValues("From")) {
    const typeName = caseTypes.find(type => type.id === getValues("case_type_id"))?.name;
    const mapped = mapClientToParty({
      plaintiff_name: getValues("plaintiff_name") ?? "",
      defendant_name: getValues("defendant_name") ?? "",
    }, client, role, typeName, autoPartyRef.current);
    autoPartyRef.current = mapped.auto;
    if (mapped.values.plaintiff_name !== getValues("plaintiff_name")) setValue("plaintiff_name", mapped.values.plaintiff_name, { shouldValidate: true });
    if (mapped.values.defendant_name !== getValues("defendant_name")) setValue("defendant_name", mapped.values.defendant_name, { shouldValidate: true });
  }

  useEffect(() => {
    const client = selectedClient?.id === clientId ? selectedClient
      : fetchedClient?.id === clientId ? fetchedClient : null;
    if (client) syncPartySelection(client, currentFrom);
  // Party values are read fresh via RHF getValues inside syncPartySelection.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, currentFrom, caseTypeId, selectedClient, fetchedClient]);

  async function onSubmit(data: FormData) {
    try {
      const judgeNameIsFreshDiary = /^\d{4}-\d{2}-\d{2}$/.test(c?.judge_name ?? "");
      await updateCase.mutateAsync({
        client_id:      data.client_id,
        case_ref_no:    (data.case_ref_no ?? "").trim(),
        plaintiff_name: data.plaintiff_name.trim(),
        defendant_name: data.defendant_name.trim(),
        representing:   data.From,
        case_type_id:   data.case_type_id,
        offence:        needsOffence ? (data.offence || null) : null,
        court_no:       data.court_no || null,
        judge_name:     data.fresh_diary || (judgeNameIsFreshDiary ? null : c?.judge_name ?? null),
        description:    data.description || null,
      });
      toast.success(t("common.caseUpdated"));
      router.push(`/cases/view?id=${id}`);
    } catch (err: unknown) {
      toast.error(t("common.error"), err instanceof Error ? err.message : t("common.saveFailed"));
    }
  }

  if (isLoading) return <AppShell showBack><PageLoader /></AppShell>;
  if (caseError) return <AppShell showBack><QueryErrorState onRetry={() => void refetchCase()} /></AppShell>;
  if (!c) return <AppShell showBack><p className="text-danger text-sm">{t("common.caseNotFound")}</p></AppShell>;

  const caseTypeOptions = caseTypes.map(ct => ({
    value: ct.id,
    label: getCaseTypeDisplayName(ct.name, i18n.language),
  }));
  const courtOptions    = courts.map(ct => ({ value: ct.name, label: ct.name }));

  return (
    <AppShell pageTitle={t("cases.edit")} showBack>
      {caseTypesError && <QueryErrorState onRetry={() => void refetchCaseTypes()} />}
      {courtsError && <QueryErrorState onRetry={() => void refetchCourts()} />}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-2xl mx-auto space-y-5">
        <Card>
          <h2 className="text-sm font-semibold text-navy-400 uppercase tracking-wider mb-3">{t("clients.title")}</h2>
          <label className="label">{t("clients.title")} <span className="text-danger ms-0.5">*</span></label>
          <Controller
            name="client_id"
            control={control}
            render={({ field }) => (
              <ClientSearchSelect
                value={selectedClient?.id === field.value ? selectedClient
                  : fetchedClient?.id === field.value ? fetchedClient : null}
                onChange={(client) => {
                  setSelectedClient(client);
                  field.onChange(client?.id ?? "");
                  if (client) syncPartySelection(client, getValues("From"));
                  else autoPartyRef.current = null;
                }}
                error={errors.client_id?.message}
              />
            )}
          />
        </Card>
        <Card>
          <div className="space-y-4">
            <Input label={t("cases.caseNo")} error={errors.case_ref_no?.message}
              {...register("case_ref_no")} />

            <Select label={t("cases.caseType")} required options={caseTypeOptions}
              error={errors.case_type_id?.message} {...register("case_type_id")} />

            {needsOffence && (
              <Input label={t("cases.offence")} placeholder="e.g. Section 302 PPC"
                {...register("offence")} />
            )}

            {/* Dynamic "From" field — suggestions sync with selected case type */}
            <div className="space-y-1.5">
              <Input
                label={t("cases.From")}
                required
                placeholder={t("cases.fromPlaceholder") || "e.g. Plaintiff, Defendant, Petitioner, Respondent..."}
                error={errors.From?.message}
                list="from-quick-suggestions-edit"
                {...register("From", { onChange: (event) => {
                  const client = selectedClient?.id === getValues("client_id") ? selectedClient
                    : fetchedClient?.id === getValues("client_id") ? fetchedClient : null;
                  if (client) syncPartySelection(client, event.target.value);
                } })}
              />
              <datalist id="from-quick-suggestions-edit">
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
                        : fetchedClient?.id === getValues("client_id") ? fetchedClient : null;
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

            {/* Dynamic party fields — labels update with case type */}
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label={`${partyConfig.primaryEn} (${partyConfig.primaryUr})`}
                required
                placeholder={partyConfig.primaryPlaceholder}
                error={errors.plaintiff_name?.message}
                {...register("plaintiff_name", { onChange: () => {
                  if (autoPartyRef.current?.field === "plaintiff_name" && getValues("plaintiff_name") !== autoPartyRef.current.name) autoPartyRef.current = null;
                } })}
              />
              <Input
                label={`${partyConfig.secondaryEn} (${partyConfig.secondaryUr})`}
                required
                placeholder={partyConfig.secondaryPlaceholder}
                error={errors.defendant_name?.message}
                {...register("defendant_name", { onChange: () => {
                  if (autoPartyRef.current?.field === "defendant_name" && getValues("defendant_name") !== autoPartyRef.current.name) autoPartyRef.current = null;
                } })}
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Input label={t("cases.court")} placeholder={t("common.allCourts")} list="court-options-edit" {...register("court_no")} />
              <datalist id="court-options-edit">
                {Array.from(new Set([
                  ...courtOptions.map((c) => c.value),
                  ...DEFAULT_COURT_SUGGESTIONS,
                ])).map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <DatePicker label={t("cases.freshDiary")} {...register("fresh_diary")} />
            </div>

            <Textarea
              label={t("cases.currentProceedingCase")}
              rows={3}
              placeholder={t("cases.currentProceedingPlaceholder") || "Current proceeding / today's order or notice..."}
              {...register("description")}
            />
          </div>
        </Card>

        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={() => router.back()} className="flex-1">
            {t("common.cancel")}
          </Button>
          <MutatingButton type="submit" loading={isSubmitting} className="flex-1">
            {t("common.save")}
          </MutatingButton>
        </div>
      </form>
    </AppShell>
  );
}

export default function EditCaseRoute() {
  return (
    <RouteGuard allowedRoles={["admin", "lawyer", "super_admin"]}>
      <Suspense><EditCasePage /></Suspense>
    </RouteGuard>
  );
}
