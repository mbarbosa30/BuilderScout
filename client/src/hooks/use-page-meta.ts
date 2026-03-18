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
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    const twDesc = document.querySelector('meta[name="twitter:description"]');

    const prevDesc = metaDesc?.getAttribute("content") ?? "";
    const prevOgTitle = ogTitleEl?.getAttribute("content") ?? "";
    const prevOgDesc = ogDescEl?.getAttribute("content") ?? "";
    const prevTwTitle = twTitle?.getAttribute("content") ?? "";
    const prevTwDesc = twDesc?.getAttribute("content") ?? "";

    document.title = title;
    metaDesc?.setAttribute("content", description);
    ogTitleEl?.setAttribute("content", ogTitle ?? title);
    ogDescEl?.setAttribute("content", ogDescription ?? description);
    twTitle?.setAttribute("content", ogTitle ?? title);
    twDesc?.setAttribute("content", ogDescription ?? description);

    return () => {
      document.title = prevTitle;
      metaDesc?.setAttribute("content", prevDesc);
      ogTitleEl?.setAttribute("content", prevOgTitle);
      ogDescEl?.setAttribute("content", prevOgDesc);
      twTitle?.setAttribute("content", prevTwTitle);
      twDesc?.setAttribute("content", prevTwDesc);
    };
  }, [title, description, ogTitle, ogDescription]);
}
