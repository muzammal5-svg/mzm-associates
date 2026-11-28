export function getHearingSaveErrorDetail(error: unknown): string | undefined {
  if (error instanceof Error) return error.message || undefined;
  if (typeof error === "string") return error || undefined;
  if (typeof error !== "object" || error === null || !("message" in error)) return undefined;

  const { message } = error;
  return typeof message === "string" && message ? message : undefined;
}

export function isMissingDecisionHearingRpc(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;

  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const message = "message" in error && typeof error.message === "string"
    ? error.message
    : "";
  return code === "PGRST202" &&
    /decide_case_from_hearing/i.test(message) &&
    /schema cache/i.test(message);
}

export class HearingDecisionFallbackError extends Error {
  constructor(readonly reason: "case" | "reminders") {
    super(reason);
    this.name = "HearingDecisionFallbackError";
  }
}
