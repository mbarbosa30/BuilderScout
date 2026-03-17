import bcrypt from "bcryptjs";
import pg from "pg";

async function main() {
  const email = process.env.ADMIN_SEED_EMAIL;
  const password = process.env.ADMIN_SEED_PASSWORD;

  if (!email || !password) {
    console.error("Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD environment variables.");
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.rows.length > 0) {
    console.log("Admin user already exists:", existing.rows[0].id);
    await pool.end();
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    "INSERT INTO users (id, email, password, first_name, role, is_admin) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5) RETURNING id, email",
    [email, hash, email.split("@")[0], "admin", true]
  );
  console.log("Created admin user:", result.rows[0]);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
