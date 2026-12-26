"use client";

import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { useCopy } from "@/hooks/use-copy";
import { cn } from "@/utils/cn";
import { Button, type ButtonStyle } from "./button";

export function CopyButton({ text, children = "Copy", className, ...style }: { text: string; children?: ReactNode; className?: string } & ButtonStyle) {
  const [copied, copy] = useCopy();
  return (
    <Button className={className} {...style} onClick={() => copy(text)} aria-live="polite">
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : children}
    </Button>
  );
}

export function CodeBlock({ code, label, className }: { code: string; label: string; className?: string }) {
  return (
    <div className={cn("relative rounded-md border border-line bg-sunken", className)}>
      <pre tabIndex={0} aria-label={label} className="scroll-thin overflow-x-auto p-3 pr-24 text-xs leading-relaxed whitespace-pre text-ink">
        <code>{code}</code>
      </pre>
      <CopyButton text={code} size="sm" className="absolute top-2 right-2" />
    </div>
  );
}
