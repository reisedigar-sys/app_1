-- 020 — O e-mail do tutor acompanha o e-mail de acesso.
-- `tutor.email` é uma cópia de `auth.users.email` gravada em `salvar_perfil_tutor`. Com a troca de e-mail na conta
-- (Seus dados / Configurar), a cópia passa a ser atualizada quando o Supabase confirma a troca.

create function app.tutor_email_da_conta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tutor set email = new.email where user_id = new.id and email is distinct from new.email;
  return null;
end $$;

revoke all on function app.tutor_email_da_conta() from public, anon, authenticated;

create trigger tutor_email_da_conta
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function app.tutor_email_da_conta();

-- Cópias que já estavam diferentes (não há como trocar o e-mail pelo app antes desta migração, mas o painel do
-- Supabase permite).
update public.tutor t set email = u.email from auth.users u where u.id = t.user_id and t.email is distinct from u.email;
