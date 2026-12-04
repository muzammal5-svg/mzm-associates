"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/Toast";
import { supabase } from "@/lib/supabase/client";
import type { Feedback } from "@/types/supabase";

interface FeedbackUser {
  full_name: string;
  email: string | null;
  phone: string | null;
}

export function FeedbackReceiver() {
  const [items, setItems] = useState<Feedback[]>([]);
  const [profiles, setProfiles] = useState<Record<string, FeedbackUser>>({});
  const [firms, setFirms] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Sign in with a Super Admin account to access feedback.");

      const { data: adminProfile, error: roleError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .single();
      if (roleError) throw roleError;
      if (adminProfile.role !== "super_admin") {
        throw new Error("Feedback Receiver is available to Platform Super Admins only.");
      }

      const { data: feedbackRows, error: feedbackError } = await supabase
        .from("feedback")
        .select("*")
        .order("created_at", { ascending: false });
      if (feedbackError) throw feedbackError;

      const userIds = Array.from(new Set((feedbackRows ?? []).flatMap((item) => item.user_id ? [item.user_id] : [])));
      const firmIds = Array.from(new Set((feedbackRows ?? []).flatMap((item) => item.firm_id ? [item.firm_id] : [])));
      const profileMap: Record<string, FeedbackUser> = {};
      const firmMap: Record<string, string> = {};

      if (userIds.length) {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name, email, phone")
          .in("id", userIds);
        if (error) throw error;
        for (const profile of data ?? []) {
          profileMap[profile.id] = {
            full_name: profile.full_name,
            email: profile.email,
            phone: profile.phone,
          };
        }
      }

      if (firmIds.length) {
        const { data, error } = await supabase
          .from("firms")
          .select("id, name")
          .in("id", firmIds);
        if (error) throw error;
        for (const firm of data ?? []) firmMap[firm.id] = firm.name;
      }

      const nextItems = feedbackRows ?? [];
      setItems(nextItems);
      setProfiles(profileMap);
      setFirms(firmMap);
      setSelectedId((current) =>
        current && nextItems.some((item) => item.id === current)
          ? current
          : nextItems[0]?.id ?? null
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Feedback could not be loaded.";
      console.error("Feedback Receiver load failed:", error);
      setLoadError(message);
      setItems([]);
      setSelectedId(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId]
  );
  const selectedUser = selected?.user_id ? profiles[selected.user_id] : undefined;
  const selectedFirm = selected?.firm_id ? firms[selected.firm_id] : undefined;

  const sendReply = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = reply.trim();
    if (!selected || !message || message.length > 10000) {
      toast.error("Enter a reply of 1–10,000 characters.");
      return;
    }

    setSaving(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Your Super Admin session could not be verified.");
      const { data: adminProfile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .single();
      if (profileError) throw profileError;
      if (adminProfile.role !== "super_admin") throw new Error("Only a Platform Super Admin can reply.");

      const { data: updated, error } = await supabase
        .from("feedback")
        .update({
          admin_reply: message,
          replied_at: new Date().toISOString(),
          replied_by: authData.user.id,
          status: "responded",
        })
        .eq("id", selected.id)
        .select("*")
        .single();
      if (error) throw error;

      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      setReply("");
      toast.success("Reply saved.");
    } catch (error) {
      console.error("Feedback reply save failed:", error);
      toast.error(error instanceof Error ? error.message : "Reply could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Card><p className="text-sm text-navy-500">Loading feedback…</p></Card>;
  }

  if (loadError) {
    return (
      <Card className="space-y-3">
        <p role="alert" className="text-sm text-danger">{loadError}</p>
        <Button variant="secondary" size="sm" onClick={() => void loadFeedback()} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading font-bold text-navy">Feedback Receiver</h2>
            <p className="text-xs text-navy-500">{items.length} submissions</p>
          </div>
          <button
            type="button"
            onClick={() => void loadFeedback()}
            aria-label="Refresh feedback"
            className="rounded-lg p-2 text-navy-500 hover:bg-navy-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
        {items.length === 0 ? (
          <EmptyState icon={MessageSquare} title="No feedback received" className="py-10" />
        ) : (
          <div className="max-h-[70vh] divide-y divide-border overflow-y-auto">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`w-full px-4 py-3 text-start transition-colors ${selectedId === item.id ? "bg-navy-50" : "hover:bg-navy-50/60"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-navy">{item.subject}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${item.admin_reply ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                    {item.admin_reply ? "Replied" : "New"}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-navy-500">{item.name} · {item.firm_id ? firms[item.firm_id] ?? "Firm" : "No firm"}</p>
                <p className="mt-1 line-clamp-2 text-xs text-navy-400">{item.message}</p>
              </button>
            ))}
          </div>
        )}
      </Card>

      {selected ? (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-heading font-bold text-navy">{selected.subject}</h2>
                <p className="mt-1 text-xs text-navy-400">
                  Submitted {selected.created_at ? new Date(selected.created_at).toLocaleString() : "date unavailable"}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${selected.admin_reply ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                {selected.admin_reply ? "Responded" : "Awaiting reply"}
              </span>
            </div>

            <div className="grid gap-3 rounded-xl bg-navy-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">User ID</p>
                <p className="mt-1 break-all font-mono text-xs text-navy">{selected.user_id ?? "Unavailable"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Registered firm</p>
                <p className="mt-1 font-semibold text-navy">{selectedFirm ?? "Unavailable"}</p>
                {selected.firm_id && <p className="mt-1 break-all font-mono text-[10px] text-navy-400">{selected.firm_id}</p>}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">User</p>
                <p className="mt-1 font-semibold text-navy">{selectedUser?.full_name ?? selected.name}</p>
                <p className="text-xs text-navy-500">{selectedUser?.email ?? selected.email}</p>
                {selectedUser?.phone && <p className="text-xs text-navy-500">{selectedUser.phone}</p>}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-navy">Submitted feedback</h3>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-navy-600">{selected.message}</p>
            </div>
            {selected.suggestions && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-navy">Additional suggestion</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-navy-600">{selected.suggestions}</p>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <h3 className="font-heading font-bold text-navy">Reply thread</h3>
            {selected.admin_reply ? (
              <div className="rounded-xl border border-gold/30 bg-gold/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-navy">Super Admin reply</p>
                  <p className="text-xs text-navy-400">
                    {selected.replied_at ? new Date(selected.replied_at).toLocaleString() : ""}
                  </p>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-navy-700">{selected.admin_reply}</p>
              </div>
            ) : (
              <p className="text-sm text-navy-500">No reply has been sent yet.</p>
            )}
            <form onSubmit={sendReply} className="space-y-3">
              <label htmlFor="feedback-reply" className="label">Write a reply</label>
              <textarea
                id="feedback-reply"
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                rows={5}
                maxLength={10000}
                placeholder="Write a direct response to this user…"
                className="textarea min-h-[120px] resize-y"
                required
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={saving || !reply.trim()} loading={saving} leftIcon={<Send className="h-4 w-4" />}>
                  {selected.admin_reply ? "Update reply" : "Send reply"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="flex min-h-56 items-center justify-center">
          <p className="text-sm text-navy-500">Select a feedback submission to view details.</p>
        </Card>
      )}
    </div>
  );
}
