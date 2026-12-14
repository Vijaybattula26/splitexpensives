import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Workspace } from "@/components/splitsmart/workspace";
import { routeHead } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
export const Route = createFileRoute("/")({
  head: () => routeHead("Shared expenses, made simple"),
  component: Index,
});
function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);
  return <Workspace />;
}
