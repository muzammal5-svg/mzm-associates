import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!accessToken) return failure("Sign in to verify and delete this account.", 401);
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Account deletion requires Supabase URL, anon key, and server service-role key.");
    return failure("Account deletion is temporarily unavailable. Please contact support.", 503);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
  const user = authData.user;
  if (authError || !user) return failure("Your sign-in has expired. Sign in again to continue.", 401);

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("firm_id, is_owner, photo_url")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Account deletion profile lookup failed:", profileError.message);
    return failure("Unable to verify this account's firm. Please try again.", 500);
  }

  const firmId = profile?.firm_id;
  const isSoleOwner = Boolean(profile?.is_owner && firmId);
  if (isSoleOwner && firmId) {
    const { count, error: memberError } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("firm_id", firmId);
    if (memberError) {
      console.error("Account deletion membership check failed:", memberError.message);
      return failure("Unable to verify firm membership. Please try again.", 500);
    }
    if ((count ?? 0) > 1) {
      return failure(
        "This account owns a firm with other members. Remove or transfer those member accounts before deleting the firm owner account.",
        409
      );
    }
  }

  // Capture files before the SQL cleanup removes their database references.
  // The firm id comes only from the authenticated user's own profile.
  if (isSoleOwner && firmId) {
    const [{ data: documents, error: documentsError }, { data: payments, error: paymentsError }] = await Promise.all([
      admin.from("documents").select("file_path").eq("firm_id", firmId),
      admin.from("payments").select("slip_path").eq("firm_id", firmId).not("slip_path", "is", null),
    ]);
    if (documentsError || paymentsError) {
      console.error("Account deletion file lookup failed:", documentsError?.message, paymentsError?.message);
      return failure("Unable to prepare firm file deletion. Please try again.", 500);
    }

    const documentPaths = (documents ?? []).map((row) => row.file_path).filter(Boolean);
    const paymentPaths = (payments ?? []).map((row) => row.slip_path).filter(Boolean) as string[];
    const avatarPaths: string[] = [];
    const { data: avatars, error: avatarError } = await admin.storage.from("avatars").list(user.id, { limit: 1000 });
    if (avatarError) {
      console.error("Account deletion avatar lookup failed:", avatarError.message);
      return failure("Unable to prepare profile photo deletion. Please try again.", 500);
    }
    for (const avatar of avatars ?? []) avatarPaths.push(`${user.id}/${avatar.name}`);

    for (const [bucket, paths] of [
      ["documents", documentPaths],
      ["payment-slips", paymentPaths],
      ["avatars", avatarPaths],
    ] as const) {
      for (let offset = 0; offset < paths.length; offset += 100) {
        const { error } = await admin.storage.from(bucket).remove(paths.slice(offset, offset + 100));
        if (error) {
          console.error(`Account deletion storage cleanup failed (${bucket}):`, error.message);
          return failure("Unable to safely remove stored account files. Please try again.", 500);
        }
      }
    }
  } else if (profile?.photo_url) {
    // Individual members may remove only their own avatar; firm documents and billing data remain with the firm.
    const { data: avatars, error: avatarError } = await admin.storage.from("avatars").list(user.id, { limit: 1000 });
    if (avatarError) {
      console.error("Account deletion avatar lookup failed:", avatarError.message);
      return failure("Unable to prepare profile photo deletion. Please try again.", 500);
    }
    const paths = (avatars ?? []).map((avatar) => `${user.id}/${avatar.name}`);
    if (paths.length) {
      const { error } = await admin.storage.from("avatars").remove(paths);
      if (error) {
        console.error("Account deletion avatar cleanup failed:", error.message);
        return failure("Unable to safely remove the profile photo. Please try again.", 500);
      }
    }
  }

  // Run the existing user-scoped RPC so its RLS identity and owner/member checks remain authoritative.
  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { error: cleanupError } = await userClient.rpc("delete_own_account");
  if (cleanupError) {
    console.error("Account deletion database cleanup failed:", cleanupError.message);
    return failure(cleanupError.message, 409);
  }

  // Auth identity deletion requires the service role and is deliberately performed server-side.
  const { error: deleteAuthError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteAuthError) {
    console.error("Account deletion Auth removal failed:", deleteAuthError.message);
    return failure("Account records were removed, but final sign-in removal failed. Contact support to complete deletion.", 500);
  }

  return NextResponse.json({ success: true });
}
