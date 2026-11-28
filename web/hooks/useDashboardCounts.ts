"use client";

import { useQuery } from "@tanstack/react-query";
import { db }       from "@/lib/supabase/client";
import { todayKarachi } from "@/lib/utils";
import { useAuth } from "@/providers/AuthProvider";

interface DashboardCounts {
  todayHearings:   number;
  runningCases:    number;
  decidedCases:    number;
  totalClients:    number;
  upcomingReminders: number;
  unreadNotifications: number;
}

async function fetchCounts(firmId: string, userId: string): Promise<DashboardCounts> {
  const today = todayKarachi();

  const [today_, running, decided, clients, reminders, notifs] = await Promise.all([
    db.hearings().select("id", { count: "exact", head: true }).eq("firm_id", firmId).eq("hearing_date", today),
    db.cases().select("id",    { count: "exact", head: true }).eq("firm_id", firmId).eq("status", "running"),
    db.cases().select("id",    { count: "exact", head: true }).eq("firm_id", firmId).eq("status", "decided"),
    db.clients().select("id",  { count: "exact", head: true }).eq("firm_id", firmId).eq("is_active", true),
    db.reminders().select("id",{ count: "exact", head: true }).eq("firm_id", firmId).eq("user_id", userId).eq("status", "upcoming"),
    db.notifications().select("id", { count: "exact", head: true }).eq("firm_id", firmId).eq("user_id", userId).eq("is_read", false),
  ]);

  const failed = [today_, running, decided, clients, reminders, notifs].find(result => result.error);
  if (failed?.error) throw failed.error;

  return {
    todayHearings:       today_.count   ?? 0,
    runningCases:        running.count  ?? 0,
    decidedCases:        decided.count  ?? 0,
    totalClients:        clients.count  ?? 0,
    upcomingReminders:   reminders.count ?? 0,
    unreadNotifications: notifs.count   ?? 0,
  };
}

export function useDashboardCounts() {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["dashboard-counts", user?.id ?? null, firmId],
    queryFn:  () => fetchCounts(firmId!, user!.id),
    enabled: !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 2,  // 2 min
    retry: 1,
  });
}
