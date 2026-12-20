import dns from 'dns';
import express from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import type {
  BookChapter,
  BookEra,
  BookSummary,
  BookTextData,
  TranslationLanguage,
  TranslationResult,
  WordDefinition,
  WordDefinitionMeaning,
} from './src/types/book.ts';

dns.setDefaultResultOrder('ipv4first');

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
const coverCache = new Map<string, CacheEntry<{ buf: Buffer; contentType: string }>>();

const ONE_HOUR = 60 * 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(
  map: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  ttlMs = ONE_HOUR,
  maxEntries = 120
) {
  if (map.size >= maxEntries) {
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

// Verified real published book covers (Open Library CDN IDs & Wikimedia Commons editions)
const COVER_SOURCES: Record<string, { olId?: number; directUrl?: string; query?: string }> = {
  // Arabic Books — verified real published covers & historic editions
  ar_riyad_salihin: {
    olId: 10691520,
    directUrl: 'https://upload.wikimedia.org/wikipedia/commons/1/12/%D8%B1%D9%8A%D8%A7%D8%B6_%D8%A7%D9%84%D8%B5%D8%A7%D9%84%D8%AD%D9%8A%D9%86.jpg',
    query: 'رياض الصالحين',
  },
  ar_nawawi_40: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/Nawawi_40_manuscript.PNG/500px-Nawawi_40_manuscript.PNG',
    query: 'الأربعون النووية',
  },
  ar_ihya_ulum: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Al-Ihya.jpg/500px-Al-Ihya.jpg',
    query: 'إحياء علوم الدين',
  },
  ar_jawab_kafi: { query: 'الداء والدواء ابن القيم' },
  ar_munqidh: { query: 'المنقذ من الضلال الغزالي' },
  ar_sayd_khatir: { query: 'صيد الخاطر ابن الجوزي' },
  ar_sira_ibn_hisham: { query: 'سيرة ابن هشام' },
  ar_bidaya_nihaya: { olId: 13770611, query: 'البداية والنهاية' },
  ar_tarikh_tabari: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/De_goeje_tabari_cover.JPG/500px-De_goeje_tabari_cover.JPG',
    query: 'تاريخ الطبري',
  },
  ar_muqaddimah: { olId: 10229074, query: 'مقدمة ابن خلدون' },
  ar_muruj_dhahab: { query: 'مروج الذهب المسعودي' },
  ar_wafayat: { query: 'وفيات الأعيان' },
  ar_ibn_battuta: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/MS_Arabe_2291_%D8%AA%D8%AD%D9%81%D8%A9_%D8%A7%D9%84%D9%86%D8%B8%D8%A7%D8%B1_%D9%81%D9%8A_%D8%BA%D8%B1%D8%A7%D8%A6%D8%A8_%D8%A7%D9%84%D8%A3%D9%85%D8%B5%D8%A7%D8%B1_%D9%88%D8%B9%D8%AC%D8%A7%D8%A6%D8%A8_%D8%A7%D9%84%D8%A3%D8%B3%D9%81%D8%A7%D8%B1_%28cropped%29.jpg/500px-MS_Arabe_2291_%D8%AA%D8%AD%D9%81%D8%A9_%D8%A7%D9%84%D9%86%D8%B8%D8%A7%D8%B1_%D9%81%D9%8A_%D8%BA%D8%B1%D8%A7%D8%A6%D8%A8_%D8%A7%D9%84%D8%A3%D9%85%D8%B5%D8%A7%D8%B1_%D9%88%D8%B9%D8%AC%D8%A7%D8%A6%D8%A8_%D8%A7%D9%84%D8%A3%D8%B3%D9%81%D8%A7%D8%B1_%28cropped%29.jpg',
    olId: 8143873,
    query: 'رحلة ابن بطوطة',
  },
  ar_bukhala: { query: 'البخلاء الجاحظ' },
  ar_akhbar_hamqa: { query: 'أخبار الحمقى والمغفلين' },
  ar_juha: { query: 'نوادر جحا' },
  ar_broken_wings: {
    olId: 11134402,
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/%D8%A7%D9%84%D8%A3%D8%AC%D9%86%D8%AD%D8%A9_%D8%A7%D9%84%D9%85%D8%AA%D9%83%D8%B3%D8%B1%D8%A9_%281912%29_-_%D8%AC%D8%A8%D8%B1%D8%A7%D9%86_%D8%AE%D9%84%D9%8A%D9%84_%D8%AC%D8%A8%D8%B1%D8%A7%D9%86.pdf/page1-500px-%D8%A7%D9%84%D8%A3%D8%AC%D9%86%D8%AD%D8%A9_%D8%A7%D9%84%D9%85%D8%AA%D9%83%D8%B3%D8%B1%D8%A9_%281912%29_-_%D8%AC%D8%A8%D8%B1%D8%A7%D9%86_%D8%AE%D9%84%D9%8A%D9%84_%D8%AC%D8%A8%D8%B1%D8%A7%D9%86.pdf.jpg',
    query: 'الأجنحة المتكسرة',
  },
  ar_tawq_hamama: { olId: 15767832, query: 'طوق الحمامة' },
  ar_nazaratt: { query: 'النظرات المنفلوطي' },
  ar_ghufran: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Resalat_Al-Ghufran_book_cover%2C_Commerial_library_edition_%281923%29.jpg/500px-Resalat_Al-Ghufran_book_cover%2C_Commerial_library_edition_%281923%29.jpg',
    query: 'رسالة الغفران',
  },
  ar_hayy_ibn_yaqzan: { olId: 11466110, query: 'حي بن يقظان' },
  ar_kalila_dimna: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Kalila-wa-Dimna_1.jpg/500px-Kalila-wa-Dimna_1.jpg',
    query: 'كليلة ودمنة',
  },
  ar_1001_nights: { olId: 14823846, query: 'ألف ليلة وليلة' },
  ar_zir_salem: {
    directUrl: 'https://upload.wikimedia.org/wikipedia/commons/9/95/ST-Moorish-warrior.jpg',
    query: 'الزير سالم',
  },
  ar_tom_sawyer: { olId: 14571770, query: 'مغامرات توم سوير' },
  ar_five_children: {
    directUrl: 'https://upload.wikimedia.org/wikipedia/commons/5/5c/Five_Children_and_It_%28novel%29_1st_ed.jpg',
    query: 'Five Children and It',
  },
  ar_iqd_farid: {
    directUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/37/Iqd_farid_1346.PNG',
    query: 'العقد الفريد',
  },
  ar_bayan_tabyin: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Al-Bayan_wa_al-Tabyin_%281926%29_Book_Cover.png/500px-Al-Bayan_wa_al-Tabyin_%281926%29_Book_Cover.png',
    query: 'البيان والتبيين',
  },
  ar_aghani: {
    directUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Kitab_al-Aghani_01_%28cropped%29.jpg/500px-Kitab_al-Aghani_01_%28cropped%29.jpg',
    query: 'كتاب الأغاني',
  },
  ar_maqamat_hariri: { query: 'مقامات الحريري' },
  ar_adab_dunya: { query: 'أدب الدنيا والدين الماوردي' },
  ar_mujam_buldan: { query: 'معجم البلدان ياقوت الحموي' },
  // High-res Open Library cover upgrades for key English classics
  '1184': { olId: 8851690, query: 'The Count of Monte Cristo' },
  '1257': { olId: 14564075, query: 'The Three Musketeers' },
};

// Interleaved across genres & authors: Action, Romance, Religion, Comedy, History, Mystery, Sci-Fi, Fantasy, Philosophy, Poetry
const CURATED_EPIC_BOOKS: BookSummary[] = [
  { id: '1257', title: 'The Three Musketeers', authors: [{ name: 'Alexandre Dumas', birthYear: 1802, deathYear: 1870 }], subjects: ['Action', 'Swashbuckler', 'Adventure'], bookshelves: ['Action & Adventure'], category: 'Action', downloadCount: 112000, coverUrl: '/api/cover/1257', languages: ['en'], estimatedPages: 625, synopsis: 'Young D’Artagnan joins Athos, Porthos, and Aramis in fast-paced sword duels, royal intrigue, and daring rescues across France.' },
  { id: '1342', title: 'Pride and Prejudice', authors: [{ name: 'Jane Austen', birthYear: 1775, deathYear: 1817 }], subjects: ['Romance', 'Courtship', 'Love'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', downloadCount: 145000, coverUrl: '/api/cover/1342', languages: ['en'], estimatedPages: 432, synopsis: 'Elizabeth Bennet navigates family expectations, sharp wit, and her evolving love for the proud Mr. Darcy.' },
  { id: '308', title: 'Three Men in a Boat', authors: [{ name: 'Jerome K. Jerome', birthYear: 1859, deathYear: 1927 }], subjects: ['Comedy', 'Humor', 'Travel'], bookshelves: ['Humor'], category: 'Comedy', downloadCount: 84200, coverUrl: '/api/cover/308', languages: ['en'], estimatedPages: 214, synopsis: 'One of the funniest books ever written: three friends and a stubborn dog turn a peaceful Thames boat trip into endless hilarious disasters.' },
  { id: '58585', title: 'The Prophet', authors: [{ name: 'Kahlil Gibran', birthYear: 1883, deathYear: 1931 }], subjects: ['Spirituality', 'Religion', 'Poetry'], bookshelves: ['Religion & Philosophy'], category: 'Religion', downloadCount: 138000, coverUrl: '/api/cover/58585', languages: ['en'], estimatedPages: 128, synopsis: 'Kahlil Gibran’s timeless poetic reflections on love, faith, joy, sorrow, and the human spirit.' },
  { id: '25717', title: 'The History of the Decline and Fall of the Roman Empire', authors: [{ name: 'Edward Gibbon', birthYear: 1737, deathYear: 1794 }], subjects: ['History', 'Ancient Rome', 'Empires'], bookshelves: ['History'], category: 'History', downloadCount: 79400, coverUrl: '/api/cover/25717', languages: ['en'], estimatedPages: 780, synopsis: 'The monumental historical narrative tracing the rise, crises, and transformation of the Roman Empire.' },
  { id: '1661', title: 'The Adventures of Sherlock Holmes', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Detective and mystery stories', 'Short stories'], bookshelves: ['Detective Fiction'], category: 'Mystery', downloadCount: 118000, coverUrl: '/api/cover/1661', languages: ['en'], estimatedPages: 307, synopsis: 'Twelve classic cases solved by London’s legendary consulting detective Sherlock Holmes and Dr. John Watson.' },
  { id: '60', title: 'The Scarlet Pimpernel', authors: [{ name: 'Baroness Orczy', birthYear: 1865, deathYear: 1947 }], subjects: ['Action', 'Espionage', 'French Revolution'], bookshelves: ['Action & Adventure'], category: 'Action', downloadCount: 81000, coverUrl: '/api/cover/60', languages: ['en'], estimatedPages: 298, synopsis: 'A masked English hero uses clever disguises and daring action to rescue innocents from the guillotine during the French Revolution.' },
  { id: '1260', title: 'Jane Eyre', authors: [{ name: 'Charlotte Brontë', birthYear: 1816, deathYear: 1855 }], subjects: ['Gothic fiction', 'Romance', 'Love'], bookshelves: ['Gothic Fiction'], category: 'Romance', downloadCount: 96000, coverUrl: '/api/cover/1260', languages: ['en'], estimatedPages: 532, synopsis: 'Orphaned Jane Eyre becomes governess at Thornfield Hall, discovering fierce love and a closely guarded secret.' },
  { id: '844', title: 'The Importance of Being Earnest', authors: [{ name: 'Oscar Wilde', birthYear: 1854, deathYear: 1900 }], subjects: ['Comedy', 'Drama', 'Satire'], bookshelves: ['Humor'], category: 'Comedy', downloadCount: 109000, coverUrl: '/api/cover/844', languages: ['en'], estimatedPages: 120, synopsis: 'Oscar Wilde’s sparkling comedy of mistaken identities, double lives, and razor-sharp wit.' },
  { id: '3296', title: 'The Confessions of Saint Augustine', authors: [{ name: 'Saint Augustine', birthYear: 354, deathYear: 430 }], subjects: ['Religion', 'Spirituality', 'Autobiography'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 74000, coverUrl: '/api/cover/3296', languages: ['en'], estimatedPages: 344, synopsis: 'A deeply personal spiritual memoir tracing doubt, temptation, faith, and the search for truth.' },
  { id: '1184', title: 'The Count of Monte Cristo', authors: [{ name: 'Alexandre Dumas', birthYear: 1802, deathYear: 1870 }], subjects: ['Action', 'Adventure', 'Revenge'], bookshelves: ['Adventure'], category: 'Action', downloadCount: 124000, coverUrl: '/api/cover/1184', languages: ['en'], estimatedPages: 1276, synopsis: 'Wrongfully imprisoned Edmond Dantès escapes from the Château d’If, discovers a hidden fortune, and plots an unforgettable reckoning.' },
  { id: '2554', title: 'Crime and Punishment', authors: [{ name: 'Fyodor Dostoevsky', birthYear: 1821, deathYear: 1881 }], subjects: ['Psychological fiction', 'Crime', 'Philosophy'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', downloadCount: 94500, coverUrl: '/api/cover/2554', languages: ['en'], estimatedPages: 527, synopsis: 'In St. Petersburg, Raskolnikov tests a philosophical theory with a desperate act that haunts his conscience.' },
  { id: '8164', title: 'My Man Jeeves', authors: [{ name: 'P. G. Wodehouse', birthYear: 1881, deathYear: 1975 }], subjects: ['Comedy', 'Humor', 'Short stories'], bookshelves: ['Humor'], category: 'Comedy', downloadCount: 68500, coverUrl: '/api/cover/8164', languages: ['en'], estimatedPages: 196, synopsis: 'Hapless gentleman Bertie Wooster gets into absurd scrapes while his brilliant butler Jeeves saves the day with effortless wit.' },
  { id: '2707', title: 'The History of Herodotus', authors: [{ name: 'Herodotus', birthYear: -484, deathYear: -425 }], subjects: ['History', 'Ancient Greece', 'Persia'], bookshelves: ['History'], category: 'History', downloadCount: 62000, coverUrl: '/api/cover/2707', languages: ['en'], estimatedPages: 560, synopsis: 'The world’s first great history book — packed with ancient civilizations, legends, and the epic Persian Wars.' },
  { id: '2166', title: 'King Solomon’s Mines', authors: [{ name: 'H. Rider Haggard', birthYear: 1856, deathYear: 1925 }], subjects: ['Action', 'Adventure', 'Lost world'], bookshelves: ['Action & Adventure'], category: 'Action', downloadCount: 73000, coverUrl: '/api/cover/2166', languages: ['en'], estimatedPages: 270, synopsis: 'Hunter Allan Quatermain leads a perilous expedition across uncharted African deserts in search of a missing brother and legendary diamonds.' },
  { id: '2641', title: 'A Room with a View', authors: [{ name: 'E. M. Forster', birthYear: 1879, deathYear: 1970 }], subjects: ['Romance', 'Italy', 'Love'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 88000, coverUrl: '/api/cover/2641', languages: ['en'], estimatedPages: 248, synopsis: 'Young Lucy Honeychurch travels to Florence and must choose between proper society and passionate love.' },
  { id: '2500', title: 'Siddhartha', authors: [{ name: 'Hermann Hesse', birthYear: 1877, deathYear: 1962 }], subjects: ['Religion', 'Spirituality', 'Philosophy'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 119000, coverUrl: '/api/cover/2500', languages: ['en'], estimatedPages: 152, synopsis: 'A moving spiritual journey through ancient India in search of inner peace, wisdom, and self-discovery.' },
  { id: '84', title: 'Frankenstein; Or, The Modern Prometheus', authors: [{ name: 'Mary Wollstonecraft Shelley', birthYear: 1797, deathYear: 1851 }], subjects: ['Science fiction', 'Gothic fiction'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', downloadCount: 121000, coverUrl: '/api/cover/84', languages: ['en'], estimatedPages: 280, synopsis: 'Victor Frankenstein’s ambitious scientific creation awakens to a world that rejects him, sparking a tragic pursuit across the Arctic.' },
  { id: '4014', title: 'Arsène Lupin, Gentleman Burglar', authors: [{ name: 'Maurice Leblanc', birthYear: 1864, deathYear: 1941 }], subjects: ['Action', 'Mystery', 'Heist'], bookshelves: ['Detective Fiction'], category: 'Action', downloadCount: 82000, coverUrl: '/api/cover/4014', languages: ['en'], estimatedPages: 260, synopsis: 'France’s charismatic master thief outsmarts police and villains with daring stunts, disguises, and irresistible charm.' },
  { id: '768', title: 'Wuthering Heights', authors: [{ name: 'Emily Brontë', birthYear: 1818, deathYear: 1848 }], subjects: ['Gothic fiction', 'Romance', 'Love'], bookshelves: ['Gothic Fiction'], category: 'Romance', downloadCount: 78900, coverUrl: '/api/cover/768', languages: ['en'], estimatedPages: 416, synopsis: 'A tempestuous tale of passion, pride, and haunting obsession on the wild Yorkshire moors.' },
  { id: '135', title: 'Les Misérables', authors: [{ name: 'Victor Hugo', birthYear: 1802, deathYear: 1885 }], subjects: ['Historical fiction', 'Justice', 'Drama'], bookshelves: ['Best Books Ever Listings'], category: 'Drama', downloadCount: 86300, coverUrl: '/api/cover/135', languages: ['en'], estimatedPages: 1463, synopsis: 'Ex-convict Jean Valjean seeks redemption in nineteenth-century France while pursued relentlessly by Inspector Javert.' },
  { id: '2776', title: 'The Four Million', authors: [{ name: 'O. Henry', birthYear: 1862, deathYear: 1910 }], subjects: ['Comedy', 'Short stories', 'New York'], bookshelves: ['Humor'], category: 'Comedy', downloadCount: 64000, coverUrl: '/api/cover/2776', languages: ['en'], estimatedPages: 190, synopsis: 'Warm, witty, twist-ending stories celebrating everyday dreamers and lovers in bustling New York City.' },
  { id: '216', title: 'The Tao Teh King (Tao Te Ching)', authors: [{ name: 'Laozi', birthYear: -600, deathYear: -500 }], subjects: ['Religion', 'Spirituality', 'Wisdom'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 89000, coverUrl: '/api/cover/216', languages: ['en'], estimatedPages: 118, synopsis: 'Ancient classic of simplicity, balance, harmony, and quiet wisdom.' },
  { id: '2600', title: 'War and Peace', authors: [{ name: 'Leo Tolstoy', birthYear: 1828, deathYear: 1910 }], subjects: ['Historical fiction', 'Napoleonic Wars', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'History', downloadCount: 84100, coverUrl: '/api/cover/2600', languages: ['en'], estimatedPages: 1225, synopsis: 'Leo Tolstoy’s monumental epic chronicles Russian society and five families through the upheaval of the Napoleonic era.' },
  { id: '95', title: 'The Prisoner of Zenda', authors: [{ name: 'Anthony Hope', birthYear: 1863, deathYear: 1933 }], subjects: ['Action', 'Adventure', 'Intrigue'], bookshelves: ['Action & Adventure'], category: 'Action', downloadCount: 66000, coverUrl: '/api/cover/95', languages: ['en'], estimatedPages: 242, synopsis: 'An English traveler impersonates a kidnapped king, risking everything in sword fights and palace intrigue.' },
  { id: '2701', title: 'Moby-Dick; or, The Whale', authors: [{ name: 'Herman Melville', birthYear: 1819, deathYear: 1891 }], subjects: ['Whaling', 'Adventure', 'Sea stories'], bookshelves: ['Best Books Ever Listings'], category: 'Adventure', downloadCount: 92400, coverUrl: '/api/cover/2701', languages: ['en'], estimatedPages: 635, synopsis: 'Captain Ahab leads the crew of the Pequod on an obsessive voyage across the seas in pursuit of the great white whale.' },
  { id: '4276', title: 'North and South', authors: [{ name: 'Elizabeth Gaskell', birthYear: 1810, deathYear: 1865 }], subjects: ['Romance', 'Social drama', 'Victorian'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 71500, coverUrl: '/api/cover/4276', languages: ['en'], estimatedPages: 492, synopsis: 'Margaret Hale moves to an industrial northern town and clashes with mill owner John Thornton before pride turns to deep love.' },
  { id: '131', title: 'The Pilgrim’s Progress', authors: [{ name: 'John Bunyan', birthYear: 1628, deathYear: 1688 }], subjects: ['Religion', 'Allegory', 'Faith'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 72000, coverUrl: '/api/cover/131', languages: ['en'], estimatedPages: 310, synopsis: 'The celebrated spiritual allegory of Christian’s perilous journey toward the Celestial City.' },
  { id: '345', title: 'Dracula', authors: [{ name: 'Bram Stoker', birthYear: 1847, deathYear: 1912 }], subjects: ['Horror tales', 'Gothic fiction', 'Vampires'], bookshelves: ['Gothic Fiction'], category: 'Gothic', downloadCount: 95400, coverUrl: '/api/cover/345', languages: ['en'], estimatedPages: 418, synopsis: 'Told through letters and journals, Jonathan Harker and Van Helsing confront Count Dracula’s arrival in Victorian England.' },
  { id: '7142', title: 'The History of the Peloponnesian War', authors: [{ name: 'Thucydides', birthYear: -460, deathYear: -400 }], subjects: ['History', 'Ancient Greece', 'War'], bookshelves: ['History'], category: 'History', downloadCount: 57500, coverUrl: '/api/cover/7142', languages: ['en'], estimatedPages: 580, synopsis: 'Eyewitness chronicle of the dramatic rivalry between Athens and Sparta that reshaped the ancient world.' },
  { id: '175', title: 'The Phantom of the Opera', authors: [{ name: 'Gaston Leroux', birthYear: 1868, deathYear: 1927 }], subjects: ['Mystery', 'Romance', 'Gothic'], bookshelves: ['Gothic Fiction'], category: 'Mystery', downloadCount: 83000, coverUrl: '/api/cover/175', languages: ['en'], estimatedPages: 320, synopsis: 'Beneath the glittering Paris Opera House lurks a masked musical genius obsessed with young singer Christine Daaé.' },
  { id: '62', title: 'A Princess of Mars', authors: [{ name: 'Edgar Rice Burroughs', birthYear: 1875, deathYear: 1950 }], subjects: ['Action', 'Sci-Fi', 'Adventure'], bookshelves: ['Science Fiction'], category: 'Action', downloadCount: 76000, coverUrl: '/api/cover/62', languages: ['en'], estimatedPages: 256, synopsis: 'Transported mysteriously to ancient Mars, John Carter battles alien warriors and fights for a royal princess.' },
  { id: '18269', title: 'Pascal’s Pensées', authors: [{ name: 'Blaise Pascal', birthYear: 1623, deathYear: 1662 }], subjects: ['Religion', 'Philosophy', 'Spirituality'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 54000, coverUrl: '/api/cover/18269', languages: ['en'], estimatedPages: 380, synopsis: 'Profound reflections on faith, reason, and the grandeur and fragility of the human condition.' },
  { id: '1608', title: 'Camille (The Lady of the Camellias)', authors: [{ name: 'Alexandre Dumas fils', birthYear: 1824, deathYear: 1895 }], subjects: ['Romance', 'Paris', 'Love'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 59000, coverUrl: '/api/cover/1608', languages: ['en'], estimatedPages: 268, synopsis: 'The heartbreaking Parisian love story of Armand Duval and Marguerite Gautier that inspired Verdi’s La Traviata.' },
  { id: '1727', title: 'The Odyssey', authors: [{ name: 'Homer', birthYear: -750, deathYear: -650 }], subjects: ['Epic poetry', 'Mythology', 'Adventure'], bookshelves: ['Classical Antiquity'], category: 'Poetry', downloadCount: 78100, coverUrl: '/api/cover/1727', languages: ['en'], estimatedPages: 490, synopsis: 'Odysseus journeys across mythical seas for ten years to return home to Ithaca and his wife Penelope.' },
  { id: '996', title: 'Don Quixote', authors: [{ name: 'Miguel de Cervantes Saavedra', birthYear: 1547, deathYear: 1616 }], subjects: ['Comedy', 'Satire', 'Adventure'], bookshelves: ['Best Books Ever Listings'], category: 'Comedy', downloadCount: 72400, coverUrl: '/api/cover/996', languages: ['en'], estimatedPages: 1023, synopsis: 'Alonso Quixano sets off across La Mancha with his loyal squire Sancho Panza in the world’s first great comic novel.' },
  { id: '674', title: 'Plutarch’s Lives', authors: [{ name: 'Plutarch', birthYear: 46, deathYear: 120 }], subjects: ['History', 'Biography', 'Classical'], bookshelves: ['History'], category: 'History', downloadCount: 61200, coverUrl: '/api/cover/674', languages: ['en'], estimatedPages: 740, synopsis: 'Vivid portraits of the greatest Greek and Roman leaders — from Alexander the Great to Julius Caesar.' },
  { id: '1400', title: 'Great Expectations', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Coming-of-age', 'Victorian', 'Fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 88200, coverUrl: '/api/cover/1400', languages: ['en'], estimatedPages: 544, synopsis: 'Young orphan Pip rises from humble beginnings through a mysterious benefactor, learning the true meaning of ambition and loyalty.' },
  { id: '25344', title: 'The Scarlet Letter', authors: [{ name: 'Nathaniel Hawthorne', birthYear: 1804, deathYear: 1864 }], subjects: ['Romance', 'Classic', 'Historical fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', downloadCount: 84000, coverUrl: '/api/cover/25344', languages: ['en'], estimatedPages: 272, synopsis: 'Set in Puritan New England, Hester Prynne faces public judgment with quiet strength and forbidden love.' },
  { id: '110', title: 'Tess of the d’Urbervilles', authors: [{ name: 'Thomas Hardy', birthYear: 1840, deathYear: 1928 }], subjects: ['Romance', 'Tragedy', 'England'], bookshelves: ['Romance'], category: 'Romance', downloadCount: 67000, coverUrl: '/api/cover/110', languages: ['en'], estimatedPages: 460, synopsis: 'Thomas Hardy’s haunting masterpiece of resilience, fate, and tragic love in rural Wessex.' },
  { id: '2680', title: 'Meditations', authors: [{ name: 'Marcus Aurelius', birthYear: 121, deathYear: 180 }], subjects: ['Stoicism', 'Philosophy'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 91200, coverUrl: '/api/cover/2680', languages: ['en'], estimatedPages: 210, synopsis: 'Private philosophical reflections by Roman Emperor Marcus Aurelius on resilience, clarity, and living with purpose.' },
  { id: '132', title: 'The Art of War', authors: [{ name: 'Sun Tzu', birthYear: -544, deathYear: -496 }], subjects: ['Strategy', 'Philosophy', 'History'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 96100, coverUrl: '/api/cover/132', languages: ['en'], estimatedPages: 140, synopsis: 'Ancient treatise on strategy, adaptability, preparation, and leadership.' },
  { id: '2388', title: 'The Song Celestial (Bhagavad-Gîtâ)', authors: [{ name: 'Edwin Arnold', birthYear: 1832, deathYear: 1904 }], subjects: ['Religion', 'Poetry', 'Spirituality'], bookshelves: ['Religion'], category: 'Religion', downloadCount: 58000, coverUrl: '/api/cover/2388', languages: ['en'], estimatedPages: 145, synopsis: 'Poetic English translation of the classic spiritual dialogue on duty, courage, and devotion.' },
  { id: '20203', title: 'Autobiography of Benjamin Franklin', authors: [{ name: 'Benjamin Franklin', birthYear: 1706, deathYear: 1790 }], subjects: ['History', 'Biography', 'Self-improvement'], bookshelves: ['History'], category: 'History', downloadCount: 69000, coverUrl: '/api/cover/20203', languages: ['en'], estimatedPages: 212, synopsis: 'Witty, practical memoir of an inventor, diplomat, and self-taught thinker rising from humble beginnings.' },
  { id: '23', title: 'Narrative of the Life of Frederick Douglass', authors: [{ name: 'Frederick Douglass', birthYear: 1818, deathYear: 1895 }], subjects: ['History', 'Biography', 'Freedom'], bookshelves: ['History'], category: 'History', downloadCount: 74500, coverUrl: '/api/cover/23', languages: ['en'], estimatedPages: 136, synopsis: 'Unforgettable true account of courage, literacy, and the fight for human freedom.' },
  { id: '174', title: 'The Picture of Dorian Gray', authors: [{ name: 'Oscar Wilde', birthYear: 1854, deathYear: 1900 }], subjects: ['Philosophical fiction', 'Gothic', 'London'], bookshelves: ['Gothic Fiction'], category: 'Fiction', level: 'C1', downloadCount: 103000, coverUrl: '/api/cover/174', languages: ['en'], estimatedPages: 254, synopsis: 'A young man remains eternally youthful while his hidden portrait ages and records every moral compromise.' },
  { id: '1232', title: 'The Prince', authors: [{ name: 'Niccolò Machiavelli', birthYear: 1469, deathYear: 1527 }], subjects: ['Political science', 'History'], bookshelves: ['Philosophy'], category: 'History', downloadCount: 77400, coverUrl: '/api/cover/1232', languages: ['en'], estimatedPages: 152, synopsis: 'Renaissance classic examining leadership, statecraft, and political power.' },
  { id: '16328', title: 'Beowulf', authors: [{ name: 'Anonymous', birthYear: null, deathYear: null }], subjects: ['Epic poetry', 'Mythology', 'Action'], bookshelves: ['Poetry'], category: 'Poetry', downloadCount: 59300, coverUrl: '/api/cover/16328', languages: ['en'], estimatedPages: 188, synopsis: 'Old English heroic epic recounting Beowulf’s battles with Grendel and a great dragon.' },
  { id: '2147', title: 'The Works of Edgar Allan Poe — Vol. 1', authors: [{ name: 'Edgar Allan Poe', birthYear: 1809, deathYear: 1849 }], subjects: ['Mystery', 'Short stories', 'Gothic'], bookshelves: ['Detective Fiction'], category: 'Mystery', downloadCount: 62500, coverUrl: '/api/cover/2147', languages: ['en'], estimatedPages: 340, synopsis: 'Suspenseful tales of mystery, deduction, and psychological intensity.' },
  { id: '205', title: 'Walden', authors: [{ name: 'Henry David Thoreau', birthYear: 1817, deathYear: 1862 }], subjects: ['Nature', 'Philosophy'], bookshelves: ['Philosophy'], category: 'Philosophy', downloadCount: 58900, coverUrl: '/api/cover/205', languages: ['en'], estimatedPages: 352, synopsis: 'Reflections on simple living in nature beside Walden Pond and individual conscience.' },
  { id: '28054', title: 'The Brothers Karamazov', authors: [{ name: 'Fyodor Dostoevsky', birthYear: 1821, deathYear: 1881 }], subjects: ['Philosophical fiction', 'Religion', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', downloadCount: 61800, coverUrl: '/api/cover/28054', languages: ['en'], estimatedPages: 824, synopsis: 'Dostoevsky’s final masterwork probes faith, doubt, free will, and family rivalry in nineteenth-century Russia.' },
  { id: '145', title: 'Middlemarch', authors: [{ name: 'George Eliot', birthYear: 1819, deathYear: 1880 }], subjects: ['Social realism', 'Fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', downloadCount: 48600, coverUrl: '/api/cover/145', languages: ['en'], estimatedPages: 880, synopsis: 'A rich portrait of an English provincial town exploring marriage, idealism, medicine, and quiet ambition.' },
  { id: '1080', title: 'A Modest Proposal', authors: [{ name: 'Jonathan Swift', birthYear: 1667, deathYear: 1745 }], subjects: ['Comedy', 'Satire', 'Essay'], bookshelves: ['Humor'], category: 'Comedy', downloadCount: 66000, coverUrl: '/api/cover/1080', languages: ['en'], estimatedPages: 42, synopsis: 'Jonathan Swift’s razor-sharp satirical masterpiece of deadpan comedic irony.' },
  // Famous 20th-Century Public-Domain Hits
  { id: '69087', title: 'The Murder of Roger Ackroyd', authors: [{ name: 'Agatha Christie', birthYear: 1890, deathYear: 1976 }], subjects: ['Mystery', 'Detective', 'Crime'], bookshelves: ['Detective Fiction'], category: 'Mystery', era: 'modern', downloadCount: 132000, coverUrl: '/api/cover/69087', languages: ['en'], estimatedPages: 288, synopsis: 'Hercule Poirot investigates a small-village murder hiding one of the most famous plot twists in mystery history.' },
  { id: '67138', title: 'The Sun Also Rises', authors: [{ name: 'Ernest Hemingway', birthYear: 1899, deathYear: 1961 }], subjects: ['Fiction', 'Romance', 'Travel'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'modern', downloadCount: 118000, coverUrl: '/api/cover/67138', languages: ['en'], estimatedPages: 251, synopsis: 'A group of young friends travel from 1920s Paris cafés to Pamplona in Hemingway’s unforgettable modern classic.' },
  { id: '71865', title: 'Mrs. Dalloway', authors: [{ name: 'Virginia Woolf', birthYear: 1882, deathYear: 1941 }], subjects: ['Modernism', 'Fiction', 'London'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'modern', downloadCount: 84000, coverUrl: '/api/cover/71865', languages: ['en'], estimatedPages: 194, synopsis: 'One luminous summer day in post-war London weaves together memory, love, and inner life.' },
  { id: '61221', title: 'A Passage to India', authors: [{ name: 'E. M. Forster', birthYear: 1879, deathYear: 1970 }], subjects: ['History', 'Fiction', 'India'], bookshelves: ['Best Books Ever Listings'], category: 'History', era: 'modern', downloadCount: 79000, coverUrl: '/api/cover/61221', languages: ['en'], estimatedPages: 322, synopsis: 'A dramatic courtroom mystery tests friendship and empire across colonial India.' },
  { id: '68283', title: 'The Call of Cthulhu', authors: [{ name: 'H. P. Lovecraft', birthYear: 1890, deathYear: 1937 }], subjects: ['Horror', 'Sci-Fi', 'Mystery'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', era: 'modern', downloadCount: 112000, coverUrl: '/api/cover/68283', languages: ['en'], estimatedPages: 96, synopsis: 'Fragments from a dead professor’s notes uncover an ancient cosmic secret sleeping beneath the Pacific.' },
  { id: '541', title: 'The Age of Innocence', authors: [{ name: 'Edith Wharton', birthYear: 1862, deathYear: 1937 }], subjects: ['Romance', 'New York', 'Drama'], bookshelves: ['Romance'], category: 'Romance', era: 'modern', downloadCount: 76000, coverUrl: '/api/cover/541', languages: ['en'], estimatedPages: 298, synopsis: 'Pulitzer Prize-winning tale of unspoken love and rigid society in old New York.' },
  { id: '351', title: 'Of Human Bondage', authors: [{ name: 'W. Somerset Maugham', birthYear: 1874, deathYear: 1965 }], subjects: ['Fiction', 'Coming-of-age', 'Art'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'modern', downloadCount: 69000, coverUrl: '/api/cover/351', languages: ['en'], estimatedPages: 648, synopsis: 'An orphaned artist searches through Paris and London for freedom, purpose, and self-respect.' },
  { id: '4300', title: 'Ulysses', authors: [{ name: 'James Joyce', birthYear: 1882, deathYear: 1941 }], subjects: ['Modernism', 'Fiction', 'Ireland'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'modern', downloadCount: 95000, coverUrl: '/api/cover/4300', languages: ['en'], estimatedPages: 730, synopsis: 'James Joyce’s landmark twentieth-century portrait of a single dazzling day in Dublin.' },
  // Timeless World Classics
  { id: '1399', title: 'Anna Karenina', authors: [{ name: 'Leo Tolstoy', birthYear: 1828, deathYear: 1910 }], subjects: ['Romance', 'Drama', 'Russia'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', era: 'classic', downloadCount: 114000, coverUrl: '/api/cover/1399', languages: ['en'], estimatedPages: 864, synopsis: 'Tolstoy’s sweeping story of passion, family devotion, and high society in Imperial Russia.' },
  { id: '2413', title: 'Madame Bovary', authors: [{ name: 'Gustave Flaubert', birthYear: 1821, deathYear: 1880 }], subjects: ['Romance', 'Fiction', 'France'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', era: 'classic', downloadCount: 82000, coverUrl: '/api/cover/2413', languages: ['en'], estimatedPages: 358, synopsis: 'Emma Bovary dreams of romance beyond provincial life in Flaubert’s masterpiece of realism.' },
  { id: '766', title: 'David Copperfield', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Fiction', 'Coming-of-age', 'Classic'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'classic', downloadCount: 91000, coverUrl: '/api/cover/766', languages: ['en'], estimatedPages: 624, synopsis: 'Dickens’s most beloved coming-of-age story filled with unforgettable characters, resilience, and warmth.' },
  { id: '730', title: 'Oliver Twist', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Fiction', 'Crime', 'London'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', era: 'classic', downloadCount: 96000, coverUrl: '/api/cover/730', languages: ['en'], estimatedPages: 416, synopsis: 'An orphan boy escapes cruelty and navigates London’s underworld in search of family.' },
  { id: '98', title: 'A Tale of Two Cities', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['History', 'Action', 'French Revolution'], bookshelves: ['History'], category: 'History', era: 'classic', downloadCount: 109000, coverUrl: '/api/cover/98', languages: ['en'], estimatedPages: 382, synopsis: 'Love, sacrifice, and upheaval link London and Paris during the French Revolution.' },
  { id: '164', title: 'Twenty Thousand Leagues under the Sea', authors: [{ name: 'Jules Verne', birthYear: 1828, deathYear: 1905 }], subjects: ['Sci-Fi', 'Adventure', 'Sea'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', era: 'classic', downloadCount: 94000, coverUrl: '/api/cover/164', languages: ['en'], estimatedPages: 396, synopsis: 'Aboard the mysterious submarine Nautilus, Captain Nemo voyages beneath the world’s oceans.' },
  { id: '36', title: 'The War of the Worlds', authors: [{ name: 'H. G. Wells', birthYear: 1866, deathYear: 1946 }], subjects: ['Sci-Fi', 'Action', 'Aliens'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', era: 'classic', downloadCount: 102000, coverUrl: '/api/cover/36', languages: ['en'], estimatedPages: 214, synopsis: 'The iconic sci-fi thriller of Martian invaders landing in southern England.' },
  { id: '2852', title: 'The Hound of the Baskervilles', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Mystery', 'Detective', 'Horror'], bookshelves: ['Detective Fiction'], category: 'Mystery', era: 'classic', downloadCount: 107000, coverUrl: '/api/cover/2852', languages: ['en'], estimatedPages: 256, synopsis: 'Sherlock Holmes investigates a legendary phantom hound haunting a misty Devonshire moor.' },
  { id: '244', title: 'A Study in Scarlet', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Mystery', 'Detective', 'Classic'], bookshelves: ['Detective Fiction'], category: 'Mystery', era: 'classic', downloadCount: 99000, coverUrl: '/api/cover/244', languages: ['en'], estimatedPages: 178, synopsis: 'The very first Sherlock Holmes novel — where Holmes and Dr. Watson meet in London.' },
  { id: '829', title: 'Gulliver’s Travels', authors: [{ name: 'Jonathan Swift', birthYear: 1667, deathYear: 1745 }], subjects: ['Comedy', 'Adventure', 'Satire'], bookshelves: ['Humor'], category: 'Comedy', era: 'classic', downloadCount: 89000, coverUrl: '/api/cover/829', languages: ['en'], estimatedPages: 306, synopsis: 'Shipwrecked Lemuel Gulliver visits kingdoms of tiny citizens, giants, and talking horses.' },
  { id: '6593', title: 'The History of Tom Jones', authors: [{ name: 'Henry Fielding', birthYear: 1707, deathYear: 1754 }], subjects: ['Comedy', 'Romance', 'Adventure'], bookshelves: ['Humor'], category: 'Comedy', era: 'classic', downloadCount: 54000, coverUrl: '/api/cover/6593', languages: ['en'], estimatedPages: 680, synopsis: 'A lively, warm-hearted comic novel following good-natured foundling Tom Jones across England.' },
  // Ancient & Heritage World Masterpieces
  { id: '6130', title: 'The Iliad', authors: [{ name: 'Homer', birthYear: -750, deathYear: -650 }], subjects: ['Epic poetry', 'Action', 'Mythology'], bookshelves: ['Classical Antiquity'], category: 'Poetry', era: 'ancient', downloadCount: 108000, coverUrl: '/api/cover/6130', languages: ['en'], estimatedPages: 520, synopsis: 'Homer’s thunderous ancient epic of Achilles, Hector, and the final decisive weeks of the Trojan War.' },
  { id: '8800', title: 'The Divine Comedy', authors: [{ name: 'Dante Alighieri', birthYear: 1265, deathYear: 1321 }], subjects: ['Poetry', 'Religion', 'Philosophy'], bookshelves: ['Poetry'], category: 'Religion', era: 'ancient', downloadCount: 98000, coverUrl: '/api/cover/8800', languages: ['en'], estimatedPages: 620, synopsis: 'Dante’s soaring poetic journey through Inferno, Purgatorio, and Paradiso.' },
  { id: '1524', title: 'Hamlet', authors: [{ name: 'William Shakespeare', birthYear: 1564, deathYear: 1616 }], subjects: ['Drama', 'Tragedy', 'Classic'], bookshelves: ['Plays'], category: 'Drama', era: 'ancient', downloadCount: 121000, coverUrl: '/api/cover/1524', languages: ['en'], estimatedPages: 164, synopsis: 'Prince Hamlet confronts betrayal, doubt, and vengeance inside the Danish royal court.' },
  { id: '1533', title: 'Macbeth', authors: [{ name: 'William Shakespeare', birthYear: 1564, deathYear: 1616 }], subjects: ['Drama', 'Action', 'Tragedy'], bookshelves: ['Plays'], category: 'Action', era: 'ancient', downloadCount: 105000, coverUrl: '/api/cover/1533', languages: ['en'], estimatedPages: 128, synopsis: 'Ambition, prophecy, and guilt consume a Scottish general in Shakespeare’s fastest tragedy.' },
  { id: '1513', title: 'Romeo and Juliet', authors: [{ name: 'William Shakespeare', birthYear: 1564, deathYear: 1616 }], subjects: ['Romance', 'Drama', 'Classic'], bookshelves: ['Romance'], category: 'Romance', era: 'ancient', downloadCount: 136000, coverUrl: '/api/cover/1513', languages: ['en'], estimatedPages: 142, synopsis: 'The world’s most famous story of forbidden young love between rival families in Verona.' },
  { id: '1497', title: 'The Republic', authors: [{ name: 'Plato', birthYear: -427, deathYear: -347 }], subjects: ['Philosophy', 'Politics', 'History'], bookshelves: ['Philosophy'], category: 'Philosophy', era: 'ancient', downloadCount: 94000, coverUrl: '/api/cover/1497', languages: ['en'], estimatedPages: 416, synopsis: 'Plato’s foundational dialogue asking what justice truly means for individuals and cities.' },
  { id: '2383', title: 'The Canterbury Tales', authors: [{ name: 'Geoffrey Chaucer', birthYear: 1343, deathYear: 1400 }], subjects: ['Comedy', 'Poetry', 'Medieval'], bookshelves: ['Poetry'], category: 'Comedy', era: 'ancient', downloadCount: 68000, coverUrl: '/api/cover/2383', languages: ['en'], estimatedPages: 452, synopsis: 'Medieval pilgrims trade funny, dramatic, and surprising stories along the road to Canterbury.' },
  { id: '3600', title: 'Essays of Michel de Montaigne', authors: [{ name: 'Michel de Montaigne', birthYear: 1533, deathYear: 1592 }], subjects: ['Philosophy', 'Essays', 'Wisdom'], bookshelves: ['Philosophy'], category: 'Philosophy', era: 'ancient', downloadCount: 59000, coverUrl: '/api/cover/3600', languages: ['en'], estimatedPages: 580, synopsis: 'Warm, candid, and endlessly relatable essays on friendship, solitude, books, and human nature.' },
  { id: '3207', title: 'Leviathan', authors: [{ name: 'Thomas Hobbes', birthYear: 1588, deathYear: 1679 }], subjects: ['History', 'Philosophy', 'Politics'], bookshelves: ['Philosophy'], category: 'History', era: 'ancient', downloadCount: 56000, coverUrl: '/api/cover/3207', languages: ['en'], estimatedPages: 510, synopsis: 'The landmark political work examining society, order, and the social contract.' },
  // Globally Famous Mindset, Self-Help & Success Classics
  { id: '4507', title: 'As a Man Thinketh', authors: [{ name: 'James Allen', birthYear: 1864, deathYear: 1912 }], subjects: ['Self-Help', 'Mindset', 'Success'], bookshelves: ['Self-Help'], category: 'Self-Help', era: 'modern', downloadCount: 142000, coverUrl: '/api/cover/4507', languages: ['en'], estimatedPages: 84, synopsis: 'The legendary mindset classic that inspired modern personal development — showing how your daily thoughts shape habits, purpose, and success.' },
  { id: '59844', title: 'The Science of Getting Rich', authors: [{ name: 'W. D. Wattles', birthYear: 1860, deathYear: 1911 }], subjects: ['Self-Help', 'Money', 'Success'], bookshelves: ['Self-Help'], category: 'Self-Help', era: 'modern', downloadCount: 129000, coverUrl: '/api/cover/59844', languages: ['en'], estimatedPages: 126, synopsis: 'The original wealth-mindset blueprint behind modern prosperity books — practical, direct, and easy to read in English.' },
  { id: '14209', title: 'The Kybalion', authors: [{ name: 'Three Initiates', birthYear: null, deathYear: null }], subjects: ['Self-Help', 'Philosophy', 'Mindset'], bookshelves: ['Philosophy'], category: 'Self-Help', era: 'modern', downloadCount: 118000, coverUrl: '/api/cover/14209', languages: ['en'], estimatedPages: 174, synopsis: 'A famous underground classic exploring seven universal mental principles on focus, vibration, polarity, and self-mastery.' },
  { id: '368', title: 'Acres of Diamonds', authors: [{ name: 'Russell H. Conwell', birthYear: 1843, deathYear: 1925 }], subjects: ['Self-Help', 'Motivation', 'Business'], bookshelves: ['Self-Help'], category: 'Self-Help', era: 'modern', downloadCount: 86000, coverUrl: '/api/cover/368', languages: ['en'], estimatedPages: 96, synopsis: 'Delivered over 6,000 times, this iconic talk teaches how real opportunity is often hiding right in your own neighborhood and skills.' },
  // Iconic Short Suspense & Mystery Hits
  { id: '932', title: 'The Fall of the House of Usher', authors: [{ name: 'Edgar Allan Poe', birthYear: 1809, deathYear: 1849 }], subjects: ['Mystery', 'Horror', 'Gothic'], bookshelves: ['Detective Fiction'], category: 'Mystery', era: 'classic', downloadCount: 104000, coverUrl: '/api/cover/932', languages: ['en'], estimatedPages: 64, synopsis: 'One of the most famous Gothic mystery stories ever written — a haunting visit to a crumbling mansion hiding a dark family curse.' },
  { id: '41', title: 'The Legend of Sleepy Hollow', authors: [{ name: 'Washington Irving', birthYear: 1783, deathYear: 1859 }], subjects: ['Mystery', 'Folklore', 'Horror'], bookshelves: ['Gothic Fiction'], category: 'Mystery', era: 'classic', downloadCount: 98000, coverUrl: '/api/cover/41', languages: ['en'], estimatedPages: 72, synopsis: 'The unforgettable legend of schoolmaster Ichabod Crane and the nocturnal chase of the Headless Horseman.' },
];

const CURATED_GRADED_BOOKS: BookSummary[] = [
  // A1 Beginner
  { id: '14838', title: 'The Tale of Peter Rabbit', authors: [{ name: 'Beatrix Potter', birthYear: 1866, deathYear: 1943 }], subjects: ['Animals', 'Beginner stories'], bookshelves: ['Children'], category: 'Fiction', level: 'A1', downloadCount: 54000, coverUrl: '/api/cover/14838', languages: ['en'], estimatedPages: 38, synopsis: 'A playful young rabbit sneaks into Mr. McGregor’s vegetable garden despite his mother’s warning. Short, clear sentences ideal for A1 English learners.' },
  { id: '21', title: 'Aesop’s Fables', authors: [{ name: 'Aesop', birthYear: -620, deathYear: -564 }], subjects: ['Fables', 'Short stories', 'Morals'], bookshelves: ['Children'], category: 'Fiction', level: 'A1', downloadCount: 68000, coverUrl: '/api/cover/21', languages: ['en'], estimatedPages: 120, synopsis: 'Classic short animal fables with simple everyday English and clear life lessons.' },
  { id: '2591', title: 'Grimms’ Fairy Tales', authors: [{ name: 'Jacob & Wilhelm Grimm', birthYear: 1785, deathYear: 1863 }], subjects: ['Fairy tales', 'Fantasy'], bookshelves: ['Fantasy'], category: 'Fantasy', level: 'A1', downloadCount: 91000, coverUrl: '/api/cover/2591', languages: ['en'], estimatedPages: 185, synopsis: 'Beloved folk tales with accessible storytelling, clear dialogue, and memorable characters.' },
  { id: '1597', title: 'Andersen’s Fairy Tales', authors: [{ name: 'Hans Christian Andersen', birthYear: 1805, deathYear: 1875 }], subjects: ['Fairy tales', 'Short stories'], bookshelves: ['Children'], category: 'Fantasy', level: 'A1', downloadCount: 64000, coverUrl: '/api/cover/1597', languages: ['en'], estimatedPages: 168, synopsis: 'Timeless short tales including The Ugly Duckling and The Little Match Girl written in approachable English.' },
  { id: '14640', title: 'McGuffey’s First Eclectic Reader', authors: [{ name: 'William Holmes McGuffey', birthYear: 1800, deathYear: 1873 }], subjects: ['English reader', 'Beginner'], bookshelves: ['Education'], category: 'History', level: 'A1', downloadCount: 39000, coverUrl: '/api/cover/14640', languages: ['en'], estimatedPages: 96, synopsis: 'Progressive beginner English lessons and short reading passages created to build foundational vocabulary.' },

  // A2 Elementary
  { id: '11', title: 'Alice’s Adventures in Wonderland', authors: [{ name: 'Lewis Carroll', birthYear: 1832, deathYear: 1898 }], subjects: ['Fantasy', 'Comedy', 'Adventure'], bookshelves: ['Fantasy'], category: 'Fantasy', level: 'A2', downloadCount: 132000, coverUrl: '/api/cover/11', languages: ['en'], estimatedPages: 165, synopsis: 'Alice falls down a rabbit hole into a whimsical world of talking creatures and playful riddles.' },
  { id: '55', title: 'The Wonderful Wizard of Oz', authors: [{ name: 'L. Frank Baum', birthYear: 1856, deathYear: 1919 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Children'], category: 'Fantasy', level: 'A2', downloadCount: 84000, coverUrl: '/api/cover/55', languages: ['en'], estimatedPages: 180, synopsis: 'Dorothy and her dog Toto travel along the Yellow Brick Road with new friends to find their way home.' },
  { id: '74', title: 'The Adventures of Tom Sawyer', authors: [{ name: 'Mark Twain', birthYear: 1835, deathYear: 1910 }], subjects: ['Comedy', 'Adventure', 'Youth'], bookshelves: ['Adventure'], category: 'Comedy', level: 'A2', downloadCount: 88000, coverUrl: '/api/cover/74', languages: ['en'], estimatedPages: 240, synopsis: 'Mischievous Tom Sawyer dreams up hilarious riverside escapades and treasure hunts in Missouri.' },
  { id: '236', title: 'The Jungle Book', authors: [{ name: 'Rudyard Kipling', birthYear: 1865, deathYear: 1936 }], subjects: ['Action', 'Animals', 'Adventure'], bookshelves: ['Adventure'], category: 'Adventure', level: 'A2', downloadCount: 76000, coverUrl: '/api/cover/236', languages: ['en'], estimatedPages: 195, synopsis: 'Mowgli grows up in the Indian jungle among wolves, Baloo the bear, and Bagheera the panther.' },
  { id: '289', title: 'The Wind in the Willows', authors: [{ name: 'Kenneth Grahame', birthYear: 1859, deathYear: 1932 }], subjects: ['Comedy', 'Friendship', 'Fantasy'], bookshelves: ['Children'], category: 'Comedy', level: 'A2', downloadCount: 68000, coverUrl: '/api/cover/289', languages: ['en'], estimatedPages: 205, synopsis: 'Charming, funny riverbank adventures of Mole, Ratty, Badger, and motor-car-obsessed Mr. Toad.' },
  { id: '16', title: 'Peter Pan', authors: [{ name: 'J. M. Barrie', birthYear: 1860, deathYear: 1937 }], subjects: ['Fantasy', 'Adventure'], bookshelves: ['Fantasy'], category: 'Adventure', level: 'A2', downloadCount: 79000, coverUrl: '/api/cover/16', languages: ['en'], estimatedPages: 192, synopsis: 'Peter Pan takes Wendy and her brothers flying to Neverland, home of Lost Boys and Captain Hook.' },
  { id: '271', title: 'Black Beauty', authors: [{ name: 'Anna Sewell', birthYear: 1820, deathYear: 1878 }], subjects: ['Animals', 'Fiction'], bookshelves: ['Animals'], category: 'Fiction', level: 'A2', downloadCount: 52000, coverUrl: '/api/cover/271', languages: ['en'], estimatedPages: 210, synopsis: 'Gentle, clear first-person prose from the perspective of a noble horse growing up in England.' },
  { id: '67098', title: 'Winnie-the-Pooh', authors: [{ name: 'A. A. Milne', birthYear: 1882, deathYear: 1956 }], subjects: ['Comedy', 'Fantasy', 'Friendship'], bookshelves: ['Humor'], category: 'Comedy', era: 'modern', level: 'A2', downloadCount: 112000, coverUrl: '/api/cover/67098', languages: ['en'], estimatedPages: 148, synopsis: 'Warm, funny adventures of Pooh, Piglet, Eeyore, and Christopher Robin in the Hundred Acre Wood.' },

  // B1 Intermediate
  { id: '120', title: 'Treasure Island', authors: [{ name: 'Robert Louis Stevenson', birthYear: 1850, deathYear: 1894 }], subjects: ['Action', 'Pirates', 'Adventure'], bookshelves: ['Action & Adventure'], category: 'Action', level: 'B1', downloadCount: 96000, coverUrl: '/api/cover/120', languages: ['en'], estimatedPages: 245, synopsis: 'Young Jim Hawkins discovers a hidden treasure map and sails across the ocean with the cunning Long John Silver.' },
  { id: '1155', title: 'The Secret Adversary', authors: [{ name: 'Agatha Christie', birthYear: 1890, deathYear: 1976 }], subjects: ['Action', 'Mystery', 'Spy'], bookshelves: ['Detective Fiction'], category: 'Action', level: 'B1', downloadCount: 82000, coverUrl: '/api/cover/1155', languages: ['en'], estimatedPages: 268, synopsis: 'Tommy and Tuppence start an adventure business and plunge straight into an international spy conspiracy.' },
  { id: '76', title: 'Adventures of Huckleberry Finn', authors: [{ name: 'Mark Twain', birthYear: 1835, deathYear: 1910 }], subjects: ['Comedy', 'Adventure', 'Classic'], bookshelves: ['Humor'], category: 'Comedy', level: 'B1', downloadCount: 99000, coverUrl: '/api/cover/76', languages: ['en'], estimatedPages: 340, synopsis: 'Huck and Jim raft down the Mississippi River in a witty, unforgettable journey of friendship and freedom.' },
  { id: '521', title: 'Robinson Crusoe', authors: [{ name: 'Daniel Defoe', birthYear: 1660, deathYear: 1731 }], subjects: ['Action', 'Survival', 'Adventure'], bookshelves: ['Adventure'], category: 'Action', level: 'B1', downloadCount: 85000, coverUrl: '/api/cover/521', languages: ['en'], estimatedPages: 320, synopsis: 'Shipwrecked on a deserted island, Robinson Crusoe uses ingenuity and determination to survive for twenty-eight years.' },
  { id: '103', title: 'Around the World in Eighty Days', authors: [{ name: 'Jules Verne', birthYear: 1828, deathYear: 1905 }], subjects: ['Travel', 'Action', 'Adventure'], bookshelves: ['Adventure'], category: 'Adventure', level: 'B1', downloadCount: 79000, coverUrl: '/api/cover/103', languages: ['en'], estimatedPages: 240, synopsis: 'Phileas Fogg races across trains, steamships, and continents to circle the globe in just eighty days.' },
  { id: '45', title: 'Anne of Green Gables', authors: [{ name: 'Lucy Maud Montgomery', birthYear: 1874, deathYear: 1942 }], subjects: ['Coming-of-age', 'Comedy', 'Fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 83000, coverUrl: '/api/cover/45', languages: ['en'], estimatedPages: 310, synopsis: 'Imaginative orphan Anne Shirley arrives at Green Gables farm and wins over Prince Edward Island with her warmth.' },
  { id: '215', title: 'The Call of the Wild', authors: [{ name: 'Jack London', birthYear: 1876, deathYear: 1916 }], subjects: ['Action', 'Adventure', 'Nature'], bookshelves: ['Adventure'], category: 'Adventure', level: 'B1', downloadCount: 77000, coverUrl: '/api/cover/215', languages: ['en'], estimatedPages: 145, synopsis: 'Buck, a strong California house dog, is swept into the Yukon gold rush and discovers his wild instincts.' },
  { id: '113', title: 'The Secret Garden', authors: [{ name: 'Frances Hodgson Burnett', birthYear: 1849, deathYear: 1924 }], subjects: ['Fiction', 'Nature'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 74000, coverUrl: '/api/cover/113', languages: ['en'], estimatedPages: 268, synopsis: 'Mary Lennox uncovers a locked garden in Yorkshire that transforms her life and everyone around her.' },
  { id: '514', title: 'Little Women', authors: [{ name: 'Louisa May Alcott', birthYear: 1832, deathYear: 1888 }], subjects: ['Family', 'Romance', 'Coming-of-age'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B1', downloadCount: 94000, coverUrl: '/api/cover/514', languages: ['en'], estimatedPages: 440, synopsis: 'Meg, Jo, Beth, and Amy March grow up together in New England, balancing dreams, love, and sisterhood.' },
  { id: '3748', title: 'A Journey into the Interior of the Earth', authors: [{ name: 'Jules Verne', birthYear: 1828, deathYear: 1905 }], subjects: ['Sci-Fi', 'Action', 'Adventure'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B1', downloadCount: 72000, coverUrl: '/api/cover/3748', languages: ['en'], estimatedPages: 260, synopsis: 'An eccentric professor and his nephew descend into an Icelandic volcano to discover a prehistoric subterranean world.' },
  { id: '46', title: 'A Christmas Carol', authors: [{ name: 'Charles Dickens', birthYear: 1812, deathYear: 1870 }], subjects: ['Holiday', 'Classic'], bookshelves: ['Christmas'], category: 'Fiction', level: 'B1', downloadCount: 118000, coverUrl: '/api/cover/46', languages: ['en'], estimatedPages: 112, synopsis: 'Miserly Ebenezer Scrooge is visited on Christmas Eve by three spirits who show him how to change his life.' },

  // B2 Upper-Intermediate
  { id: '64317', title: 'The Great Gatsby', authors: [{ name: 'F. Scott Fitzgerald', birthYear: 1896, deathYear: 1940 }], subjects: ['Romance', 'Jazz Age', 'American fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Romance', level: 'B2', downloadCount: 158000, coverUrl: '/api/cover/64317', languages: ['en'], estimatedPages: 196, synopsis: 'Nick Carraway observes the dazzling, tragic love story of millionaire Jay Gatsby in 1920s New York.' },
  { id: '863', title: 'The Mysterious Affair at Styles', authors: [{ name: 'Agatha Christie', birthYear: 1890, deathYear: 1976 }], subjects: ['Mystery', 'Detective', 'Crime'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 93000, coverUrl: '/api/cover/863', languages: ['en'], estimatedPages: 245, synopsis: 'Hercule Poirot’s brilliant debut mystery: a wealthy heiress is poisoned inside a locked English country estate.' },
  { id: '35', title: 'The Time Machine', authors: [{ name: 'H. G. Wells', birthYear: 1866, deathYear: 1946 }], subjects: ['Science fiction', 'Time travel'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B2', downloadCount: 91000, coverUrl: '/api/cover/35', languages: ['en'], estimatedPages: 128, synopsis: 'A Victorian inventor builds a machine to travel thousands of years into the future.' },
  { id: '5230', title: 'The Invisible Man', authors: [{ name: 'H. G. Wells', birthYear: 1866, deathYear: 1946 }], subjects: ['Sci-Fi', 'Action', 'Thriller'], bookshelves: ['Science Fiction'], category: 'Sci-Fi', level: 'B2', downloadCount: 81000, coverUrl: '/api/cover/5230', languages: ['en'], estimatedPages: 186, synopsis: 'A scientist discovers the secret to invisibility — and descends into chaos and pursuit across the English countryside.' },
  { id: '43', title: 'Dr. Jekyll and Mr. Hyde', authors: [{ name: 'Robert Louis Stevenson', birthYear: 1850, deathYear: 1894 }], subjects: ['Mystery', 'Gothic'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 98000, coverUrl: '/api/cover/43', languages: ['en'], estimatedPages: 118, synopsis: 'A respected London doctor’s secret experiment splits human nature into two opposing selves.' },
  { id: '108', title: 'The Return of Sherlock Holmes', authors: [{ name: 'Arthur Conan Doyle', birthYear: 1859, deathYear: 1930 }], subjects: ['Action', 'Detective', 'Mystery'], bookshelves: ['Detective Fiction'], category: 'Mystery', level: 'B2', downloadCount: 88000, coverUrl: '/api/cover/108', languages: ['en'], estimatedPages: 340, synopsis: 'Sherlock Holmes returns to London for thirteen gripping adventures against master criminals.' },
  { id: '5200', title: 'Metamorphosis', authors: [{ name: 'Franz Kafka', birthYear: 1883, deathYear: 1924 }], subjects: ['Psychological fiction', 'Philosophy'], bookshelves: ['Best Books Ever Listings'], category: 'Philosophy', level: 'B2', downloadCount: 115000, coverUrl: '/api/cover/5200', languages: ['en'], estimatedPages: 88, synopsis: 'Gregor Samsa wakes one morning transformed into a giant insect, testing his family’s loyalty and compassion.' },
  { id: '219', title: 'Heart of Darkness', authors: [{ name: 'Joseph Conrad', birthYear: 1857, deathYear: 1924 }], subjects: ['Adventure', 'History', 'Psychological fiction'], bookshelves: ['Best Books Ever Listings'], category: 'Adventure', level: 'B2', downloadCount: 82000, coverUrl: '/api/cover/219', languages: ['en'], estimatedPages: 136, synopsis: 'Marlow pilots a steamboat up a mist-shrouded river in search of the enigmatic ivory trader Kurtz.' },
  { id: '1952', title: 'The Yellow Wallpaper', authors: [{ name: 'Charlotte Perkins Gilman', birthYear: 1860, deathYear: 1935 }], subjects: ['Psychological fiction', 'Short stories'], bookshelves: ['Best Books Ever Listings'], category: 'Fiction', level: 'B2', downloadCount: 92000, coverUrl: '/api/cover/1952', languages: ['en'], estimatedPages: 48, synopsis: 'Gripping short psychological classic told through private diary entries during a summer rest cure.' },
];

interface CuratedArabicEntry extends BookSummary {
  wikisourceTitle: string;
}

// Verified Arabic Wikisource titles spanning Religion, History, Comedy, Romance, Action/Adventure, Philosophy, and Novels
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
    id: 'ar_riyad_salihin',
    title: 'رياض الصالحين',
    wikisourceTitle: 'رياض الصالحين',
    authors: [{ name: 'الإمام يحيى بن شرف النووي', birthYear: 1233, deathYear: 1277 }],
    subjects: ['دين', 'حديث نبوي', 'أخلاق وروحانيات'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 165000,
    coverUrl: '/api/cover/ar_riyad_salihin',
    languages: ['ar'],
    estimatedPages: 520,
    synopsis: 'أشهر كتاب في الأحاديث النبوية الصحيحة في الأخلاق والآداب والرقائق وتزكية النفوس.',
  },
  {
    id: 'ar_bukhala',
    title: 'البخلاء',
    wikisourceTitle: 'البخلاء',
    authors: [{ name: 'أبو عثمان الجاحظ', birthYear: 776, deathYear: 868 }],
    subjects: ['كوميديا', 'أدب ساخر', 'نوادر'],
    bookshelves: ['كوميديا ونوادر'],
    category: 'Comedy',
    isNovel: false,
    downloadCount: 96000,
    coverUrl: '/api/cover/ar_bukhala',
    languages: ['ar'],
    estimatedPages: 310,
    synopsis: 'تحفة الجاحظ الكوميدية في السرد الواقعي الساخر؛ يرصد نوادر البخلاء وحيلهم المضحكة في العصر العباسي.',
  },
  {
    id: 'ar_bidaya_nihaya',
    title: 'البداية والنهاية',
    wikisourceTitle: 'البداية والنهاية',
    authors: [{ name: 'الحافظ ابن كثير', birthYear: 1301, deathYear: 1373 }],
    subjects: ['تاريخ', 'تاريخ إسلامي', 'سير'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    isNovel: false,
    downloadCount: 148000,
    coverUrl: '/api/cover/ar_bidaya_nihaya',
    languages: ['ar'],
    estimatedPages: 920,
    synopsis: 'موسوعة تاريخية كبرى تروي قصة الخليقة، قصص الأنبياء، السيرة النبوية، وتاريخ الأمم والدول عبر العصور.',
  },
  {
    id: 'ar_1001_nights',
    title: 'ألف ليلة وليلة',
    wikisourceTitle: 'ألف ليلة وليلة/الجزء الأول',
    authors: [{ name: 'تراث أدبي عربي', birthYear: null, deathYear: null }],
    subjects: ['حكايات', 'روايات', 'خيال ومغامرة'],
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
    id: 'ar_zir_salem',
    title: 'سيرة الزير سالم',
    wikisourceTitle: 'الزير سالم',
    authors: [{ name: 'سيرة شعبية عربية', birthYear: null, deathYear: null }],
    subjects: ['أكشن', 'ملحمة', 'فروسية وتاريخ'],
    bookshelves: ['روايات عربية'],
    category: 'Action',
    isNovel: true,
    downloadCount: 89000,
    coverUrl: '/api/cover/ar_zir_salem',
    languages: ['ar'],
    estimatedPages: 280,
    synopsis: 'الملحمة العربية المليئة بالحماس والشجاعة التي تروي بطولات عدي بن ربيعة (المهلهل) وأحداث حرب البسوس.',
  },
  {
    id: 'ar_tawq_hamama',
    title: 'طوق الحمامة في الألفة والألاف',
    wikisourceTitle: 'طوق الحمامة',
    authors: [{ name: 'ابن حزم الأندلسي', birthYear: 994, deathYear: 1064 }],
    subjects: ['أدب أندلسي', 'حب', 'رومانسية'],
    bookshelves: ['أدب أندلسي'],
    category: 'Romance',
    isNovel: false,
    downloadCount: 88000,
    coverUrl: '/api/cover/ar_tawq_hamama',
    languages: ['ar'],
    estimatedPages: 220,
    synopsis: 'أشهر كتاب أندلسي في تحليل النفس الإنسانية وعلامات الحب والوفاء، ممزوجاً بالشعر والقصص الواقعية من قرطبة.',
  },
  {
    id: 'ar_nawawi_40',
    title: 'الأربعون النووية',
    wikisourceTitle: 'الأربعون النووية',
    authors: [{ name: 'الإمام يحيى بن شرف النووي', birthYear: 1233, deathYear: 1277 }],
    subjects: ['دين', 'حديث', 'عقيدة وأخلاق'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 152000,
    coverUrl: '/api/cover/ar_nawawi_40',
    languages: ['ar'],
    estimatedPages: 84,
    synopsis: 'أربعون حديثاً جامعاً لقواعد الدين وأصول الإسلام وأخلاق المسلم بأسلوب سهل وميسر.',
  },
  {
    id: 'ar_muqaddimah',
    title: 'مقدمة ابن خلدون',
    wikisourceTitle: 'مقدمة ابن خلدون',
    authors: [{ name: 'عبد الرحمن بن خلدون', birthYear: 1332, deathYear: 1406 }],
    subjects: ['تاريخ', 'علم الاجتماع', 'فكر'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    isNovel: false,
    downloadCount: 129000,
    coverUrl: '/api/cover/ar_muqaddimah',
    languages: ['ar'],
    estimatedPages: 620,
    synopsis: 'العمل التأسيسي لعلم الاجتماع وفلسفة التاريخ، يحلل فيه ابن خلدون العمران البشري وقيام الدول وازدهار العلوم.',
  },
  {
    id: 'ar_akhbar_hamqa',
    title: 'أخبار الحمقى والمغفلين',
    wikisourceTitle: 'أخبار الحمقى والمغفلين',
    authors: [{ name: 'أبو الفرج بن الجوزي', birthYear: 1116, deathYear: 1201 }],
    subjects: ['كوميديا', 'طرائف', 'نوادر'],
    bookshelves: ['كوميديا ونوادر'],
    category: 'Comedy',
    isNovel: false,
    downloadCount: 74000,
    coverUrl: '/api/cover/ar_akhbar_hamqa',
    languages: ['ar'],
    estimatedPages: 240,
    synopsis: 'كتاب ممتع وطريف يجمع أطرف النوادر والمواقف المضحكة من التراث العربي لإدخال البهجة والسرور على القارئ.',
  },
  {
    id: 'ar_kalila_dimna',
    title: 'كليلة ودمنة',
    wikisourceTitle: 'كليلة ودمنة',
    authors: [{ name: 'عبد الله بن المقفع', birthYear: 724, deathYear: 759 }],
    subjects: ['قصص', 'حكمة', 'رواية'],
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
    id: 'ar_ibn_battuta',
    title: 'تحفة النظار (رحلة ابن بطوطة)',
    wikisourceTitle: 'تحفة النظار في غرائب الأمصار وعجائب الأسفار',
    authors: [{ name: 'ابن بطوطة الطنجي', birthYear: 1304, deathYear: 1369 }],
    subjects: ['مغامرة', 'أكشن', 'رحلات وتاريخ'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'Adventure',
    isNovel: false,
    downloadCount: 118000,
    coverUrl: '/api/cover/ar_ibn_battuta',
    languages: ['ar'],
    estimatedPages: 580,
    synopsis: 'أعظم رحلة مغامرات في التاريخ العربي؛ يسافر ابن بطوطة من طنجة إلى الهند والصين ويسجل عجائب الشعوب والبلدان.',
  },
  {
    id: 'ar_ihya_ulum',
    title: 'إحياء علوم الدين',
    wikisourceTitle: 'إحياء علوم الدين',
    authors: [{ name: 'أبو حامد الغزالي', birthYear: 1058, deathYear: 1111 }],
    subjects: ['دين', 'تصوف وأخلاق', 'روحانيات'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 121000,
    coverUrl: '/api/cover/ar_ihya_ulum',
    languages: ['ar'],
    estimatedPages: 860,
    synopsis: 'أحد أهم الكتب الروحانية والفكرية في التراث الإسلامي حول العبادات والعادات وأسرار تزكية القلب.',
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
    id: 'ar_juha',
    title: 'نوادر وطرائف جحا',
    wikisourceTitle: 'سير أعلام النبلاء/جحا',
    authors: [{ name: 'تراث فكاهي عربي', birthYear: null, deathYear: null }],
    subjects: ['كوميديا', 'ضحك', 'نوادر شعبية'],
    bookshelves: ['كوميديا ونوادر'],
    category: 'Comedy',
    isNovel: false,
    downloadCount: 68000,
    coverUrl: '/api/cover/ar_juha',
    languages: ['ar'],
    estimatedPages: 95,
    synopsis: 'أخبار وطرائف جحا الشهيرة التي تجمع بين خفة الظل والذكاء الساخر.',
  },
  {
    id: 'ar_jawab_kafi',
    title: 'الداء والدواء (الجواب الكافي)',
    wikisourceTitle: 'الجواب الكافي لمن سأل عن الدواء الشافي',
    authors: [{ name: 'ابن قيم الجوزية', birthYear: 1292, deathYear: 1350 }],
    subjects: ['دين', 'روحانيات', 'تزكية النفس'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 116000,
    coverUrl: '/api/cover/ar_jawab_kafi',
    languages: ['ar'],
    estimatedPages: 340,
    synopsis: 'كتاب مؤثر لابن القيم يعالج أمراض القلوب والشهوات ويوضح طريق الطمأنينة والسكينة الإيمانية.',
  },
  {
    id: 'ar_tarikh_tabari',
    title: 'تاريخ الطبري',
    wikisourceTitle: 'تاريخ الطبري',
    authors: [{ name: 'محمد بن جرير الطبري', birthYear: 839, deathYear: 923 }],
    subjects: ['تاريخ', 'تاريخ الأمم والملوك'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    isNovel: false,
    downloadCount: 109000,
    coverUrl: '/api/cover/ar_tarikh_tabari',
    languages: ['ar'],
    estimatedPages: 980,
    synopsis: 'المرجع التاريخي الأول للأمم والملوك والسيرة النبوية والخلافة الإسلامية بأسلوب الرواية الموثقة.',
  },
  {
    id: 'ar_sira_ibn_hisham',
    title: 'سيرة ابن هشام النبوية',
    wikisourceTitle: 'سيرة ابن هشام',
    authors: [{ name: 'عبد الملك بن هشام', birthYear: null, deathYear: 833 }],
    subjects: ['دين', 'سيرة نبوية', 'تاريخ'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 134000,
    coverUrl: '/api/cover/ar_sira_ibn_hisham',
    languages: ['ar'],
    estimatedPages: 640,
    synopsis: 'أوثق وأشهر كتاب في السيرة النبوية العطرة منذ النشأة في مكة إلى الهجرة النبوية وبناء الدولة في المدينة.',
  },
  {
    id: 'ar_nazaratt',
    title: 'النظرات',
    wikisourceTitle: 'النظرات',
    authors: [{ name: 'مصطفى لطفي المنفلوطي', birthYear: 1876, deathYear: 1924 }],
    subjects: ['أدب حديث', 'قصص وروايات'],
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
    id: 'ar_sayd_khatir',
    title: 'صيد الخاطر',
    wikisourceTitle: 'صيد الخاطر',
    authors: [{ name: 'أبو الفرج بن الجوزي', birthYear: 1116, deathYear: 1201 }],
    subjects: ['دين', 'تأملات', 'حكمة وروحانيات'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 102000,
    coverUrl: '/api/cover/ar_sayd_khatir',
    languages: ['ar'],
    estimatedPages: 410,
    synopsis: 'خواطر عميقة وتأملات نفسية وإيمانية رائعة حول الوقت والحياة والإيمان وعلاج القلق.',
  },
  {
    id: 'ar_munqidh',
    title: 'المنقذ من الضلال',
    wikisourceTitle: 'المنقذ من الضلال',
    authors: [{ name: 'أبو حامد الغزالي', birthYear: 1058, deathYear: 1111 }],
    subjects: ['دين', 'فلسفة', 'سيرة فكرية'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    isNovel: false,
    downloadCount: 84000,
    coverUrl: '/api/cover/ar_munqidh',
    languages: ['ar'],
    estimatedPages: 130,
    synopsis: 'رحلة الإمام الغزالي الشخصية من الشك إلى اليقين وبحثه الجريء عن الحقيقة المطلقة.',
  },
  {
    id: 'ar_ghufran',
    title: 'رسالة الغفران',
    wikisourceTitle: 'رسالة الغفران',
    authors: [{ name: 'أبو العلاء المعري', birthYear: 973, deathYear: 1057 }],
    subjects: ['أدب كلاسيكي', 'تخييل', 'فلسفة'],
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
    id: 'ar_tom_sawyer',
    title: 'مغامرات توم سوير',
    wikisourceTitle: 'مغامرات توم سوير',
    authors: [{ name: 'مارك توين', birthYear: 1835, deathYear: 1910 }],
    subjects: ['رواية', 'أكشن', 'مغامرات وكوميديا'],
    bookshelves: ['روايات عربية'],
    category: 'Action',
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
    synopsis: 'رواية خيالية ممتعة حول خمسة إخوة يكتشفون كائناً غريباً يحقق أمنياتهم اليومية بطرق طريفة.',
  },
  {
    id: 'ar_muruj_dhahab',
    title: 'مروج الذهب ومعادن الجوهر',
    wikisourceTitle: 'مروج الذهب ومعادن الجوهر',
    authors: [{ name: 'أبو الحسن المسعودي', birthYear: 896, deathYear: 956 }],
    subjects: ['تاريخ', 'جغرافيا', 'ثقافة'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    isNovel: false,
    downloadCount: 78000,
    coverUrl: '/api/cover/ar_muruj_dhahab',
    languages: ['ar'],
    estimatedPages: 690,
    synopsis: 'سفر تاريخي وجغرافي مشوق يمزج بين أخبار الدول وطرائف الشعوب وعجائب البحار والأمصار.',
  },
  {
    id: 'ar_wafayat',
    title: 'وفيات الأعيان وأنباء أبناء الزمان',
    wikisourceTitle: 'وفيات الأعيان',
    authors: [{ name: 'أحمد بن خلكان', birthYear: 1211, deathYear: 1282 }],
    subjects: ['تاريخ', 'تراجم وسير'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    isNovel: false,
    downloadCount: 64000,
    coverUrl: '/api/cover/ar_wafayat',
    languages: ['ar'],
    estimatedPages: 720,
    synopsis: 'أمتع كتاب في تراجم العلماء والأدباء والقادة العرب، مليء بالقصص والمواقف الإنسانية المؤثرة.',
  },
  {
    id: 'ar_iqd_farid',
    title: 'العقد الفريد',
    wikisourceTitle: 'العقد الفريد',
    authors: [{ name: 'ابن عبد ربه الأندلسي', birthYear: 860, deathYear: 940 }],
    subjects: ['أدب أندلسي', 'تاريخ', 'حكمة وأمثال'],
    bookshelves: ['أدب عربي'],
    category: 'History',
    isNovel: false,
    downloadCount: 71000,
    coverUrl: '/api/cover/ar_iqd_farid',
    languages: ['ar'],
    estimatedPages: 840,
    synopsis: 'موسوعة أدبية وتاريخية أندلسية جامعة لدرر الشعر والنثر والأخبار والنوادر.',
  },
  {
    id: 'ar_bayan_tabyin',
    title: 'البيان والتبيين',
    wikisourceTitle: 'البيان والتبيين',
    authors: [{ name: 'أبو عثمان الجاحظ', birthYear: 776, deathYear: 868 }],
    subjects: ['أدب عربي', 'بلاغة وخطابة'],
    bookshelves: ['أدب عربي'],
    category: 'Philosophy',
    isNovel: false,
    downloadCount: 66000,
    coverUrl: '/api/cover/ar_bayan_tabyin',
    languages: ['ar'],
    estimatedPages: 520,
    synopsis: 'ركن من أركان الأدب العربي؛ يعرض روائع الفصاحة والخطابة والحكم والنوادر الأدبية.',
  },
  {
    id: 'ar_aghani',
    title: 'الأغاني',
    wikisourceTitle: 'الأغاني',
    authors: [{ name: 'أبو الفرج الأصفهاني', birthYear: 897, deathYear: 967 }],
    subjects: ['شعر', 'قصص وحكايات', 'تاريخ'],
    bookshelves: ['أدب عربي'],
    category: 'Poetry',
    era: 'ancient',
    isNovel: false,
    downloadCount: 82000,
    coverUrl: '/api/cover/ar_aghani',
    languages: ['ar'],
    estimatedPages: 950,
    synopsis: 'ديوان حكايات الشعراء والمغنين وأخبار العرب في الجاهلية والإسلام بأسلوب قصصي آسر.',
  },
  {
    id: 'ar_maqamat_hariri',
    title: 'مقامات الحريري',
    wikisourceTitle: 'مقامات الحريري',
    authors: [{ name: 'أبو محمد القاسم الحريري', birthYear: 1054, deathYear: 1122 }],
    subjects: ['أدب عربي', 'كوميديا', 'بلاغة ومغامرات'],
    bookshelves: ['كوميديا ونوادر'],
    category: 'Comedy',
    era: 'ancient',
    isNovel: true,
    downloadCount: 79000,
    coverUrl: '/api/cover/ar_maqamat_hariri',
    languages: ['ar'],
    estimatedPages: 420,
    synopsis: 'خمسون مقامة شيقة ومليئة بالذكاء والفكاهة والبلاغة العربية في مغامرات أبي زيد السروجي.',
  },
  {
    id: 'ar_adab_dunya',
    title: 'أدب الدنيا والدين',
    wikisourceTitle: 'أدب الدنيا والدين',
    authors: [{ name: 'أبو الحسن الماوردي', birthYear: 974, deathYear: 1058 }],
    subjects: ['دين', 'أخلاق', 'حكمة'],
    bookshelves: ['الدين والروحانيات'],
    category: 'Religion',
    era: 'ancient',
    isNovel: false,
    downloadCount: 88000,
    coverUrl: '/api/cover/ar_adab_dunya',
    languages: ['ar'],
    estimatedPages: 380,
    synopsis: 'من أروع كتب التراث الإسلامي في العقل والعلم وأخلاق النفس وحسن التعامل مع الناس.',
  },
  {
    id: 'ar_mujam_buldan',
    title: 'معجم البلدان',
    wikisourceTitle: 'معجم البلدان',
    authors: [{ name: 'ياقوت الحموي', birthYear: 1179, deathYear: 1229 }],
    subjects: ['تاريخ', 'رحلات', 'جغرافيا'],
    bookshelves: ['تاريخ وحضارة'],
    category: 'History',
    era: 'ancient',
    isNovel: false,
    downloadCount: 71000,
    coverUrl: '/api/cover/ar_mujam_buldan',
    languages: ['ar'],
    estimatedPages: 860,
    synopsis: 'موسوعة تاريخية وجغرافية تصف مدن العالم الإسلامي والبلدان وأخبارها وعجائبها عبر العصور.',
  },
];

function inferBookEra(book: BookSummary): BookEra {
  if (book.era) return book.era;
  const author = book.authors[0];
  const birth = author?.birthYear ?? null;
  const death = author?.deathYear ?? null;
  if ((death !== null && death <= 1650) || (birth !== null && birth <= 1550)) {
    return 'ancient';
  }
  if ((birth !== null && birth >= 1875) || (death !== null && death >= 1935)) {
    return 'modern';
  }
  return 'classic';
}

function withEra(book: BookSummary): BookSummary {
  return book.era ? book : { ...book, era: inferBookEra(book) };
}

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
  if (combined.includes('religion') || combined.includes('theology') || combined.includes('spirituality') || combined.includes('islam') || combined.includes('christian') || combined.includes('bible') || combined.includes('quran') || combined.includes('faith') || combined.includes('devotion')) return 'Religion';
  if (combined.includes('humor') || combined.includes('comedy') || combined.includes('satire') || combined.includes('funny') || combined.includes('wit')) return 'Comedy';
  if (combined.includes('action') || combined.includes('swashbuckler') || combined.includes('espionage') || combined.includes('pirate') || combined.includes('heist')) return 'Action';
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

function diversifyByAuthor(books: BookSummary[]): BookSummary[] {
  const remaining = [...books];
  const result: BookSummary[] = [];
  while (remaining.length > 0) {
    const lastAuthor = result[result.length - 1]?.authors[0]?.name.toLowerCase();
    let pickIdx = remaining.findIndex((b) => b.authors[0]?.name.toLowerCase() !== lastAuthor);
    if (pickIdx === -1) pickIdx = 0;
    result.push(remaining.splice(pickIdx, 1)[0]);
  }
  return result;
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
    const era = String(req.query.era || '').trim().toLowerCase();
    const validEra = era === 'modern' || era === 'classic' || era === 'ancient' ? era : '';

    const cacheKey = `${collection}|${langParam}|${level}|${validEra}|${search}|${topic}|${page}|${sort}`;
    const cached = getCached(catalogCache, cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(cached);
      return;
    }

    if (collection === 'arabic' || req.query.lang === 'ar') {
      const qLower = search.toLowerCase();
      let arBooks: BookSummary[] = CURATED_ARABIC_BOOKS.map(withEra).filter((b) => {
        const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
        const matchesEra = !validEra || b.era === validEra;
        const matchesQuery =
          !qLower ||
          b.title.toLowerCase().includes(qLower) ||
          b.authors.some((a) => a.name.toLowerCase().includes(qLower)) ||
          b.subjects.some((s) => s.toLowerCase().includes(qLower));
        return matchesTopic && matchesEra && matchesQuery;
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
                era: 'classic',
                isNovel: true,
                downloadCount: 15000 + hit.wordcount,
                coverUrl: `/api/cover/ar_ws_${hit.pageid}`,
                languages: ['ar'],
                estimatedPages: Math.max(12, Math.round(hit.wordcount / 240)),
                synopsis: hit.snippet.replace(/<[^>]+>/g, '').trim() || `كتاب عربي متاح للقراءة الكاملة في مكتبة R-Books.`,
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
      const allPool = [...CURATED_ARABIC_BOOKS, ...CURATED_EPIC_BOOKS, ...CURATED_GRADED_BOOKS]
        .map(withEra)
        .filter((b) => {
          if (seen.has(b.id)) return false;
          seen.add(b.id);
          return isBookNovel(b);
        });

      const filtered = diversifyByAuthor(
        allPool.filter((b) => {
          const matchesLang =
            langFilter === 'all' ||
            (langFilter === 'ar' && b.languages.includes('ar')) ||
            (langFilter === 'en' && b.languages.includes('en'));
          const matchesLevel = !level || level === 'ALL-LEVELS' || b.level === level;
          const matchesEra = !validEra || b.era === validEra;
          const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
          const matchesQuery =
            !qLower ||
            b.title.toLowerCase().includes(qLower) ||
            b.authors.some((a) => a.name.toLowerCase().includes(qLower)) ||
            b.subjects.some((s) => s.toLowerCase().includes(qLower));
          return matchesLang && matchesLevel && matchesEra && matchesTopic && matchesQuery;
        })
      );

      const payload = { books: filtered, count: filtered.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
      return;
    }

    if (collection === 'epic') {
      const pool = CURATED_EPIC_BOOKS.map(withEra).filter((b) => !validEra || b.era === validEra);
      const books = diversifyByAuthor(pool);
      const payload = { books, count: books.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(payload);
      return;
    }

    if (collection === 'graded' || (level && ['A1', 'A2', 'B1', 'B2', 'ALL-LEVELS'].includes(level))) {
      const qLower = search.toLowerCase();
      const filtered = diversifyByAuthor(
        CURATED_GRADED_BOOKS.map(withEra).filter((b) => {
          const matchesLevel = !level || level === 'ALL-LEVELS' || b.level === level;
          const matchesEra = !validEra || b.era === validEra;
          const matchesTopic = !topic || topic === 'All' || b.category.toLowerCase() === topic.toLowerCase();
          const matchesQuery =
            !qLower ||
            b.title.toLowerCase().includes(qLower) ||
            b.authors.some((a) => a.name.toLowerCase().includes(qLower));
          return matchesLevel && matchesEra && matchesTopic && matchesQuery;
        })
      );
      const payload = { books: filtered, count: filtered.length, next: null };
      setCached(catalogCache, cacheKey, payload);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(payload);
      return;
    }

    // Build instant curated matches across English + Arabic for fast, reliable genre & era browsing
    const allCuratedPool: BookSummary[] = [];
    const seenCurated = new Set<string>();
    for (const b of [...CURATED_EPIC_BOOKS, ...CURATED_GRADED_BOOKS, ...CURATED_ARABIC_BOOKS]) {
      if (!seenCurated.has(b.id)) {
        seenCurated.add(b.id);
        allCuratedPool.push(withEra(b));
      }
    }

    const qLower = search.toLowerCase();
    const tLower = topic.toLowerCase();
    const matchesCurated = (b: BookSummary) => {
      const matchQuery =
        !qLower ||
        b.title.toLowerCase().includes(qLower) ||
        b.authors.some((a) => a.name.toLowerCase().includes(qLower)) ||
        b.subjects.some((s) => s.toLowerCase().includes(qLower));
      const matchTopic =
        !tLower ||
        tLower === 'all' ||
        b.category.toLowerCase() === tLower ||
        b.subjects.some((s) => s.toLowerCase().includes(tLower));
      const matchEra = !validEra || b.era === validEra;
      return matchQuery && matchTopic && matchEra;
    };

    const curatedHits = page === 1 ? diversifyByAuthor(allCuratedPool.filter(matchesCurated)) : [];

    // For curated page 1 browse/genre without explicit search, serve instant diverse curated books
    // and enrich with Gutendex when available
    const topicAlias: Record<string, string> = {
      action: 'adventure',
      comedy: 'humor',
      religion: 'religion',
      'self-help': 'success',
    };
    const gutTopic = topicAlias[tLower] || topic;

    const params = new URLSearchParams({
      languages: 'en',
      page: String(page),
    });
    if (search) params.set('search', search);
    if (gutTopic && gutTopic.toLowerCase() !== 'all') params.set('topic', gutTopic);
    if (sort) params.set('sort', sort);

    let gutBooks: BookSummary[] = [];
    let gutCount = 0;
    let gutNext: string | null = null;

    // Only wait briefly on Gutendex so UI never stalls
    if (!validEra && (!topic || page > 1 || search || curatedHits.length < 12)) {
      try {
        const response = await fetch(`https://gutendex.com/books/?${params.toString()}`, {
          signal: AbortSignal.timeout(5500),
        });
        if (response.ok) {
          const data = (await response.json()) as {
            count: number;
            next: string | null;
            results: GutendexBook[];
          };
          gutBooks = (data.results || []).map((g) => withEra(normalizeBook(g)));
          gutCount = data.count || gutBooks.length;
          gutNext = data.next;
        }
      } catch {
        // Use curated results instantaneously when Gutendex is slow
      }
    }

    const mergedIds = new Set<string>();
    const merged: BookSummary[] = [];
    for (const b of [...curatedHits, ...gutBooks]) {
      if (mergedIds.has(b.id)) continue;
      mergedIds.add(b.id);
      merged.push(b);
    }

    const finalBooks = search ? merged : diversifyByAuthor(merged);
    const payload = {
      books: finalBooks,
      count: validEra ? finalBooks.length : Math.max(finalBooks.length, gutCount),
      next: validEra ? null : gutNext,
    };
    setCached(catalogCache, cacheKey, payload);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(payload);
  } catch (err) {
    console.error('Catalog error:', err);
    const fallback = diversifyByAuthor([...CURATED_EPIC_BOOKS, ...CURATED_GRADED_BOOKS].map(withEra));
    res.json({ books: fallback, count: fallback.length, next: null });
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
          synopsis: wsPage.paragraphs[0]?.slice(0, 280) || 'كتاب عربي متاح للقراءة الكاملة مجاناً في مكتبة R-Books.',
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

async function fetchRealImageBuffer(url: string, timeoutMs = 6000, minBytes = 2500): Promise<{ buf: Buffer; contentType: string } | null> {
  try {
    const imgRes = await fetch(url, {
      headers: { 'User-Agent': 'RBooksApp/1.0 (https://r-books.app)' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < minBytes) return null;
    return { buf, contentType };
  } catch {
    return null;
  }
}

async function fetchWikipediaCoverUrl(title: string, lang: 'ar' | 'en'): Promise<string | null> {
  try {
    const clean = title.split(/[(:]/)[0].trim();
    if (!clean) return null;
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&redirects=1&titles=${encodeURIComponent(clean)}&prop=pageimages&pithumbsize=500&format=json`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'RBooksApp/1.0 (https://r-books.app)' },
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as {
      query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
    };
    const pages = Object.values(data.query?.pages || {});
    const src = pages.find((p) => p.thumbnail?.source)?.thumbnail?.source;
    return src || null;
  } catch {
    return null;
  }
}

async function fetchOpenLibraryCoverId(query: string): Promise<number | null> {
  try {
    const r = await fetch(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=5&fields=cover_i`,
      {
        headers: { 'User-Agent': 'RBooksApp/1.0 (https://r-books.app)' },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!r.ok) return null;
    const data = (await r.json()) as { docs?: { cover_i?: number }[] };
    const hit = (data.docs || []).find((d) => typeof d.cover_i === 'number' && d.cover_i > 0);
    return hit?.cover_i || null;
  } catch {
    return null;
  }
}

function sendCoverBuffer(res: express.Response, image: { buf: Buffer; contentType: string }) {
  res.setHeader('Content-Type', image.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(image.buf);
}

app.get('/api/cover/:id', async (req, res) => {
  const bookId = String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const curatedAr = CURATED_ARABIC_BOOKS.find((b) => b.id === bookId);
  const curatedEn =
    CURATED_EPIC_BOOKS.find((b) => b.id === bookId) ||
    CURATED_GRADED_BOOKS.find((b) => b.id === bookId);
  const curated = curatedAr || curatedEn;
  const titleHint = String(req.query.title || curated?.title || 'Classic Edition').slice(0, 80);
  const authorHint = String(req.query.author || curated?.authors[0]?.name || '').slice(0, 60);
  const isArabic = bookId.startsWith('ar_') || /[\u0600-\u06FF]/.test(titleHint);

  const cached = getCached(coverCache, bookId);
  if (cached) {
    sendCoverBuffer(res, cached);
    return;
  }

  const sourceMeta = COVER_SOURCES[bookId];

  // 1. Verified direct published cover URL (Wikimedia Commons real book editions)
  if (sourceMeta?.directUrl) {
    const img = await fetchRealImageBuffer(sourceMeta.directUrl, 6000, 2500);
    if (img) {
      setCached(coverCache, bookId, img, ONE_DAY);
      sendCoverBuffer(res, img);
      return;
    }
  }

  // 2. Verified Open Library CDN cover ID
  if (sourceMeta?.olId) {
    for (const suffix of ['-L.jpg', '-M.jpg']) {
      const img = await fetchRealImageBuffer(
        `https://covers.openlibrary.org/b/id/${sourceMeta.olId}${suffix}`,
        5500,
        2500
      );
      if (img) {
        setCached(coverCache, bookId, img, ONE_DAY);
        sendCoverBuffer(res, img);
        return;
      }
    }
  }

  // 3. Real Project Gutenberg published book cover for numeric IDs
  if (/^\d+$/.test(bookId)) {
    const gutUrls = [
      `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.cover.medium.jpg`,
      `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.cover.small.jpg`,
    ];
    for (const url of gutUrls) {
      const img = await fetchRealImageBuffer(url, 6000, 2000);
      if (img) {
        setCached(coverCache, bookId, img, ONE_DAY);
        sendCoverBuffer(res, img);
        return;
      }
    }
  }

  // 4. Live Wikipedia real edition cover lookup (fast, reliable for Arabic & English books)
  const wpThumb = await fetchWikipediaCoverUrl(sourceMeta?.query || titleHint, isArabic ? 'ar' : 'en');
  if (wpThumb) {
    const img = await fetchRealImageBuffer(wpThumb, 5500, 2500);
    if (img) {
      setCached(coverCache, bookId, img, ONE_DAY);
      sendCoverBuffer(res, img);
      return;
    }
  }

  // 5. Live Open Library search fallback
  const searchQuery = sourceMeta?.query || [titleHint, authorHint].filter(Boolean).join(' ');
  const olCoverId = await fetchOpenLibraryCoverId(searchQuery);
  if (olCoverId) {
    for (const suffix of ['-L.jpg', '-M.jpg']) {
      const img = await fetchRealImageBuffer(
        `https://covers.openlibrary.org/b/id/${olCoverId}${suffix}`,
        5500,
        2500
      );
      if (img) {
        setCached(coverCache, bookId, img, ONE_DAY);
        sendCoverBuffer(res, img);
        return;
      }
    }
  }

  // 6. Clean typographic cloth-bound SVG fallback only when no real cover image exists
  const palettes = isArabic
    ? [
        { bg: '#163D32', accent: '#E2A856' },
        { bg: '#4E1D24', accent: '#E8BC74' },
        { bg: '#1E2A42', accent: '#DFB168' },
        { bg: '#3B2818', accent: '#E8B66B' },
      ]
    : [
        { bg: '#2A241E', accent: '#D8A65E' },
        { bg: '#1D2C3A', accent: '#D4B075' },
        { bg: '#3A2126', accent: '#E2B47A' },
        { bg: '#1E332B', accent: '#DEC186' },
      ];
  const hash = bookId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palette = palettes[hash % palettes.length];
  const safeTitle = (curated?.title || titleHint).replace(/[<>&"']/g, '');
  const safeAuthor = (curated?.authors[0]?.name || authorHint || (isArabic ? 'المكتبة العربية' : 'R-Books')).replace(/[<>&"']/g, '');
  const safeKind = (isArabic ? (curated?.isNovel ? 'رواية' : 'كتاب عربي') : (curated?.category || 'Classic')).replace(/[<>&"']/g, '');
  const lines = wrapSvgTitleLines(safeTitle, isArabic ? 16 : 18, 3);
  const tspans = lines
    .map((line, i) => `<tspan x="160" dy="${i === 0 ? 0 : isArabic ? 32 : 28}">${line}</tspan>`)
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480" viewBox="0 0 320 480">
    <rect width="320" height="480" fill="${palette.bg}"/>
    <rect x="16" y="16" width="288" height="448" rx="6" fill="none" stroke="${palette.accent}" stroke-width="1.6" opacity="0.8"/>
    <rect x="24" y="24" width="272" height="432" rx="4" fill="none" stroke="${palette.accent}" stroke-width="0.6" opacity="0.4"/>
    <text x="160" y="96" text-anchor="middle" fill="${palette.accent}" font-family="Tahoma, sans-serif" font-size="12" letter-spacing="${isArabic ? 0 : 2}">${safeKind.toUpperCase()}</text>
    <text x="160" y="200" text-anchor="middle" fill="#FAF8F4" font-family="Georgia, Tahoma, serif" font-size="${isArabic ? 22 : 20}" font-weight="bold">${tspans}</text>
    <line x1="90" y1="308" x2="230" y2="308" stroke="${palette.accent}" stroke-width="1" opacity="0.5"/>
    <text x="160" y="344" text-anchor="middle" fill="#E8DFD3" font-family="Georgia, Tahoma, serif" font-size="14">${safeAuthor}</text>
    <text x="160" y="424" text-anchor="middle" fill="${palette.accent}" font-family="sans-serif" font-size="10" letter-spacing="3">R-BOOKS</text>
  </svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=3600');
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

let sharedAiClient: GoogleGenAI | null = null;
let sharedAiKey: string | null = null;

function getSharedAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!sharedAiClient || sharedAiKey !== apiKey) {
    sharedAiKey = apiKey;
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

app.post('/api/translate', async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 900);
  const targetLang = String(req.body?.targetLang || 'darija') as TranslationLanguage;
  const context = String(req.body?.context || '').trim().slice(0, 240);

  if (!text) {
    res.status(400).json({ error: 'Please select a word or sentence to translate.' });
    return;
  }

  if (!LANG_LABELS[targetLang]) {
    res.status(400).json({ error: 'Unsupported translation language.' });
    return;
  }

  const isShortWord = !text.includes(' ') || text.split(/\s+/).length <= 3;
  const cacheKey = `${targetLang}|${text.toLowerCase().replace(/\s+/g, ' ')}`;
  const cached = getCached(translationCache, cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(cached);
    return;
  }

  const ai = getSharedAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Translation requires a Gemini API key in Settings > Secrets.',
    });
    return;
  }

  try {
    const langLabel = LANG_LABELS[targetLang];
    const prompt = isShortWord
      ? `To ${langLabel}: "${text}"`
      : context
        ? `Translate to ${langLabel}:\n"${text}"`
        : `Translate to ${langLabel}: "${text}"`;

    // Prioritize fastest low-latency models first with minimal thinking for near-instant taps
    const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-helium'];
    let outputText = '';
    let lastError: unknown = null;

    for (const modelName of modelsToTry) {
      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: modelName,
            input: prompt,
            system_instruction: isShortWord
              ? `Instant dictionary. Reply strictly in ONE short line: <natural ${langLabel} translation only> ||| <max 8 words simple meaning>. No quotes, no romanization, no markdown.`
              : `Fast literary translator. Reply strictly as: <natural ${langLabel} translation> ||| <1 very short note in ${langLabel}>. No extra text or markdown.`,
            store: false,
            generation_config: {
              thinking_level: 'minimal',
              max_output_tokens: isShortWord ? 64 : 180,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Translation model timeout')), 8000)
          ),
        ]);
        outputText = (interaction.output_text || '').trim();
        if (outputText) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!outputText) {
      throw lastError instanceof Error ? lastError : new Error('Translation service is temporarily busy.');
    }

    const parts = outputText.split('|||');
    const translatedText = (parts[0] || outputText).replace(/^["“]|["”]$/g, '').trim();
    const explanation = (parts[1] || '').replace(/^["“]|["”]$/g, '').trim();

    if (!translatedText) {
      res.status(502).json({ error: 'Unable to translate this selection right now.' });
      return;
    }

    const result: TranslationResult = {
      sourceText: text,
      targetLang,
      translatedText,
      explanation: explanation || undefined,
    };

    setCached(translationCache, cacheKey, result, 7 * ONE_DAY, 2000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(result);
  } catch (err) {
    console.error('Translation error:', err);
    const message = err instanceof Error ? err.message : 'Translation failed.';
    res.status(500).json({ error: message });
  }
});

// 7. Studio Text-to-Speech (Arabic & English) via Gemini TTS on v1beta
let sharedAudioAiClient: GoogleGenAI | null = null;
let sharedAudioAiKey: string | null = null;
const ttsCache = new Map<string, { data: Buffer; expiresAt: number }>();

function getSharedAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!sharedAudioAiClient || sharedAudioAiKey !== apiKey) {
    sharedAudioAiKey = apiKey;
    sharedAudioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioAiClient;
}

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

app.post('/api/tts', async (req, res) => {
  const text = String(req.body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 1100);
  const lang = req.body?.lang === 'en' ? 'en' : 'ar';
  const requestedVoice = String(req.body?.voice || 'Kore');
  const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

  if (!text) {
    res.status(400).json({ error: 'Text is required for speech generation.' });
    return;
  }

  const cacheKey = `${lang}|${voice}|${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(cached.data);
    return;
  }

  const audioAi = getSharedAudioAiClient();
  if (!audioAi) {
    res.status(503).json({ error: 'Voice service is not configured.' });
    return;
  }

  try {
    const interaction = await Promise.race([
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  lang === 'ar'
                    ? 'Warm, clear, articulate Modern Standard Arabic audiobook narrator with crisp pronunciation and gentle pacing'
                    : 'Warm, clear, articulate English audiobook narrator',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: lang === 'ar' ? 'ar-SA' : 'en-US',
              voice,
            },
          ],
        },
        store: false,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Voice generation timed out')), 14000)
      ),
    ]);

    const audioData = interaction.output_audio?.data;
    if (!audioData) {
      res.status(502).json({ error: 'No audio returned by voice service.' });
      return;
    }

    const wavBuffer = Buffer.from(audioData, 'base64');
    if (ttsCache.size >= 60) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, { data: wavBuffer, expiresAt: Date.now() + ONE_DAY });

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(wavBuffer);
  } catch (err) {
    console.error('TTS error:', err);
    const message = err instanceof Error ? err.message : 'Unable to generate speech.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // In preview environments where HMR WebSockets are disabled/blocked, keep all
    // @vite/client exports (updateStyle, createHotContext, ErrorOverlay) intact
    // while skipping the initial WebSocket connect attempt.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in preview */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return; /* HMR send ignored while disconnected */'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`R-Books server running on http://localhost:${PORT}`);
  });
}

export { app };

const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
if (!isServerless) {
  startServer();
}
