import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CreateBookPayload, Genre, Book } from '../types';
import { bookService } from '../api/bookService';
import { useToast } from '../context/ToastContext';
import { BookCoverPreview } from './BookCoverPreview';
import { 
  X, 
  PlusCircle, 
  Loader2, 
  Layers, 
  FileSpreadsheet, 
  BookOpen, 
  Download, 
  UploadCloud, 
  CheckCircle2, 
  AlertCircle,
  FileCheck,
  RefreshCw
} from 'lucide-react';

const STANDARD_GENRES = [
  'SCIENCE',
  'FICTIONAL',
  'NON_FICTIONAL',
  'FANTASY',
  'MYSTERY',
  'HISTORY',
  'BIOGRAPHY',
  'TECHNOLOGY',
  'PHILOSOPHY',
  'MATHEMATICS',
  'POETRY',
];

const getStoredCustomGenres = (): string[] => {
  try {
    const raw = localStorage.getItem('lib_custom_genres');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const storeCustomGenre = (genre: string) => {
  if (!genre || !genre.trim()) return;
  const clean = genre.trim().toUpperCase().replace(/\s+/g, '_');
  try {
    const list = getStoredCustomGenres();
    if (!list.includes(clean)) {
      list.push(clean);
      localStorage.setItem('lib_custom_genres', JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
};

interface AddBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBookAdded: () => void;
  initialData?: Partial<CreateBookPayload> | null;
}

interface ParsedBookRow {
  name: string;
  genre: Genre;
  copiesCount: number;
  authorName: string;
  authorEmail: string;
  authorCountry: string;
  isValid: boolean;
  errors: string[];
}

export const AddBookModal: React.FC<AddBookModalProps> = ({ 
  isOpen, 
  onClose, 
  onBookAdded,
  initialData 
}) => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');
  const [existingBooks, setExistingBooks] = useState<Book[]>([]);
  const [serverGenres, setServerGenres] = useState<string[]>([]);
  const [isCustomGenre, setIsCustomGenre] = useState(false);
  const [customGenres, setCustomGenres] = useState<string[]>(() => getStoredCustomGenres());

  // Single book form state
  const [formData, setFormData] = useState<CreateBookPayload>({
    name: '',
    genre: 'SCIENCE',
    isAvailable: true,
    authorName: '',
    authorEmail: '',
    authorCountry: '',
  });
  const [debouncedPreview, setDebouncedPreview] = useState<{ title: string; author: string }>({
    title: '',
    author: '',
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPreview({
        title: formData.name.trim(),
        author: formData.authorName.trim(),
      });
    }, 450);
    return () => clearTimeout(timer);
  }, [formData.name, formData.authorName]);

  const allGenresList = useMemo(() => {
    const set = new Set<string>(STANDARD_GENRES);
    serverGenres.forEach((g) => {
      if (g && g.trim()) set.add(g.trim().toUpperCase().replace(/\s+/g, '_'));
    });
    customGenres.forEach((g) => {
      if (g && g.trim()) set.add(g.trim().toUpperCase().replace(/\s+/g, '_'));
    });
    existingBooks.forEach((b) => {
      if (b.genre && b.genre.trim()) {
        set.add(b.genre.trim().toUpperCase().replace(/\s+/g, '_'));
      }
    });
    if (formData.genre && formData.genre.trim()) {
      set.add(formData.genre.trim().toUpperCase().replace(/\s+/g, '_'));
    }
    return Array.from(set).sort();
  }, [serverGenres, existingBooks, customGenres, formData.genre]);

  // Bulk Excel upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedBookRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset or initialize formData and load catalog books when modal opens
  useEffect(() => {
    if (isOpen) {
      setCustomGenres(getStoredCustomGenres());
      if (initialData) {
        setActiveTab('single');
        const initGenre = initialData.genre || 'SCIENCE';
        const isStandard = STANDARD_GENRES.includes(initGenre.toUpperCase());
        setIsCustomGenre(!isStandard && initGenre.trim() !== '');
        setFormData({
          name: initialData.name || '',
          genre: initGenre,
          isAvailable: initialData.isAvailable ?? true,
          authorName: initialData.authorName || '',
          authorEmail: initialData.authorEmail || '',
          authorCountry: initialData.authorCountry || '',
        });
      } else {
        setIsCustomGenre(false);
        setFormData({
          name: '',
          genre: 'SCIENCE',
          isAvailable: true,
          authorName: '',
          authorEmail: '',
          authorCountry: '',
        });
        setSelectedFile(null);
        setParsedRows([]);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }

      bookService.getDistinctGenres()
        .then((genres) => {
          if (Array.isArray(genres) && genres.length > 0) {
            setServerGenres(genres);
          }
        })
        .catch(() => {});

      bookService.getAllBooks()
        .then((books) => setExistingBooks(books))
        .catch((err) => console.warn('Could not load existing books:', err));
    }
  }, [isOpen, initialData]);

  // Real-time detection of existing copies for the typed title in single mode
  const matchingCopies = useMemo(() => {
    const trimmed = formData.name.trim().toLowerCase();
    if (!trimmed) return [];
    return existingBooks.filter((b) => b.name.trim().toLowerCase() === trimmed);
  }, [existingBooks, formData.name]);

  if (!isOpen) return null;

  const isAddingCopy = !!initialData || matchingCopies.length > 0;
  const nextCopyNumber = matchingCopies.length + 1;

  // Single book submission
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenGenre = formData.genre.trim().toUpperCase().replace(/\s+/g, '_');
    if (!chosenGenre) {
      showToast('Please select or enter a genre.', 'error');
      return;
    }
    if (!formData.name.trim() || !formData.authorName.trim()) {
      showToast('Please enter both Book Title and Author Name.', 'error');
      return;
    }

    const trimmedEmail = (formData.authorEmail || '').trim();
    if (trimmedEmail && !trimmedEmail.includes('@')) {
      showToast('Please enter a valid author email or leave it blank.', 'error');
      return;
    }

    try {
      setLoading(true);
      const payload: CreateBookPayload = {
        ...formData,
        authorEmail: trimmedEmail || undefined,
        genre: chosenGenre,
      };
      const newBook = await bookService.createBook(payload);
      storeCustomGenre(chosenGenre);
      setCustomGenres((prev) => (prev.includes(chosenGenre) ? prev : [...prev, chosenGenre]));
      setServerGenres((prev) => (prev.includes(chosenGenre) ? prev : [...prev, chosenGenre]));
      setExistingBooks((prev) => [...prev, newBook]);

      if (matchingCopies.length > 0) {
        showToast(
          `Copy #${nextCopyNumber} of "${newBook.name}" created successfully with ID #${newBook.id}!`,
          'success'
        );
      } else {
        showToast(`Book "${newBook.name}" created successfully with ID #${newBook.id}!`, 'success');
      }
      onBookAdded();
      onClose();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to create book';
      showToast(errorMsg, 'error', 'Error Creating Book');
    } finally {
      setLoading(false);
    }
  };

  // Download formatted Excel CSV template
  const handleDownloadTemplate = () => {
    const headers = ['Book Title', 'Genre', 'Copies Count', 'Author Name', 'Author Email', 'Author Country'];
    const sampleRows = [
      ['Clean Code: A Handbook of Agile Software Craftsmanship', 'SCIENCE', '3', 'Robert C. Martin', 'unclebob@cleancode.org', 'USA'],
      ['Effective Java', 'SCIENCE', '2', 'Joshua Bloch', 'joshua@bloch.com', 'USA'],
      ['To Kill a Mockingbird', 'FICTIONAL', '4', 'Harper Lee', 'harper@mockingbird.lit', 'USA'],
      ['Sapiens: A Brief History of Humankind', 'NON_FICTIONAL', '2', 'Yuval Noah Harari', 'yuval@harari.ac.il', 'Israel'],
    ];

    const csvContent =
      '\uFEFF' + // UTF-8 BOM so Microsoft Excel opens it seamlessly without character encoding errors
      headers.join(',') + '\n' +
      sampleRows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'Library_Books_Bulk_Upload_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Excel/CSV template downloaded successfully. Fill in your book details and upload below.', 'success');
  };

  // Parse CSV line safely respecting quoted commas
  const parseCSVLine = (text: string): string[] => {
    const result: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"' || char === "'") {
        if (inQuotes && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(cur.trim());
        cur = '';
      } else {
        cur += char;
      }
    }
    result.push(cur.trim());
    return result;
  };

  // Handle uploaded spreadsheet file
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setIsParsing(true);

    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);

      if (lines.length <= 1) {
        showToast('The uploaded file does not contain any book data rows.', 'error');
        setParsedRows([]);
        setIsParsing(false);
        return;
      }

      // Check header row
      const firstLine = lines[0].toLowerCase();
      const startIndex = firstLine.includes('title') || firstLine.includes('book') ? 1 : 0;

      const parsed: ParsedBookRow[] = [];

      for (let i = startIndex; i < lines.length; i++) {
        const parts = parseCSVLine(lines[i]);
        if (parts.length === 0 || (parts.length === 1 && !parts[0])) continue;

        const rawTitle = parts[0] || '';
        const rawGenre = (parts[1] || 'SCIENCE').toUpperCase().replace(/\s+/g, '_');
        const rawCopies = parseInt(parts[2] || '1', 10);
        const rawAuthor = parts[3] || '';
        const rawEmail = parts[4] || '';
        const rawCountry = parts[5] || '';

        const errors: string[] = [];
        if (!rawTitle.trim()) errors.push('Title is missing');
        if (!rawAuthor.trim()) errors.push('Author name is missing');
        if (rawEmail.trim() && !rawEmail.includes('@')) {
          errors.push('Invalid author email');
        }

        const validatedGenre: string = rawGenre.trim() || 'SCIENCE';

        parsed.push({
          name: rawTitle.trim(),
          genre: validatedGenre,
          copiesCount: isNaN(rawCopies) || rawCopies < 1 ? 1 : rawCopies,
          authorName: rawAuthor.trim(),
          authorEmail: rawEmail.trim(),
          authorCountry: rawCountry.trim(),
          isValid: errors.length === 0,
          errors,
        });
      }

      setParsedRows(parsed);
      const validCount = parsed.filter((r) => r.isValid).length;
      showToast(`Parsed ${parsed.length} books (${validCount} valid ready to upload).`, 'success');
    } catch (err) {
      console.error('File parsing error', err);
      showToast('Could not read or parse spreadsheet. Ensure it is a valid CSV or Excel file.', 'error');
    } finally {
      setIsParsing(false);
    }
  };

  // Submit bulk books to backend
  const handleBulkUploadSubmit = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid book entries to upload. Please review errors in your spreadsheet.', 'error');
      return;
    }

    // Expand by copy counts
    const payloadToSubmit: CreateBookPayload[] = [];
    validRows.forEach((row) => {
      const copies = Math.max(1, row.copiesCount || 1);
      for (let c = 0; c < copies; c++) {
        payloadToSubmit.push({
          name: row.name,
          genre: row.genre,
          isAvailable: true,
          authorName: row.authorName,
          authorEmail: row.authorEmail,
          authorCountry: row.authorCountry,
        });
      }
    });

    try {
      setLoading(true);
      const created = await bookService.createBooksBulk(payloadToSubmit);
      validRows.forEach((row) => {
        if (row.genre) storeCustomGenre(row.genre);
      });
      setCustomGenres(getStoredCustomGenres());
      showToast(
        `Successfully uploaded ${created.length} book copies across ${validRows.length} titles to the database!`,
        'success',
        'Bulk Upload Complete'
      );
      onBookAdded();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to bulk upload books';
      showToast(msg, 'error', 'Bulk Upload Error');
    } finally {
      setLoading(false);
    }
  };

  const totalCopiesToCreate = parsedRows
    .filter((r) => r.isValid)
    .reduce((sum, r) => sum + (r.copiesCount || 1), 0);

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className={`bg-white rounded-3xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto scrollbar-none transition-all ${
        activeTab === 'bulk' ? 'max-w-3xl' : 'max-w-lg'
      }`}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              activeTab === 'bulk' ? 'bg-purple-50 text-purple-600' : isAddingCopy ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              {activeTab === 'bulk' ? <FileSpreadsheet className="w-4 h-4" /> : isAddingCopy ? <Layers className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {activeTab === 'bulk' ? 'Bulk Upload Books via Excel' : isAddingCopy ? `Add Copy: ${formData.name || 'Book'}` : 'Add Single Book'}
              </h3>
              <p className="text-xs text-slate-500">
                {activeTab === 'bulk'
                  ? 'Download the formatted Excel template, fill details, and upload in bulk'
                  : matchingCopies.length > 0
                  ? `Adding Copy #${nextCopyNumber} to the catalog`
                  : 'Enter title, genre and author to add to collection'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector Tabs: Single Book vs Bulk Upload */}
        {!initialData && (
          <div className="flex items-center p-1 bg-slate-100 rounded-xl mb-4 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('single')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                activeTab === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Single Book / Copy</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bulk')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                activeTab === 'bulk'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-purple-600" />
              <span>Bulk Excel Upload</span>
            </button>
          </div>
        )}

        {/* TAB 1: SINGLE BOOK / COPY */}
        {activeTab === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Book Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Clean Code"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                {matchingCopies.length > 0 && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100">
                    <Layers className="w-3 h-3 shrink-0" />
                    <span>
                      Existing title with <strong>{matchingCopies.length}</strong> {matchingCopies.length === 1 ? 'copy' : 'copies'} found. This submission will register <strong>Copy #{nextCopyNumber}</strong>.
                    </span>
                  </div>
                )}
              </div>
              <div className="shrink-0 flex flex-col items-center gap-1 pt-0.5" title="Live Open Library Book Cover Preview">
                <BookCoverPreview
                  title={debouncedPreview.title}
                  author={debouncedPreview.author}
                  size="md"
                  lazy={false}
                />
                <span className="text-[10px] font-medium text-slate-400">Cover Preview</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Genre <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = !isCustomGenre;
                      setIsCustomGenre(nextMode);
                      if (nextMode) {
                        setFormData((prev) => ({ ...prev, genre: '' }));
                      } else {
                        setFormData((prev) => ({
                          ...prev,
                          genre: prev.genre && prev.genre.trim() ? prev.genre : 'SCIENCE',
                        }));
                      }
                    }}
                    className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                  >
                    {isCustomGenre ? 'Choose from list' : '+ Custom Genre'}
                  </button>
                </div>
                {isCustomGenre ? (
                  <input
                    type="text"
                    required
                    placeholder="e.g. Fantasy, Mystery, History, AI..."
                    value={formData.genre}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        genre: e.target.value.toUpperCase().replace(/\s+/g, '_'),
                      })
                    }
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                  />
                ) : (
                  <select
                    value={formData.genre}
                    onChange={(e) => {
                      if (e.target.value === '__CUSTOM__') {
                        setIsCustomGenre(true);
                        setFormData({ ...formData, genre: '' });
                      } else {
                        setFormData({ ...formData, genre: e.target.value });
                      }
                    }}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                  >
                    {allGenresList.map((g) => (
                      <option key={g} value={g}>
                        {g.replace(/_/g, ' ')}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Add Custom Genre...</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Availability Status
                </label>
                <select
                  value={formData.isAvailable ? 'true' : 'false'}
                  onChange={(e) => setFormData({ ...formData, isAvailable: e.target.value === 'true' })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                >
                  <option value="true">Available on Shelf</option>
                  <option value="false">Reserved / Unavailable</option>
                </select>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                Author Information
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Author Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Robert C. Martin"
                    value={formData.authorName}
                    onChange={(e) => setFormData({ ...formData, authorName: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Author Email <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. unclebob@cleancode.org"
                    value={formData.authorEmail || ''}
                    onChange={(e) => setFormData({ ...formData, authorEmail: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Author Country
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. USA"
                    value={formData.authorCountry}
                    onChange={(e) => setFormData({ ...formData, authorCountry: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-xl transition shadow-sm disabled:opacity-50 ${
                  matchingCopies.length > 0
                    ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                }`}
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {matchingCopies.length > 0 ? `Save Copy #${nextCopyNumber}` : 'Save Book'}
              </button>
            </div>
          </form>
        ) : (
          /* TAB 2: BULK EXCEL TEMPLATE DOWNLOAD & UPLOAD */
          <div className="space-y-4">
            {/* Step 1: Download Template Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50/60 border border-purple-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-xs">
                    1
                  </span>
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                    Download Formatted Excel Template
                  </h4>
                </div>
                <p className="text-xs text-slate-600">
                  Includes formatted columns: <strong>Title</strong>, <strong>Genre</strong> (SCIENCE/FICTIONAL/NON_FICTIONAL), <strong>Copies Count</strong>, and <strong>Author details</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition shadow-sm shadow-purple-600/20 shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download Excel Template</span>
              </button>
            </div>

            {/* Step 2: Upload Filled File */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-slate-800 text-white flex items-center justify-center font-bold text-xs">
                  2
                </span>
                <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                  Upload Your Filled Excel / CSV File
                </h4>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-purple-300 hover:border-purple-500 rounded-2xl p-6 text-center bg-white cursor-pointer transition flex flex-col items-center justify-center gap-2 group"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".csv,.xlsx,.xls,text/csv"
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                  {selectedFile ? <FileCheck className="w-6 h-6" /> : <UploadCloud className="w-6 h-6" />}
                </div>
                <div>
                  <span className="font-bold text-slate-800 text-xs sm:text-sm block">
                    {selectedFile ? selectedFile.name : 'Click to select or drag & drop your Excel/CSV file here'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Supports .csv and Microsoft Excel format files
                  </span>
                </div>
              </div>
            </div>

            {/* Step 3: Parsed Data Preview Table */}
            {isParsing ? (
              <div className="py-8 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
                <span className="text-xs">Reading spreadsheet data...</span>
              </div>
            ) : parsedRows.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <div className="flex items-center gap-2">
                    <span>Parsed Records: <strong>{parsedRows.length}</strong></span>
                    <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-[10px]">
                      {parsedRows.filter((r) => r.isValid).length} Valid
                    </span>
                    {parsedRows.some((r) => !r.isValid) && (
                      <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 text-[10px]">
                        {parsedRows.filter((r) => !r.isValid).length} Errors
                      </span>
                    )}
                  </div>
                  <span className="text-purple-700 font-bold">
                    Total Copies to Create: {totalCopiesToCreate}
                  </span>
                </div>

                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white">
                  {parsedRows.map((row, idx) => (
                    <div
                      key={idx}
                      className={`p-3 text-xs flex items-center justify-between gap-3 ${
                        row.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/50'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 truncate">
                            {row.name || '(Untitled)'}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-bold text-[10px]">
                            {row.genre}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 font-bold text-[10px]">
                            {row.copiesCount} {row.copiesCount === 1 ? 'Copy' : 'Copies'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          Author: {row.authorName}{row.authorEmail ? ` (${row.authorEmail})` : ''}{row.authorCountry ? ` • ${row.authorCountry}` : ''}
                        </div>
                        {row.errors.length > 0 && (
                          <div className="text-[10px] text-rose-600 font-medium">
                            {row.errors.join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {row.isValid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkUploadSubmit}
                disabled={loading || parsedRows.filter((r) => r.isValid).length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition shadow-sm shadow-purple-600/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {parsedRows.filter((r) => r.isValid).length > 0
                    ? `Upload & Save ${totalCopiesToCreate} Books to Database`
                    : 'Select File to Upload'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
