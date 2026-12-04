import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import type { Database } from "@/types/supabase";

function getSupabaseClient(accessToken: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return null;

  return createClient<Database>(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

function getEmailTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    console.warn("Email credentials not configured. Feedback will be saved but not emailed.");
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid feedback data." }, { status: 400 });
    }
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid feedback data." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (
      (input.subject !== undefined && typeof input.subject !== "string")
      || (input.message !== undefined && typeof input.message !== "string")
      || (input.suggestions !== undefined && typeof input.suggestions !== "string")
    ) {
      return NextResponse.json({ error: "Feedback fields must be text." }, { status: 400 });
    }
    const subject = typeof input.subject === "string" ? input.subject.trim() : "";
    const message = typeof input.message === "string" ? input.message.trim() : "";
    const suggestions = typeof input.suggestions === "string" ? input.suggestions.trim() : "";
    if (
      subject.length > 160
      || /[\r\n]/.test(subject)
      || message.length < 1
      || message.length > 10000
      || suggestions.length > 10000
    ) {
      return NextResponse.json(
        { error: "Enter a message up to 10,000 characters and a subject up to 160 characters." },
        { status: 400 }
      );
    }

    const authorization = request.headers.get("authorization") ?? "";
    const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) {
      return NextResponse.json({ error: "Sign in to submit feedback." }, { status: 401 });
    }

    const supabase = getSupabaseClient(accessToken);
    if (!supabase) {
      console.error("Feedback submission requires Supabase URL and anon key.");
      return NextResponse.json({ error: "Feedback submission is temporarily unavailable." }, { status: 503 });
    }
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return NextResponse.json({ error: "Sign in to submit feedback." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, firm_id, full_name, email")
      .eq("id", authData.user.id)
      .single();
    if (profileError || !profile) {
      console.error("Feedback profile lookup failed:", profileError?.message);
      return NextResponse.json({ error: "A registered firm profile is required." }, { status: 403 });
    }
    if (!profile.firm_id) {
      return NextResponse.json({ error: "A registered firm is required to submit feedback." }, { status: 403 });
    }
    const email = profile.email ?? authData.user.email ?? "";

    const { data: firm, error: firmError } = await supabase
      .from("firms")
      .select("name")
      .eq("id", profile.firm_id)
      .single();
    if (firmError || !firm) {
      console.error("Feedback firm lookup failed:", firmError?.message);
      return NextResponse.json({ error: "The registered firm could not be verified." }, { status: 403 });
    }

    const storedSubject = subject || "Feedback";
    const { data: feedback, error: dbError } = await supabase
      .from("feedback")
      .insert([
        {
          user_id: authData.user.id,
          firm_id: profile.firm_id,
          name: profile.full_name,
          email,
          subject: storedSubject,
          message,
          suggestions: suggestions || null,
        },
      ])
      .select()
      .single();

    if (dbError) {
      console.error("Feedback insert failed:", dbError.code, dbError.message);
      const schemaIsOutdated = ["42703", "42P01", "PGRST204", "PGRST205"].includes(dbError.code);
      if (schemaIsOutdated) {
        return NextResponse.json(
          { error: "The feedback database needs its latest migration. Apply 20261204000000_feedback_replies.sql in Supabase, then retry." },
          { status: 503 }
        );
      }
      if (dbError.code === "42501") {
        return NextResponse.json(
          { error: "The feedback database policy blocked this submission. Apply or verify 20261204000000_feedback_replies.sql in Supabase." },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: "Failed to save feedback" },
        { status: 500 }
      );
    }

    const transporter = getEmailTransporter();
    if (transporter) {
      try {
        if (email) {
          await transporter.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: email,
            subject: "Thank you for your feedback - Daily Diary MZM",
            html: `
              <h2>Thank you for your feedback!</h2>
              <p>Dear ${escapeHtml(profile.full_name)},</p>
              <p>We have received your feedback and appreciate your suggestions to improve Daily Diary MZM.</p>
              <div style="background-color: #f5f5f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <p><strong>Subject:</strong> ${escapeHtml(storedSubject)}</p>
                <p><strong>Your Message:</strong></p>
                <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
                ${suggestions ? `<p><strong>Suggestions:</strong></p><p>${escapeHtml(suggestions).replace(/\n/g, "<br>")}</p>` : ""}
              </div>
              <p>Our team will review your feedback and get back to you within 24-48 hours if a response is needed.</p>
              <p>Best regards,<br>Daily Diary MZM Team</p>
            `,
          });
        }

        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: process.env.FEEDBACK_EMAIL || "dailydiary.mzm@gmail.com",
          subject: `New Feedback: ${storedSubject}`,
          html: `
            <h2>New Feedback Submission</h2>
            <p><strong>From:</strong> ${escapeHtml(profile.full_name)} (${escapeHtml(email)})</p>
            <p><strong>Firm:</strong> ${escapeHtml(firm.name)}</p>
            <p><strong>Subject:</strong> ${escapeHtml(storedSubject)}</p>
            <p><strong>Message:</strong></p>
            <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
            ${suggestions ? `<p><strong>Suggestions:</strong></p><p>${escapeHtml(suggestions).replace(/\n/g, "<br>")}</p>` : ""}
            <p><strong>Feedback ID:</strong> ${feedback.id}</p>
            <p><strong>User ID:</strong> ${authData.user.id}</p>
            <p><strong>Submitted at:</strong> ${new Date().toLocaleString()}</p>
          `,
        });
      } catch (emailError) {
        console.error("Email sending error:", emailError);
        // Don't fail the request if email fails - feedback is already saved
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Feedback submitted successfully",
        feedbackId: feedback.id,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Feedback submission error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
