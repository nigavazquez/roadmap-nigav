import { parseBlocks, parseInline, type Inline } from "@/lib/markdown";

/**
 * Renderiza el subconjunto de Markdown que usan las descripciones que llegan
 * de Azure DevOps. No usa `dangerouslySetInnerHTML`: todo sale del parser como
 * datos y React escapa el texto.
 */
export function Inlines({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        if (n.type === "bold") return <strong key={i}>{n.value}</strong>;
        if (n.type === "code") {
          return (
            <code
              key={i}
              className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
            >
              {n.value}
            </code>
          );
        }
        if (n.type === "link") {
          return (
            <a
              key={i}
              href={n.href}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              {n.value}
            </a>
          );
        }
        return <span key={i}>{n.value}</span>;
      })}
    </>
  );
}

export function Markdown({
  text,
  className,
  style,
}: {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const blocks = parseBlocks(text);
  return (
    <div className={className} style={style}>
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          // Los encabezados de una descripción no compiten con los de la
          // página: se marcan con peso y tamaño, no con <h1>/<h2>.
          return (
            <p
              key={i}
              className="mt-4 text-sm font-semibold first:mt-0"
              style={{ fontSize: b.level <= 2 ? "0.95rem" : "0.875rem" }}
            >
              <Inlines nodes={b.content} />
            </p>
          );
        }
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag
              key={i}
              className={`mt-2 space-y-1 pl-5 first:mt-0 ${
                b.ordered ? "list-decimal" : "list-disc"
              }`}
            >
              {b.items.map((item, j) => (
                <li key={j} className={item.checked ? "text-muted-foreground line-through" : ""}>
                  {item.checked !== null && (
                    <span aria-hidden className="mr-1">
                      {item.checked ? "☑" : "☐"}
                    </span>
                  )}
                  <Inlines nodes={item.content} />
                </li>
              ))}
            </Tag>
          );
        }
        if (b.type === "code") {
          return (
            <pre
              key={i}
              className="mt-2 overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs first:mt-0"
            >
              {b.value}
            </pre>
          );
        }
        return (
          <p key={i} className="mt-2 first:mt-0">
            <Inlines nodes={b.content} />
          </p>
        );
      })}
    </div>
  );
}

/** Markdown de una sola línea (negrita, código, links), sin bloques. */
export function InlineMarkdown({ text }: { text: string }) {
  return <Inlines nodes={parseInline(text)} />;
}
