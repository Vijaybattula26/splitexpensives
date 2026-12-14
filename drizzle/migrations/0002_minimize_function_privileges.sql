REVOKE EXECUTE ON FUNCTION public.create_profile() FROM PUBLIC,anon,authenticated,service_role;
ALTER FUNCTION public.group_balances(uuid) SECURITY INVOKER;
ALTER FUNCTION public.simplify_debts(uuid) SECURITY INVOKER;