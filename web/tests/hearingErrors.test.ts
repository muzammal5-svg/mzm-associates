import { describe, expect, it } from "vitest";
import {
  getHearingSaveErrorDetail,
  isMissingDecisionHearingRpc,
} from "@/lib/hearingErrors";

describe("getHearingSaveErrorDetail", () => {
  it("reads PostgREST errors, which are plain objects rather than Error instances", () => {
    expect(getHearingSaveErrorDetail({
      code: "23514",
      message: "Next date must be after the current hearing date.",
    })).toBe("Next date must be after the current hearing date.");
  });

  it("reads standard errors and safely ignores errors without a message", () => {
    expect(getHearingSaveErrorDetail(new Error("Network request failed"))).toBe("Network request failed");
    expect(getHearingSaveErrorDetail({ code: "PGRST202" })).toBeUndefined();
    expect(getHearingSaveErrorDetail(null)).toBeUndefined();
  });

  it("recognizes only a schema-cache miss for the decision RPC", () => {
    expect(isMissingDecisionHearingRpc({
      code: "PGRST202",
      message: "Could not find the function public.decide_case_from_hearing(...) in the schema cache",
    })).toBe(true);
    expect(isMissingDecisionHearingRpc({
      code: "PGRST202",
      message: "Could not find the function public.update_hearing(...) in the schema cache",
    })).toBe(false);
    expect(isMissingDecisionHearingRpc({
      code: "42501",
      message: "Permission denied",
    })).toBe(false);
  });
});
