import React from "react";
import { Helmet } from "react-helmet-async";

interface SEOProps {
  title?: string;
  description?: string;
  ogType?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noindex?: boolean;
  structuredData?: Record<string, unknown>;
}

export const SEO: React.FC<SEOProps> = ({
  title = "Empregômetro | Transparência Profissional Anônima no Brasil",
  description = "A plataforma de transparência profissional em todo o Brasil. Encontre avaliações reais de empresas, salários, ambiente de trabalho e compartilhe sua experiência com 100% de anonimato.",
  ogType = "website",
  ogImage,
  canonicalUrl,
  noindex = false,
  structuredData,
}) => {
  const fullTitle = title.includes("Empregômetro")
    ? title
    : `${title} | Empregômetro`;

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://empregometro.com.br";

  const resolvedCanonical =
    canonicalUrl ||
    (typeof window !== "undefined" && window.location
      ? `${origin}${window.location.pathname}`
      : undefined);

  const resolvedImage = ogImage || `${origin}/og-default.svg`;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta
        name="robots"
        content={noindex ? "noindex, nofollow" : "index, follow"}
      />
      <meta name="theme-color" content="#2563eb" />
      {resolvedCanonical && <link rel="canonical" href={resolvedCanonical} />}

      {/* Open Graph */}
      <meta property="og:type" content={ogType} />
      <meta property="og:locale" content="pt_BR" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:site_name" content="Empregômetro" />
      {resolvedCanonical && <meta property="og:url" content={resolvedCanonical} />}
      <meta property="og:image" content={resolvedImage} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={resolvedImage} />

      {structuredData && (
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      )}
    </Helmet>
  );
};
