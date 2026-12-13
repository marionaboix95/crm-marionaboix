-- Seguridad (13 dic 2026): las funciones SECURITY DEFINER no se pueden llamar sin sesion.
-- alta_miembro_desde_auth solo la usa el disparador de auth.users: nadie necesita EXECUTE.
-- contacto_visible, es_admin y es_miembro las usan las politicas RLS de "authenticated".
revoke execute on function public.alta_miembro_desde_auth() from public, anon, authenticated;
revoke execute on function public.contacto_visible(text) from public, anon;
revoke execute on function public.es_admin() from public, anon;
revoke execute on function public.es_miembro() from public, anon;
grant execute on function public.contacto_visible(text), public.es_admin(), public.es_miembro() to authenticated;
