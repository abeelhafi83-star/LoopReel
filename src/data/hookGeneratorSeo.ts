export interface HookFaqItem {
  question: string;
  answer: string;
}

export const HOOK_GENERATOR_SEO = {
  title: 'Free Viral Hook Generator for Shorts, Reels & TikTok | LoopReel',
  description:
    'Generate 10 scroll-stopping first-3-second hooks for YouTube Shorts, Instagram Reels, and TikTok instantly—free with no signup. Turn any hook into a vertical video free.',
  canonicalUrl: 'https://tryloopreel.com/hook-generator',
  siteName: 'LoopReel Studio',
};

export const HOOK_GENERATOR_FAQS: HookFaqItem[] = [
  {
    question: 'What makes a viral hook work in the first 3 seconds of Shorts, Reels, and TikTok?',
    answer:
      'A high-retention vertical video hook creates an immediate curiosity gap, pattern interrupt, or clear stakes within 8 to 15 spoken words. Pairing the spoken opener with a bold first frame stops viewers from swiping away before your story begins.',
  },
  {
    question: 'Is this Viral Hook Generator really free with no signup?',
    answer:
      'Yes. Enter any topic or niche and get 10 tailored first-3-second hooks instantly with zero account required. When you find a hook you want to produce, click "Make this video FREE" to turn it into a 9:16 vertical story video in LoopReel.',
  },
  {
    question: 'How do I turn a generated hook into a finished vertical video?',
    answer:
      'Click "Make this video FREE" under any hook. LoopReel loads that hook straight into the homepage idea box, builds an instant scene-by-scene outline before signup, and lets you generate visuals, voiceover, and captions for your 1 free video.',
  },
  {
    question: 'Which niches work best with the LoopReel Hook Generator?',
    answer:
      'It works for any short-form niche—especially True Stories, Reddit Stories, Horror, Motivation, Real Estate tours, Restaurant Promos, personal finance, fitness, and local business videos.',
  },
  {
    question: 'Can I use these hooks on YouTube Shorts, Instagram Reels, and TikTok?',
    answer:
      'Yes. Every hook is written to be spoken in 2 to 3 seconds and formatted cleanly for kinetic on-screen captions across YouTube Shorts, Instagram Reels, TikTok, and Facebook Reels.',
  },
  {
    question: 'What is the LoopReel Founding Creator offer?',
    answer:
      'After trying your 1 free video, the first 100 paid creators can lock in the Creator Daily plan (150 monthly credits) for $14.49 for the first month, then $28.99/month, cancel anytime.',
  },
];

export function buildHookGeneratorJsonLd(): string {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: 'LoopReel Free Viral Hook Generator',
        url: HOOK_GENERATOR_SEO.canonicalUrl,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'All',
        description: HOOK_GENERATOR_SEO.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        publisher: {
          '@type': 'Organization',
          name: 'LoopReel Studio',
          url: 'https://tryloopreel.com',
          logo: 'https://tryloopreel.com/assets/branding/loopreel_official_logo.jpg',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: HOOK_GENERATOR_FAQS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };

  // Escape '<' so inline JSON-LD can never break out of a <script> tag
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}
