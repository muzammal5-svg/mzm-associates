"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import {
  User,
  Globe,
  Info,
  ChevronRight,
  Scale,
  Tag,
  Shield,
  BellRing,
  AlertTriangle,
  Trash2,
  CreditCard,
  MessageSquare,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { RouteGuard } from "@/components/shared/RouteGuard";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { LangSwitcher } from "@/components/shared/LangSwitcher";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useAuth } from "@/providers/AuthProvider";
import { useSubscriptionAccess } from "@/hooks/useSubscriptionAccess";
import { supabase } from "@/lib/supabase/client";

function SettingsPage() {
  const { t } = useTranslation();
  const { isAdminOrAbove } = useRoleGuard();
  const { signOut } = useAuth();
  const { status } = useSubscriptionAccess();
  const router = useRouter();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    if (deleteInput !== "DELETE") return;
    setIsDeleting(true);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Sign in again before deleting this account.");
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("common.error"));
      toast.success(t("settings.deleteSuccess"));
      await signOut();
      router.replace("/");
    } catch (err: any) {
      toast.error(err.message || t("common.error"));
      setIsDeleting(false);
    }
  };

  return (
    <AppShell pageTitle={t("settings.title")} showBack>
      <div className="max-w-xl mx-auto space-y-5">
        {/* Account */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-500 mb-2 px-1">
            {t("settings.account")}
          </p>
          <Card padding="none" className="divide-y divide-border">
            <Link
              href="/profile"
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
            >
              <User className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              <span className="flex-1 text-sm font-semibold text-navy">{t("profile.title")}</span>
              <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
            </Link>
            <Link
              href="/billing"
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
            >
              <CreditCard className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              <span className="flex-1 text-sm font-semibold text-navy">{t("billing.title")}</span>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    status === "active" ? "success"
                    : status === "trialing" ? "gold"
                    : status === "grace" ? "warning"
                    : "danger"
                  }
                  size="sm"
                  dot
                >
                  {status.toUpperCase()}
                </Badge>
                <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              </div>
            </Link>
            <Link
              href="/feedback"
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
            >
              <MessageSquare className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              <span className="flex-1 text-sm font-semibold text-navy">Feedback</span>
              <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
            </Link>
            <Link
              href="/settings/notifications"
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
            >
              <BellRing className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              <span className="flex-1 text-sm font-semibold text-navy">
                {t("settings.notificationPreferences")}
              </span>
              <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
            </Link>
          </Card>
        </section>

        {/* Language */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-500 mb-2 px-1 flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 text-navy-400" /> {t("settings.language")}
          </p>
          <LangSwitcher />
        </section>

        {/* Admin config */}
        {isAdminOrAbove && (
          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-navy-500 mb-2 px-1 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-gold" /> {t("settings.adminConfig")}
            </p>
            <Card padding="none" className="divide-y divide-border">
              <Link
                href="/settings/case-types"
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
              >
                <Tag className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
                <span className="flex-1 text-sm font-semibold text-navy">{t("common.caseTypes")}</span>
                <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              </Link>
              <Link
                href="/settings/courts"
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 transition-colors group"
              >
                <Scale className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
                <span className="flex-1 text-sm font-semibold text-navy">{t("common.courts")}</span>
                <ChevronRight className="w-4 h-4 text-navy-400 group-hover:text-gold transition-colors" />
              </Link>
            </Card>
          </section>
        )}

        {/* About */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-500 mb-2 px-1 flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-navy-400" /> {t("settings.about")}
          </p>
          <Card>
            <p className="text-sm text-navy font-semibold">MZM & Associates</p>
            <p className="text-xs text-navy-500 mt-0.5">Case Management System v1.0.0</p>
            <p className="text-xs text-navy-400 mt-2">Next.js 14 · Supabase · Capacitor</p>
          </Card>
        </section>

        {/* Danger Zone: Google Play Account Deletion */}
        <section className="pt-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-danger mb-2 px-1 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> {t("settings.dangerZone")}
          </p>
          <Card className="border border-danger/30 bg-danger/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-danger">{t("settings.deleteAccount")}</p>
              <p className="text-xs text-muted mt-0.5">{t("settings.deleteAccountDesc")}</p>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setShowDeleteModal(true)}
              className="text-xs shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 me-1" />
              {t("settings.deleteAccount")}
            </Button>
          </Card>
        </section>
      </div>

      {/* Account Deletion Confirmation Modal */}
      {showDeleteModal && (
        <Modal
          open={showDeleteModal}
          onClose={() => {
            setShowDeleteModal(false);
            setDeleteInput("");
          }}
          title={t("settings.deleteConfirmTitle")}
        >
          <div className="space-y-4">
            <p className="text-xs text-muted leading-relaxed">
              {t("settings.deleteConfirmWarning")}
            </p>
            <Input
              label={t("settings.deleteConfirmPrompt")}
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              placeholder="DELETE"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteInput("");
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={deleteInput !== "DELETE" || isDeleting}
                onClick={handleDeleteAccount}
              >
                {isDeleting ? t("common.loading") : t("settings.deleteButton")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}

export default function SettingsRoute() {
  return (
    <RouteGuard>
      <SettingsPage />
    </RouteGuard>
  );
}
