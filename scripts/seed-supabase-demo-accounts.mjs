import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";

const configUrl = new URL(
  "../src/modules/authentication/demo-accounts.json",
  import.meta.url,
);
const { password, accounts } = JSON.parse(await readFile(configUrl, "utf8"));

if (process.argv.includes("--dry-run")) {
  console.log("Demo account seed plan (no Supabase connection made):");
  for (const account of accounts) {
    console.log(`- ${account.role}: ${account.email}`);
  }
  process.exit(0);
}

if (process.env.QUESTLEARN_ALLOW_DEMO_ACCOUNT_PROVISIONING !== "true") {
  throw new Error(
    "Set QUESTLEARN_ALLOW_DEMO_ACCOUNT_PROVISIONING=true to explicitly enable demo account provisioning.",
  );
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.",
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(email) {
  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) throw new Error(`Could not inspect Auth users: ${error.message}`);

    const match = data.users.find(
      (user) => user.email?.toLowerCase() === email.toLowerCase(),
    );
    if (match) return match;
    if (data.users.length < perPage) return null;
  }
}

for (const account of accounts) {
  const existingUser = await findUserByEmail(account.email);
  const { data, error } = existingUser
    ? await supabase.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        user_metadata: { full_name: account.fullName },
      })
    : await supabase.auth.admin.createUser({
        email: account.email,
        password,
        email_confirm: true,
        user_metadata: { full_name: account.fullName },
      });

  if (error || !data.user) {
    throw new Error(
      `Could not provision ${account.role} demo account: ${error?.message ?? "no user returned"}`,
    );
  }

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: data.user.id,
      email: account.email,
      full_name: account.fullName,
      role: account.role,
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (profileError) {
    throw new Error(
      `Auth user was prepared for ${account.role}, but its profile could not be set: ${profileError.message}`,
    );
  }

  console.log(`Provisioned ${account.role} demo account: ${account.email}`);
}

console.log("Demo accounts are ready. Keep them on an isolated test project.");
