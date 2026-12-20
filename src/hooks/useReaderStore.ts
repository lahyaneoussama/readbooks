import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import type {
  BookReview,
  BookSummary,
  HighlightColor,
  LibraryEntry,
  ReaderFont,
  ReaderPageWidth,
  ReaderReadingMode,
  ReaderSidePadding,
  ReaderTextAlign,
  ReaderTheme,
  ReadingNote,
  TranslationLanguage,
  VocabularyWord,
} from '../types/book';

const LOCAL_LIBRARY_KEY = 'lectora_library_v1';
const LOCAL_NOTES_KEY = 'lectora_notes_v1';
const LOCAL_VOCAB_KEY = 'lectora_vocab_v1';
const LOCAL_REVIEWS_KEY = 'lectora_reviews_v1';
const LOCAL_PREFS_KEY = 'lectora_prefs_v1';

export interface ReaderPreferences {
  theme: ReaderTheme;
  font: ReaderFont;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  paragraphSpacing: number;
  sidePadding: ReaderSidePadding;
  pageWidth: ReaderPageWidth;
  textAlign: ReaderTextAlign;
  readingMode: ReaderReadingMode;
  paragraphsPerPage: number;
  brightness: number;
  warmth: number;
  tapToDefine: boolean;
  focusMode: boolean;
  defaultTranslateLang: TranslationLanguage;
  autoTranslateOnTap: boolean;
  speechRate: number;
  showDropCap: boolean;
  showReaderTips: boolean;
}

export const DEFAULT_PREFS: ReaderPreferences = {
  theme: 'light',
  font: 'lora',
  fontSize: 18,
  lineHeight: 1.8,
  letterSpacing: 0,
  paragraphSpacing: 20,
  sidePadding: 'normal',
  pageWidth: 'classic',
  textAlign: 'left',
  readingMode: 'paged',
  paragraphsPerPage: 10,
  brightness: 100,
  warmth: 0,
  tapToDefine: true,
  focusMode: false,
  defaultTranslateLang: 'darija',
  autoTranslateOnTap: true,
  speechRate: 1,
  showDropCap: true,
  showReaderTips: true,
};

function firestoreSafeTheme(theme: ReaderTheme): 'light' | 'sepia' | 'dark' {
  if (theme === 'dark' || theme === 'oled') return 'dark';
  if (theme === 'sepia' || theme === 'sage') return 'sepia';
  return 'light';
}

function firestoreSafeFont(font: ReaderFont): 'lora' | 'fraunces' | 'sans' {
  if (font === 'fraunces' || font === 'sans') return font;
  return 'lora';
}

function firestoreSafeFontSize(size: number): number {
  return Math.max(14, Math.min(26, Math.round(size)));
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, val: T) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore quota errors
  }
}

function sanitizeId(input: string): string {
  const cleaned = input.toLowerCase().replace(/[^a-z0-9_\-]/g, '_').slice(0, 100);
  return cleaned || `item_${Date.now()}`;
}

export function useReaderStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [library, setLibrary] = useState<LibraryEntry[]>(() => readLocal(LOCAL_LIBRARY_KEY, []));
  const [notes, setNotes] = useState<ReadingNote[]>(() => readLocal(LOCAL_NOTES_KEY, []));
  const [vocabulary, setVocabulary] = useState<VocabularyWord[]>(() => readLocal(LOCAL_VOCAB_KEY, []));
  const [prefs, setPrefs] = useState<ReaderPreferences>(() => {
    const saved = readLocal<Partial<ReaderPreferences>>(LOCAL_PREFS_KEY, {});
    let merged: ReaderPreferences = { ...DEFAULT_PREFS, ...saved };
    try {
      if (localStorage.getItem('rbooks_auto_trans_v2') !== '1') {
        merged = { ...merged, autoTranslateOnTap: true };
        localStorage.setItem('rbooks_auto_trans_v2', '1');
        writeLocal(LOCAL_PREFS_KEY, merged);
      }
    } catch {
      // Ignore storage errors
    }
    return merged;
  });
  const [syncing, setSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Apply dark class on <html> when reader theme is dark (so dual-theme UI stays consistent)
  useEffect(() => {
    writeLocal(LOCAL_PREFS_KEY, prefs);
  }, [prefs]);

  // Load user cloud data when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;

    async function loadUserCloudData() {
      setSyncing(true);
      try {
        // Ensure profile doc exists
        const profileRef = doc(db, 'users', uid);
        try {
          const profileSnap = await getDoc(profileRef);
          if (!profileSnap.exists()) {
            await setDoc(profileRef, {
              uid,
              displayName: (user?.displayName || 'Reader').slice(0, 100),
              photoURL: (user?.photoURL || '').slice(0, 500),
              preferredTheme: firestoreSafeTheme(prefs.theme),
              preferredFont: firestoreSafeFont(prefs.font),
              preferredFontSize: firestoreSafeFontSize(prefs.fontSize),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const pData = profileSnap.data();
            if (!cancelled && pData) {
              setPrefs((prev) => ({
                ...prev,
                theme:
                  prev.theme === 'sage' || prev.theme === 'oled'
                    ? prev.theme
                    : ((pData.preferredTheme as ReaderTheme) || prev.theme),
                font:
                  prev.font === 'merriweather' || prev.font === 'garamond'
                    ? prev.font
                    : ((pData.preferredFont as ReaderFont) || prev.font),
                fontSize: typeof pData.preferredFontSize === 'number' ? pData.preferredFontSize : prev.fontSize,
              }));
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }

        // Load library
        const libPath = `users/${uid}/library`;
        try {
          const libSnap = await getDocs(
            query(collection(db, libPath), where('ownerId', '==', uid), limit(100))
          );
          if (!cancelled) {
            const cloudLib: LibraryEntry[] = libSnap.docs.map((d) => {
              const data = d.data();
              return {
                ownerId: data.ownerId,
                bookId: data.bookId,
                title: data.title,
                author: data.author,
                coverUrl: data.coverUrl || `/api/cover/${data.bookId}`,
                status: data.status,
                currentChapterIndex: data.currentChapterIndex || 0,
                totalChapters: data.totalChapters || 1,
                progressPercent: data.progressPercent || 0,
                scrollOffset: data.scrollOffset || 0,
              };
            });
            if (cloudLib.length > 0) {
              setLibrary(cloudLib);
              writeLocal(LOCAL_LIBRARY_KEY, cloudLib);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, libPath);
        }

        // Load notes
        const notesPath = `users/${uid}/notes`;
        try {
          const notesSnap = await getDocs(
            query(collection(db, notesPath), where('ownerId', '==', uid), limit(200))
          );
          if (!cancelled) {
            const cloudNotes: ReadingNote[] = notesSnap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: data.ownerId,
                bookId: data.bookId,
                bookTitle: data.bookTitle,
                chapterIndex: data.chapterIndex,
                chapterTitle: data.chapterTitle,
                paragraphIndex: data.paragraphIndex,
                selectedText: data.selectedText,
                noteText: data.noteText || '',
                color: data.color || 'amber',
              };
            });
            if (cloudNotes.length > 0) {
              setNotes(cloudNotes);
              writeLocal(LOCAL_NOTES_KEY, cloudNotes);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, notesPath);
        }

        // Load vocabulary
        const vocabPath = `users/${uid}/vocabulary`;
        try {
          const vocabSnap = await getDocs(
            query(collection(db, vocabPath), where('ownerId', '==', uid), limit(200))
          );
          if (!cancelled) {
            const cloudVocab: VocabularyWord[] = vocabSnap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: data.ownerId,
                word: data.word,
                phonetic: data.phonetic || '',
                partOfSpeech: data.partOfSpeech || '',
                definition: data.definition,
                example: data.example || '',
                bookId: data.bookId || '',
                bookTitle: data.bookTitle || '',
                mastered: Boolean(data.mastered),
              };
            });
            if (cloudVocab.length > 0) {
              setVocabulary(cloudVocab);
              writeLocal(LOCAL_VOCAB_KEY, cloudVocab);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, vocabPath);
        }
      } finally {
        if (!cancelled) setSyncing(false);
      }
    }

    loadUserCloudData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<ReaderPreferences>) => {
      const next = { ...prefs, ...patch };
      setPrefs(next);
      writeLocal(LOCAL_PREFS_KEY, next);
      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            preferredTheme: firestoreSafeTheme(next.theme),
            preferredFont: firestoreSafeFont(next.font),
            preferredFontSize: firestoreSafeFontSize(next.fontSize),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if profile wasn't initialized yet
          await setDoc(doc(db, 'users', user.uid), {
            uid: user.uid,
            displayName: (user.displayName || 'Reader').slice(0, 100),
            photoURL: (user.photoURL || '').slice(0, 500),
            preferredTheme: firestoreSafeTheme(next.theme),
            preferredFont: firestoreSafeFont(next.font),
            preferredFontSize: firestoreSafeFontSize(next.fontSize),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    },
    [prefs, user]
  );

  const resetPreferences = useCallback(async () => {
    await updatePreferences(DEFAULT_PREFS);
  }, [updatePreferences]);

  const saveLibraryEntry = useCallback(
    async (
      book: Pick<BookSummary, 'id' | 'title' | 'authors' | 'coverUrl'>,
      status: 'reading' | 'saved' | 'finished',
      currentChapterIndex = 0,
      totalChapters = 1
    ) => {
      const uid = user?.uid || 'guest';
      const bookId = sanitizeId(book.id);
      const progressPercent =
        status === 'finished'
          ? 100
          : totalChapters > 1
            ? Math.min(100, Math.round(((currentChapterIndex + 1) / totalChapters) * 100))
            : status === 'reading'
              ? 15
              : 0;

      const entry: LibraryEntry = {
        ownerId: uid,
        bookId,
        title: book.title.slice(0, 300),
        author: (book.authors.map((a) => a.name).join(', ') || 'Classic Author').slice(0, 200),
        coverUrl: (book.coverUrl || `/api/cover/${bookId}`).slice(0, 500),
        status,
        currentChapterIndex: Math.max(0, currentChapterIndex),
        totalChapters: Math.max(1, totalChapters),
        progressPercent,
        scrollOffset: 0,
        updatedAt: new Date().toISOString(),
      };

      setLibrary((prev) => {
        const filtered = prev.filter((item) => item.bookId !== bookId);
        const updated = [entry, ...filtered];
        writeLocal(LOCAL_LIBRARY_KEY, updated);
        return updated;
      });

      if (user) {
        const docRef = doc(db, `users/${user.uid}/library`, bookId);
        try {
          const existingSnap = await getDoc(docRef);
          if (!existingSnap.exists()) {
            await setDoc(docRef, {
              ownerId: user.uid,
              bookId,
              title: entry.title,
              author: entry.author,
              coverUrl: entry.coverUrl,
              status: entry.status,
              currentChapterIndex: entry.currentChapterIndex,
              totalChapters: entry.totalChapters,
              progressPercent: entry.progressPercent,
              scrollOffset: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(docRef, {
              status: entry.status,
              currentChapterIndex: entry.currentChapterIndex,
              totalChapters: entry.totalChapters,
              progressPercent: entry.progressPercent,
              scrollOffset: 0,
              coverUrl: entry.coverUrl,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/library/${bookId}`);
        }
      }
    },
    [user]
  );

  const removeFromLibrary = useCallback(
    async (bookId: string) => {
      const cleanId = sanitizeId(bookId);
      setLibrary((prev) => {
        const updated = prev.filter((item) => item.bookId !== cleanId);
        writeLocal(LOCAL_LIBRARY_KEY, updated);
        return updated;
      });
      if (user) {
        try {
          await deleteDoc(doc(db, `users/${user.uid}/library`, cleanId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/library/${cleanId}`);
        }
      }
    },
    [user]
  );

  const addReadingNote = useCallback(
    async (payload: {
      bookId: string;
      bookTitle: string;
      chapterIndex: number;
      chapterTitle: string;
      paragraphIndex: number;
      selectedText: string;
      noteText: string;
      color: HighlightColor;
    }) => {
      const uid = user?.uid || 'guest';
      const noteId = sanitizeId(`note_${payload.bookId}_${Date.now()}`);
      const newNote: ReadingNote = {
        id: noteId,
        ownerId: uid,
        bookId: sanitizeId(payload.bookId),
        bookTitle: payload.bookTitle.slice(0, 300),
        chapterIndex: payload.chapterIndex,
        chapterTitle: payload.chapterTitle.slice(0, 200),
        paragraphIndex: payload.paragraphIndex,
        selectedText: payload.selectedText.slice(0, 2000),
        noteText: payload.noteText.slice(0, 4000),
        color: payload.color,
        updatedAt: new Date().toISOString(),
      };

      setNotes((prev) => {
        const updated = [newNote, ...prev];
        writeLocal(LOCAL_NOTES_KEY, updated);
        return updated;
      });

      if (user) {
        try {
          await setDoc(doc(db, `users/${user.uid}/notes`, noteId), {
            ownerId: user.uid,
            bookId: newNote.bookId,
            bookTitle: newNote.bookTitle,
            chapterIndex: newNote.chapterIndex,
            chapterTitle: newNote.chapterTitle,
            paragraphIndex: newNote.paragraphIndex,
            selectedText: newNote.selectedText,
            noteText: newNote.noteText || '',
            color: newNote.color,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/notes/${noteId}`);
        }
      }
      return newNote;
    },
    [user]
  );

  const updateReadingNote = useCallback(
    async (noteId: string, patch: { noteText?: string; color?: HighlightColor }) => {
      setNotes((prev) => {
        const updated = prev.map((n) => (n.id === noteId ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n));
        writeLocal(LOCAL_NOTES_KEY, updated);
        return updated;
      });
      if (user) {
        const cleanId = sanitizeId(noteId);
        const current = notes.find((n) => n.id === noteId);
        try {
          await updateDoc(doc(db, `users/${user.uid}/notes`, cleanId), {
            noteText: (patch.noteText ?? current?.noteText ?? '').slice(0, 4000),
            color: patch.color ?? current?.color ?? 'amber',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notes/${cleanId}`);
        }
      }
    },
    [notes, user]
  );

  const deleteReadingNote = useCallback(
    async (noteId: string) => {
      setNotes((prev) => {
        const updated = prev.filter((n) => n.id !== noteId);
        writeLocal(LOCAL_NOTES_KEY, updated);
        return updated;
      });
      if (user) {
        const cleanId = sanitizeId(noteId);
        try {
          await deleteDoc(doc(db, `users/${user.uid}/notes`, cleanId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/notes/${cleanId}`);
        }
      }
    },
    [user]
  );

  const saveVocabularyWord = useCallback(
    async (payload: {
      word: string;
      phonetic?: string;
      partOfSpeech?: string;
      definition: string;
      example?: string;
      bookId?: string;
      bookTitle?: string;
    }) => {
      const uid = user?.uid || 'guest';
      const wordId = sanitizeId(`w_${payload.word}`);
      const item: VocabularyWord = {
        id: wordId,
        ownerId: uid,
        word: payload.word.slice(0, 100),
        phonetic: (payload.phonetic || '').slice(0, 120),
        partOfSpeech: (payload.partOfSpeech || '').slice(0, 60),
        definition: payload.definition.slice(0, 1500),
        example: (payload.example || '').slice(0, 800),
        bookId: (payload.bookId || '').slice(0, 64),
        bookTitle: (payload.bookTitle || '').slice(0, 300),
        mastered: false,
        updatedAt: new Date().toISOString(),
      };

      setVocabulary((prev) => {
        const filtered = prev.filter((v) => v.id !== wordId);
        const updated = [item, ...filtered];
        writeLocal(LOCAL_VOCAB_KEY, updated);
        return updated;
      });

      if (user) {
        const docRef = doc(db, `users/${user.uid}/vocabulary`, wordId);
        try {
          const existingSnap = await getDoc(docRef);
          if (!existingSnap.exists()) {
            await setDoc(docRef, {
              ownerId: user.uid,
              word: item.word,
              phonetic: item.phonetic,
              partOfSpeech: item.partOfSpeech,
              definition: item.definition,
              example: item.example,
              bookId: item.bookId,
              bookTitle: item.bookTitle,
              mastered: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(docRef, {
              definition: item.definition,
              phonetic: item.phonetic,
              partOfSpeech: item.partOfSpeech,
              example: item.example,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/vocabulary/${wordId}`);
        }
      }
      return item;
    },
    [user]
  );

  const toggleVocabularyMastered = useCallback(
    async (wordId: string) => {
      const target = vocabulary.find((v) => v.id === wordId);
      if (!target) return;
      const nextMastered = !target.mastered;
      setVocabulary((prev) => {
        const updated = prev.map((v) => (v.id === wordId ? { ...v, mastered: nextMastered } : v));
        writeLocal(LOCAL_VOCAB_KEY, updated);
        return updated;
      });
      if (user) {
        try {
          await updateDoc(doc(db, `users/${user.uid}/vocabulary`, sanitizeId(wordId)), {
            mastered: nextMastered,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/vocabulary/${wordId}`);
        }
      }
    },
    [user, vocabulary]
  );

  const deleteVocabularyWord = useCallback(
    async (wordId: string) => {
      setVocabulary((prev) => {
        const updated = prev.filter((v) => v.id !== wordId);
        writeLocal(LOCAL_VOCAB_KEY, updated);
        return updated;
      });
      if (user) {
        try {
          await deleteDoc(doc(db, `users/${user.uid}/vocabulary`, sanitizeId(wordId)));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/vocabulary/${wordId}`);
        }
      }
    },
    [user]
  );

  const fetchBookReviews = useCallback(async (bookId: string): Promise<BookReview[]> => {
    const cleanId = sanitizeId(bookId);
    const localReviews = readLocal<BookReview[]>(LOCAL_REVIEWS_KEY, []).filter((r) => r.bookId === cleanId);
    try {
      const q = query(
        collection(db, 'reviews'),
        where('bookId', '==', cleanId),
        orderBy('updatedAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      const cloudReviews: BookReview[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          bookId: data.bookId,
          authorName: data.authorName,
          rating: data.rating,
          comment: data.comment,
        };
      });
      return cloudReviews.length > 0 ? cloudReviews : localReviews;
    } catch {
      return localReviews;
    }
  }, []);

  const submitBookReview = useCallback(
    async (bookId: string, rating: number, comment: string): Promise<BookReview> => {
      const cleanBookId = sanitizeId(bookId);
      const reviewId = sanitizeId(`rev_${cleanBookId}_${user?.uid || Date.now()}`);
      const review: BookReview = {
        id: reviewId,
        userId: user?.uid || 'guest',
        bookId: cleanBookId,
        authorName: (user?.displayName || 'Guest Reader').slice(0, 100),
        rating: Math.min(5, Math.max(1, Math.round(rating))),
        comment: comment.trim().slice(0, 2000),
        updatedAt: new Date().toISOString(),
      };

      const existingLocal = readLocal<BookReview[]>(LOCAL_REVIEWS_KEY, []);
      const mergedLocal = [review, ...existingLocal.filter((r) => r.id !== reviewId)];
      writeLocal(LOCAL_REVIEWS_KEY, mergedLocal);

      if (user) {
        const docRef = doc(db, 'reviews', reviewId);
        try {
          const snap = await getDoc(docRef);
          if (!snap.exists()) {
            await setDoc(docRef, {
              userId: user.uid,
              bookId: cleanBookId,
              authorName: review.authorName,
              rating: review.rating,
              comment: review.comment,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(docRef, {
              authorName: review.authorName,
              rating: review.rating,
              comment: review.comment,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
        }
      }

      return review;
    },
    [user]
  );

  return {
    user,
    authReady,
    syncing,
    authError,
    library,
    notes,
    vocabulary,
    prefs,
    handleSignIn,
    handleSignOut,
    updatePreferences,
    resetPreferences,
    saveLibraryEntry,
    removeFromLibrary,
    addReadingNote,
    updateReadingNote,
    deleteReadingNote,
    saveVocabularyWord,
    toggleVocabularyMastered,
    deleteVocabularyWord,
    fetchBookReviews,
    submitBookReview,
  };
}
