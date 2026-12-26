"use client";

import { RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { RankedBars } from "../analytics/charts";
import { demoChanges, useDemo } from "./store";

const Prompt = ({ children }: { children: string }) => (
  <div className="flex flex-col items-start gap-4">
    <p className="text-ink-2">{children}</p>
    <a href="#demo" className={buttonClass()}>
      Go to the demo
    </a>
  </div>
);

/** The visitor's own edits from the demo, described the way version history describes them. */
export function ChangeLog() {
  const state = useDemo();
  const changes = useMemo(() => demoChanges(state), [state]);
  return (
    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
        <h3 className="font-semibold">Your version of the demo</h3>
        {changes.length > 0 && (
          <Button size="sm" onClick={state.reset}>
            <RotateCcw />
            Restore the original
          </Button>
        )}
      </div>
      {changes.length ? (
        <ul className="grid gap-2 border-l-2 border-accent pl-4">
          {changes.slice(0, 7).map((change) => (
            <li key={change}>{change}</li>
          ))}
          {changes.length > 7 && <li className="text-ink-3">and {changes.length - 7} more</li>}
        </ul>
      ) : (
        <Prompt>Change something in the demo and it is listed here, exactly as your team would see it.</Prompt>
      )}
    </div>
  );
}

/** Counts from this visit only. Nothing is sent anywhere. */
export function SessionAnalytics() {
  const { picks, changes } = useDemo();
  const items = Object.entries(picks)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  return (
    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      {changes ? (
        <>
          <p className="text-ink-2">Changes you made on this page</p>
          <p className="heading mt-1 mb-6 text-4xl leading-none">{changes}</p>
          <RankedBars title="Materials you tried" items={items} empty="Pick a material in the demo to see it here." />
          <p className="mt-6 text-xs text-ink-3">Counted in your browser and not sent to us.</p>
        </>
      ) : (
        <>
          <h3 className="mb-4 font-semibold">Your own session</h3>
          <Prompt>There is nothing to count yet. Try a few materials in the demo and this panel fills with what you did.</Prompt>
        </>
      )}
    </div>
  );
}
