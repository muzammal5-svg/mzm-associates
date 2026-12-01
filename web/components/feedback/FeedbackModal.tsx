"use client";

import { useTranslation } from "react-i18next";
import { Lightbulb } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <div className="flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-gold" />
          <span>{t("feedback.title") || "Send Feedback"}</span>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-navy-600">
          {t("feedback.modalDescription") ||
            "Help us improve Daily Diary MZM by sharing your feedback, suggestions, or reporting issues."}
        </p>
        <FeedbackForm variant="light" onSuccess={onClose} />
      </div>
    </Modal>
  );
}
