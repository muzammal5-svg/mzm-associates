"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db, insert, supabaseRaw } from "@/lib/supabase/client";
import type { Court } from "@/types/supabase";
import { useAuth } from "@/providers/AuthProvider";

export function useCourts() {
  const { user, profile, profileLoading } = useAuth();
  const firmId = profile?.firm_id ?? null;
  return useQuery({
    queryKey: ["courts", user?.id ?? null, firmId],
    queryFn: async () => {
      const { data, error } = await db.courts()
        .select("*")
        .eq("firm_id", firmId!)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data as Court[]) ?? [];
    },
    enabled: !!user?.id && !!firmId && !profileLoading,
    staleTime: 1000 * 60 * 10,
  });
}

export function useCreateCourt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { firm_id: string; name: string }) => {
      const { data, error } = await insert.court(payload);
      if (error) throw error;
      return data as Court;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courts"] }),
  });
}

export function useUpdateCourt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabaseRaw.from("courts").update({ name }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courts"] }),
  });
}

export function useDeleteCourt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabaseRaw.from("courts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courts"] }),
  });
}
