import Link from "next/link";
import { Children, isValidElement, type ReactNode } from "react";
import { ArrowUpRight, Globe } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { articleImageSrc } from "@/lib/article-images";
import { annotateHeadings, type MarkdownNode } from "@/lib/article-reading";

import { resolveArticleHref } from "@/lib/article-paths";
import { isVideoFile } from "@/lib/utils";
import type { ArticleLinkPreview } from "@/types";

interface ArticleMarkdownProps {
  content: string;
  slug: string;
  linkPreviews?: ArticleLinkPreview[];
  /** Resolve relative links from an embedded project README against its source. */
  relativeLinkBaseUrl?: string;
  embedded?: boolean;
}

function resolveMarkdownHref(
  href: string | null | undefined,
  slug: string,
  relativeLinkBaseUrl?: string,
): string {
  const value = (href || "").trim();
  if (relativeLinkBaseUrl && value && !value.startsWith("/") && !value.startsWith("#") && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    try {
      return new URL(value, relativeLinkBaseUrl).toString();
    } catch {
      // Preserve the normal article resolver as the safe fallback.
    }
  }
  return resolveArticleHref(href, slug);
}

function getPreviewForParagraph(
  children: ReactNode,
  previewsByUrl: Map<string, ArticleLinkPreview>
): ArticleLinkPreview | null {
  const nodes = Children.toArray(children).filter((child) => !(typeof child === "string" && child.trim().length === 0));
  if (nodes.length !== 1) {
    return null;
  }

  const node = nodes[0];
  if (!isValidElement(node)) {
    return null;
  }

  const nodeProps = node.props as { href?: unknown; "data-preview-url"?: unknown };

  const previewUrl =
    typeof nodeProps["data-preview-url"] === "string"
      ? nodeProps["data-preview-url"]
      : typeof nodeProps.href === "string"
        ? nodeProps.href
        : null;

  return previewUrl ? previewsByUrl.get(previewUrl) ?? null : null;
}

function ArticleLinkPreviewCard({ preview }: { preview: ArticleLinkPreview }) {
  const title = preview.title || preview.siteName || preview.displayUrl || preview.url;
  const siteName = preview.siteName || preview.provider || preview.hostname || "Link";
  const displayUrl = preview.displayUrl || preview.hostname || preview.url;

  return (
    <a
      data-testid="article-link-preview-card"
      data-analytics-item="article_link_preview"
      data-analytics-item-id={preview.url}
      data-analytics-item-type="link_preview"
      data-analytics-item-label={title}
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group mx-auto flex max-w-3xl items-start gap-4 overflow-hidden rounded-[1.75rem] border border-border/70 bg-card px-4 py-4 shadow-sm transition-colors hover:border-primary/40 sm:px-5"
    >
      <div
        data-testid="article-link-preview-media"
        className="relative size-20 shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-muted/40 sm:size-24"
      >
        {preview.image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview.image}
              alt={title}
              className="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Globe className="size-5" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          <span>{siteName}</span>
          <span className="h-1 w-1 rounded-full bg-border/80" />
          <span className="truncate">{displayUrl}</span>
        </div>
        <h3 className="text-base font-semibold leading-6 text-foreground transition-colors group-hover:text-primary">
          {title}
        </h3>
        {preview.description ? (
          <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">{preview.description}</p>
        ) : null}
      </div>
      <span className="mt-1 shrink-0 text-muted-foreground transition-colors group-hover:text-primary">
        <ArrowUpRight className="size-4" />
      </span>
    </a>
  );
}

function YouTubePreview({ preview }: { preview: ArticleLinkPreview }) {
  const title = preview.title || "YouTube video";

  return (
    <div
      data-testid="article-youtube-embed"
      data-analytics-item="article_youtube_embed"
      data-analytics-item-id={preview.url}
      data-analytics-item-type="youtube"
      data-analytics-item-label={title}
      className="mx-auto max-w-3xl overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-sm"
    >
      <div className="aspect-video bg-black">
        {preview.embedUrl ? (
          <iframe
            src={preview.embedUrl}
            title={title}
            className="h-full w-full border-0"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : preview.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.image} alt={title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-white/80">{title}</div>
        )}
      </div>

      <a
        href={preview.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-accent/40"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            {preview.siteName || "YouTube"}
          </p>
          <p className="text-base font-semibold leading-6 text-foreground">{title}</p>
          {preview.description ? (
            <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">{preview.description}</p>
          ) : null}
        </div>
      </a>
    </div>
  );
}

function ArticleStandaloneLinkPreview({ preview }: { preview: ArticleLinkPreview }) {
  if (preview.kind === "youtube") {
    return <YouTubePreview preview={preview} />;
  }

  return <ArticleLinkPreviewCard preview={preview} />;
}

export function ArticleMarkdown({ content, slug, linkPreviews = [], relativeLinkBaseUrl, embedded = false }: ArticleMarkdownProps) {
  const headings = annotateHeadings(unified().use(remarkParse).use(remarkGfm).parse(content) as MarkdownNode);
  const headingAnchors = () => (tree: MarkdownNode) => { annotateHeadings(tree); };
  const previewsByUrl = new Map(linkPreviews.map((preview) => [preview.url, preview]));

  return (
    <div>
      {headings.length >= 3 && (
        <details className="mb-8 rounded-xl border border-border p-4" data-testid="article-contents">
          <summary className="cursor-pointer font-medium">Contents</summary>
          <nav aria-label="Article contents"><ol className="mt-3 space-y-2">
            {headings.map((heading) => <li key={heading.id}><a href={`#${heading.id}`} className="text-primary underline underline-offset-4">{heading.title}</a></li>)}
          </ol></nav>
        </details>
      )}
      <div className="article-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, headingAnchors]}
        components={{
          h1: ({ id, children }) => embedded ? <h3 id={id}>{children}</h3> : <h2 id={id}>{children}</h2>,
          h2: ({ id, children }) => {
            const Heading = embedded ? "h4" : "h2";
            return <Heading id={id} className="scroll-mt-6">{children} <a href={`#${id}`} aria-label={`Link to ${id}`} className="text-muted-foreground no-underline hover:underline">#</a></Heading>;
          },
          h3: ({ id, children }) => {
            const Heading = embedded ? "h5" : "h3";
            return <Heading id={id} className="scroll-mt-6">{children} <a href={`#${id}`} aria-label={`Link to ${id}`} className="text-muted-foreground no-underline hover:underline">#</a></Heading>;
          },
          h4: ({ id, children }) => embedded ? <h6 id={id}>{children}</h6> : <h4 id={id}>{children}</h4>,
          p: ({ children, node }) => {
            const preview = getPreviewForParagraph(children, previewsByUrl);
            if (preview) {
              return (
              <div className="article-markdown-embed-wrapper">
                <ArticleStandaloneLinkPreview preview={preview} />
              </div>
              );
            }

            // If the markdown AST contains an image node inside this paragraph,
            // our custom img renderer produces a <div>, which is invalid inside <p>.
            // Render as <div> instead to avoid the hydration error.
            type HastChild = { type?: string; tagName?: string; children?: HastChild[] };
            const containsImage = (nodes: HastChild[]): boolean =>
              nodes.some(
                (child) =>
                  child.tagName === "img" ||
                  (child.children && containsImage(child.children))
              );
            const hasImage = node?.children && containsImage(node.children as HastChild[]);

            if (hasImage) {
              return <div className="article-markdown-paragraph">{children}</div>;
            }

            return <p>{children}</p>;
          },
          a: ({ href, children, ...props }) => {
            const resolvedHref = resolveMarkdownHref(href, slug, relativeLinkBaseUrl);
            // Setup instructions in READMEs mention local development servers; they are
            // addresses on the reader's own machine, not destinations on this site.
            if (!resolvedHref || /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(resolvedHref)) {
              return <span {...props}>{children}</span>;
            }

            if (resolvedHref.startsWith("/")) {
              return (
                <Link
                  href={resolvedHref}
                  className="font-medium text-primary underline underline-offset-4"
                  data-preview-url={resolvedHref}
                >
                  {children}
                </Link>
              );
            }

            return (
              <a
                {...props}
                href={resolvedHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-4"
                data-preview-url={resolvedHref}
              >
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => {
            const resolvedSrc = resolveArticleHref(typeof src === "string" ? src : undefined, slug);
            if (!resolvedSrc) return null;

            return (
              <div className="article-markdown-image-wrapper">
                <div
                  className="mx-auto my-8 max-w-3xl overflow-hidden rounded-[1.75rem] border border-border/70 bg-card/50 p-2 sm:p-3"
                  data-analytics-item="article_image"
                  data-analytics-item-id={resolvedSrc}
                  data-analytics-item-type="image"
                  data-analytics-item-label={alt || resolvedSrc}
                >
                  {isVideoFile(resolvedSrc.split(/[?#]/)[0]) ? (
                    // Notion exports screen recordings as Markdown images.
                    <video
                      src={resolvedSrc}
                      aria-label={alt || undefined}
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      className="h-auto max-h-[80vh] w-full rounded-[1.35rem] bg-black object-contain"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={articleImageSrc(resolvedSrc)}
                      alt={alt || ""}
                      className="h-auto max-h-[80vh] w-full rounded-[1.35rem] object-contain"
                    />
                  )}
                </div>
              </div>
            );
          },
          // Long lines scroll sideways, so keyboard users must be able to focus the block.
          pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
          code: ({ className, children, ...props }) => {
            const isInline = !className && !String(children).includes("\n");
            if (isInline) {
              return (
                <code
                  {...props}
                  className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.92em]"
                >
                  {children}
                </code>
              );
            }

            return (
              <code {...props} className={className}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      </div>
    </div>
  );
}
