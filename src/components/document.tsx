import type { ReactNode } from "react";
import "@/app/globals.css";
import { cn } from "@/utils/cn";

/** The html shell shared by every root layout. */
export const Document = ({ children, theme = "light", className }: { children: ReactNode; theme?: "light" | "dark" | "system"; className?: string }) => (
  <html lang="en" data-theme={theme}>
    <body className={cn("min-h-dvh", className)}>{children}</body>
  </html>
);
