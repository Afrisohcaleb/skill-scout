// @ts-ignore Supabase Edge Functions resolve npm specifiers in the Deno runtime.
import { createClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !anonKey || !serviceRoleKey) {
  throw new Error("Admin user management function is missing Supabase secrets.");
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse(401, { error: "Authentication is required." });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const {
    data: { user: caller },
    error: userError,
  } = await callerClient.auth.getUser();
  if (userError || !caller) {
    return jsonResponse(401, { error: "Authentication is invalid." });
  }

  const { data: adminRecord, error: adminCheckError } = await adminClient
    .from("provider_admins")
    .select("user_id")
    .eq("user_id", caller.id)
    .maybeSingle();
  if (adminCheckError || !adminRecord) {
    return jsonResponse(403, { error: "Administrator access is required." });
  }

  let input: {
    action?: unknown;
    query?: unknown;
    page?: unknown;
    userId?: unknown;
    status?: unknown;
  };
  try {
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(400, { error: "Request body must be an object." });
    }
    input = body as typeof input;
  } catch {
    return jsonResponse(400, { error: "Request body must be valid JSON." });
  }

  if (input.action === "list_users") {
    const query =
      typeof input.query === "string" ? input.query.trim().toLowerCase() : "";
    const requestedPage =
      typeof input.page === "number" && Number.isInteger(input.page)
        ? Math.max(input.page, 1)
        : 1;
    const users: Array<Record<string, unknown>> = [];
    let page = query ? 1 : requestedPage;
    const pageSize = 100;
    const matchingUsersNeeded = requestedPage * pageSize + 1;

    while (true) {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page,
        perPage: pageSize,
      });
      if (error) {
        return jsonResponse(502, { error: "Users could not be loaded." });
      }

      for (const user of data.users) {
        const fullName = user.user_metadata?.full_name;
        const matches =
          !query ||
          user.email?.toLowerCase().includes(query) ||
          (typeof fullName === "string" &&
            fullName.toLowerCase().includes(query));
        if (matches) {
          users.push({
            id: user.id,
            email: user.email ?? null,
            full_name: typeof fullName === "string" ? fullName : null,
            created_at: user.created_at,
            banned_until: user.banned_until ?? null,
          });
        }
      }

      if (data.users.length < pageSize) {
        break;
      }
      if (!query && users.length >= pageSize) {
        break;
      }
      if (query && users.length >= matchingUsersNeeded) {
        break;
      }
      page += 1;
    }

    const startIndex = query ? (requestedPage - 1) * pageSize : 0;
    const displayedUsers = users.slice(startIndex, startIndex + pageSize);
    const hasMore = query
      ? users.length > requestedPage * pageSize
      : users.length === pageSize;
    const userIds = displayedUsers.map((user) => user.id as string);
    const [{ data: roleRows, error: rolesError }, { data: admins, error: adminsError }] =
      await Promise.all([
        adminClient
          .from("user_roles")
          .select("user_id, role")
          .in("user_id", userIds),
        adminClient
          .from("provider_admins")
          .select("user_id")
          .in("user_id", userIds),
      ]);
    if (rolesError || adminsError) {
      return jsonResponse(502, { error: "User roles could not be loaded." });
    }

    const rolesByUser = new Map<string, string[]>();
    for (const row of roleRows ?? []) {
      const roles = rolesByUser.get(row.user_id) ?? [];
      roles.push(row.role);
      rolesByUser.set(row.user_id, roles);
    }
    for (const row of admins ?? []) {
      const roles = rolesByUser.get(row.user_id) ?? [];
      roles.push("admin");
      rolesByUser.set(row.user_id, roles);
    }

    return jsonResponse(200, {
      users: displayedUsers.map((user) => ({
        ...user,
        roles: rolesByUser.get(user.id as string) ?? [],
      })),
      hasMore,
    });
  }

  if (input.action === "update_user_status") {
    if (
      typeof input.userId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.userId
      ) ||
      (input.status !== "suspended" && input.status !== "active")
    ) {
      return jsonResponse(400, { error: "User and account status are required." });
    }
    if (input.userId === caller.id) {
      return jsonResponse(400, { error: "You cannot suspend your own account." });
    }

    const { data: targetAdmin, error: targetAdminError } = await adminClient
      .from("provider_admins")
      .select("user_id")
      .eq("user_id", input.userId)
      .maybeSingle();
    if (targetAdminError) {
      return jsonResponse(502, { error: "Account status could not be checked." });
    }
    if (targetAdmin && input.status === "suspended") {
      return jsonResponse(403, {
        error: "Administrator accounts cannot be suspended from this screen.",
      });
    }

    const { error } = await adminClient.auth.admin.updateUserById(
      input.userId,
      {
        ban_duration: input.status === "suspended" ? "876000h" : "none",
      }
    );
    if (error) {
      return jsonResponse(502, { error: "Account status could not be updated." });
    }
    return jsonResponse(200, { status: input.status });
  }

  return jsonResponse(400, { error: "Unsupported admin action." });
});
