"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation }   from "react-i18next";
import { useForm }          from "react-hook-form";
import { zodResolver }      from "@hookform/resolvers/zod";
import { z }                from "zod";
import { CalendarPlus }     from "lucide-react";

import { BottomSheet, Modal } from "@/components/ui/Modal";
import { Input }              from "@/components/ui/Input";
import { Select }             from "@/components/ui/Select";
import { DatePicker }         from "@/components/ui/DatePicker";
import { Textarea }           from "@/components/ui/Textarea";
import { Button }             from "@/components/ui/Button";
import { MutatingButton }     from "@/components/shared/MutatingButton";
import { useToast }           from "@/components/ui/Toast";
import { useUpdateHearing }   from "@/hooks/useHearings";
import {
  getHearingSaveErrorDetail,
  HearingDecisionFallbackError,
} from "@/lib/hearingErrors";
import type { CauseListRow }  from "@/types/supabase";
import { todayKarachi } from "@/lib/utils";

const schema = z.object({
  current_proceeding: z.string().min(1, "Required — describe what happened today"),
  serial_no:          z.string().optional(),
  decision_status:    z.enum(["running", "decided_won", "decided", "decided_lost"]),
  next_date:          z.string().optional(),
  next_proceeding:    z.string().optional(),
  judge_change:       z.string().optional(),
  court_change:       z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.decision_status === "running" && !data.next_date?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["next_date"],
      message: "Required",
    });
  }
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

interface UpdateHearingSheetProps {
  row:      CauseListRow | null;
  onClose:  () => void;
}

export function UpdateHearingSheet({ row, onClose }: UpdateHearingSheetProps) {
  const { t }       = useTranslation();
  const toast       = useToast();
  const update      = useUpdateHearing();
  const initializedRow = useRef<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => setIsMobile(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  const {
    register, handleSubmit, reset, watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { decision_status: "running" },
  });
  const decisionStatus = watch("decision_status");
  const isDeciding = decisionStatus !== "running";

  useEffect(() => {
    if (!row?.case_id) {
      initializedRow.current = null;
      return;
    }
    const rowKey = `${row.case_id}:${row.hearing_id ?? row.hearing_date ?? ""}`;
    if (initializedRow.current === rowKey) return;
    initializedRow.current = rowKey;
    reset({
      current_proceeding: "",
      serial_no:     row.serial_no ?? "",
      decision_status: "running",
      next_date: "",
      judge_change:  row.hearing_judge ?? row.case_judge ?? "",
      court_change:  row.hearing_court_no ?? row.case_court_no ?? "",
    });
  }, [row, reset]);

  async function onSubmit(data: FormData) {
    if (!row?.case_id || !row?.firm_id) return;
    try {
      await update.mutateAsync({
        currentHearingId: row.hearing_id ?? undefined,
        caseId: row.case_id,
        hearingDate: row.hearing_date ?? todayKarachi(),
        currentProceeding: data.current_proceeding,
        serialNo: data.serial_no || undefined,
        nextDate: data.next_date || undefined,
        nextProceeding: data.next_proceeding || undefined,
        judgeChange: data.judge_change || undefined,
        courtChange: data.court_change || undefined,
        decisionStatus: data.decision_status,
      });

      if (data.decision_status !== "running") {
        toast.success(
          t("common.caseDecided"),
          t("common.movedToDecided", { ref: row.case_ref_no || `${row.plaintiff_name} vs ${row.defendant_name}` })
        );
      } else {
        toast.success(t("common.updated"), t("common.newHearingRow"));
      }
      onClose();
    } catch (err: unknown) {
      if (process.env.NODE_ENV === "development") {
        console.error("[UpdateHearing] Save failed:", err);
      }
      const detail = getHearingSaveErrorDetail(err);
      const message = err instanceof HearingDecisionFallbackError
        ? err.reason === "case"
          ? t("hearings.decisionFallbackCaseFailed")
          : t("hearings.decisionFallbackRemindersFailed")
        : process.env.NODE_ENV === "development" && detail
          ? `${t("hearings.updateSaveFailed")} ${t("hearings.updateSaveFailedDetail", { detail })}`
          : t("hearings.updateSaveFailed");
      toast.error(t("common.error"), message);
    }
  }

  const isOpen = !!row;

  // Use BottomSheet on mobile feel, Modal for desktop — same content
  const formContent = (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {/* Case label */}
      {row && (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3">
          <p className="text-xs font-mono text-gold font-semibold">{row.case_ref_no || "—"}</p>
          <p className="text-sm font-semibold text-navy truncate mt-0.5">
            {row.plaintiff_name} {t("cases.vs")} {row.defendant_name}
          </p>
        </div>
      )}

      <Input
        label={t("hearings.serialNo")}
        placeholder={t("common.serialPlaceholder")}
        {...register("serial_no")}
      />

      <Textarea
        label={`${isDeciding ? t("hearings.finalDecisionNotes") : t("hearings.currentProceeding")} *`}
        rows={3}
        placeholder={t("common.currentProceedingPlaceholder")}
        error={errors.current_proceeding?.message}
        required
        {...register("current_proceeding")}
      />

      <Select
        label={t("hearings.caseDecisionStatus")}
        options={[
          { value: "running", label: t("hearings.runningOngoing") },
          { value: "decided_won", label: t("hearings.decidedInOurFavor") },
          { value: "decided", label: t("hearings.decided") },
          { value: "decided_lost", label: t("hearings.decidedAgainst") },
        ]}
        {...register("decision_status")}
      />

      {!isDeciding && (
        <>
          <DatePicker
            label={`${t("hearings.nextDate")} *`}
            error={errors.next_date?.message}
            required
            {...register("next_date")}
          />

          <Textarea
            label={t("hearings.nextProceeding")}
            rows={2}
            placeholder={t("common.nextProceedingPlaceholder")}
            {...register("next_proceeding")}
          />
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Input
          label={t("hearings.judge")}
          placeholder={t("common.judgeNamePlaceholder")}
          {...register("judge_change")}
        />
        <Input
          label={t("hearings.courtNo")}
          placeholder={t("common.courtNoPlaceholder")}
          list="hearing-court-options"
          {...register("court_change")}
        />
        <datalist id="hearing-court-options">
          {DEFAULT_COURT_SUGGESTIONS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <p className="text-[11px] text-amber-800 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
        {isDeciding ? t("hearings.decidingNote") : t("common.hearingUpdateNote")}
      </p>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
          {t("common.cancel")}
        </Button>
        <MutatingButton
          type="submit"
          loading={isSubmitting || update.isPending}
          leftIcon={<CalendarPlus className="w-4 h-4" />}
          className="flex-1"
        >
          {t("common.saveUpdate")}
        </MutatingButton>
      </div>
    </form>
  );

  return isMobile ? (
    <BottomSheet
      open={isOpen}
      onClose={onClose}
      title={t("common.updateHearing")}
      snapPoints="auto"
      className="md:hidden"
    >
      {formContent}
    </BottomSheet>
  ) : (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={t("common.updateHearing")}
      size="md"
      className="hidden md:flex"
    >
      {formContent}
    </Modal>
  );
}
