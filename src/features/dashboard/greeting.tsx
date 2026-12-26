"use client";

import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  const timer = setInterval(notify, 60_000);
  return () => clearInterval(timer);
};
const current = () => {
  const hour = new Date().getHours();
  return hour < 5 || hour >= 18 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon";
};

/** Uses the visitor's clock, which the server does not know. */
export function Greeting({ name }: { name: string }) {
  const greeting = useSyncExternalStore(subscribe, current, () => "Welcome back");
  return `${greeting}, ${name}`;
}
