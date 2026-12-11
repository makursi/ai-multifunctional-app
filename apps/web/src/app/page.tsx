import { ToolCard } from "@/components/tool-card/tool-card";
import { siteDescription, siteName } from "@/lib/site";
import { tools } from "@/tools/registry";

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-12 sm:py-24">
      <div className="flex flex-col gap-10 sm:gap-14">
        <header className="reveal">
          <h1 className="text-[34px] leading-[1.3] font-semibold">{siteName}</h1>
          <p className="mt-3 max-w-[560px] text-lg leading-[1.6] text-muted-foreground">
            {siteDescription}
          </p>
        </header>

        <section className="reveal reveal-second">
          {tools.length === 0 ? (
            <p className="text-sm leading-[1.45] text-muted-foreground">还没有工具。</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {tools.map((tool) => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
