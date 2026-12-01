"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Send, CheckCircle, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { useAuth } from "@/providers/AuthProvider";
import { SITE } from "@/lib/siteConfig";

interface FeedbackFormProps {
  onSuccess?: () => void;
  variant?: "light" | "dark";
}

export function FeedbackForm({ onSuccess, variant = "light" }: FeedbackFormProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    name: user?.user_metadata?.full_name || "",
    email: user?.email || "",
    subject: "",
    message: "",
    suggestions: "",
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const isDark = variant === "dark";

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email || !formData.subject || !formData.message) {
      toast.error(t("common.requiredFields") || "Please fill in all required fields");
      return;
    }

    setLoading(true);

    try {
      // Call the feedback API
      const response = await fetch("/api/feedback/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          subject: formData.subject,
          message: formData.message,
          suggestions: formData.suggestions,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to submit feedback");
      }

      setSubmitted(true);
      toast.success(
        t("feedback.success") ||
          "Thank you! Your feedback has been received."
      );

      // Reset form after 2 seconds
      setTimeout(() => {
        setFormData({
          name: user?.user_metadata?.full_name || "",
          email: user?.email || "",
          subject: "",
          message: "",
          suggestions: "",
        });
        setSubmitted(false);
        onSuccess?.();
      }, 2000);
    } catch (error: any) {
      console.error("Feedback submission error:", error);
      toast.error(
        error.message ||
          t("common.error") ||
          "Failed to submit feedback. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-4 p-8 rounded-2xl border-2 ${
          isDark
            ? "bg-green-500/10 border-green-500/30"
            : "bg-green-50 border-green-200"
        }`}
      >
        <CheckCircle
          className={`w-12 h-12 ${isDark ? "text-green-400" : "text-green-600"}`}
        />
        <div className="text-center">
          <p
            className={`font-semibold text-lg ${
              isDark ? "text-green-400" : "text-green-700"
            }`}
          >
            {t("feedback.thankyou") || "Thank You!"}
          </p>
          <p
            className={`text-sm mt-1 ${
              isDark ? "text-green-300/70" : "text-green-600"
            }`}
          >
            {t("feedback.successMessage") ||
              "Your feedback helps us improve Daily Diary MZM."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Name */}
      <Input
        label={t("feedback.name") || "Your Name"}
        name="name"
        value={formData.name}
        onChange={handleChange}
        placeholder={t("feedback.namePlaceholder") || "Enter your name"}
        variant={variant}
        required
      />

      {/* Email */}
      <Input
        label={t("feedback.email") || "Email Address"}
        type="email"
        name="email"
        value={formData.email}
        onChange={handleChange}
        placeholder={t("feedback.emailPlaceholder") || "your@email.com"}
        variant={variant}
        required
      />

      {/* Subject */}
      <Input
        label={t("feedback.subject") || "Subject"}
        name="subject"
        value={formData.subject}
        onChange={handleChange}
        placeholder={t("feedback.subjectPlaceholder") || "What's your feedback about?"}
        variant={variant}
        required
      />

      {/* Message */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="message"
          className={isDark ? "label-dark" : "label"}
        >
          {t("feedback.message") || "Your Feedback"}{" "}
          <span className="text-danger" aria-hidden="true">
            *
          </span>
        </label>
        <textarea
          id="message"
          name="message"
          value={formData.message}
          onChange={handleChange}
          placeholder={
            t("feedback.messagePlaceholder") ||
            "Tell us how we can improve Daily Diary MZM..."
          }
          rows={5}
          required
          className={
            isDark
              ? "textarea-dark min-h-[120px] resize-none"
              : "textarea min-h-[120px] resize-none"
          }
        />
      </div>

      {/* Suggestions (Optional) */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="suggestions"
          className={isDark ? "label-dark" : "label"}
        >
          {t("feedback.suggestions") || "Suggestions (Optional)"}
        </label>
        <textarea
          id="suggestions"
          name="suggestions"
          value={formData.suggestions}
          onChange={handleChange}
          placeholder={
            t("feedback.suggestionsPlaceholder") ||
            "Any specific features or improvements you'd like to see?"
          }
          rows={4}
          className={
            isDark
              ? "textarea-dark min-h-[100px] resize-none"
              : "textarea min-h-[100px] resize-none"
          }
        />
      </div>

      {/* Info Box */}
      <div
        className={`flex gap-3 p-4 rounded-xl border ${
          isDark
            ? "bg-blue-500/10 border-blue-500/30"
            : "bg-blue-50 border-blue-200"
        }`}
      >
        <AlertCircle
          className={`w-5 h-5 mt-0.5 flex-shrink-0 ${
            isDark ? "text-blue-400" : "text-blue-600"
          }`}
        />
        <div>
          <p
            className={`text-xs font-medium ${
              isDark ? "text-blue-300" : "text-blue-700"
            }`}
          >
            {t("feedback.infoTitle") || "Your feedback matters"}
          </p>
          <p
            className={`text-xs mt-1 ${
              isDark ? "text-blue-200/70" : "text-blue-600"
            }`}
          >
            {t("feedback.infoDesc") ||
              `We read every suggestion and use your feedback to make Daily Diary MZM better. We'll respond to your email at ${formData.email} within 24-48 hours.`}
          </p>
        </div>
      </div>

      {/* Submit Button */}
      <Button
        type="submit"
        disabled={loading}
        className="w-full"
        size="lg"
      >
        {loading ? (
          <>
            <div className="w-4 h-4 border-2 border-transparent border-t-current rounded-full animate-spin me-2" />
            {t("common.sending") || "Sending..."}
          </>
        ) : (
          <>
            <Send className="w-4 h-4 me-2" />
            {t("feedback.submit") || "Send Feedback"}
          </>
        )}
      </Button>
    </form>
  );
}
