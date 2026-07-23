import cover1 from "@/assets/covers/cover1.jpg";
import cover2 from "@/assets/covers/cover2.jpg";
import cover3 from "@/assets/covers/cover3.jpg";
import cover4 from "@/assets/covers/cover4.jpg";
import cover5 from "@/assets/covers/cover5.jpg";
import cover6 from "@/assets/covers/cover6.jpg";

import page1 from "@/assets/pages/page1.jpg";
import page2 from "@/assets/pages/page2.jpg";
import page3 from "@/assets/pages/page3.jpg";
import page4 from "@/assets/pages/page4.jpg";

export const readerPages = [page1, page2, page3, page4, page1, page2, page3];

export type Manga = {
  slug: string;
  title: string;
  altTitle?: string;
  author: string;
  artist: string;
  status: "Ongoing" | "Completed" | "Hiatus";
  year: number;
  type: "Manga" | "Manhwa" | "Manhua";
  serialization: string;
  genres: string[];
  chapters: number;
  rating: number;
  views: string;
  bookmarks: string;
  cover: string;
  synopsis: string;
  latestChapter: { number: number; title: string; date: string };
  progress?: number; // 0-1 for continue-reading
};

export const mangaList: Manga[] = [
  {
    slug: "the-quiet-blade",
    title: "The Quiet Blade",
    altTitle: "Shizuka na Yaiba",
    author: "Ren Fujimori",
    artist: "Ren Fujimori",
    status: "Ongoing",
    year: 2021,
    type: "Manga",
    serialization: "Monthly Afternoon",
    genres: ["Drama", "Historical", "Slice of Life"],
    chapters: 84,
    rating: 4.7,
    views: "1.2M",
    bookmarks: "94K",
    cover: cover1,
    synopsis:
      "A wandering swordsman without a name walks the mountain roads of a forgotten province, trying to leave the war behind. Each village he passes through asks him to draw his blade one more time — and each refusal costs him a little more of the peace he came looking for.",
    latestChapter: {
      number: 84,
      title: "The road to Hakone",
      date: "2 days ago",
    },
    progress: 0.42,
  },
  {
    slug: "sakura-in-the-afternoon",
    title: "Sakura in the Afternoon",
    altTitle: "Gogo no Sakura",
    author: "Nao Kitagawa",
    artist: "Nao Kitagawa",
    status: "Ongoing",
    year: 2022,
    type: "Manga",
    serialization: "Comic Bunch",
    genres: ["Romance", "Slice of Life", "School"],
    chapters: 47,
    rating: 4.5,
    views: "820K",
    bookmarks: "61K",
    cover: cover2,
    synopsis:
      "Every year the cherry trees bloom for only a week. For Aiko, that week is the one she keeps her promise to visit the tree behind the old school gate — and the boy who might, or might not, be waiting there.",
    latestChapter: { number: 47, title: "The last petal", date: "5 hours ago" },
    progress: 0.68,
  },
  {
    slug: "unit-04",
    title: "Unit 04",
    altTitle: "Yon-gouki",
    author: "Kenji Arai",
    artist: "Miho Sato",
    status: "Ongoing",
    year: 2023,
    type: "Manga",
    serialization: "Weekly Young Jump",
    genres: ["Sci-Fi", "Adventure", "Mystery"],
    chapters: 32,
    rating: 4.6,
    views: "540K",
    bookmarks: "38K",
    cover: cover3,
    synopsis:
      "A maintenance robot wakes up in an alley with no memory of the workshop it was built in. Every lantern it passes lights up as if it remembers — and something much larger is following the trail of light behind it.",
    latestChapter: {
      number: 32,
      title: "The lantern district",
      date: "1 day ago",
    },
    progress: 0.15,
  },
  {
    slug: "midnight-ramen",
    title: "Midnight Ramen",
    altTitle: "Yofuke Ramen",
    author: "Yui Nakamura",
    artist: "Yui Nakamura",
    status: "Completed",
    year: 2019,
    type: "Manga",
    serialization: "Big Comic Original",
    genres: ["Slice of Life", "Cooking", "Drama"],
    chapters: 120,
    rating: 4.8,
    views: "2.4M",
    bookmarks: "182K",
    cover: cover4,
    synopsis:
      "A tiny ramen shop opens only from midnight to seven in the morning. The regulars aren't there for the food — they're there because the master listens, and because in this city that is harder to find than good broth.",
    latestChapter: { number: 120, title: "Last bowl", date: "Feb 2023" },
  },
  {
    slug: "tide-and-line",
    title: "Tide and Line",
    altTitle: "Nami to Ito",
    author: "Haru Ogawa",
    artist: "Haru Ogawa",
    status: "Ongoing",
    year: 2020,
    type: "Manga",
    serialization: "Monthly Comic Beam",
    genres: ["Adventure", "Slice of Life"],
    chapters: 58,
    rating: 4.4,
    views: "410K",
    bookmarks: "27K",
    cover: cover5,
    synopsis:
      "After his grandfather passes, a former office worker inherits a small fishing boat and a logbook full of coordinates. The coordinates don't mark fishing grounds — they mark the places his grandfather went to be alone.",
    latestChapter: {
      number: 58,
      title: "West of the cape",
      date: "3 days ago",
    },
  },
  {
    slug: "grey-avenue",
    title: "Grey Avenue",
    altTitle: "Nezumi-iro no Michi",
    author: "Sora Ito",
    artist: "Daichi Mori",
    status: "Ongoing",
    year: 2022,
    type: "Manga",
    serialization: "Morning",
    genres: ["Mystery", "Crime", "Drama"],
    chapters: 41,
    rating: 4.5,
    views: "690K",
    bookmarks: "52K",
    cover: cover6,
    synopsis:
      "Two detectives who don't like each other are assigned the same cold case for the third time. This time, the file is thinner — and the person who thinned it is still in the department.",
    latestChapter: {
      number: 41,
      title: "The thinner file",
      date: "6 hours ago",
    },
  },
];

export const genresIndex = [
  "Action",
  "Adventure",
  "Comedy",
  "Cooking",
  "Crime",
  "Drama",
  "Fantasy",
  "Historical",
  "Mystery",
  "Romance",
  "School",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
];

export function getManga(slug: string) {
  return mangaList.find((m) => m.slug === slug);
}

export function relatedTo(slug: string) {
  return mangaList.filter((m) => m.slug !== slug).slice(0, 4);
}

export function buildChapters(total: number) {
  const now = Date.now();
  const day = 1000 * 60 * 60 * 24;
  return Array.from({ length: total }, (_, i) => {
    const num = total - i;
    return {
      number: num,
      title: chapterTitles[num % chapterTitles.length],
      date: relativeDate(now - i * day * 4),
      read: i > 6,
    };
  });
}

const chapterTitles = [
  "A quiet arrival",
  "Rain over the valley",
  "The letter, unopened",
  "Something under the floor",
  "West of the cape",
  "The lantern district",
  "Second bowl",
  "Old friends",
  "A missing name",
  "The road to Hakone",
];

function relativeDate(ts: number) {
  const diff = Date.now() - ts;
  const day = 1000 * 60 * 60 * 24;
  if (diff < day) return "Today";
  if (diff < day * 2) return "Yesterday";
  if (diff < day * 30) return `${Math.floor(diff / day)} days ago`;
  if (diff < day * 365) return `${Math.floor(diff / (day * 30))} months ago`;
  return `${Math.floor(diff / (day * 365))} years ago`;
}
