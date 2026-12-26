import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/button";
import { ShortcutList } from "@/features/editor/shortcuts-dialog";
import { HelpArticles } from "@/features/help/articles";
import { Page } from "@/features/shell/page";
import { brand, supportHref } from "@/lib/brand";

export const metadata: Metadata = { title: "Help" };

export default function WorkspaceHelpPage() {
  return (
    <Page
      title="Help"
      narrow
      actions={
        brand.supportEmail && (
          <a href={supportHref(`${brand.name} support`)} className={buttonClass()}>
            Contact support
          </a>
        )
      }
    >
      <HelpArticles />
      <section className="mt-12 border-t border-line pt-8">
        <h2 className="heading mb-5 text-lg">Keyboard shortcuts in the editor</h2>
        <ShortcutList />
      </section>
    </Page>
  );
}
