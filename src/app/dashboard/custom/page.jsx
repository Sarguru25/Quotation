"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function CustomPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/selection");
  }, [router]);

  return null;
}
