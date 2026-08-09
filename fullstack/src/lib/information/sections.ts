import { z } from "zod";

export const informationSectionSchema = z.enum([
  "about",
  "how-it-works",
  "faq",
  "terms",
  "privacy",
]);

export type InformationSection = z.infer<typeof informationSectionSchema>;

export const INFORMATION_SECTIONS: {
  id: InformationSection;
  label: string;
  title: string;
  description: string;
}[] = [
  {
    id: "about",
    label: "About",
    title: "About NotYourManga",
    description:
      "Learn how NotYourManga helps you discover, track, rate and discuss manga.",
  },
  {
    id: "how-it-works",
    label: "How it works",
    title: "How it works",
    description:
      "A short guide to discovery, list statuses, progress, ratings and comments.",
  },
  {
    id: "faq",
    label: "FAQ",
    title: "Frequently asked questions",
    description:
      "Answers to common questions about metadata, accounts and tracking.",
  },
  {
    id: "terms",
    label: "Terms of Service",
    title: "Terms of Service",
    description: "Terms governing use of NotYourManga.",
  },
  {
    id: "privacy",
    label: "Privacy Policy",
    title: "Privacy Policy",
    description: "How NotYourManga handles personal information.",
  },
];

export function parseInformationSection(value: unknown): InformationSection {
  const parsed = informationSectionSchema.safeParse(value);
  return parsed.success ? parsed.data : "about";
}

export function getInformationSectionMeta(section: InformationSection) {
  return (
    INFORMATION_SECTIONS.find((entry) => entry.id === section) ??
    INFORMATION_SECTIONS[0]
  );
}

export const LEGAL_LAST_UPDATED = "August 2026";

export const FAQ_ITEMS = [
  {
    question: "What is NotYourManga?",
    answer:
      "NotYourManga is a manga, manhwa and manhua discovery and tracking platform. It stores your list, manual progress, local ratings and community comments; it is not a hosted manga reader.",
  },
  {
    question: "Where does catalogue metadata come from?",
    answer:
      "Discovery metadata comes from MyAnimeList through a server-side adapter. Existing local titles remain marked as legacy until they can be reconciled safely.",
  },
  {
    question: "Can I read chapters here?",
    answer:
      "No. NotYourManga does not host chapters, pages or a reader. Use an authorised reading source, then update your progress here.",
  },
  {
    question: "Do I need an account?",
    answer:
      "Browsing and manga details are public. An account is required to create a list, track progress, rate titles and participate in community features.",
  },
  {
    question: "How is progress tracked?",
    answer:
      "Progress is manual and manga-level. You can record chapter and volume values even when a provider does not know the final total. Page position is not tracked.",
  },
  {
    question: "Which list statuses are available?",
    answer:
      "Reading, Completed, On-Hold, Plan to Read and Dropped are all persisted to your account and can be filtered in your library.",
  },
  {
    question: "Does the website work on mobile?",
    answer:
      "Yes. NotYourManga is designed to work across mobile phones, tablets, laptops, and desktop screens.",
  },
  {
    question: "Can metadata change?",
    answer:
      "Yes. External descriptions, totals, status and artwork can change. Your internal manga UUID, ratings, comments and library relationship stay stable after a title is materialised locally.",
  },
] as const;
