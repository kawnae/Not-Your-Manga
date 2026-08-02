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
      "Learn what NotYourManga is, why the catalogue is curated, and how the project is maintained.",
  },
  {
    id: "how-it-works",
    label: "How it works",
    title: "How it works",
    description:
      "A short guide to browsing, reading, and using personalised features on NotYourManga.",
  },
  {
    id: "faq",
    label: "FAQ",
    title: "Frequently asked questions",
    description:
      "Answers to common questions about the catalogue, accounts, and reading experience.",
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
      "NotYourManga is a personal, curated manga reader. The catalogue contains titles I have read and chosen to include rather than attempting to list every manga available.",
  },
  {
    question: "How often is the catalogue updated?",
    answer:
      "The goal is to add or update manga weekly when possible. The schedule may vary depending on what I am currently reading and preparing for the site.",
  },
  {
    question: "Why is the catalogue smaller than other manga websites?",
    answer:
      "The collection is intentionally selective. A title is added only after I have read it and decided it belongs in the catalogue.",
  },
  {
    question: "Do I need an account to read?",
    answer:
      "No. Visitors can browse published manga and read available chapters without signing in. An account is required for personalised features such as saved progress, bookmarks, ratings, and comments.",
  },
  {
    question: "Does NotYourManga remember where I stopped reading?",
    answer:
      "Yes. When you are signed in, reading progress can be saved to your account so you can return to your previous chapter and reading position.",
  },
  {
    question: "Can I request a manga?",
    answer:
      "There is currently no public request system. The catalogue is selected and updated personally.",
  },
  {
    question: "Does the website work on mobile?",
    answer:
      "Yes. NotYourManga is designed to work across mobile phones, tablets, laptops, and desktop screens.",
  },
  {
    question: "Can a manga or chapter disappear?",
    answer:
      "Yes. Manga information or chapter availability may change when content is corrected, reorganised, updated, or removed from the catalogue.",
  },
] as const;
