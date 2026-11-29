import { AUTHOR, SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

type JsonLdData = Record<string, unknown> | Record<string, unknown>[];

/**
 * Emits a <script type="application/ld+json"> block. `<` is escaped so content can never
 * close the script tag early (titles and FAQ text come from the CMS).
 */
export function JsonLd({ data }: { data: JsonLdData }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

export const PERSON_ID = `${SITE_URL}/#sarah`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export function personSchema() {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: AUTHOR.name,
    jobTitle: AUTHOR.jobTitle,
    worksFor: { "@type": "Organization", name: AUTHOR.worksFor },
    homeLocation: { "@type": "Place", name: AUTHOR.homeLocation },
    url: AUTHOR.url,
    sameAs: [...AUTHOR.sameAs],
  };
}

export function siteSchema() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: "en-US",
        publisher: { "@id": PERSON_ID },
      },
      personSchema(),
    ],
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function faqSchema(faq: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}
