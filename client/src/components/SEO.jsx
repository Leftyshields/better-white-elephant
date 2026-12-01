/**
 * SEO Component
 * Meta tags, Open Graph, Twitter Cards, optional JSON-LD
 */
import { Helmet } from 'react-helmet-async';
import { SITE_ORIGIN } from '../seo/marketingRoutes.js';

const DEFAULT_IMAGE = '/og-image.png?v=2';

export function SEO({ title, description, image, url, jsonLd, robots }) {
  const fullTitle = title ? `${title} | StealOrReveal` : 'StealOrReveal';
  const fullUrl = url ? (url === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${url}`) : SITE_ORIGIN;
  const fullImage = image
    ? image.startsWith('http')
      ? image
      : `${SITE_ORIGIN}${image}`
    : `${SITE_ORIGIN}${DEFAULT_IMAGE}`;

  const graphs = jsonLd == null ? [] : Array.isArray(jsonLd) ? jsonLd : [jsonLd];
  // Single script: Helmet dedupes by tag+type and would drop multiple ld+json tags.
  const ldPayload =
    graphs.length === 0
      ? null
      : graphs.length === 1
        ? graphs[0]
        : { '@context': 'https://schema.org', '@graph': graphs.map(({ '@context': _c, ...rest }) => rest) };

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {robots ? <meta name="robots" content={robots} /> : null}
      <link rel="canonical" href={fullUrl} />

      <meta property="og:title" content={title || 'StealOrReveal'} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={fullImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Three wrapped gifts and the StealOrReveal name." />
      <meta property="og:url" content={fullUrl} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="StealOrReveal" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title || 'StealOrReveal'} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={fullImage} />

      {ldPayload ? (
        <script type="application/ld+json">{JSON.stringify(ldPayload)}</script>
      ) : null}
    </Helmet>
  );
}
