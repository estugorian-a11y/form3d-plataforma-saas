import { Check, Plus } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { ComponentsStage } from "@/features/landing/components-stage";
import { Demo } from "@/features/landing/demo";
import { HeroStage } from "@/features/landing/hero-stage";
import { ChangeLog, SessionAnalytics } from "@/features/landing/session-panels";
import { SiteFooter, SiteHeader } from "@/features/landing/site-frame";
import { brand } from "@/lib/brand";
import { PLAN_IDS, PLANS } from "@/lib/plans";
import { ROLE_INFO, ROLES } from "@/lib/permissions";
import { cn } from "@/utils/cn";

const STEPS = [
  { title: "Bring the product in", text: "Upload a GLB, glTF, OBJ or FBX file, or start from a configurable template and give it your dimensions.", image: "/landing/library.webp" },
  { title: "Decide what can change", text: "Set sizes, materials and components. Combinations you do not make are never offered.", image: "/landing/configure.webp" },
  { title: "Publish it anywhere", text: "Send a link to a client or paste two lines of code into your shop. Updates appear when you publish.", image: "/landing/publish.webp" },
];

const USE_CASES = [
  { title: "Furniture", text: "Let people order the sofa that fits the wall, in the fabric they want.", image: "shelving", className: "md:col-span-7" },
  { title: "Architecture", text: "Quote made-to-measure windows from the size and glazing a client picks.", image: "window", className: "md:col-span-5" },
  { title: "Fashion", text: "One watch, every strap and dial, without photographing each one.", image: "watch", className: "md:col-span-4" },
  { title: "Electronics", text: "Agree on finishes with a retailer before tooling starts.", image: "speaker", className: "md:col-span-4" },
  { title: "Automotive", text: "Show wheel designs by diameter, spoke count and finish.", image: "wheel", className: "md:col-span-4" },
];

const SECURITY = [
  { title: "Roles checked on the server", text: "Every request is authorised against the workspace. The interface only hides what the server would refuse." },
  { title: "Restricted projects", text: "Limit an unreleased product to the people working on it, including in search and activity." },
  { title: "Sessions you can end", text: "See where you are signed in and sign out any device. It takes effect on its next request." },
  { title: "Links you control", text: "Passwords, expiry dates and an allow list of domains that may embed a product. Revoke a link at any time." },
  { title: "Keys stored as hashes", text: "API keys, invitations and reset links are never stored in a readable form." },
  { title: "Files are inspected", text: "Uploads are checked by content, not by name, and models that refer to outside files are refused." },
];

const FAQ = [
  { q: "Do I need a 3D model to start?", a: "No. The templates are complete products with real dimensions and materials. When you have a model of your own, upload it into the same project." },
  { q: "Which file formats work?", a: "GLB, glTF, OBJ and FBX. Files are converted to GLB in your browser when you upload them, so everything opens the same way for your customers." },
  { q: "Will it be slow on phones?", a: "The viewer is only loaded when it is needed, simplifies distant geometry and limits texture sizes. There is also a tool that makes heavy models smaller and shows you the difference before you use it." },
  { q: "Can customers break my product?", a: "They change a copy in their own browser. They only see the options you allow, within the limits of the product, and nothing they do is saved to your project." },
  { q: "How do I add it to my website?", a: "Create a public link, turn on embedding and copy the code. It works as a JavaScript snippet or a plain iframe, on any platform that lets you add HTML." },
  { q: "What do you count in analytics?", a: "Views, the materials, variants and options people choose, and conversions you report. There are no cookies, and visitors are only recognised within one day." },
];

const Section = ({ id, className, children }: { id?: string; className?: string; children: ReactNode }) => (
  <section id={id} className={cn("scroll-mt-8", className)}>
    <div className="mx-auto max-w-340 px-5 py-20 sm:px-8 lg:py-28">{children}</div>
  </section>
);

const Title = ({ children, text, className }: { children: ReactNode; text?: string; className?: string }) => (
  <div className={cn("mb-10 lg:mb-14", className)}>
    <h2 className="display max-w-2xl text-3xl sm:text-4xl lg:text-[2.9rem]">{children}</h2>
    {text && <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-2">{text}</p>}
  </div>
);

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden bg-[#e4e7e8]">
          <div className="mx-auto grid max-w-[100rem] lg:min-h-[min(52rem,100dvh)] lg:grid-cols-[minmax(26rem,5fr)_8fr]">
            <div className="relative z-10 flex flex-col justify-center px-5 pt-28 pb-4 sm:px-8 lg:pt-20 lg:pb-16 lg:pl-[max(2rem,calc((100vw-85rem)/2+2rem))]">
              <h1 className="display text-[2.75rem] sm:text-6xl xl:text-[4.6rem]">Configure your products in 3D.</h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-2">Turn what you make into a configurator your customers can use, with real dimensions and materials, on your own site.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/signup" variant="primary" size="lg">
                  Start free
                </ButtonLink>
                <ButtonLink href="#demo" size="lg">
                  Try the demo
                </ButtonLink>
              </div>
            </div>
            <div className="h-110 sm:h-130 lg:h-auto lg:pt-14">
              <HeroStage />
            </div>
          </div>
        </section>

        <Section id="demo" className="bg-canvas">
          <Title text="This is the configurator your customers get, not a video of it.">Pick a product and change it</Title>
          <Demo />
        </Section>

        <Section className="bg-surface">
          <Title>From a file to your shop in one sitting</Title>
          <ol className="grid gap-x-8 gap-y-12 md:grid-cols-3">
            {STEPS.map(({ title, text, image }) => (
              <li key={title}>
                <div className="overflow-hidden rounded-xl border border-line bg-[#e4e7e8]">
                  <Image src={image} alt="" width={880} height={660} sizes="(min-width: 768px) 33vw, 100vw" className="w-full" />
                </div>
                <h3 className="heading mt-5 text-lg">{title}</h3>
                <p className="mt-1.5 text-base text-ink-2">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        <section id="components" className="scroll-mt-8 bg-[#171b1c] text-white">
          <div className="mx-auto max-w-340 px-5 py-20 sm:px-8 lg:py-28">
            <h2 className="display max-w-2xl text-3xl sm:text-4xl lg:text-[2.9rem]">Every part is its own decision</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/72">
              A product is made of components, each with its own material and options. Choices depend on each other the way they do in your workshop: pick a sled base and only metal is offered.
            </p>
            <div className="mt-6">
              <ComponentsStage />
            </div>
          </div>
        </section>

        <Section id="use-cases" className="bg-surface">
          <Title>Made for things you can measure</Title>
          <div className="grid gap-x-6 gap-y-10 md:grid-cols-12">
            {USE_CASES.map(({ title, text, image, className }) => (
              <article key={title} className={className}>
                <div className="overflow-hidden rounded-xl bg-[#e4e7e8]">
                  <Image src={`/templates/${image}.webp`} alt="" width={960} height={720} sizes="(min-width: 768px) 50vw, 100vw" className="h-72 w-full object-contain p-4 lg:h-96" />
                </div>
                <h3 className="heading mt-4 text-lg">{title}</h3>
                <p className="mt-1 max-w-md text-base text-ink-2">{text}</p>
              </article>
            ))}
          </div>
        </Section>

        <Section id="collaboration" className="bg-canvas">
          <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-2">
            <div>
              <Title className="mb-6! lg:mb-8!" text="Versions record what changed in plain words, and any of them can be restored. Everyone gets the access their work needs.">
                Know what changed, and go back
              </Title>
              <dl className="grid gap-4 border-t border-line pt-6">
                {ROLES.map((role) => (
                  <div key={role} className="grid grid-cols-[5rem_1fr] gap-4 text-base">
                    <dt className="font-semibold">{ROLE_INFO[role].label}</dt>
                    <dd className="text-ink-2">{ROLE_INFO[role].description}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <ChangeLog />
          </div>
        </Section>

        <Section id="analytics" className="bg-surface">
          <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-2">
            <div className="lg:order-2">
              <Title className="mb-0! lg:mb-0!" text="See which materials get picked, which variants get opened, and which products lead to a quote or an order. Visits by your own team are left out.">
                Learn what people choose before you make it
              </Title>
            </div>
            <SessionAnalytics />
          </div>
        </Section>

        <Section id="security" className="bg-canvas">
          <Title text="Products are often confidential before launch. These protections come with every plan. Embedding starts with Pro, and restricted projects with Business.">Ready for unreleased products</Title>
          <dl className="grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {SECURITY.map(({ title, text }) => (
              <div key={title} className="border-t border-line-strong pt-4">
                <dt className="heading text-base">{title}</dt>
                <dd className="mt-1.5 text-base text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="pricing" className="bg-surface">
          <Title text="Per workspace, not per person. Start free and change plan when you need more room.">Pricing</Title>
          <div className="grid gap-y-10 md:grid-cols-2 lg:grid-cols-4">
            {PLAN_IDS.map((id, i) => {
              const plan = PLANS[id];
              return (
                <section key={id} className={cn("flex flex-col lg:px-7", i > 0 && "lg:border-l lg:border-line", i === 0 && "lg:pl-0", i % 2 === 1 && "md:pl-7", i === 3 && "lg:pr-0")}>
                  <h3 className="heading text-lg">{plan.name}</h3>
                  <p className="mt-1 min-h-12 text-ink-2">{plan.audience}</p>
                  <p className="mt-4">
                    <span className="display text-4xl">{plan.price === null ? "Custom" : `$${plan.price}`}</span>
                    {plan.price !== null && plan.price > 0 && <span className="ml-1.5 text-ink-3">per month</span>}
                  </p>
                  <ul className="mt-6 mb-8 grid gap-2.5 text-base text-ink-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2.5">
                        <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <ButtonLink href="/signup" variant={id === "BUSINESS" ? "primary" : "secondary"} size="lg" className="mt-auto text-sm">
                    {id === "FREE" ? "Start free" : "Create a workspace"}
                  </ButtonLink>
                </section>
              );
            })}
          </div>
        </Section>

        <Section id="faq" className="bg-canvas">
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
            <Title className="mb-0! lg:mb-0!">Questions people ask first</Title>
            <div className="border-t border-line-strong">
              {FAQ.map(({ q, a }) => (
                <details key={q} className="group border-b border-line-strong">
                  <summary className="flex list-none items-center justify-between gap-6 py-4.5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <Plus className="size-5 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-45" aria-hidden />
                  </summary>
                  <p className="max-w-2xl pb-6 text-base leading-relaxed text-ink-2">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </Section>

        <section className="relative overflow-hidden bg-[#e4e7e8]">
          <div className="mx-auto grid max-w-340 items-center px-5 sm:px-8 md:grid-cols-[1.2fr_1fr]">
            <div className="py-20 lg:py-32">
              <h2 className="display max-w-xl text-4xl sm:text-5xl lg:text-6xl">Put your product on the page, not a photo of it.</h2>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/signup" variant="primary" size="lg">
                  Start free
                </ButtonLink>
                <ButtonLink href="/docs/api" size="lg">
                  Read the API reference
                </ButtonLink>
              </div>
            </div>
            <Image src="/templates/lamp-wide.webp" alt="" width={800} height={900} sizes="40vw" className="hidden h-full max-h-150 w-full object-cover md:block" />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

export const metadata = { description: brand.description };
