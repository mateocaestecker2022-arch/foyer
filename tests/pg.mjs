// Vraie base Postgres en mémoire, avec le strict nécessaire de Supabase.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
export const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';
export async function base() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;
    insert into auth.users values ('${A}'),('${B}'),('${C}');`);
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  await db.exec(schema); await db.exec(schema); // relançable
  const en = (uid, sql, p = []) => db.transaction(async tx => {
    await tx.query(`select set_config('app.uid', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, p)).rows;
  });
  return { db, en };
}
