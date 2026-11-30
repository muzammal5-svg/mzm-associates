import { getPartySideForFromRole } from "@/lib/caseTypeConfig";

export type PartyField = "plaintiff_name" | "defendant_name";
export interface PartyValues {
  plaintiff_name: string;
  defendant_name: string;
}
export interface AutoPartyValue {
  clientId: string;
  name: string;
  field: PartyField;
}

/** Apply one explicit client/FROM selection using current form values. */
export function mapClientToParty(
  values: PartyValues,
  client: { id: string; full_name: string } | null,
  fromRole: string,
  caseTypeName: string | undefined,
  previousAuto: AutoPartyValue | null,
): { values: PartyValues; auto: AutoPartyValue | null } {
  if (!client?.full_name) return { values, auto: null };

  const target: PartyField = getPartySideForFromRole(fromRole, caseTypeName) === "primary"
    ? "plaintiff_name"
    : "defendant_name";
  const other: PartyField = target === "plaintiff_name" ? "defendant_name" : "plaintiff_name";
  const next = { ...values };
  const stillAuto = previousAuto && next[previousAuto.field] === previousAuto.name;

  if (stillAuto && previousAuto.field !== target) {
    // Move the opposing party back to the field vacated by the client.
    next[previousAuto.field] = next[target] === client.full_name ? "" : next[target];
    next[target] = client.full_name;
  } else if (stillAuto && previousAuto.field === target) {
    next[target] = client.full_name;
  } else if (next[other] === client.full_name) {
    // Edit forms can load with the client already on the wrong side of FROM.
    next[other] = next[target];
    next[target] = client.full_name;
  } else if (!next[target] || next[target] === client.full_name) {
    next[target] = client.full_name;
  } else {
    // An untracked, non-empty value is user-entered and should not be replaced.
    return { values, auto: null };
  }

  return {
    values: next,
    auto: { clientId: client.id, name: client.full_name, field: target },
  };
}
