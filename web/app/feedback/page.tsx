"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageSquare, Lightbulb, Clock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RouteGuard } from "@/components/shared/RouteGuard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { useAuth } from "@/providers/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import type { Feedback } from "@/types/supabase";

function FeedbackHistory() {
  const { t } = useTranslation();
  const { user, profile, profileLoading } = useAuth();
  const [items, setItems] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadFeedback = useCallback(async () => {
    if (profileLoading) return;
    if (!user || !profile?.firm_id) {
      setItems([]);
      setLoadError("A registered firm profile is required to view feedback.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    const { data, error } = await supabase
      .from("feedback")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Feedback history load failed:", error.message);
      setLoadError("Feedback history could not be loaded. Please try again.");
    } else {
      setItems(data ?? []);
    }
    setLoading(false);
  }, [profile?.firm_id, profileLoading, user]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  return (
    <AppShell pageTitle={t("feedback.title") || "Feedback"} showBack>
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-3">
            <Lightbulb className="w-8 h-8 text-gold" />
            <h1 className="text-2xl md:text-3xl font-heading font-bold text-navy">
              {t("feedback.title") || "Feedback"}
            </h1>
          </div>
          <p className="text-navy-600 max-w-xl mx-auto">
            {t("feedback.description") ||
              "Share a suggestion or report an issue. Super Admin replies will appear in your feedback history."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="border-gold/20 bg-gold/5 p-5">
            <div className="flex gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold/20">
                <MessageSquare className="h-5 w-5 text-gold" />
              </div>
              <div>
                <p className="text-sm font-semibold text-navy">{t("feedback.directLine") || "Direct Channel"}</p>
                <p className="mt-1 text-xs text-navy-600">{t("feedback.directLineDesc") || "Your feedback goes directly to our development team"}</p>
              </div>
            </div>
          </Card>
          <Card className="border-blue-200 bg-blue-50 p-5">
            <div className="flex gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100">
                <Lightbulb className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-navy">{t("feedback.shapeFuture") || "Shape the Future"}</p>
                <p className="mt-1 text-xs text-navy-600">{t("feedback.shapeFutureDesc") || "Your ideas directly influence product development"}</p>
              </div>
            </div>
          </Card>
        </div>

        <Card className="p-6 md:p-8">
          <FeedbackForm variant="light" onSuccess={loadFeedback} />
        </Card>

        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-gold" />
            <h2 className="font-heading text-lg font-bold text-navy">Your feedback history</h2>
          </div>

          {loading ? (
            <Card><p className="text-sm text-navy-500">Loading your feedback…</p></Card>
          ) : loadError ? (
            <Card>
              <p role="alert" className="text-sm text-danger">{loadError}</p>
              <button onClick={() => void loadFeedback()} className="mt-3 text-sm font-semibold text-gold-700">
                Try again
              </button>
            </Card>
          ) : items.length === 0 ? (
            <Card>
              <p className="text-sm text-navy-500">You have not submitted feedback yet.</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <Card key={item.id} className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-navy">{item.subject}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-navy-400">
                        <Clock className="h-3.5 w-3.5" />
                        {item.created_at ? new Date(item.created_at).toLocaleString() : "Date unavailable"}
                      </p>
                    </div>
                    <Badge variant={item.admin_reply ? "success" : "warning"} size="sm">
                      {item.admin_reply ? "Replied" : "Awaiting reply"}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-navy-600">{item.message}</p>
                  {item.suggestions && (
                    <div className="rounded-lg bg-navy-50 p-3">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-navy-500">Additional suggestion</p>
                      <p className="whitespace-pre-wrap text-sm text-navy-600">{item.suggestions}</p>
                    </div>
                  )}
                  {item.admin_reply && (
                    <div className="rounded-xl border border-gold/30 bg-gold/5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-navy">Super Admin reply</p>
                        <p className="text-xs text-navy-400">
                          {item.replied_at ? new Date(item.replied_at).toLocaleString() : ""}
                        </p>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-navy-700">{item.admin_reply}</p>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>

        <div className="bg-navy-50/50 rounded-2xl p-6 md:p-8 border border-navy-100">
          <h3 className="font-heading font-bold text-lg text-navy mb-4">
            {t("feedback.faqTitle") || "Frequently Asked Questions"}
          </h3>
          <div className="space-y-4">
            <div>
              <p className="font-semibold text-sm text-navy mb-2">
                {t("feedback.faqQ1") || "What happens to my feedback?"}
              </p>
              <p className="text-sm text-navy-600 leading-relaxed">
                We review every submission. Any reply from Super Admin will be shown in your feedback history above.
              </p>
            </div>
            <div>
              <p className="font-semibold text-sm text-navy mb-2">
                {t("feedback.faqQ2") || "Will my feedback be implemented?"}
              </p>
              <p className="text-sm text-navy-600 leading-relaxed">
                {t("feedback.faqA2") ||
                  "While we can't guarantee every suggestion will be implemented, we carefully consider all feedback in our roadmap planning and feature development."}
              </p>
            </div>
            <div>
              <p className="font-semibold text-sm text-navy mb-2">
                {t("feedback.faqQ3") || "Is my feedback kept confidential?"}
              </p>
              <p className="text-sm text-navy-600 leading-relaxed">
                {t("feedback.faqA3") || "Your personal information is visible only to authorized Platform Super Admins."}
              </p>
            </div>
            <div>
              <p className="font-semibold text-sm text-navy mb-2">
                {t("feedback.faqQ4") || "How do I report a bug?"}
              </p>
              <p className="text-sm text-navy-600 leading-relaxed">
                {t("feedback.faqA4") || "Describe the issue in detail, including steps to reproduce it."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function FeedbackPage() {
  return (
    <RouteGuard>
      <FeedbackHistory />
    </RouteGuard>
  );
}
