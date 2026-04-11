import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { TitleBusiness } from "@/lib/titleServices";

export const useTitleProviders = () => {
  const [titleProviders, setTitleProviders] = useState<TitleBusiness[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const fetchProviders = async () => {
      setLoading(true);

      const { data, error } = await supabase
        .from("businesses")
        .select("id, name, phone, street_address, city, state")
        .in("type", ["title_service", "title_company"])
        .order("name", { ascending: true });

      if (!active) return;

      setTitleProviders(error ? [] : data || []);
      setLoading(false);
    };

    fetchProviders();

    return () => {
      active = false;
    };
  }, []);

  return { titleProviders, loading };
};