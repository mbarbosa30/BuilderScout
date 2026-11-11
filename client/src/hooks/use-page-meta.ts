import { useEffect } from "react";

interface PageMeta {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
}

export function usePageMeta({ title, description, ogTitle, ogDescription }: PageMeta) {
  useEffect(() => {
    const prevTitle = document.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    const canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    const twDesc = document.querySelector('meta[name="twitter:description"]');

    const prevDesc = metaDesc?.getAttribute("content") ?? "";
    const prevOgTitle = ogTitleEl?.getAttribute("content") ?? "";
    const prevOgDesc = ogDescEl?.getAttribute("content") ?? "";
    const prevOgUrl = ogUrlEl?.getAttribute("content") ?? "";
    const prevCanonical = canonicalEl?.getAttribute("href") ?? "";
    const prevTwTitle = twTitle?.getAttribute("content") ?? "";
    const prevTwDesc = twDesc?.getAttribute("content") ?? "";
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const canonicalPath = /^\/builder\/\d+$/.test(path)
      ? path.replace("/builder/", "/builders/")
      : path;
    const canonicalUrl = `${window.location.origin}${canonicalPath === "/" ? "" : canonicalPath}`;

    document.title = title;
    metaDesc?.setAttribute("content", description);
    ogTitleEl?.setAttribute("content", ogTitle ?? title);
    ogDescEl?.setAttribute("content", ogDescription ?? description);
    ogUrlEl?.setAttribute("content", canonicalUrl);
    canonicalEl?.setAttribute("href", canonicalUrl);
    twTitle?.setAttribute("content", ogTitle ?? title);
    twDesc?.setAttribute("content", ogDescription ?? description);

    return () => {
      document.title = prevTitle;
      metaDesc?.setAttribute("content", prevDesc);
      ogTitleEl?.setAttribute("content", prevOgTitle);
      ogDescEl?.setAttribute("content", prevOgDesc);
      ogUrlEl?.setAttribute("content", prevOgUrl);
      canonicalEl?.setAttribute("href", prevCanonical);
      twTitle?.setAttribute("content", prevTwTitle);
      twDesc?.setAttribute("content", prevTwDesc);
    };
  }, [title, description, ogTitle, ogDescription]);
}
