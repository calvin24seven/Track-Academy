-- Edge Functions use their built-in service key to read Vault configuration.
-- No secret values live in migrations or the repository.
create function public.urn_server_secrets() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  return jsonb_build_object(
    'turnstile_secret',(select decrypted_secret from vault.decrypted_secrets where name='urn_turnstile_secret'),
    'ip_hash_salt',(select decrypted_secret from vault.decrypted_secrets where name='urn_ip_hash_salt'),
    'worker_secret',(select decrypted_secret from vault.decrypted_secrets where name='urn_worker_secret'));
end $$;
revoke all on function public.urn_server_secrets() from public, anon, authenticated;
grant execute on function public.urn_server_secrets() to service_role;
