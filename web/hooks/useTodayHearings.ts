"use client";

import { useQuery } from "@tanstack/react-query";
import { db }       from "@/lib/supabase/client";
import { todayKarachi } from "@/lib/utils";
import { useAuth } from "@/providers/AuthProvider";
import type { CauseListRow } from "@/types/supabase";

async function fetchTodayHearings(firmId: string): Promise<CauseListRow[]> {
  const today = todayKarachi();
  const { data, error } = await db.causeList()
    .select("*")
    .eq("firm_id", firmId)
    .eq("hearing_date", today)
    .order("serial_no", { ascending: true })
    .limit(3);

  if (error) throw error;
  return (data as CauseListRow[]) ?? [];
}

export function useTodayHearings() {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["today-hearings-preview", user?.id ?? null, firmId],
    queryFn:  () => fetchTodayHearings(firmId!),
    enabled: !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
}
