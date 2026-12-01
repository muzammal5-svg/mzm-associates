"use client";

import { useTranslation } from "react-i18next";
import { MessageSquare, Lightbulb } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RouteGuard } from "@/components/shared/RouteGuard";
import { Card } from "@/components/ui/Card";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";

export default function FeedbackPage() {
  const { t } = useTranslation();

  return (
    <RouteGuard>
      <AppShell pageTitle={t("feedback.title") || "Send Feedback"} showBack>
        <div className="max-w-2xl mx-auto space-y-8">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center gap-3">
              <Lightbulb className="w-8 h-8 text-gold" />
              <h1 className="text-2xl md:text-3xl font-heading font-bold text-navy">
                {t("feedback.title") || "Help Us Improve"}
              </h1>
            </div>
            <p className="text-navy-600 max-w-xl mx-auto">
              {t("feedback.description") ||
                "Your feedback is invaluable in helping us make Daily Diary MZM better. Share your suggestions, report issues, or tell us what features you'd like to see."}
            </p>
          </div>

          {/* Benefits cards */}
          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="p-5 border-gold/20 bg-gold/5">
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-lg bg-gold/20 flex items-center justify-center flex-shrink-0">
                  <MessageSquare className="w-5 h-5 text-gold" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-navy">
                    {t("feedback.directLine") || "Direct Channel"}
                  </p>
                  <p className="text-xs text-navy-600 mt-1">
                    {t("feedback.directLineDesc") ||
                      "Your feedback goes directly to our development team"}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-5 border-blue-200 bg-blue-50">
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Lightbulb className="w-5 h-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-navy">
                    {t("feedback.shapeFuture") || "Shape the Future"}
                  </p>
                  <p className="text-xs text-navy-600 mt-1">
                    {t("feedback.shapeFutureDesc") ||
                      "Your ideas directly influence product development"}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Feedback form card */}
          <Card className="p-6 md:p-8">
            <FeedbackForm variant="light" />
          </Card>

          {/* FAQ Section */}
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
                  {t("feedback.faqA1") ||
                    "Every piece of feedback is reviewed by our team. We'll respond to your email within 24-48 hours if your feedback requires a response."}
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
                  {t("feedback.faqA3") ||
                    "Yes, your personal information is kept confidential. We may use anonymized feedback for product improvement."}
                </p>
              </div>

              <div>
                <p className="font-semibold text-sm text-navy mb-2">
                  {t("feedback.faqQ4") || "How do I report a bug?"}
                </p>
                <p className="text-sm text-navy-600 leading-relaxed">
                  {t("feedback.faqA4") ||
                    "You can report bugs using the feedback form above. Please describe the issue in detail, including steps to reproduce it."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </RouteGuard>
  );
}
