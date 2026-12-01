"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Mail, ShieldAlert, Trash2 } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { supabase } from "@/lib/supabase/client";

export default function DeleteAccountPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [deletionComplete, setDeletionComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function sendVerificationCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      setCodeSent(true);
      setMessage("A verification code was sent to the registered email address, if an account exists.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to send a verification code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      if (verifyError) throw verifyError;
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("The verification did not create a sign-in session. Request a new code and try again.");

      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Account deletion could not be completed.");

      setDeletionComplete(true);
      await supabase.auth.signOut();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Account deletion could not be completed. Please contact support.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <MarketingShell>
      <div className="min-h-dvh bg-mesh-surface px-4 py-12 sm:px-6 md:py-20">
        <div className="mx-auto max-w-3xl">
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-navy">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to Home
          </Link>

          <main className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-10">
            <header className="border-b border-slate-100 pb-6">
              <div className="flex items-center gap-2 text-rose-600">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-[0.18em]">MZM Daily Diary</span>
              </div>
              <h1 className="mt-3 text-3xl font-bold text-navy">Account &amp; Data Deletion</h1>
              <p className="mt-2 text-sm text-slate-600">Verify the email address on your account to permanently delete it.</p>
            </header>

            <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">
              <section className="rounded-xl border border-rose-100 bg-rose-50/50 p-4">
                <h2 className="flex items-center gap-2 font-semibold text-rose-800">
                  <ShieldAlert className="h-4 w-4" /> What deletion removes
                </h2>
                <p className="mt-2 text-xs text-slate-700">
                  Deletion removes the verified sign-in identity, profile, notification/device registrations, and the account&apos;s applicable records. If you are the sole owner of a firm, its cases, clients, hearings, documents, billing records, and uploaded payment slips are also deleted. A firm owner must first remove or transfer other firm members. Deleting an individual member account leaves shared firm records with the firm.
                </p>
              </section>

              <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
                <p className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" /> Permanent and irreversible</p>
                <p className="mt-1">Once confirmed, deleted records and uploaded files cannot be restored. Request deletion only if you are authorized to delete this account and, where applicable, the firm&apos;s data.</p>
              </section>

              {deletionComplete ? (
                <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
                  <h2 className="mt-2 font-semibold text-emerald-900">Account deleted</h2>
                  <p className="mt-1 text-xs text-emerald-800">Your account and applicable associated data have been permanently deleted.</p>
                </div>
              ) : (
                <form onSubmit={codeSent ? verifyAndDelete : sendVerificationCode} className="space-y-4">
                  <div>
                    <label htmlFor="deletion-email" className="block text-xs font-semibold text-navy">Registered email address</label>
                    <input
                      id="deletion-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      disabled={codeSent || busy}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold disabled:bg-slate-100"
                    />
                  </div>

                  {codeSent && (
                    <div>
                      <label htmlFor="deletion-code" className="block text-xs font-semibold text-navy">Email verification code</label>
                      <input
                        id="deletion-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        required
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
                      />
                    </div>
                  )}

                  {message && <p role="status" className="text-xs text-slate-700">{message}</p>}

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
                  >
                    {codeSent ? <Trash2 className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                    {busy ? "Please wait…" : codeSent ? "Verify & permanently delete account" : "Email me a verification code"}
                  </button>
                  {codeSent && (
                    <button type="button" disabled={busy} onClick={() => { setCodeSent(false); setCode(""); setMessage(""); }} className="w-full text-xs font-medium text-navy underline">
                      Use a different email address
                    </button>
                  )}
                </form>
              )}

              <p className="border-t border-slate-100 pt-4 text-xs text-slate-600">
                If you cannot access the account email, contact <a className="font-semibold text-navy underline" href="mailto:admin@mzm.pk?subject=Account%20Deletion%20Request">admin@mzm.pk</a> from the registered address so support can verify your identity.
              </p>
            </div>
          </main>
        </div>
      </div>
    </MarketingShell>
  );
}
