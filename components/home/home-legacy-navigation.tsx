"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { isLegacyHomeArchive } from "@/lib/project-discovery";

export function HomeLegacyNavigation() {
  const router = useRouter();

  useEffect(() => {
    const { search, hash } = window.location;
    const params = new URLSearchParams(search);
    if (!isLegacyHomeArchive(params) && hash !== "#projects") return;
    router.replace(`/projects${search}${hash || (params.has("project") ? "" : "#projects")}`);
  }, [router]);

  return null;
}
