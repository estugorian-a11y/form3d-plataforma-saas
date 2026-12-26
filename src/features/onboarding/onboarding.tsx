"use client";

import { ArrowLeft, Check } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { FormError, Input } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { brand } from "@/lib/brand";
import { FOCUS_AREAS, FOCUS_TEMPLATE, type FocusArea } from "@/lib/focus";
import { cn } from "@/utils/cn";
import { createWorkspace } from "../workspace/actions";

const STEPS = ["Welcome", "Company", "Industry", "Products", "Workspace"] as const;
const LAST = STEPS.length - 1;
const INDUSTRIES = ["Furniture and interiors", "Construction and architecture", "Automotive", "Consumer goods", "Manufacturing", "Fashion and accessories", "Electronics", "Retail"];

export function Onboarding({ firstName, returning }: { firstName: string; returning: boolean }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [step, setStep] = useState(returning ? 1 : 0);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [focus, setFocus] = useState<FocusArea[]>([]);
  const [opening, setOpening] = useState(false);
  const { run, pending, error } = useAction(createWorkspace);

  const ready = step === 1 ? name.trim().length > 0 : step === 3 ? focus.length > 0 : true;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || pending || opening) return;
    if (step < LAST) return setStep(step + 1);
    const result = await run({ name, industry, focus });
    if (result) {
      setOpening(true);
      router.push(`/w/${result.data.slug}`);
    }
  };
  const toggle = (area: FocusArea) => setFocus((current) => (current.includes(area) ? current.filter((a) => a !== area) : [...current, area]));

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-6 py-6 sm:px-10">
        <Logo />
        <p className="tnum text-sm text-ink-3" aria-live="polite">
          Step {step + 1} of {STEPS.length}
        </p>
      </header>
      <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} className="h-0.5 bg-line">
        <div className="h-0.5 bg-accent transition-[width] duration-300 ease-out-soft" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>
      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <form onSubmit={submit} className="w-full max-w-xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={reduced ? false : { opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? undefined : { opacity: 0, x: -14 }} transition={{ duration: 0.16 }}>
              {step === 0 && (
                <Step title={`Welcome to ${brand.name}, ${firstName}`} text="Four short questions, then your workspace is ready. You can change every answer later." />
              )}
              {step === 1 && (
                <Step title="What is your company called?" text="This is the name of your workspace. Your team will see it.">
                  <Input aria-label="Company name" value={name} onChange={(event) => setName(event.target.value)} autoFocus maxLength={80} autoComplete="organization" className="h-12 px-4 text-lg" />
                </Step>
              )}
              {step === 2 && (
                <Step title="Which industry are you in?" text="Optional. Choose one or write your own.">
                  <Input aria-label="Company industry" value={industry} onChange={(event) => setIndustry(event.target.value)} autoFocus maxLength={80} className="h-12 px-4 text-lg" />
                  <div className="mt-4 flex flex-wrap gap-2">
                    {INDUSTRIES.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={industry === option}
                        onClick={() => setIndustry(option)}
                        className={cn("rounded-md border px-3 py-1.5 text-sm transition-colors", industry === option ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong hover:bg-sunken")}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </Step>
              )}
              {step === 3 && (
                <Step title="What do you want to create?" text="Choose any that apply. Matching templates will be shown first.">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {FOCUS_AREAS.map((area) => {
                      const selected = focus.includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggle(area)}
                          className={cn("relative flex flex-col overflow-hidden rounded-lg border bg-surface text-left transition-colors", selected ? "border-accent ring-1 ring-accent" : "border-line hover:border-line-strong")}
                        >
                          <Image src={`/templates/${FOCUS_TEMPLATE[area]}.webp`} alt="" width={280} height={210} className="aspect-4/3 w-full object-cover" />
                          <span className="flex flex-1 items-center px-2.5 py-2 text-sm font-medium">{area}</span>
                          {selected && (
                            <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-accent text-on-accent">
                              <Check className="size-3" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </Step>
              )}
              {step === 4 && (
                <Step title="Create your workspace" text="You will be its owner. Invite your team whenever you are ready.">
                  <dl className="divide-y divide-line border-y border-line text-base">
                    {[
                      ["Company", name],
                      ["Industry", industry || "Not specified"],
                      ["Products", focus.join(", ")],
                    ].map(([label, value]) => (
                      <div key={label} className="flex gap-6 py-3">
                        <dt className="w-24 shrink-0 text-ink-3">{label}</dt>
                        <dd className="min-w-0 break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </Step>
              )}
            </motion.div>
          </AnimatePresence>
          <div className="mt-6">
            <FormError>{error?.message}</FormError>
          </div>
          <div className="mt-6 flex items-center gap-2">
            {step > (returning ? 1 : 0) && (
              <Button variant="ghost" size="lg" onClick={() => setStep(step - 1)} className="text-sm">
                <ArrowLeft />
                Back
              </Button>
            )}
            <Button type="submit" size="lg" variant="primary" className="ml-auto text-sm" disabled={!ready} pending={pending || opening}>
              {step === 0 ? "Get started" : step === LAST ? "Create workspace" : "Continue"}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

const Step = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <>
    <h1 className="heading text-[1.75rem] leading-tight sm:text-[2rem]">{title}</h1>
    <p className="mt-2 text-base text-ink-2">{text}</p>
    {children && <div className="mt-7">{children}</div>}
  </>
);
