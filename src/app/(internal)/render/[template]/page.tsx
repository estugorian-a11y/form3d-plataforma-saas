import { RenderTemplate } from "@/features/scene/render-template";

type Props = { params: Promise<{ template: string }>; searchParams: Promise<Record<string, string>> };

/** Rendered by scripts/render-templates.mjs to produce the images in public/templates. */
export default async function Page({ params, searchParams }: Props) {
  const { template } = await params;
  const query = await searchParams;
  return <RenderTemplate template={template} options={JSON.parse(query.options ?? "{}") as Record<string, never>} />;
}
