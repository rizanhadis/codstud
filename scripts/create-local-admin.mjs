#!/usr/bin/env node
// scripts/create-local-admin.mjs
// Membuat / memperbarui akun admin pada PostgreSQL lokal (auth.users + public.admin_users).
// Penggunaan: node scripts/create-local-admin.mjs <email> <password> "<Nama Lengkap>"

import crypto from "crypto";
import { Pool } from "pg";

const email = (process.argv[2] || "admin@codstud.id").trim().toLowerCase();
const password = process.argv[3] || "CodStudAdmin2026!";
const fullName = process.argv[4] || "Admin CodStud";

const databaseUrl = process.env.DATABASE_URL || "postgresql://huanxin@localhost:5432/codstud";
const salt = crypto.randomBytes(16).toString("hex");
const hash = `scrypt$${salt}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;

const pool = new Pool({ connectionString: databaseUrl });

try {
  const existing = await pool.query("SELECT id FROM auth.users WHERE lower(email) = $1", [email]);
  let userId;
  if (existing.rows.length > 0) {
    userId = existing.rows[0].id;
    await pool.query("UPDATE auth.users SET encrypted_password = $1 WHERE id = $2", [hash, userId]);
  } else {
    const inserted = await pool.query(
      "INSERT INTO auth.users (email, encrypted_password) VALUES ($1, $2) RETURNING id",
      [email, hash]
    );
    userId = inserted.rows[0].id;
  }

  await pool.query(
    `INSERT INTO public.admin_users (id, email, full_name, role, is_active)
     VALUES ($1, $2, $3, 'owner', true)
     ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, full_name = EXCLUDED.full_name, is_active = true`,
    [userId, email, fullName]
  );

  console.log(`Admin siap digunakan: ${email} (id: ${userId})`);
} finally {
  await pool.end();
}
