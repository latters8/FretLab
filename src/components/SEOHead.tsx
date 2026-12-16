import { Helmet } from 'react-helmet-async';

interface SEOHeadProps {
  title?: string;
  description?: string;
  keywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
}

const BASE_URL = 'https://latters8.github.io/FretLab';
const SITE_NAME = 'FretLab';
const DEFAULT_DESCRIPTION = 'Профессиональная интерактивная гитарная платформа с AI-генерацией соло, гриф с нотами и интервалами для импровизации, советы по игре, тренировка слуха, DAW-микшером, тюнером и игровой комнатой для гитаристов.';
const DEFAULT_KEYWORDS = 'гитара онлайн, обучение гитаре, AI генератор соло, guitar learning, гитарный тюнер, DAW онлайн, fretboard, табулатуры, аккорды, музыкальная теория, fretlab';
const DEFAULT_OG_IMAGE = `${BASE_URL}/hero.png`;
const OG_IMAGE_ALT = 'FretLab — интерактивная гитарная платформа';

const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  description = DEFAULT_DESCRIPTION,
  keywords = DEFAULT_KEYWORDS,
  ogTitle,
  ogDescription,
  ogImage = DEFAULT_OG_IMAGE,
}) => {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — интерактивная гитарная платформа с AI | Онлайн-тренажёр для гитаристов`;
  const ogTitleFinal = ogTitle || title || SITE_NAME;
  const ogDescFinal = ogDescription || description;

  return (
    <Helmet>
      {/* Title */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />
      <meta name="robots" content="index, follow" />
      <meta name="theme-color" content="#090B0C" />

      {/* Канонический адрес: без него поисковик может считать раздел
          отдельной страницей и показывать обрезанный заголовок. */}
      <link rel="canonical" href={`${BASE_URL}/`} />

      {/* Open Graph */}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={ogTitleFinal} />
      <meta property="og:description" content={ogDescFinal} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:secure_url" content={ogImage} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={OG_IMAGE_ALT} />
      <meta property="og:url" content={`${BASE_URL}/`} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="ru_RU" />
      <meta property="og:locale:alternate" content="en_US" />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={ogTitleFinal} />
      <meta name="twitter:description" content={ogDescFinal} />
      <meta name="twitter:image" content={ogImage} />
      <meta name="twitter:image:alt" content={OG_IMAGE_ALT} />
    </Helmet>
  );
};

export default SEOHead;

