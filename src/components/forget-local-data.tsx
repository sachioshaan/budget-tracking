"use client";

import { useEffect } from "react";

/** On the sign-in page, drop the cached account and category list left on this device. Unsent offline entries are kept. */
export function ForgetLocalData() {
  useEffect(() => {
    try { localStorage.removeItem("bt-offline-data"); } catch { /* ignore */ }
  }, []);
  return null;
}
