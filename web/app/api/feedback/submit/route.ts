import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";

// Initialize Supabase client
async function getSupabaseClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Handle cookie setting errors
          }
        },
      },
    }
  );
}

// Initialize email transporter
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

export async function POST(request: NextRequest) {
  try {
    // Get the request body
    const body = await request.json();
    const { name, email, subject, message, suggestions } = body;

    // Validate required fields
    if (!name || !email || !subject || !message) {
      return NextResponse.json(
        { error: "Missing required fields: name, email, subject, message" },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Invalid email address" },
        { status: 400 }
      );
    }

    // Get Supabase client
    const supabase = await getSupabaseClient();

    // Get current user session
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const userId = session?.user?.id || null;

    // Insert feedback into database
    const { data: feedback, error: dbError } = await supabase
      .from("feedback")
      .insert([
        {
          user_id: userId,
          name,
          email,
          subject,
          message,
          suggestions: suggestions || null,
        },
      ])
      .select()
      .single();

    if (dbError) {
      console.error("Database error:", dbError);
      return NextResponse.json(
        { error: "Failed to save feedback" },
        { status: 500 }
      );
    }

    // Send email notification to admin and user
    const transporter = getEmailTransporter();
    if (transporter) {
      try {
        // Email to user (confirmation)
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: email,
          subject: "Thank you for your feedback - Daily Diary MZM",
          html: `
            <h2>Thank you for your feedback!</h2>
            <p>Dear ${name},</p>
            <p>We have received your feedback and appreciate your suggestions to improve Daily Diary MZM.</p>
            <div style="background-color: #f5f5f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <p><strong>Subject:</strong> ${subject}</p>
              <p><strong>Your Message:</strong></p>
              <p>${message.replace(/\n/g, "<br>")}</p>
              ${suggestions ? `<p><strong>Suggestions:</strong></p><p>${suggestions.replace(/\n/g, "<br>")}</p>` : ""}
            </div>
            <p>Our team will review your feedback and get back to you within 24-48 hours if a response is needed.</p>
            <p>Best regards,<br>Daily Diary MZM Team</p>
          `,
        });

        // Email to admin (notification)
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: process.env.FEEDBACK_EMAIL || "dailydiary.mzm@gmail.com",
          subject: `New Feedback: ${subject}`,
          html: `
            <h2>New Feedback Submission</h2>
            <p><strong>From:</strong> ${name} (${email})</p>
            <p><strong>Subject:</strong> ${subject}</p>
            <p><strong>Message:</strong></p>
            <p>${message.replace(/\n/g, "<br>")}</p>
            ${suggestions ? `<p><strong>Suggestions:</strong></p><p>${suggestions.replace(/\n/g, "<br>")}</p>` : ""}
            <p><strong>Feedback ID:</strong> ${feedback.id}</p>
            <p><strong>User ID:</strong> ${userId || "Anonymous"}</p>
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
