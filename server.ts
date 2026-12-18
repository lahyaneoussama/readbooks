import dns from 'dns';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import type {
  BookChapter,
  BookSummary,
  BookTextData,
  TranslationLanguage,
  TranslationResult,
  WordDefinition,
  WordDefinitionMeaning,
} from './src/types/book.ts';

dns.setDefaultResultOrder('ipv4first');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();
app.use(express.json());

// Simple in-memory caches with TTL to keep browsing and reading instant
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const catalogCache = new Map<string, CacheEntry<{ books: BookSummary[]; count: number; next: string | null }>>();
const bookDetailCache = new Map<string, CacheEntry<BookSummary>>();
const bookTextCache = new Map<string, CacheEntry<BookTextData>>();
const definitionCache = new Map<string, CacheEntry<WordDefinition>>();
const translationCache = new Map<string, CacheEntry<TranslationResult>>();

const ONE_HOUR = 60 * 60 * 1000;

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs = ONE_HOUR) {
  if (map.size > 120) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

interface GutendexBook {
  id: number;
  title: string;
  authors: { name: string; birth_year: number | null; death_year: number | null }[];
  summaries?: string[];
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  download_count: number;
  formats: Record<string, string>;
}

const CURATED_EPIC_BOOKS: BookSummary[] = [
  { id: '2701', title: 'Moby-Dick; or, The Whale', authors: [{ name: 'Herman Melville', birthYear: 1819, deathYear: 1891 }], subjects: ['Whaling', 'Adventure', 'Sea stories'], bookshelves: ['Best Books Ever Listings'], category: 'Adventure', downloadCount: 92400, coverUrl: '/api/cover/2701', languages: ['en'], estimatedPages: 635, synopsis: 'Captain Ahab leads the crew of the Pequod on an obsessive voyage across the seas in pursuit of the great white whale, Moby Dick.' },
  { id: '2600', title: 'War and Peace', authors: [{ name: 'Leo Tolstoy', birthYear: 1828, deathYear: 1910 }], subjects: ['Historical fiction', 'Napoleonic Wars', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'History', downloadCount: 84100, coverUrl: '/api/cover/2600', languages: ['en'], estimatedPages: 1225, synopsis: 'Leo Tolstoy’s monumental epic chronicles Russian society and five aristocratic families through the upheaval of the Napoleonic era.' },
  { id: '135', title: 'Les Misérables', authors: [{ name: 'Victor Hugo', birthYear: 1802, deathYear: 1885 }], subjects: ['Historical fiction', 'Justice', 'France'], bookshelves: ['Best Books Ever Listings'], category: 'Drama', downloadCount: 78300, coverUrl: '/api/cover/135', languages: ['en'], estimatedPages: 1463, synopsis: 'Ex-convict Jean Valjean seeks redemption in nineteenth-century France while pursued relentlessly by Inspector Javert.' },
  { id: '1184', title: 'The Count of Monte Cristo', authors: [{ name: 'Alexandre Dumas', birthYear: 1802, deathYear: 1870 }], subjects: ['Adventure', 'Revenge', 'Historical fiction'], bookshelves: ['Adventure'], category: 'Adventure', downloadCount: 74200, coverUrl: '/api/cover/1184', languages: ['en'], estimatedPages: 1276, synopsis: 'Wrongfully imprisoned Edmond Dantès escapes from the Château d’If, discovers a hidden fortune, and plots an intricate reckoning.' },
  { id: '2554', title: 'Crime and Punishment', authors: [{ name: 'Fyodor Dostoevsky', birthYear: 1821, deathYear: 1881 }], subjects: ['Psychological fiction', 'Crime', 'Philosophy'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', downloadCount: 89500, coverUrl: '/api/cover/2554', languages: ['en'], estimatedPages: 527, synopsis: 'In St. Petersburg, impoverished former student Raskolnikov tests a philosophical theory with a desperate act that haunts his conscience.' },
  { id: '28054', title: 'The Brothers Karamazov', authors: [{ name: 'Fyodor Dostoevsky', birthYear: 1821, deathYear: 1881 }], subjects: ['Philosophical fiction', 'Family', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', downloadCount: 61800, coverUrl: '/api/cover/28054', languages: ['en'], estimatedPages: 824, synopsis: 'Dostoevsky’s final masterwork probes faith, doubt, free will, and family rivalry in nineteenth-century Russia.' },
  { id: '1342', title: 'Pride and Prejudice', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Romance', 'Courtship', 'England'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', downloadCount: 145000, coverUrl: '/api/cover/1342', languages: ['en'], estimatedPages: 432, synopsis: 'Elizabeth Bennet navigates family expectations, sharp wit, and her evolving relationship with the proud Mr. Darcy.' },
  { id: '1400', title: 'Great Expectations', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Coming-of-age', 'Victorian', 'Fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 88200, coverUrl: '/api/cover/1400', languages: ['en'], estimatedPages: 544, synopsis: 'Young orphan Pip rises from humble beginnings through a mysterious benefactor, learning the true meaning of ambition and loyalty.' },
  { id: '1260', title: 'Jane Eyre: An Autobiography', authors: [{ name: 'Charlotte Brontë', birthYear: 1816, deathYear: 1855 }], subjects: ['Gothic fiction', 'Romance', 'Independence'], bookshelves: ['Gothic Fiction'], category: 'Romance', downloadCount: 91000, coverUrl: '/api/cover/1260', languages: ['en'], estimatedPages: 532, synopsis: 'Orphaned Jane Eyre becomes governess at Thornfield Hall, where she encounters the brooding Mr. Rochester and a closely guarded secret.' },
  { id: '1399', title: 'Anna Karenina', authors: [{ name: 'Leo Tolstoy', birthYear: 1828, deathYear: 1910 }], subjects: ['Fiction', 'Society', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 64500, coverUrl: '/api/cover/1399', languages: ['en'], estimatedPages: 864, synopsis: 'Tolstoy weaves together stories of passion, rural life, and moral searching across Imperial Russian high society.' },
  { id: '1661', title: 'The Adventures of Sherlock Holmes', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Detective and mystery stories', 'Short stories'], bookshelves: ['Detective Fiction'], category: 'Mystery', downloadCount: 112000, coverUrl: '/api/cover/1661', languages: ['en'], estimatedPages: 307, synopsis: 'Twelve classic cases solved by London’s legendary consulting detective Sherlock Holmes and Dr. John Watson.' },
  { id: '345', title: 'Dracula', authors: [{ name: 'Bram Stoker', birthYear: 1847, deathYear: 1912 }], subjects: ['Horror tales', 'Gothic fiction', 'Vampires'], bookshelves: ['Gothic Fiction'], category: 'Gothic', downloadCount: 95400, coverUrl: '/api/cover/345', languages: ['en'], estimatedPages: 418, synopsis: 'Told through letters and journals, Jonathan Harker and Professor Van Helsing confront Count Dracula’s arrival in Victorian England.' },
  { id: '84', title: 'Frankenstein; Or, The Modern Prometheus', authors: [{ name: 'Mary Wollstonecraft Shelley', birthYear: 1797, deathYear: 1851 }], subjects: ['Science fiction', 'Gothic fiction'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', downloadCount: 121000, coverUrl: '/api/cover/84', languages: ['en'], estimatedPages: 280, synopsis: 'Victor Frankenstein’s ambitious scientific creation awakens to a world that rejects him, sparking a tragic pursuit across the Arctic.' },
  { id: '1727', title: 'The Odyssey', authors: [{ name: 'Homer', birthYear: -750, deathYear: -650 }], subjects: ['Epic poetry', 'Mythology', 'Adventure'], bookshelves: ['Classical Antiquity'], category: 'Adventure', downloadCount: 72100, coverUrl: '/api/cover/1727', languages: ['en'], estimatedPages: 490, synopsis: 'Odysseus journeys across mythical seas for ten years to return home to Ithaca and his wife Penelope.' },
  { id: '174', title: 'The Picture of Dorian Gray', authors: [{ name: 'Oscar Wilde', birthYear: 1854, deathYear: 1900 }], subjects: ['Philosophical fiction', 'Gothic', 'London'], bookshelves: ['Gothic Fiction'], category: 'Fiction', level: 'C1', downloadCount: 103000, coverUrl: '/api/cover/174', languages: ['en'], estimatedPages: 254, synopsis: 'A young man remains eternally youthful while his hidden portrait ages and records every moral compromise he makes.' },
  { id: '996', title: 'Don Quixote', authors: [{ name: 'Miguel de Cervantes Saavedra', birthYear: 1547, deathYear: 1616 }], subjects: ['Satire', 'Adventure', 'Chivalry'], bookshelves: ['Best Books Ever Listings'], category: 'Adventure', downloadCount: 68400, coverUrl: '/api/cover/996', languages: ['en'], estimatedPages: 1023, synopsis: 'Alonso Quixano sets off across La Mancha with his loyal squire Sancho Panza to revive the age of chivalry.' },
  { id: '98', title: 'A Tale of Two Cities', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Historical fiction', 'French Revolution'], bookshelves: ['Historical Fiction'], category: 'History', downloadCount: 79200, coverUrl: '/api/cover/98', languages: ['en'], estimatedPages: 448, synopsis: 'Set between London and Paris before and during the French Revolution, Dickens traces sacrifice, love, and political upheaval.' },
  { id: '768', title: 'Wuthering Heights', authors: [{ name: 'Emily Brontë', birthYear: 1818, deathYear: 1848 }], subjects: ['Gothic fiction', 'Romance', 'Yorkshire'], bookshelves: ['Gothic Fiction'], category: 'Romance', downloadCount: 73900, coverUrl: '/api/cover/768', languages: ['en'], estimatedPages: 416, synopsis: 'A tempestuous tale of passion, pride, and haunting obsession on the wild Yorkshire moors.' },
  { id: '158', title: 'Emma', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Romance', 'Comedy of manners'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', downloadCount: 65300, coverUrl: '/api/cover/158', languages: ['en'], estimatedPages: 474, synopsis: 'Clever and confident Emma Woodhouse delights in matchmaking for her friends until her own heart surprises her.' },
  { id: '161', title: 'Sense and Sensibility', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Romance', 'Sisters', 'England'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 61200, coverUrl: '/api/cover/161', languages: ['en'], estimatedPages: 380, synopsis: 'Sisters Elinor and Marianne Dashwood experience love, loss, and social expectation in Georgian England.' },
  { id: '766', title: 'David Copperfield', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Coming-of-age', 'Victorian'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 54100, coverUrl: '/api/cover/766', languages: ['en'], estimatedPages: 882, synopsis: 'Dickens’s semi-autobiographical masterpiece following David from troubled childhood to literary maturity.' },
  { id: '145', title: 'Middlemarch', authors: [{ name: 'George Eliot', birthYear: 1819, deathYear: 1880 }], subjects: ['Social realism', 'Provincial life'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 48600, coverUrl: '/api/cover/145', languages: ['en'], estimatedPages: 880, synopsis: 'A rich portrait of an English provincial town exploring marriage, idealism, medicine, and quiet ambition.' },
  { id: '4300', title: 'Ulysses', authors: [{ name: 'James Joyce', birthYear: 1882, deathYear: 1941 }], subjects: ['Modernist fiction', 'Dublin'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'C1', downloadCount: 63900, coverUrl: '/api/cover/4300', languages: ['en'], estimatedPages: 730, synopsis: 'One unforgettable June day in Dublin following Leopold Bloom and Stephen Dedalus through stream-of-consciousness prose.' },
  { id: '2680', title: 'Meditations', authors: [{ name: 'Marcus Aurelius', birthYear: 121, deathYear: 180 }], subjects: ['Stoicism', 'Philosophy'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 84200, coverUrl: '/api/cover/2680', languages: ['en'], estimatedPages: 210, synopsis: 'Private philosophical reflections by Roman Emperor Marcus Aurelius on resilience, clarity, and living with purpose.' },
  { id: '132', title: 'The Art of War', authors: [{ name: 'Sun Tzu', birthYear: -544, deathYear: -496 }], subjects: ['Strategy', 'Philosophy'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 92100, coverUrl: '/api/cover/132', languages: ['en'], estimatedPages: 140, synopsis: 'Ancient treatise on strategy, adaptability, preparation, and leadership.' },
  { id: '1232', title: 'The Prince', authors: [{ name: 'Niccolò Machiavelli', birthYear: 1469, deathYear: 1527 }], subjects: ['Political science', 'History'], bookshelves: ['Philosophy'], category: 'History', downloadCount: 77400, coverUrl: '/api/cover/1232', languages: ['en'], estimatedPages: 152, synopsis: 'Renaissance classic examining leadership, statecraft, and political power.' },
  { id: '16328', title: 'Beowulf', authors: [{ name: 'Anonymous', birthYear: null, deathYear: null }], subjects: ['Epic poetry', 'Mythology'], bookshelves: ['Poetry'], category: 'Poetry', downloadCount: 59300, coverUrl: '/api/cover/16328', languages: ['en'], estimatedPages: 188, synopsis: 'Old English heroic epic recounting Beowulf’s battles with Grendel and a great dragon.' },
  { id: '2147', title: 'The Works of Edgar Allan Poe — Volume 1', authors: [{ name: 'Edgar Allan Poe', birthYear: 1809, deathYear: 1849 }], subjects: ['Mystery', 'Short stories', 'Gothic'], bookshelves: ['Detective Fiction'], category: 'Mystery', downloadCount: 62500, coverUrl: '/api/cover/2147', languages: ['en'], estimatedPages: 340, synopsis: 'Suspenseful tales of mystery, deduction, and psychological intensity by Edgar Allan Poe.' },
  { id: '205', title: 'Walden, and On The Duty Of Civil Disobedience', authors: [{ name: 'Henry David Thoreau', birthYear: 1817, deathYear: 1862 }], subjects: ['Nature', 'Philosophy'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 58900, coverUrl: '/api/cover/205', languages: ['en'], estimatedPages: 352, synopsis: 'Thoreau’s reflections on simple living in nature beside Walden Pond and individual conscience.' },
  { id: '1998', title: 'Thus Spake Zarathustra', authors: [{ name: 'Friedrich Nietzsche', birthYear: 1844, deathYear: 1900 }], subjects: ['Philosophy', 'Poetry'], bookshelves: ['Philosophy'], category: 'Philosophy', level: 'C1', downloadCount: 67800, coverUrl: '/api/cover/1998', languages: ['en'], estimatedPages: 360, synopsis: 'Philosophical prose poem exploring self-overcoming, creativity, and human purpose.' },
  { id: '3207', title: 'Leviathan', authors: [{ name: 'Thomas Hobbes', birthYear: 1588, deathYear: 1679 }], subjects: ['Philosophy', 'Political science'], bookshelves: ['Philosophy'], category: 'History', downloadCount: 49800, coverUrl: '/api/cover/3207', languages: ['en'], estimatedPages: 640, synopsis: 'Foundational work of political philosophy exploring the social contract and civil society.' },
  { id: '141', title: 'Mansfield Park', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Fiction', 'Society', 'England'], bookshelves: ['Fiction'], category: 'Romance', downloadCount: 41000, coverUrl: '/api/cover/141', languages: ['en'], estimatedPages: 480, synopsis: 'Quiet, observant Fanny Price navigates life among her wealthy cousins at Mansfield Park.' },
  { id: '105', title: 'Persuasion', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Romance', 'Second chances'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 53400, coverUrl: '/api/cover/105', languages: ['en'], estimatedPages: 272, synopsis: 'Eight years after refusing Captain Wentworth, Anne Elliot gets a second chance at love.' },
  { id: '140', title: 'The Jungle', authors: [{ name: 'Upton Sinclair', birthYear: 1878, deathYear: 1968 }], subjects: ['Social realism', 'History'], bookshelves: ['Best Books Ever Listings'], category: 'History', downloadCount: 46700, coverUrl: '/api/cover/140', languages: ['en'], estimatedPages: 412, synopsis: 'Powerful social novel chronicling an immigrant family’s struggle in early twentieth-century Chicago.' },
];

const CURATED_GRADED_BOOKS: BookSummary[] = [
  // A1 Beginner
  { id: '14838', title: 'The Tale of Peter Rabbit', authors: [{ name: 'Beatrix Potter', birthYear: 1866, deathYear: 1943 }], subjects: ['Animals', 'Beginner stories'], bookshelves: ['Children'], category: 'Fiction', level: 'A1', downloadCount: 54000, coverUrl: '/api/cover/14838', languages: ['en'], estimatedPages: 38, synopsis: 'A playful young rabbit sneaks into Mr. McGregor’s vegetable garden despite his mother’s warning. Short, clear sentences ideal for A1 English learners.' },
  { id: '21', title: 'Aesop’s Fables', authors: [{ name: 'Aesop', birthYear: -620, deathYear: -564 }], subjects: ['Fables', 'Short stories', 'Morals'], bookshelves: ['Children'], category: 'Fiction', level: 'A1', downloadCount: 68000, coverUrl: '/api/cover/21', languages: ['en'], estimatedPages: 120, synopsis: 'Classic short animal fables with simple everyday English and clear life lessons.' },
  { id: '14640', title: 'McGuffey’s First Eclectic Reader', authors: [{ name: 'William Holmes McGuffey', birthYear: 1800, deathYear: 1873 }], subjects: ['English reader', 'Beginner'], bookshelves: ['Education'], category: 'History', level: 'A1', downloadCount: 39000, coverUrl: '/api/cover/14640', languages: ['en'], estimatedPages: 96, synopsis: 'Progressive beginner English lessons and short reading passages created specifically to build foundational vocabulary.' },
  { id: '14668', title: 'McGuffey’s Second Eclectic Reader', authors: [{ name: 'William Holmes McGuffey', birthYear: 1800, deathYear: 1873 }], subjects: ['English reader', 'Elementary'], bookshelves: ['Education'], category: 'History', level: 'A1', downloadCount: 34000, coverUrl: '/api/cover/14668', languages: ['en'], estimatedPages: 144, synopsis: 'Step-by-step short stories and dialogues that gently expand everyday English reading fluency.' },
  { id: '2591', title: 'Grimms’ Fairy Tales', authors: [{ name: 'Jacob Grimm & Wilhelm Grimm', birthYear: 1785, deathYear: 1863 }], subjects: ['Fairy tales', 'Short stories'], bookshelves: ['Fantasy'], category: 'Fantasy', level: 'A1', downloadCount: 91000, coverUrl: '/api/cover/2591', languages: ['en'], estimatedPages: 185, synopsis: 'Beloved folk tales with accessible storytelling, clear dialogue, and memorable characters.' },
  { id: '1597', title: 'Andersen’s Fairy Tales', authors: [{ name: 'Hans Christian Andersen', birthYear: 1805, deathYear: 1875 }], subjects: ['Fairy tales', 'Short stories'], bookshelves: ['Children'], category: 'Fantasy', level: 'A1', downloadCount: 64000, coverUrl: '/api/cover/1597', languages: ['en'], estimatedPages: 168, synopsis: 'Timeless short tales including The Ugly Duckling and The Little Match Girl written in approachable English.' },

  // A2 Elementary
  { id: '11', title: 'Alice’s Adventures in Wonderland', authors: [{ name: 'Lewis Carroll', birthYear: 1832, deathYear: 1898 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Fantasy'], category: 'Fantasy', level: 'A2', downloadCount: 132000, coverUrl: '/api/cover/11', languages: ['en'], estimatedPages: 165, synopsis: 'Alice falls down a rabbit hole into a whimsical world of talking creatures and playful riddles.' },
  { id: '12', title: 'Through the Looking-Glass', authors: [{ name: 'Lewis Carroll', birthYear: 1832, deathYear: 1898 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Fantasy'], category: 'Fantasy', level: 'A2', downloadCount: 72000, coverUrl: '/api/cover/12', languages: ['en'], estimatedPages: 176, synopsis: 'Alice steps through a mirror into a chessboard world of clever wordplay and gentle puzzles.' },
  { id: '55', title: 'The Wonderful Wizard of Oz', authors: [{ name: 'L. Frank Baum', birthYear: 1856, deathYear: 1919 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Children'], category: 'Fantasy', level: 'A2', downloadCount: 84000, coverUrl: '/api/cover/55', languages: ['en'], estimatedPages: 180, synopsis: 'Dorothy and her dog Toto travel along the Yellow Brick Road with new friends to find their way back home.' },
  { id: '16', title: 'Peter Pan', authors: [{ name: 'J. M. Barrie', birthYear: 1860, deathYear: 1937 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Fantasy'], category: 'Adventure', level: 'A2', downloadCount: 79000, coverUrl: '/api/cover/16', languages: ['en'], estimatedPages: 192, synopsis: 'Peter Pan takes Wendy and her brothers flying to Neverland, home of fairies, Lost Boys, and Captain Hook.' },
  { id: '271', title: 'Black Beauty', authors: [{ name: 'Anna Sewell', birthYear: 1820, deathYear: 1878 }], subjects: ['Animals', 'Fiction'], bookshelves: ['Animals'], category: 'Fiction', level: 'A2', downloadCount: 52000, coverUrl: '/api/cover/271', languages: ['en'], estimatedPages: 210, synopsis: 'Told in gentle, clear first-person prose from the perspective of a noble horse growing up in England.' },
  { id: '236', title: 'The Jungle Book', authors: [{ name: 'Rudyard Kipling', birthYear: 1865, deathYear: 1936 }], subjects: ['Animals', 'Adventure'], bookshelves: ['Adventure'], category: 'Adventure', level: 'A2', downloadCount: 76000, coverUrl: '/api/cover/236', languages: ['en'], estimatedPages: 195, synopsis: 'Mowgli grows up in the Indian jungle among wolves, Baloo the bear, and Bagheera the panther.' },
  { id: '74', title: 'The Adventures of Tom Sawyer', authors: [{ name: 'Mark Twain', birthYear: 1835, deathYear: 1910 }], subjects: ['Adventure', 'Youth'], bookshelves: ['Adventure'], category: 'Adventure', level: 'A2', downloadCount: 88000, coverUrl: '/api/cover/74', languages: ['en'], estimatedPages: 240, synopsis: 'Mischievous Tom Sawyer dreams up riverside escapades and treasure hunts in a quiet Missouri town.' },

  // B1 Intermediate
  { id: '120', title: 'Treasure Island', authors: [{ name: 'Robert Louis Stevenson', birthYear: 1850, deathYear: 1894 }], subjects: ['Pirates', 'Adventure'], bookshelves: ['Adventure'], category: 'Adventure', level: 'B1', downloadCount: 96000, coverUrl: '/api/cover/120', languages: ['en'], estimatedPages: 245, synopsis: 'Young Jim Hawkins discovers a hidden treasure map and sails across the ocean with the cunning Long John Silver.' },
  { id: '113', title: 'The Secret Garden', authors: [{ name: 'Frances Hodgson Burnett', birthYear: 1849, deathYear: 1924 }], subjects: ['Fiction', 'Nature'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 74000, coverUrl: '/api/cover/113', languages: ['en'], estimatedPages: 268, synopsis: 'Mary Lennox uncovers a locked, forgotten garden in Yorkshire that transforms her life and everyone around her.' },
  { id: '45', title: 'Anne of Green Gables', authors: [{ name: 'Lucy Maud Montgomery', birthYear: 1874, deathYear: 1942 }], subjects: ['Coming-of-age', 'Fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 83000, coverUrl: '/api/cover/45', languages: ['en'], estimatedPages: 310, synopsis: 'Imaginative orphan Anne Shirley arrives at Green Gables farm and wins over Prince Edward Island with her warmth.' },
  { id: '46', title: 'A Christmas Carol', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Holiday', 'Classic'], bookshelves: ['Christmas'], category: 'Fiction', level: 'B1', downloadCount: 118000, coverUrl: '/api/cover/46', languages: ['en'], estimatedPages: 112, synopsis: 'Miserly Ebenezer Scrooge is visited on Christmas Eve by three spirits who show him how to change his life.' },
  { id: '103', title: 'Around the World in Eighty Days', authors: [{ name: 'Jules Verne', birthYear: 1828, deathYear: 1905 }], subjects: ['Travel', 'Adventure'], bookshelves: ['Adventure'], category: 'Adventure', level: 'B1', downloadCount: 69000, coverUrl: '/api/cover/103', languages: ['en'], estimatedPages: 240, synopsis: 'Phileas Fogg wagers he can circle the globe in just eighty days, racing against trains, ships, and a persistent detective.' },
  { id: '215', title: 'The Call of the Wild', authors: [{ name: 'Jack London', birthYear: 1876, deathYear: 1916 }], subjects: ['Adventure', 'Nature'], bookshelves: ['Adventure'], category: 'Adventure', level: 'B1', downloadCount: 77000, coverUrl: '/api/cover/215', languages: ['en'], estimatedPages: 145, synopsis: 'Buck, a strong California house dog, is swept into the Yukon gold rush and discovers his wild instincts.' },
  { id: '514', title: 'Little Women', authors: [{ name: 'Louisa May Alcott', birthYear: 1832, deathYear: 1888 }], subjects: ['Family', 'Coming-of-age'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 94000, coverUrl: '/api/cover/514', languages: ['en'], estimatedPages: 440, synopsis: 'Meg, Jo, Beth, and Amy March grow up together in New England, balancing dreams, art, and sisterhood.' },
  { id: '730', title: 'Oliver Twist', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Fiction', 'London'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 78000, coverUrl: '/api/cover/730', languages: ['en'], estimatedPages: 412, synopsis: 'Orphan boy Oliver Twist escapes a harsh workhouse and searches for kindness in nineteenth-century London.' },
  { id: '164', title: 'Twenty Thousand Leagues under the Sea', authors: [{ name: 'Jules Verne', birthYear: 1828, deathYear: 1905 }], subjects: ['Sci-Fi', 'Adventure'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B1', downloadCount: 71000, coverUrl: '/api/cover/164', languages: ['en'], estimatedPages: 340, synopsis: 'Professor Aronnax explores the ocean depths aboard Captain Nemo’s mysterious submarine, the Nautilus.' },

  // B2 Upper-Intermediate
  { id: '64317', title: 'The Great Gatsby', authors: [{ name: 'F. Scott Fitzgerald', birthYear: 1896, deathYear: 1940 }], subjects: ['Jazz Age', 'American fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B2', downloadCount: 158000, coverUrl: '/api/cover/64317', languages: ['en'], estimatedPages: 196, synopsis: 'Nick Carraway observes the dazzling, tragic world of millionaire Jay Gatsby in 1920s New York.' },
  { id: '35', title: 'The Time Machine', authors: [{ name: 'H. G. Wells', birthYear: 1866, deathYear: 1946 }], subjects: ['Science fiction', 'Time travel'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B2', downloadCount: 91000, coverUrl: '/api/cover/35', languages: ['en'], estimatedPages: 128, synopsis: 'A Victorian inventor builds a machine to travel thousands of years into the future and witnesses humanity’s distant fate.' },
  { id: '36', title: 'The War of the Worlds', authors: [{ name: 'H. G. Wells', birthYear: 1866, deathYear: 1946 }], subjects: ['Science fiction', 'Invasion'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B2', downloadCount: 75000, coverUrl: '/api/cover/36', languages: ['en'], estimatedPages: 215, synopsis: 'Martian cylinders land outside London, igniting humanity’s gripping struggle for survival.' },
  { id: '43', title: 'The Strange Case of Dr. Jekyll and Mr. Hyde', authors: [{ name: 'Robert Louis Stevenson', birthYear: 1850, deathYear: 1894 }], subjects: ['Mystery', 'Gothic'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 98000, coverUrl: '/api/cover/43', languages: ['en'], estimatedPages: 118, synopsis: 'A respected London doctor’s secret experiment splits human nature into two opposing selves.' },
  { id: '2852', title: 'The Hound of the Baskervilles', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Detective', 'Mystery'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 86000, coverUrl: '/api/cover/2852', languages: ['en'], estimatedPages: 230, synopsis: 'Sherlock Holmes investigates an ancient family curse and a spectral hound haunting the misty Devonshire moors.' },
  { id: '244', title: 'A Study in Scarlet', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Detective', 'Mystery'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 74000, coverUrl: '/api/cover/244', languages: ['en'], estimatedPages: 164, synopsis: 'Dr. Watson meets Sherlock Holmes for the first time and assists him on a baffling London murder case.' },
  { id: '2097', title: 'The Sign of the Four', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Detective', 'Mystery'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 62000, coverUrl: '/api/cover/2097', languages: ['en'], estimatedPages: 158, synopsis: 'A mysterious pearl arrives each year, drawing Holmes and Watson into a tangled treasure mystery.' },
  { id: '5200', title: 'Metamorphosis', authors: [{ name: 'Franz Kafka', birthYear: 1883, deathYear: 1924 }], subjects: ['Psychological fiction', 'Modern classic'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', level: 'B2', downloadCount: 115000, coverUrl: '/api/cover/5200', languages: ['en'], estimatedPages: 88, synopsis: 'Gregor Samsa wakes one morning transformed into a giant insect, testing his family’s loyalty and compassion.' },
  { id: '1952', title: 'The Yellow Wallpaper', authors: [{ name: 'Charlotte Perkins Gilman', birthYear: 1860, deathYear: 1935 }], subjects: ['Psychological fiction', 'Short stories'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B2', downloadCount: 92000, coverUrl: '/api/cover/1952', languages: ['en'], estimatedPages: 48, synopsis: 'Gripping short psychological classic told through private diary entries during a summer rest cure.' },
  { id: '219', title: 'Heart of Darkness', authors: [{ name: 'Joseph Conrad', birthYear: 1857, deathYear: 1924 }], subjects: ['Adventure', 'Psychological fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Adventure', level: 'B2', downloadCount: 82000, coverUrl: '/api/cover/219', languages: ['en'], estimatedPages: 136, synopsis: 'Marlow pilots a steamboat up a mist-shrouded river in search of the enigmatic ivory trader Kurtz.' },
];

interface CuratedArabicEntry extends BookSummary {
  wikisourceTitle: string;
}

const CURATED_ARABIC_BOOKS: CuratedArabicEntry[] = [
  {
    id: 'ar_broken_wings',
    title: 'الأجنحة المتكسرة',
    wikisourceTitle: 'الأجنحة المتكسرة',
    authors: [{ name: 'جبران خليل جبران', birthYear: 1883, deathYear: 1931 }],
    subjects: ['رواية', 'أدب عربي', 'رومانسية'],
    bookshelves: ['روايات عربية'],
    category: 'Romance',
    isNovel: true,
    downloadCount: 98000,
    coverUrl: '/api/cover/ar_broken_wings',
    languages: ['ar'],
    estimatedPages: 112,
    synopsis: 'رواية شاعرية خالدة لجبران خليل جبران تروي قصة حب أول طاهر في بيروت وما تواجهه من قيود اجتماعية وتقاليد قاسية.',
  },
  {
    id: 'ar_hayy_ibn_yaqzan',
    title: 'حي بن يقظان',
    wikisourceTitle: 'حي بن يقظان',
    authors: [{ name: 'ابن طفيل الأندلسي', birthYear: 1105, deathYear: 1185 }],
    subjects: ['رواية فلسفية', 'أدب أندلسي', 'فلسفة'],
    bookshelves: ['روايات عربية'],
    category: 'Philosophy',
    isNovel: true,
    downloadCount: 87000,
    coverUrl: '/api/cover/ar_hayy_ibn_yaqzan',
    languages: ['ar'],
    estimatedPages: 145,
    synopsis: 'من أوائل الروايات الفلسفية في التراث الإنساني؛ طفل ينشأ وحيداً في جزيرة نائية ويكتشف أسرار الطبيعة والعقل بالتأمل.',
  },
  {
    id: 'ar_1001_nights',
    title: 'ألف ليلة وليلة',
    wikisourceTitle: 'ألف ليلة وليلة/الجزء الأول',
    authors: [{ name: 'تراث أدبي عربي', birthYear: null, deathYear: null }],
    subjects: ['حكايات', 'روايات', 'تراث'],
    bookshelves: ['روايات عربية'],
    category: 'Fantasy',
    isNovel: true,
    downloadCount: 142000,
    coverUrl: '/api/cover/ar_1001_nights',
    languages: ['ar'],
    estimatedPages: 480,
    synopsis: 'أشهر مجموعة حكايات روائية عربية ترويها شهرزاد ليلة بعد ليلة، مليئة بالمغامرات والعجائب والحكمة الشعبية.',
  },
  {
    id: 'ar_kalila_dimna',
    title: 'كليلة ودمنة',
    wikisourceTitle: 'كليلة ودمنة',
    authors: [{ name: 'عبد الله بن المقفع', birthYear: 724, deathYear: 759 }],
    subjects: ['قصص', 'حكمة', 'أدب كلاسيكي'],
    bookshelves: ['قصص وحكم'],
    category: 'Fiction',
    isNovel: true,
    downloadCount: 115000,
    coverUrl: '/api/cover/ar_kalila_dimna',
    languages: ['ar'],
    estimatedPages: 260,
    synopsis: 'قصص رمزية بديعة على ألسنة الحيوان تجمع بين متعة السرد وعمق الحكمة السياسية والأخلاقية بأسلوب عربي رفيع.',
  },
  {
    id: 'ar_bukhala',
    title: 'البخلاء',
    wikisourceTitle: 'البخلاء',
    authors: [{ name: 'أبو عثمان الجاحظ', birthYear: 776, deathYear: 868 }],
    subjects: ['أدب ساخر', 'نوادر', 'قصص'],
    bookshelves: ['أدب عربي'],
    category: 'Fiction',
    isNovel: false,
    downloadCount: 79000,
    coverUrl: '/api/cover/ar_bukhala',
    languages: ['ar'],
    estimatedPages: 310,
    synopsis: 'تحفة الجاحظ في السرد الواقعي الساخر؛ يرصد نوادر البخلاء وطبائع المجتمع العباسي بلغة حية طريفة.',
  },
  {
    id: 'ar_tawq_hamama',
    title: 'طوق الحمامة في الألفة والألاف',
    wikisourceTitle: 'طوق الحمامة',
    authors: [{ name: 'ابن حزم الأندلسي', birthYear: 994, deathYear: 1064 }],
    subjects: ['أدب أندلسي', 'حب', 'شعر ونثر'],
    bookshelves: ['أدب أندلسي'],
    category: 'Romance',
    isNovel: false,
    downloadCount: 83000,
    coverUrl: '/api/cover/ar_tawq_hamama',
    languages: ['ar'],
    estimatedPages: 220,
    synopsis: 'أشهر كتاب أندلسي في تحليل النفس الإنسانية وعلامات المودة والوفاء، ممزوجاً بالشعر والقصص الواقعية من قرطبة.',
  },
  {
    id: 'ar_man_almalum',
    title: 'من الملوم',
    wikisourceTitle: 'من الملوم',
    authors: [{ name: 'أدب روائي عربي', birthYear: null, deathYear: null }],
    subjects: ['رواية', 'دراما اجتماعية'],
    bookshelves: ['روايات عربية'],
    category: 'Fiction',
    isNovel: true,
    downloadCount: 42000,
    coverUrl: '/api/cover/ar_man_almalum',
    languages: ['ar'],
    estimatedPages: 165,
    synopsis: 'رواية اجتماعية شيقة تتناول الصراعات العائلية والقرارات الأخلاقية في قالب درامي واضح.',
  },
  {
    id: 'ar_tom_sawyer',
    title: 'مغامرات توم سوير',
    wikisourceTitle: 'مغامرات توم سوير',
    authors: [{ name: 'مارك توين', birthYear: 1835, deathYear: 1910 }],
    subjects: ['رواية', 'مغامرات'],
    bookshelves: ['روايات عربية'],
    category: 'Adventure',
    isNovel: true,
    downloadCount: 61000,
    coverUrl: '/api/cover/ar_tom_sawyer',
    languages: ['ar'],
    estimatedPages: 190,
    synopsis: 'الترجمة العربية الكلاسيكية لمغامرات الفتى المشاكس توم سوير وصديقه هاكلبري فن على ضفاف النهر.',
  },
  {
    id: 'ar_five_children',
    title: 'الأطفال الخمسة وعفريت الرمال',
    wikisourceTitle: 'الأطفال الخمسة وعفريت الرمال',
    authors: [{ name: 'إديث نسبيت', birthYear: 1858, deathYear: 1924 }],
    subjects: ['رواية', 'خيال ومغامرة'],
    bookshelves: ['روايات عربية'],
    category: 'Fantasy',
    isNovel: true,
    downloadCount: 47000,
    coverUrl: '/api/cover/ar_five_children',
    languages: ['ar'],
    estimatedPages: 175,
    synopsis: 'رواية خيالية ممتعة باللغة العربية الفصحى الميسرة حول خمسة إخوة يكتشفون كائناً غريباً يحقق أمنياتهم اليومية.',
  },
  {
    id: 'ar_princess_england',
    title: 'أميرة إنكلترة',
    wikisourceTitle: 'أميرة إنكلترة',
    authors: [{ name: 'أدب عالمي مترجم', birthYear: null, deathYear: null }],
    subjects: ['رواية', 'تاريخ ورومانسية'],
    bookshelves: ['روايات عربية'],
    category: 'Romance',
    isNovel: true,
    downloadCount: 38000,
    coverUrl: '/api/cover/ar_princess_england',
    languages: ['ar'],
    estimatedPages: 140,
    synopsis: 'رواية تاريخية عاطفية مترجمة بأسلوب عربي أدبي متين تدور أحداثها في البلاط الأوروبي.',
  },
  {
    id: 'ar_zir_salem',
    title: 'سيرة الزير سالم',
    wikisourceTitle: 'الزير سالم',
    authors: [{ name: 'سيرة شعبية عربية', birthYear: null, deathYear: null }],
    subjects: ['ملحمة', 'رواية شعبية', 'تاريخ'],
    bookshelves: ['روايات عربية'],
    category: 'Adventure',
    isNovel: true,
    downloadCount: 74000,
    coverUrl: '/api/cover/ar_zir_salem',
    languages: ['ar'],
    estimatedPages: 280,
    synopsis: 'الملحمة العربية الشهيرة التي تروي شجاعة عدي بن ربيعة (المهلهل) وأحداث حرب البسوس.',
  },
  {
    id: 'ar_nazaratt',
    title: 'النظرات',
    wikisourceTitle: 'النظرات',
    authors: [{ name: 'مصطفى لطفي المنفلوطي', birthYear: 1876, deathYear: 1924 }],
    subjects: ['أدب حديث', 'قصص ومقالات'],
    bookshelves: ['أدب عربي'],
    category: 'Fiction',
    isNovel: false,
    downloadCount: 91000,
    coverUrl: '/api/cover/ar_nazaratt',
    languages: ['ar'],
    estimatedPages: 340,
    synopsis: 'مجموعة مقالات وقصص وجدانية للمنفلوطي تجمع بين رقة الأسلوب العربي الحديث ونبل المعاني الإنسانية.',
  },
  {
    id: 'ar_ghufran',
    title: 'رسالة الغفران',
    wikisourceTitle: 'رسالة الغفران',
    authors: [{ name: 'أبو العلاء المعري', birthYear: 973, deathYear: 1057 }],
    subjects: ['أدب كلاسيكي', 'تخييل'],
    bookshelves: ['أدب عربي'],
    category: 'Philosophy',
    isNovel: false,
    downloadCount: 68000,
    coverUrl: '/api/cover/ar_ghufran',
    languages: ['ar'],
    estimatedPages: 295,
    synopsis: 'رحلة خيالية فريدة لأبي العلاء المعري يلتقي فيها شعراء الجاهلية والإسلام في حوارات أدبية ونقدية مدهشة.',
  },
  {
    id: 'ar_adab_saghir',
    title: 'الأدب الصغير',
    wikisourceTitle: 'الأدب الصغير',
    authors: [{ name: 'عبد الله بن المقفع', birthYear: 724, deathYear: 759 }],
    subjects: ['حكمة', 'أخلاق', 'أدب'],
    bookshelves: ['أدب عربي'],
    category: 'Philosophy',
    isNovel: false,
    downloadCount: 54000,
    coverUrl: '/api/cover/ar_adab_saghir',
    languages: ['ar'],
    estimatedPages: 84,
    synopsis: 'رسالة موجزة عميقة في تهذيب النفس، طلب المعرفة، وحسن التدبير بلغة عربية صافية.',
  },
  {
    id: 'ar_adab_kabir',
    title: 'الأدب الكبير',
    wikisourceTitle: 'الأدب الكبير',
    authors: [{ name: 'عبد الله بن المقفع', birthYear: 724, deathYear: 759 }],
    subjects: ['سياسة', 'صداقة', 'أخلاق'],
    bookshelves: ['أدب عربي'],
    category: 'Philosophy',
    isNovel: false,
    downloadCount: 57000,
    coverUrl: '/api/cover/ar_adab_kabir',
    languages: ['ar'],
    estimatedPages: 110,
    synopsis: 'كتاب تأسيسي في آداب الصداقة ومعاملة الناس والحكم الرشيد بأسلوب النثر العربي البليغ.',
  },
  {
    id: 'ar_muqaddimah',
    title: 'مقدمة ابن خلدون',
    wikisourceTitle: 'مقدمة ابن خلدون',
    authors: [{ name: 'عبد الرحمن بن خلدون', birthYear: 1332, deathYear: 1406 }],
    subjects: ['تاريخ', 'علم الاجتماع', 'فكر'],
    bookshelves: ['تاريخ وفكر'],
    category: 'History',
    isNovel: false,
    downloadCount: 129000,
    coverUrl: '/api/cover/ar_muqaddimah',
    languages: ['ar'],
    estimatedPages: 620,
    synopsis: 'العمل التأسيسي لعلم الاجتماع وفلسفة التاريخ، يحلل فيه ابن خلدون العمران البشري وقيام الدول وازدهار العلوم.',
  },
];

const WIKISOURCE_HEADERS = { 'User-Agent': 'RBooksApp/1.0 (https://r-books.app)' };

function cleanWikisourceHtmlToParagraphs(html: string): string[] {
  const stripped = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<table[\s\S]*?<\/table>/gi, ' ')
    .replace(/<sup[^>]*class="[^"]*reference[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<span[^>]*class="[^"]*mw-editsection[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<div[^>]*class="[^"]*(?:ws-noexport|noprint|navigation|headertemplate)[^"]*"[^>]*>[\s\S]*?<\/div>/gi, ' ');

  const blocks = stripped
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote|br)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .split(/\n{2,}/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2 && !/^[\[\]←→•·|\-]+$/.test(line) && !/^تنزيل بصيغة/.test(line));

  return blocks;
}

function splitArabicParagraphsIntoChapters(paragraphs: string[]): BookChapter[] {
  if (paragraphs.length === 0) return [];
  const chapters: BookChapter[] = [];
  let bucket: string[] = [];
  let words = 0;

  for (const para of paragraphs) {
    const wc = para.split(/\s+/).filter(Boolean).length;
    bucket.push(para);
    words += wc;
    if (words >= 1200) {
      chapters.push({
        index: chapters.length,
        title: `القسم ${chapters.length + 1}`,
        paragraphs: bucket,
        wordCount: words,
        readMinutes: Math.max(1, Math.round(words / 180)),
      });
      bucket = [];
      words = 0;
    }
  }
  if (bucket.length > 0) {
    chapters.push({
      index: chapters.length,
      title: chapters.length === 0 ? 'النص الكامل' : `القسم ${chapters.length + 1}`,
      paragraphs: bucket,
      wordCount: words,
      readMinutes: Math.max(1, Math.round(words / 180)),
    });
  }
  return chapters;
}

async function fetchWikisourcePageParagraphs(titleOrId: { title?: string; pageid?: string }): Promise<{ title: string; paragraphs: string[] }> {
  const param = titleOrId.pageid
    ? `pageid=${encodeURIComponent(titleOrId.pageid)}`
    : `page=${encodeURIComponent(titleOrId.title || '')}`;
  const res = await fetch(
    `https://ar.wikisource.org/w/api.php?action=parse&${param}&prop=text&format=json`,
    { headers: WIKISOURCE_HEADERS, signal: AbortSignal.timeout(12000) }
  );
  if (!res.ok) return { title: titleOrId.title || '', paragraphs: [] };
  const data = (await res.json()) as { parse?: { title?: string; text?: { '*'?: string } } };
  const html = data.parse?.text?.['*'] || '';
  return {
    title: data.parse?.title || titleOrId.title || '',
    paragraphs: cleanWikisourceHtmlToParagraphs(html),
  };
}

async function fetchArabicBookText(bookId: string): Promise<BookTextData | null> {
  const curated = CURATED_ARABIC_BOOKS.find((b) => b.id === bookId);
  let rootTitle = curated?.wikisourceTitle || '';
  let bookTitle = curated?.title || '';
  let pageIdParam = '';

  if (!curated && bookId.startsWith('ar_ws_')) {
    pageIdParam = bookId.replace('ar_ws_', '').replace(/[^0-9]/g, '');
  }

  if (!rootTitle && !pageIdParam) return null;

  if (pageIdParam && !rootTitle) {
    const first = await fetchWikisourcePageParagraphs({ pageid: pageIdParam });
    rootTitle = first.title;
    bookTitle = first.title || `Book ${bookId}`;
    if (first.paragraphs.length > 4) {
      const chapters = splitArabicParagraphsIntoChapters(first.paragraphs);
      const totalWords = chapters.reduce((sum, c) => sum + c.wordCount, 0);
      return {
        bookId,
        title: bookTitle,
        totalWords,
        estimatedPages: Math.max(1, Math.round(totalWords / 240)),
        chapters,
      };
    }
  }

  // Check if rootTitle has Wikisource chapter subpages
  let subpageTitles: string[] = [];
  if (rootTitle && !rootTitle.includes('/')) {
    try {
      const subRes = await fetch(
        `https://ar.wikisource.org/w/api.php?action=query&list=allpages&apprefix=${encodeURIComponent(rootTitle + '/')}&aplimit=24&format=json`,
        { headers: WIKISOURCE_HEADERS, signal: AbortSignal.timeout(9000) }
      );
      if (subRes.ok) {
        const subData = (await subRes.json()) as { query?: { allpages?: { title: string }[] } };
        subpageTitles = (subData.query?.allpages || [])
          .map((p) => p.title)
          .filter((t) => !t.includes('فهرس') && !t.includes('ملحق'));
      }
    } catch {
      // Fall back to single page
    }
  }

  const chapters: BookChapter[] = [];
  if (subpageTitles.length >= 2) {
    // Fetch in small polite batches of 4 so Wikisource stays happy
    for (let i = 0; i < subpageTitles.length; i += 4) {
      const batch = subpageTitles.slice(i, i + 4);
      const results = await Promise.all(
        batch.map((t) => fetchWikisourcePageParagraphs({ title: t }).catch(() => ({ title: t, paragraphs: [] })))
      );
      for (const item of results) {
        if (item.paragraphs.length === 0) continue;
        const wordCount = item.paragraphs.reduce((s, p) => s + p.split(/\s+/).filter(Boolean).length, 0);
        if (wordCount < 15) continue;
        const cleanSubTitle = item.title.includes('/') ? item.title.split('/').slice(1).join(' / ') : item.title;
        chapters.push({
          index: chapters.length,
          title: cleanSubTitle,
          paragraphs: item.paragraphs,
          wordCount,
          readMinutes: Math.max(1, Math.round(wordCount / 180)),
        });
      }
    }
  }

  if (chapters.length === 0 && rootTitle) {
    const rootPage = await fetchWikisourcePageParagraphs({ title: rootTitle });
    chapters.push(...splitArabicParagraphsIntoChapters(rootPage.paragraphs));
  }

  if (chapters.length === 0) return null;

  const totalWords = chapters.reduce((sum, c) => sum + c.wordCount, 0);
  return {
    bookId,
    title: bookTitle || rootTitle,
    totalWords,
    estimatedPages: Math.max(1, Math.round(totalWords / 240)),
    chapters,
  };
}

function isBookNovel(book: BookSummary): boolean {
  if (typeof book.isNovel === 'boolean') return book.isNovel;
  const nonNovelCats = new Set(['Philosophy', 'Poetry']);
  if (nonNovelCats.has(book.category)) {
    return book.subjects.some((s) => /novel|fiction|رواية/i.test(s));
  }
  return true;
}

function inferCategory(subjects: string[], bookshelves: string[]): string {
  const combined = [...subjects, ...bookshelves].join(' ').toLowerCase();
  if (combined.includes('mystery') || combined.includes('detective') || combined.includes('crime')) return 'Mystery';
  if (combined.includes('science fiction') || combined.includes('sci-fi')) return 'Sci-Fi';
  if (combined.includes('fantasy') || combined.includes('fairy')) return 'Fantasy';
  if (combined.includes('philosophy') || combined.includes('ethics') || combined.includes('metaphysics')) return 'Philosophy';
  if (combined.includes('poetry') || combined.includes('poems')) return 'Poetry';
  if (combined.includes('history') || combined.includes('historical') || combined.includes('biography')) return 'History';
  if (combined.includes('romance') || combined.includes('love stories')) return 'Romance';
  if (combined.includes('adventure') || combined.includes('sea stories') || combined.includes('voyages')) return 'Adventure';
  if (combined.includes('drama') || combined.includes('plays')) return 'Drama';
  if (combined.includes('horror') || combined.includes('gothic')) return 'Gothic';
  return 'Fiction';
}

function estimatePagesFromBook(id: number, subjects: string[], bookshelves: string[]): number {
  const epicMap: Record<number, number> = {
    2600: 1225,
    135: 1463,
    1184: 1276,
    2701: 635,
    28054: 824,
    1399: 864,
    766: 882,
    145: 880,
    996: 1023,
    4300: 730,
    2554: 527,
    1400: 544,
    1260: 532,
    1342: 432,
    345: 418,
    768: 416,
    98: 448,
    1727: 490,
    84: 280,
    1661: 307,
    174: 254,
  };
  if (epicMap[id]) return epicMap[id];
  const combined = [...subjects, ...bookshelves].join(' ').toLowerCase();
  if (combined.includes('short stories')) return 180;
  if (combined.includes('poetry')) return 160;
  return 260 + (id % 190);
}

function normalizeBook(raw: GutendexBook): BookSummary {
  const authors = (raw.authors && raw.authors.length > 0)
    ? raw.authors.map((a) => ({
        name: a.name.includes(',') ? a.name.split(',').reverse().map((s) => s.trim()).join(' ') : a.name,
        birthYear: a.birth_year,
        deathYear: a.death_year,
      }))
    : [{ name: 'Classic Archive Author', birthYear: null, deathYear: null }];

  return {
    id: String(raw.id),
    title: raw.title,
    authors,
    subjects: raw.subjects || [],
    bookshelves: raw.bookshelves || [],
    category: inferCategory(raw.subjects || [], raw.bookshelves || []),
    downloadCount: raw.download_count || 0,
    coverUrl: `/api/cover/${raw.id}`,
    languages: raw.languages || ['en'],
    synopsis: raw.summaries?.[0],
    estimatedPages: estimatePagesFromBook(raw.id, raw.subjects || [], raw.bookshelves || []),
  };
}

function stripGutenbergBoilerplate(rawText: string): string {
  let text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const startMatch = text.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = text.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  }
  // Remove "Produced by ..." lead-ins at very start
  text = text.replace(/^\s*(?:Produced by[^\n]*\n+)+/i, '');
  return text.trim();
}

function unwrapParagraphs(block: string): string[] {
  const rawParagraphs = block
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter((p) => p.length > 0);
  return rawParagraphs;
}

function parseBookChapters(bookId: string, title: string, rawText: string): BookTextData {
  const cleaned = stripGutenbergBoilerplate(rawText);
  const lines = cleaned.split('\n');

  const chapterHeadingRegex = /^(?:CHAPTER\s+[IVXLCDM0-9]+[^\n]*|Chapter\s+[IVXLCDM0-9]+[^\n]*|BOOK\s+(?:[IVXLCDM0-9]+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE)[^\n]*|PART\s+[IVXLCDM0-9]+[^\n]*|ACT\s+[IVXLCDM]+[^\n]*|LETTER\s+[IVXLCDM0-9]+[^\n]*|STAVE\s+[IVXLCDM0-9]+[^\n]*|VOLUME\s+[IVXLCDM0-9]+[^\n]*|[IVXLCDM]+\.\s+[A-Z][^\n]{2,60})$/;

  const rawSections: { title: string; bodyLines: string[] }[] = [];
  let currentTitle = 'Opening';
  let currentLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const prevEmpty = i === 0 || lines[i - 1].trim() === '';
    const nextEmpty = i === lines.length - 1 || lines[i + 1].trim() === '';

    if (
      trimmed.length > 0 &&
      trimmed.length < 90 &&
      prevEmpty &&
      chapterHeadingRegex.test(trimmed)
    ) {
      // Check if previous section has meaningful content
      const accumulatedText = currentLines.join(' ').trim();
      if (accumulatedText.length > 180) {
        rawSections.push({ title: currentTitle, bodyLines: currentLines });
      }
      // Also peek next line if it's a chapter subtitle
      let fullHeading = trimmed;
      if (!nextEmpty && i + 1 < lines.length) {
        const maybeSubtitle = lines[i + 1].trim();
        if (maybeSubtitle.length > 0 && maybeSubtitle.length < 70 && !chapterHeadingRegex.test(maybeSubtitle)) {
          fullHeading = `${trimmed}: ${maybeSubtitle}`;
          i++;
        }
      }
      currentTitle = fullHeading;
      currentLines = [];
    } else {
      currentLines.push(lines[i]);
    }
  }

  if (currentLines.join(' ').trim().length > 100) {
    rawSections.push({ title: currentTitle, bodyLines: currentLines });
  }

  // Filter out pure Table of Contents stubs if they only have short lines
  let chapters: BookChapter[] = [];
  const meaningfulSections = rawSections.filter((sec) => {
    const words = sec.bodyLines.join(' ').trim().split(/\s+/).filter(Boolean).length;
    return words >= 60;
  });

  if (meaningfulSections.length >= 2) {
    chapters = meaningfulSections.map((sec, idx) => {
      const paragraphs = unwrapParagraphs(sec.bodyLines.join('\n'));
      const wordCount = paragraphs.reduce((sum, p) => sum + p.split(/\s+/).filter(Boolean).length, 0);
      return {
        index: idx,
        title: sec.title,
        paragraphs,
        wordCount,
        readMinutes: Math.max(1, Math.round(wordCount / 220)),
      };
    });
  } else {
    // Fallback: chunk by ~2,200 words so even books without "CHAPTER" headings are effortless to read
    const allParagraphs = unwrapParagraphs(cleaned);
    let chunkParagraphs: string[] = [];
    let chunkWords = 0;
    let sectionNum = 1;

    for (const para of allParagraphs) {
      const wc = para.split(/\s+/).filter(Boolean).length;
      chunkParagraphs.push(para);
      chunkWords += wc;
      if (chunkWords >= 2200) {
        chapters.push({
          index: chapters.length,
          title: `Part ${sectionNum}`,
          paragraphs: chunkParagraphs,
          wordCount: chunkWords,
          readMinutes: Math.max(1, Math.round(chunkWords / 220)),
        });
        sectionNum++;
        chunkParagraphs = [];
        chunkWords = 0;
      }
    }
    if (chunkParagraphs.length > 0) {
      chapters.push({
        index: chapters.length,
        title: chapters.length === 0 ? 'Full Text' : `Part ${sectionNum}`,
        paragraphs: chunkParagraphs,
        wordCount: chunkWords,
        readMinutes: Math.max(1, Math.round(chunkWords / 220)),
      });
    }
  }

  const totalWords = chapters.reduce((sum, c) => sum + c.wordCount, 0);
  const estimatedPages = Math.max(1, Math.round(totalWords / 275));

  return {
    bookId,
    title,
    totalWords,
    estimatedPages,
    chapters,
  };
}

// 1. Books Catalog & Search
app.get('/api/books', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const topic = String(req.query.topic || '').trim();
    const level = String(req.query.level || '').trim().toUpperCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const collection = String(req.query.collection || '').trim();
    const sort = String(req.query.sort || 'popular').trim();
    const langParam = String(req.query.lang || '').trim().toLowerCase();

    const cacheKey = `${collection}|${langParam}|${level}|${search}|${topic}|${page}|${sort}`;
    const cached = getCached(catalogCache, cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(cached);
      return;
    }

    if (collection === 'arabic' || req.query.lang === 'ar') {
      const qLower = search.toLowerCase();
      let arBooks: BookSummary[] = CURATED_ARABIC_BOOKS.filter((b) => {
        const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
        const matchesQuery =
          !qLower ||
          b.title.toLowerCase().includes(qLower) ||
          b.authors.some((a) => a.name.toLowerCase().includes(qLower)) ||
          b.subjects.some((s) => s.toLowerCase().includes(qLower));
        return matchesTopic && matchesQuery;
      });

      // Live search Arabic Wikisource if user typed a search query
      if (search && arBooks.length < 6) {
        try {
          const wsRes = await fetch(
            `https://ar.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(search)}&srlimit=12&format=json`,
            { headers: WIKISOURCE_HEADERS, signal: AbortSignal.timeout(7000) }
          );
          if (wsRes.ok) {
            const wsData = (await wsRes.json()) as {
              query?: { search?: { pageid: number; title: string; wordcount: number; snippet: string }[] };
            };
            const existingTitles = new Set(arBooks.map((b) => b.title));
            const dynamicAr: BookSummary[] = (wsData.query?.search || [])
              .filter((hit) => !hit.title.includes('/') && !existingTitles.has(hit.title) && hit.wordcount > 250)
              .map((hit) => ({
                id: `ar_ws_${hit.pageid}`,
                title: hit.title,
                authors: [{ name: 'أرشيف ويكي مصدر', birthYear: null, deathYear: null }],
                subjects: ['أدب عربي'],
                bookshelves: ['المكتبة العربية'],
                category: 'Fiction',
                isNovel: true,
                downloadCount: 15000 + hit.wordcount,
                coverUrl: `/api/cover/ar_ws_${hit.pageid}`,
                languages: ['ar'],
                estimatedPages: Math.max(12, Math.round(hit.wordcount / 240)),
                synopsis: hit.snippet.replace(/<[^>]+>/g, '').trim() || `كتاب عربي متاح للقراءة الكاملة في مكتبة ليكتورا.`,
              }));
            arBooks = [...arBooks, ...dynamicAr];
          }
        } catch {
          // Return curated Arabic results on network timeout
        }
      }

      const payload = { books: arBooks, count: arBooks.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
      return;
    }

    if (collection === 'novels') {
      const langFilter = String(req.query.lang || 'all').toLowerCase();
      const qLower = search.toLowerCase();
      const seen = new Set<string>();
      const allPool = [...CURATED_ARABIC_BOOKS, ...CURATED_EPIC_BOOKS, ...CURATED_GRADED_BOOKS].filter((b) => {
        if (seen.has(b.id)) return false;
        seen.add(b.id);
        return isBookNovel(b);
      });

      const filtered = allPool.filter((b) => {
        const matchesLang =
          langFilter === 'all' ||
          (langFilter === 'ar' && b.languages.includes('ar')) ||
          (langFilter === 'en' && b.languages.includes('en'));
        const matchesLevel = !level || level === 'ALL-LEVELS' || b.level === level;
        const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
        const matchesQuery =
          !qLower ||
          b.title.toLowerCase().includes(qLower) ||
          b.authors.some((a) => a.name.toLowerCase().includes(qLower)) ||
          b.subjects.some((s) => s.toLowerCase().includes(qLower));
        return matchesLang && matchesLevel && matchesTopic && matchesQuery;
      });

      const payload = { books: filtered, count: filtered.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
      return;
    }

    if (collection === 'epic') {
      const payload = { books: CURATED_EPIC_BOOKS, count: CURATED_EPIC_BOOKS.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(payload);
      return;
    }

    if (collection === 'graded' || (level && ['A1', 'A2', 'B1', 'B2', 'ALL-LEVELS'].includes(level))) {
      const qLower = search.toLowerCase();
      const filtered = CURATED_GRADED_BOOKS.filter((b) => {
        const matchesLevel = !level || level === 'ALL-LEVELS' || b.level === level;
        const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
        const matchesQuery =
          !qLower ||
          b.title.toLowerCase().includes(qLower) ||
          b.authors.some((a) => a.name.toLowerCase().includes(qLower));
        return matchesLevel && matchesTopic && matchesQuery;
      });
      const payload = { books: filtered, count: filtered.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(payload);
      return;
    }

    const params = new URLSearchParams({
      languages: 'en',
      page: String(page),
    });
    if (search) params.set('search', search);
    if (topic && topic.toLowerCase() !== 'all') params.set('topic', topic);
    if (sort) params.set('sort', sort);

    const response = await fetch(`https://gutendex.com/books/?${params.toString()}`, {
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const allCurated = [...CURATED_GRADED_BOOKS, ...CURATED_EPIC_BOOKS];
      const qLower = search.toLowerCase();
      const filtered = allCurated.filter(
        (b) =>
          (!qLower || b.title.toLowerCase().includes(qLower) || b.authors.some((a) => a.name.toLowerCase().includes(qLower))) &&
          (!topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase())
      );
      res.json({ books: filtered, count: filtered.length, next: null });
      return;
    }

    const data = (await response.json()) as {
      count: number;
      next: string | null;
      results: GutendexBook[];
    };

    const books = (data.results || []).map(normalizeBook);
    const payload = { books, count: data.count || books.length, next: data.next };
    setCached(catalogCache, cacheKey, payload);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(payload);
  } catch (err) {
    console.error('Catalog error:', err);
    res.json({ books: [...CURATED_GRADED_BOOKS, ...CURATED_EPIC_BOOKS], count: 66, next: null });
  }
});

// 2. Book Detail + Open Library / Arabic Wikisource Synopsis
app.get('/api/books/:id', async (req, res) => {
  try {
    const bookId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!bookId) {
      res.status(400).json({ error: 'Invalid book ID' });
      return;
    }

    const cached = getCached(bookDetailCache, bookId);
    if (cached) {
      res.json(cached);
      return;
    }

    const curatedMatch = [...CURATED_ARABIC_BOOKS, ...CURATED_GRADED_BOOKS, ...CURATED_EPIC_BOOKS].find(
      (b) => b.id === bookId
    );
    let book: BookSummary | null = curatedMatch ? { ...curatedMatch } : null;

    if (!book && bookId.startsWith('ar_ws_')) {
      const pageIdParam = bookId.replace('ar_ws_', '').replace(/[^0-9]/g, '');
      if (pageIdParam) {
        const wsPage = await fetchWikisourcePageParagraphs({ pageid: pageIdParam }).catch(() => ({
          title: 'كتاب عربي',
          paragraphs: [],
        }));
        book = {
          id: bookId,
          title: wsPage.title || 'كتاب عربي',
          authors: [{ name: 'أرشيف ويكي مصدر', birthYear: null, deathYear: null }],
          subjects: ['أدب عربي'],
          bookshelves: ['المكتبة العربية'],
          category: 'Fiction',
          isNovel: true,
          downloadCount: 25000,
          coverUrl: `/api/cover/${bookId}?title=${encodeURIComponent(wsPage.title || 'كتاب عربي')}`,
          languages: ['ar'],
          estimatedPages: Math.max(18, Math.round(wsPage.paragraphs.join(' ').split(/\s+/).length / 240)),
          synopsis: wsPage.paragraphs[0]?.slice(0, 280) || 'كتاب عربي متاح للقراءة الكاملة مجاناً في مكتبة ليكتورا.',
        };
      }
    }

    if (!book && /^\d+$/.test(bookId)) {
      try {
        const gutRes = await fetch(`https://gutendex.com/books/${bookId}/`, {
          signal: AbortSignal.timeout(10000),
        });
        if (gutRes.ok) {
          const raw = (await gutRes.json()) as GutendexBook;
          book = normalizeBook(raw);
        }
      } catch {
        // Fall back
      }
    }

    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }

    let synopsis = book.synopsis || '';
    if (!synopsis) {
    try {
      const cleanTitle = book.title.split(';')[0].split(':')[0].trim();
      const authorName = book.authors[0]?.name || '';
      const olSearch = await fetch(
        `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitle)}&author=${encodeURIComponent(authorName)}&limit=1`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (olSearch.ok) {
        const olData = (await olSearch.json()) as {
          docs?: { key?: string; first_sentence?: string[] }[];
        };
        const firstDoc = olData.docs?.[0];
        if (firstDoc?.key) {
          const workRes = await fetch(`https://openlibrary.org${firstDoc.key}.json`, {
            signal: AbortSignal.timeout(4000),
          });
          if (workRes.ok) {
            const workData = (await workRes.json()) as {
              description?: string | { value?: string };
            };
            if (typeof workData.description === 'string') {
              synopsis = workData.description;
            } else if (workData.description && typeof workData.description.value === 'string') {
              synopsis = workData.description.value;
            }
          }
        }
        if (!synopsis && firstDoc?.first_sentence?.[0]) {
          synopsis = firstDoc.first_sentence[0];
        }
      }
    } catch {
      // Fallback synopsis constructed from book metadata
    }
    }

    if (!synopsis) {
      const topics = book.subjects.slice(0, 3).join(', ');
      synopsis = `${book.title} by ${book.authors.map((a) => a.name).join(', ')} is a celebrated classic of English literature${topics ? ` exploring themes of ${topics.toLowerCase()}` : ''}. Available completely free to read in full chapters with instant word definitions, highlights, and reading notes.`;
    }

    // Strip markdown links from Open Library descriptions
    book.synopsis = synopsis
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\(\[source\][^)]*\)/gi, '')
      .trim();

    setCached(bookDetailCache, bookId, book);
    res.json(book);
  } catch (err) {
    console.error('Book detail error:', err);
    res.status(500).json({ error: 'Failed to load book details.' });
  }
});

// 3. Full Book Text + Chapter Parser (English Gutenberg + Arabic Wikisource)
app.get('/api/books/:id/text', async (req, res) => {
  try {
    const bookId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!bookId) {
      res.status(400).json({ error: 'Invalid book ID' });
      return;
    }

    const cached = getCached(bookTextCache, bookId);
    if (cached) {
      res.json(cached);
      return;
    }

    if (bookId.startsWith('ar_')) {
      const arData = await fetchArabicBookText(bookId);
      if (!arData) {
        res.status(404).json({ error: 'Arabic book text could not be loaded.' });
        return;
      }
      setCached(bookTextCache, bookId, arData, 2 * ONE_HOUR);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(arData);
      return;
    }

    let rawMeta: GutendexBook | null = null;
    try {
      const gutRes = await fetch(`https://gutendex.com/books/${bookId}/`, {
        signal: AbortSignal.timeout(8000),
      });
      if (gutRes.ok) {
        rawMeta = (await gutRes.json()) as GutendexBook;
      }
    } catch {
      // Proceed with direct Gutenberg URLs
    }

    const curatedMatch = [...CURATED_GRADED_BOOKS, ...CURATED_EPIC_BOOKS].find((b) => b.id === bookId);
    const bookTitle = rawMeta?.title || curatedMatch?.title || `Book #${bookId}`;
    const formats = rawMeta?.formats || {};
    const candidateUrls = [
      formats['text/plain; charset=utf-8'],
      formats['text/plain; charset=us-ascii'],
      formats['text/plain'],
      `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.txt`,
      `https://www.gutenberg.org/files/${bookId}/${bookId}-0.txt`,
      `https://www.gutenberg.org/files/${bookId}/${bookId}.txt`,
    ].filter((u): u is string => Boolean(u && !u.endsWith('.zip')));

    let rawText = '';
    for (const url of candidateUrls) {
      try {
        const textRes = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (textRes.ok) {
          const content = await textRes.text();
          if (content.length > 500 && !content.trim().startsWith('<!DOCTYPE')) {
            rawText = content;
            break;
          }
        }
      } catch {
        // Try next candidate URL
      }
    }

    if (!rawText) {
      res.status(404).json({ error: 'Full plain-text edition is unavailable for this title.' });
      return;
    }

    const parsed = parseBookChapters(bookId, bookTitle, rawText);
    setCached(bookTextCache, bookId, parsed, 2 * ONE_HOUR);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json(parsed);
  } catch (err) {
    console.error('Book text error:', err);
    res.status(500).json({ error: 'Failed to download book text.' });
  }
});

// 4. Proxied Book Cover Image with Ornate Wrapped Arabic & Literary SVG Fallbacks
function wrapSvgTitleLines(title: string, maxCharsPerLine: number, maxLines = 3): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Classic Edition'];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

app.get('/api/cover/:id', async (req, res) => {
  const bookId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const arBook = CURATED_ARABIC_BOOKS.find((b) => b.id === bookId);
  const titleHint = String(req.query.title || arBook?.title || 'Classic Edition').slice(0, 60);

  if (bookId.startsWith('ar_')) {
    const palettes = [
      { bg: '#4E1D24', accent: '#E2A856' },
      { bg: '#163D32', accent: '#E2A856' },
      { bg: '#1E2A42', accent: '#DFB168' },
      { bg: '#3B2818', accent: '#E8B66B' },
    ];
    const hash = bookId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const palette = palettes[hash % palettes.length];
    const safeArTitle = (arBook?.title || titleHint).replace(/[<>&"']/g, '');
    const safeAuthor = (arBook?.authors[0]?.name || 'المكتبة العربية').replace(/[<>&"']/g, '');
    const safeKind = (arBook?.isNovel ? 'رواية' : 'كتاب عربي').replace(/[<>&"']/g, '');
    const arLines = wrapSvgTitleLines(safeArTitle, 16, 3);
    const arTspans = arLines
      .map((line, i) => `<tspan x="160" dy="${i === 0 ? 0 : 32}">${line}</tspan>`)
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480" viewBox="0 0 320 480">
      <rect width="320" height="480" fill="${palette.bg}"/>
      <rect x="16" y="16" width="288" height="448" rx="6" fill="none" stroke="${palette.accent}" stroke-width="1.8" opacity="0.85"/>
      <rect x="24" y="24" width="272" height="432" rx="4" fill="none" stroke="${palette.accent}" stroke-width="0.7" opacity="0.45"/>
      <circle cx="160" cy="86" r="22" fill="none" stroke="${palette.accent}" stroke-width="1.2" opacity="0.7"/>
      <path d="M160 68 L172 86 L160 104 L148 86 Z" fill="none" stroke="${palette.accent}" stroke-width="1.2" opacity="0.85"/>
      <text x="160" y="142" text-anchor="middle" fill="${palette.accent}" font-family="Tahoma, Arial, sans-serif" font-size="13">${safeKind}</text>
      <text x="160" y="205" text-anchor="middle" fill="#FAF8F4" font-family="Georgia, Tahoma, serif" font-size="22" font-weight="bold">${arTspans}</text>
      <line x1="90" y1="306" x2="230" y2="306" stroke="${palette.accent}" stroke-width="1" opacity="0.5"/>
      <text x="160" y="340" text-anchor="middle" fill="#E8DFD3" font-family="Tahoma, Arial, sans-serif" font-size="14">${safeAuthor}</text>
      <text x="160" y="424" text-anchor="middle" fill="${palette.accent}" font-family="sans-serif" font-size="10" letter-spacing="3">R-BOOKS ARABIC</text>
    </svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
    return;
  }

  const urls = [
    `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.cover.medium.jpg`,
    `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.cover.small.jpg`,
  ];

  for (const url of urls) {
    try {
      const imgRes = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (imgRes.ok) {
        const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
        if (contentType.startsWith('image/')) {
          const buf = Buffer.from(await imgRes.arrayBuffer());
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.send(buf);
          return;
        }
      }
    } catch {
      // Fall through
    }
  }

  // Fallback classic bookbinding SVG cover
  const safeTitle = titleHint.replace(/[<>&"']/g, '');
  const titleLines = wrapSvgTitleLines(safeTitle, 18, 3);
  const titleTspans = titleLines
    .map((line, i) => `<tspan x="160" dy="${i === 0 ? 0 : 28}">${line}</tspan>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480" viewBox="0 0 320 480">
    <rect width="320" height="480" fill="#2A241E"/>
    <rect x="20" y="20" width="280" height="440" fill="none" stroke="#C48332" stroke-width="1.5" opacity="0.7"/>
    <rect x="28" y="28" width="264" height="424" fill="none" stroke="#C48332" stroke-width="0.6" opacity="0.4"/>
    <text x="160" y="190" text-anchor="middle" fill="#FAF8F4" font-family="Georgia, serif" font-size="19" font-weight="bold">${titleTspans}</text>
    <text x="160" y="310" text-anchor="middle" fill="#C48332" font-family="sans-serif" font-size="11" letter-spacing="3">R-BOOKS ARCHIVE</text>
  </svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// 5. Free English Word Explanation & Pronunciation Lookup
async function lookupDictionaryApi(word: string): Promise<WordDefinition | null> {
  try {
    const resp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      word: string;
      phonetic?: string;
      phonetics?: { text?: string; audio?: string }[];
      meanings?: {
        partOfSpeech: string;
        definitions: { definition: string; example?: string; synonyms?: string[] }[];
        synonyms?: string[];
      }[];
    }[];

    const first = data[0];
    if (!first || !first.meanings?.length) return null;

    const phonetic = first.phonetic || first.phonetics?.find((p) => p.text)?.text || '';
    const audioUrl = first.phonetics?.find((p) => p.audio && p.audio.length > 0)?.audio || '';

    const meanings: WordDefinitionMeaning[] = first.meanings.slice(0, 4).map((m) => ({
      partOfSpeech: m.partOfSpeech,
      definitions: (m.definitions || []).slice(0, 3).map((d) => ({
        definition: d.definition,
        example: d.example,
        synonyms: (d.synonyms || []).slice(0, 5),
      })),
      synonyms: (m.synonyms || []).slice(0, 6),
    }));

    return {
      word: first.word,
      phonetic,
      audioUrl,
      meanings,
      source: 'dictionaryapi',
    };
  } catch {
    return null;
  }
}

async function lookupDatamuse(word: string): Promise<WordDefinition | null> {
  try {
    const resp = await fetch(
      `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=d&max=1`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!resp.ok) return null;
    const rows = (await resp.json()) as { word: string; defs?: string[] }[];
    const match = rows[0];
    if (!match || !match.defs?.length) return null;

    const posMap: Record<string, string> = {
      n: 'noun',
      v: 'verb',
      adj: 'adjective',
      adv: 'adverb',
      u: 'word',
    };

    const grouped = new Map<string, { definition: string; synonyms: string[] }[]>();
    for (const rawDef of match.defs.slice(0, 5)) {
      const [posCode, ...rest] = rawDef.split('\t');
      const pos = posMap[posCode] || posCode || 'word';
      const defText = rest.join(' ').trim();
      if (!defText) continue;
      if (!grouped.has(pos)) grouped.set(pos, []);
      grouped.get(pos)!.push({ definition: defText, synonyms: [] });
    }

    if (grouped.size === 0) return null;

    const meanings: WordDefinitionMeaning[] = Array.from(grouped.entries()).map(([partOfSpeech, definitions]) => ({
      partOfSpeech,
      definitions,
      synonyms: [],
    }));

    return {
      word: match.word,
      meanings,
      source: 'datamuse',
    };
  } catch {
    return null;
  }
}

function getWordCandidates(word: string): string[] {
  const w = word.toLowerCase();
  const candidates = [w];
  if (w.endsWith('ies') && w.length > 4) candidates.push(w.slice(0, -3) + 'y');
  if (w.endsWith('ied') && w.length > 4) candidates.push(w.slice(0, -3) + 'y');
  if (w.endsWith('es') && w.length > 3) candidates.push(w.slice(0, -2));
  if (w.endsWith('s') && w.length > 3) candidates.push(w.slice(0, -1));
  if (w.endsWith('ed') && w.length > 4) {
    candidates.push(w.slice(0, -2));
    candidates.push(w.slice(0, -1));
  }
  if (w.endsWith('ing') && w.length > 5) {
    candidates.push(w.slice(0, -3));
    candidates.push(w.slice(0, -3) + 'e');
  }
  if (w.endsWith('ly') && w.length > 4) candidates.push(w.slice(0, -2));
  return Array.from(new Set(candidates));
}

app.get('/api/define', async (req, res) => {
  const rawWord = String(req.query.word || '')
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '')
    .toLowerCase();

  if (!rawWord || rawWord.length > 60) {
    res.status(400).json({ error: 'Please select a valid English word.' });
    return;
  }

  const cached = getCached(definitionCache, rawWord);
  if (cached) {
    res.json(cached);
    return;
  }

  // Try exact dictionaryapi, then Datamuse (handles inflected words accurately), then stems
  let result = await lookupDictionaryApi(rawWord);
  if (!result) {
    result = await lookupDatamuse(rawWord);
  }
  if (!result) {
    for (const candidate of getWordCandidates(rawWord).slice(1)) {
      result = await lookupDictionaryApi(candidate);
      if (result) {
        result.word = rawWord;
        break;
      }
    }
  }

  if (!result) {
    res.status(404).json({ error: `No dictionary entry found for "${rawWord}".` });
    return;
  }

  setCached(definitionCache, rawWord, result, 24 * ONE_HOUR);
  res.json(result);
});

// 6. Word & Passage Translation (Arabic, Moroccan Darija, French, Spanish, English)
const LANG_LABELS: Record<TranslationLanguage, string> = {
  ar: 'Modern Standard Arabic',
  darija: 'Moroccan Arabic (Darija, written clearly in Arabic script with Latin transliteration in parentheses if helpful)',
  fr: 'French',
  es: 'Spanish',
  en: 'English',
};

app.post('/api/translate', async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 1200);
  const targetLang = String(req.body?.targetLang || 'ar') as TranslationLanguage;
  const context = String(req.body?.context || '').trim().slice(0, 500);

  if (!text) {
    res.status(400).json({ error: 'Please select a word or sentence to translate.' });
    return;
  }

  if (!LANG_LABELS[targetLang]) {
    res.status(400).json({ error: 'Unsupported translation language.' });
    return;
  }

  const cacheKey = `${targetLang}|${text.toLowerCase()}|${context.slice(0, 80)}`;
  const cached = getCached(translationCache, cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Translation requires a Gemini API key in Settings > Secrets.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt = context
      ? `Translate or explain the following literary text into ${LANG_LABELS[targetLang]} considering its context.\nText: "${text}"\nContext sentence: "${context}"`
      : `Translate or explain the following literary text into ${LANG_LABELS[targetLang]}.\nText: "${text}"`;

    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
    let lastError: unknown = null;

    for (const modelName of modelsToTry) {
      try {
        interaction = await ai.interactions.create({
          model: modelName,
          input: prompt,
          system_instruction:
            'You are a concise literary translator helping readers of English and Arabic books. Return the natural translation (or clear simpler explanation if source and target match) and a short one-sentence learner explanation in the target language.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                translatedText: {
                  type: 'string',
                  description: 'Natural translation in the requested target language.',
                },
                explanation: {
                  type: 'string',
                  description: 'Brief 1-sentence clarification of meaning or nuance in the target language.',
                },
              },
              required: ['translatedText', 'explanation'],
            },
          },
        });
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!interaction) {
      throw lastError instanceof Error ? lastError : new Error('Translation service is temporarily busy.');
    }

    const rawJson = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(rawJson) as { translatedText?: string; explanation?: string };
    if (!parsed.translatedText) {
      res.status(502).json({ error: 'Unable to translate this selection right now.' });
      return;
    }

    const result: TranslationResult = {
      sourceText: text,
      targetLang,
      translatedText: parsed.translatedText,
      explanation: parsed.explanation,
    };

    setCached(translationCache, cacheKey, result, 24 * ONE_HOUR);
    res.json(result);
  } catch (err) {
    console.error('Translation error:', err);
    const message = err instanceof Error ? err.message : 'Translation failed.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`R-Books server running on http://localhost:${PORT}`);
  });
}

startServer();
