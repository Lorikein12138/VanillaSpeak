// Capture the initial server representation once, so SPA navigation cannot
// carry public metadata onto an invitation, demo or administration route.
export function createSeoHead(document: Document) {
  const head = document.head;
  const nativeHome = !!head.querySelector('meta[data-vanillaspeak-seo="home"]');
  const homeTitle = document.title;
  const robots = head.querySelector<HTMLMetaElement>('meta[name="robots"]')!;
  const homeRobots = robots.content;
  const homeTags = Array.from(head.querySelectorAll(
    'meta[name="description"], link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"]',
  ));
  let homeActive = nativeHome;

  return (route: { path: string; fullPath: string }, fallbackTitle: string) => {
    const url = route.fullPath.split("#", 1)[0];
    const publicHome = nativeHome && route.path === "/" && (url === "/" || url === "/?");
    if (publicHome !== homeActive) {
      if (publicHome) head.append(...homeTags);
      else homeTags.forEach(tag => tag.remove());
      homeActive = publicHome;
    }
    robots.content = publicHome ? homeRobots : "noindex, nofollow";
    document.title = publicHome ? homeTitle : fallbackTitle;
  };
}
