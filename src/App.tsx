/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  Book, 
  Upload, 
  Languages, 
  ChevronRight, 
  Download, 
  AlertCircle, 
  CheckCircle2, 
  Loader2, 
  FileType,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Eraser,
  Copy,
  BookOpen,
  History,
  Trash2,
  FileDown,
  Globe,
  Plus,
  Info,
  Settings,
  Sliders,
  Sparkles,
  Search,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import * as pdfjs from 'pdfjs-dist';
import { cn } from './lib/utils';
import { jsPDF } from "jspdf";
import { Document, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import { saveAs } from 'file-saver';

// pdfjs worker setup - using fallback unpkg CDN for reliable client-side parsing
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version || '5.7.284'}/build/pdf.worker.min.mjs`;

const TARGET_LANGUAGES = [
  { code: 'ar', name: 'العربية', nameEn: 'Arabic', dir: 'rtl' },
  { code: 'en', name: 'English', nameEn: 'English', dir: 'ltr' },
  { code: 'fr', name: 'Français', nameEn: 'French', dir: 'ltr' },
  { code: 'es', name: 'Español', nameEn: 'Spanish', dir: 'ltr' },
  { code: 'de', name: 'Deutsch', nameEn: 'German', dir: 'ltr' },
  { code: 'tr', name: 'Türkçe', nameEn: 'Turkish', dir: 'ltr' },
];

const GENRES = [
  { id: 'biography', name: 'سيرة ذاتية', nameEn: 'Biography' },
  { id: 'self-dev', name: 'تطوير الذات', nameEn: 'Self-development' },
  { id: 'history-politics', name: 'تاريخ وسياسة', nameEn: 'History and Politics' },
  { id: 'religion', name: 'دين وفلسفة علمية', nameEn: 'Philosophy and Religion' },
  { id: 'fiction', name: 'أدب وروايات قصصية', nameEn: 'Fiction Literature' },
  { id: 'science', name: 'علوم وتكنولوجيا', nameEn: 'Non-Fiction Science' },
];

const TONE_PRESETS = [
  { id: 'poetic', name: 'أدبي شاعري فصيح', nameEn: 'Poetic / Literary Prose' },
  { id: 'simplified', name: 'مبسط وسهل الفهم', nameEn: 'Simplified Standard' },
  { id: 'academic', name: 'علمي أكاديمي محكم', nameEn: 'Academic / Non-Fiction' },
  { id: 'literal', name: 'حرفي مباشر ودقيق', nameEn: 'Literal Direct' },
];

interface ContentPart {
  type: 'text' | 'image';
  content: string; // text content or dataURL
  id: string;
}

type TranslationStatus = 'idle' | 'extracting' | 'translating' | 'completed' | 'error';

// App UI Dictionary for English/Arabic toggles
const UI_DICTIONARY = {
  ar: {
    appTitle: 'تُرجُمانٌ',
    appSub: 'مساعد الترجمة الذكي للكتب والأدبيات المتنوعة',
    historyBtn: 'سجل الترجمات المحفوظة 📜',
    historyTitle: 'أعمالك المنتهية المحفوظة',
    noHistory: 'لا توجد تراجم محفوظة حالياً في هذا المتصفح.',
    panelSourceTitle: 'النصوص المصدرية للكتاب',
    uploadTab: 'رفع وثيقة كتاب (PDF / TXT)',
    pasteTab: 'لصق نصوص يدوية سريعة',
    dragDropArea: 'ارفع روايتك أو كتابك هنا',
    fileSupportText: 'صيغ PDF أو الملفات النصية المباشرة (.txt)',
    fileScanning: 'جاري استخراج فصول وصفحات الكتاب...',
    cancelFileBtn: 'إلغاء الملف الحالي',
    targetLangSettings: 'وجهة ولغة الترجمة المنشودة',
    targetLangLabel: 'اللغة المترجم إليها',
    stylePresetLabel: 'مزاج وأسلوب الصياغة الأدبية',
    bookNameLabel: 'اسم الكتاب / الرواية الفعلي',
    bookGenreLabel: 'نوع مادة الكتاب وتصنيفه',
    stitchingLabel: 'تفعيل ميزة Stitching لحفظ سياق القصة',
    stitchingDesc: 'يربط الفقرة الأخيرة بنهاية كل صفحة مع مطلع الصفحة التالية لمنع تشتت الفاعل والضمائر.',
    glossaryBtn: 'قاموس المصطلحات والأسماء للثبات 🎯',
    emptyGlossary: 'لا توجد مصطلحات في اللائحة حالياً.',
    sourceWordLabel: 'الاسم أو المصطلح بالأجنبي',
    targetWordLabel: 'الترجمة المعتمدة الثابتة له',
    addTermBtn: 'إضافة للقاموس',
    translateNowBtn: 'ابدأ الترجمة الفورية بجودة Gemini 🚀',
    translatingNow: 'جاري نسج وصياغة الكلمات سياقياً بمحرك الخادم...',
    translationOutputTitle: 'مخطوطة الترجمة الفصيحة',
    copyallTooltip: 'نسخ المخطوطة كاملة للحافظة',
    downloadPdf: 'تنزيل PDF',
    downloadWord: 'تنزيل Word',
    translatingPleaseWait: 'ننسجُ الحروف فصاحةً وبلاغةً...',
    translatingSubText: 'يجري الآن معالجة الصفحات والفقرات من خلال الربط السياقي لحفظ البنيان اللغوي ومطابقة قاموس المصطلحات.',
    translationDone: 'تمت ترجمة الكتاب وصياغته بأعلى دقة أدبية!',
    translateAnother: 'ترجمة مؤلف آخر',
    illustrationLabel: 'رسم توضيحي مصاحب من الكتاب',
    placeholderTitle: '"الكتب أرواحٌ نابضة تنطق باللغات"',
    placeholderSub: 'قم برفع مستندك أو الصق أجزاء فصولك في اليمين للبدء بتصدير ترجمة أدبية مبهرة حالاً.',
    pastePlaceholderText: 'ضع هنا نصوص صفحاتك أو فصولك لترجمتها فوراً بنسق أدبي متصل وسلس...',
    manualNote: 'ملاحظة: يمكنك استخدام تبويب "لصق نصوص يدوية" لترجمة فصولك فوراً دون أي قيود للملفات الكبيرة.',
    errorHeader: 'خطأ معالجة',
    unknownBook: 'ترجمة بدون عنوان',
    customNamePlaceholder: 'مثال: حي بن يقظان أو بقايا اليوم',
    customGenrePlaceholder: 'مثال: رواية فلسفية، سيرة ذاتية، أدب رحلات',
    glossaryModalTitle: 'مسرد المصطلحات الموحد للكتاب 🎯',
    glossaryModalSub: 'قائمة بالمصطلحات الثابتة لضمان توافق وثبات الترجمة في كامل فصول ومقاطع الكتاب.',
    glossarySearchPlaceholder: 'ابحث عن مصطلح باللغة الأصلية أو ترجمته المعتمدة...',
    typeAll: 'جميع المصطلحات',
    typeManual: 'مضافة يدوياً ✍️',
    typeAuto: 'مستخرجة بالذكاء الاصطناعي 🤖',
    noTermsFound: 'لا توجد مصطلحات في المسرد تطابق بحثك حالياً.',
    clearAllTerms: 'تفريغ المسرد بالكامل 🗑️',
    exportGlossary: 'تصدير كملف نصي 📥',
    importGlossary: 'استيراد مسرد 📤',
    autoExtractedNotice: 'تم استخراج هذا المصطلح وتجميده تلقائياً بواسطة الذكاء الاصطناعي أثناء ترجمة المستند لضمان اتساق الصياغة.',
    manualAddedNotice: 'مصطلح تفصيلي تم إدخاله بواسطة المترجم لإلزام الموديل بالترجمة المعتمدة.',
    sourceLangCol: 'الكلمة المصدر (الأصلية)',
    targetLangCol: 'الترجمة المعتمدة الموحدة',
    closeBtn: 'إغلاق النافذة',
    unifyExplanation: 'أثناء ترجمة فصول كتابك، سيقوم مساعد الترجمة الذكي باستخراج الأسماء والمصطلحات تلقائياً وإضافتها للمسرد لتوحيد ترجمتها طوال العمل.',
  },
  en: {
    appTitle: 'Torjuman',
    appSub: 'Intelligent Literary translation assistant for books and prose',
    historyBtn: 'Saved Translation History 📜',
    historyTitle: 'Completed & Saved Translations',
    noHistory: 'No saved translations found in this browser.',
    panelSourceTitle: 'Source Text & Document',
    uploadTab: 'Upload Document (PDF / TXT)',
    pasteTab: 'Quick Manual Text Paste',
    dragDropArea: 'Upload your book manuscript here',
    fileSupportText: 'Accepts PDF, and Plain Text files (.txt)',
    fileScanning: 'Extracting book chapters and pages...',
    cancelFileBtn: 'Clear current file',
    targetLangSettings: 'Target Translation settings',
    targetLangLabel: 'Translate To',
    stylePresetLabel: 'Literary Tone & Formatting Preset',
    bookNameLabel: 'Book / Manuscript Name',
    bookGenreLabel: 'Genre & Literary Class',
    stitchingLabel: 'Enable Context Stitching (Context Flow)',
    stitchingDesc: 'Chains the last sentence of the previous segment to maintain perfect gender and pronoun flow.',
    glossaryBtn: 'Custom Glossary Terms (Consistency) 🎯',
    emptyGlossary: 'No glossary definitions added yet.',
    sourceWordLabel: 'Original Word (English)',
    targetWordLabel: 'Fixed Translation (Arabic/Target)',
    addTermBtn: 'Add to Glossary',
    translateNowBtn: 'Start AI Assisted Translation 🚀',
    translatingNow: 'Weaving prose contextually via server...',
    translationOutputTitle: 'Translated Manuscript',
    copyallTooltip: 'Copy translated text to clipboard',
    downloadPdf: 'Export PDF',
    downloadWord: 'Export Word',
    translatingPleaseWait: 'Weaving prose with elegant fluency...',
    translatingSubText: 'We are processing paragraphs sequentially with context stitching, glossary compliance, and artistic styling layers.',
    translationDone: 'Manuscript translated and formatted to perfection!',
    translateAnother: 'Translate Another Book',
    illustrationLabel: 'Accompanying book illustration',
    placeholderTitle: '"Books are spirits breathing across languages"',
    placeholderSub: 'Upload your document or paste chapters on the left to export exquisite literary translations instantly.',
    pastePlaceholderText: 'Paste your book page, chapter, or custom paragraphs here to translate directly with context preserved...',
    manualNote: 'Pro-Tip: Use "Quick Manual Text Paste" to bypass browser PDF extraction sandbox limits on complex files.',
    errorHeader: 'Processing Alert',
    unknownBook: 'Untitled Translation',
    customNamePlaceholder: 'e.g., Rise of Empires or The Silent Sea',
    customGenrePlaceholder: 'e.g., Adventure Novel, Biography, Fiction',
    glossaryModalTitle: 'Unified Book Glossary 🎯',
    glossaryModalSub: 'Consolidated terms sheet to secure maximum terminology coherence across all chapters.',
    glossarySearchPlaceholder: 'Search original keyword or translation target...',
    typeAll: 'All terms',
    typeManual: 'Manually Added ✍️',
    typeAuto: 'AI Extracted 🤖',
    noTermsFound: 'No glossary items match your search criteria.',
    clearAllTerms: 'Clear Entire Glossary 🗑️',
    exportGlossary: 'Export Glossary 📥',
    importGlossary: 'Import Glossary 📤',
    autoExtractedNotice: 'Extracted automatically in real-time by the translation engine to guarantee flawless coherence.',
    manualAddedNotice: 'Manually keyed in by the user to force translation alignment.',
    sourceLangCol: 'Source Term',
    targetLangCol: 'Standardized Target',
    closeBtn: 'Close Panel',
    unifyExplanation: 'As you translate chapters, the active Gemini model extracts critical vocabulary and places them here to enforce uniformity.',
  }
};

export default function App() {
  const [uiLanguage, setUiLanguage] = useState<'ar' | 'en'>('ar');
  const t = UI_DICTIONARY[uiLanguage];

  // Core Translation Config
  const [file, setFile] = useState<File | null>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  
  // Custom Book Metadata Inputs
  const [customBookName, setCustomBookName] = useState('');
  const [customBookAuthor, setCustomBookAuthor] = useState('');
  const [customBookGenre, setCustomBookGenre] = useState('');
  const [selectedGenre, setSelectedGenre] = useState(GENRES[4]); // default Fiction
  const [stylePreset, setStylePreset] = useState('poetic'); // default poetic literary
  const [stitchingEnabled, setStitchingEnabled] = useState(true);
  const [isDetectingMetadata, setIsDetectingMetadata] = useState(false);

  // Glossary Rule additions
  const [glossaryItems, setGlossaryItems] = useState<{ id: string; source: string; target: string; isAuto?: boolean }[]>([]);
  const [newGlossarySource, setNewGlossarySource] = useState('');
  const [newGlossaryTarget, setNewGlossaryTarget] = useState('');
  const [showGlossaryModal, setShowGlossaryModal] = useState(false);
  const [glossarySearch, setGlossarySearch] = useState('');
  const [glossaryFilterType, setGlossaryFilterType] = useState<'all' | 'manual' | 'auto'>('all');

  // Execution states
  const [extractedParts, setExtractedParts] = useState<ContentPart[]>([]);
  const [status, setStatus] = useState<TranslationStatus>('idle');
  const [targetLang, setTargetLang] = useState(TARGET_LANGUAGES[0]); // default Arabic
  const [progress, setProgress] = useState(0);
  const [translatedParts, setTranslatedParts] = useState<ContentPart[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  
  // Browsers storage history
  const [history, setHistory] = useState<{ id: string; name: string; date: string; content: ContentPart[]; lang: string }[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Initialize and load historical logs & glossary
  useEffect(() => {
    const saved = localStorage.getItem('torjuman_history_v2');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load translation logs", e);
      }
    }

    const savedGlossary = localStorage.getItem('torjuman_glossary_v2');
    if (savedGlossary) {
      try {
        setGlossaryItems(JSON.parse(savedGlossary));
      } catch (e) {
        console.error("Failed to load glossary items", e);
      }
    }
  }, []);

  // Sync glossary to local storage
  useEffect(() => {
    localStorage.setItem('torjuman_glossary_v2', JSON.stringify(glossaryItems));
  }, [glossaryItems]);

  const saveToHistory = (content: ContentPart[]) => {
    if (content.length === 0) return;
    const finalName = customBookName.trim() || file?.name.replace(/\.[^/.]+$/, "") || t.unknownBook;
    const newItem = {
      id: Date.now().toString(),
      name: finalName,
      author: customBookAuthor,
      genre: customBookGenre,
      date: new Date().toLocaleString(uiLanguage === 'ar' ? 'ar-EG' : 'en-US'),
      content: content,
      lang: targetLang.name
    };
    const updated = [newItem, ...history].slice(0, 15);
    setHistory(updated);
    localStorage.setItem('torjuman_history_v2', JSON.stringify(updated));
  };

  const deleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter(item => item.id !== id);
    setHistory(updated);
    localStorage.setItem('torjuman_history_v2', JSON.stringify(updated));
  };

  const loadFromHistory = (item: any) => {
    setTranslatedParts(item.content);
    setCustomBookName(item.name || '');
    setCustomBookAuthor(item.author || '');
    setCustomBookGenre(item.genre || '');
    setFile({ name: item.name } as any);
    setStatus('completed');
    setShowHistory(false);
  };

  const addGlossaryRule = () => {
    if (!newGlossarySource.trim() || !newGlossaryTarget.trim()) return;
    const item = {
      id: Date.now().toString(),
      source: newGlossarySource.trim(),
      target: newGlossaryTarget.trim(),
      isAuto: false
    };
    setGlossaryItems([...glossaryItems, item]);
    setNewGlossarySource('');
    setNewGlossaryTarget('');
  };

  const removeGlossaryRule = (id: string) => {
    setGlossaryItems(glossaryItems.filter(item => item.id !== id));
  };

  const clearAllGlossary = () => {
    if (confirm(uiLanguage === 'ar' ? 'هل أنت متأكد من رغبتك في تفريغ مسرد المصطلحات بالكامل؟' : 'Are you sure you want to clear the entire glossary?')) {
      setGlossaryItems([]);
    }
  };

  const exportGlossary = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(glossaryItems, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `مسرد_${customBookName.trim() || 'كتاب'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const importGlossary = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          const validated = parsed.filter(item => item && typeof item === 'object' && 'source' in item && 'target' in item);
          const sanitized = validated.map(item => ({
            id: item.id || `imported_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            source: String(item.source).trim(),
            target: String(item.target).trim(),
            isAuto: !!item.isAuto
          }));
          
          setGlossaryItems(prev => {
            const merged = [...prev];
            sanitized.forEach(newItem => {
              const matchedIdx = merged.findIndex(existing => existing.source.toLowerCase() === newItem.source.toLowerCase());
              if (matchedIdx > -1) {
                merged[matchedIdx] = newItem;
              } else {
                merged.push(newItem);
              }
            });
            return merged;
          });
        }
      } catch (err) {
        alert(uiLanguage === 'ar' ? 'فشل تحليل ملف المسرد. تأكد أنه ملف JSON سليم تصديره من قبل.' : 'Failed to parse glossary file. Make sure it is a valid JSON export.');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input selection
  };

  const reset = () => {
    setFile(null);
    setExtractedParts([]);
    setStatus('idle');
    setProgress(0);
    setTranslatedParts([]);
    setErrorMessage("");
    setPastedText("");
    setCustomBookName("");
    setCustomBookAuthor("");
    setCustomBookGenre("");
  };

  const detectMetadata = async (textToAnalyze: string) => {
    if (!textToAnalyze || !textToAnalyze.trim()) return;
    setIsDetectingMetadata(true);
    try {
      const response = await fetch("/api/detect-metadata", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text: textToAnalyze })
      });
      if (!response.ok) {
        throw new Error("Failed to detect metadata from server");
      }
      const data = await response.json();
      if (data.bookName) setCustomBookName(data.bookName);
      if (data.bookAuthor) setCustomBookAuthor(data.bookAuthor);
      if (data.bookGenre) setCustomBookGenre(data.bookGenre);
    } catch (err) {
      console.error("Auto detect metadata error:", err);
    } finally {
      setIsDetectingMetadata(false);
    }
  };

  // PDF & TXT File Upload parsing handler
  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setFile(uploadedFile);
    setStatus('extracting');
    setTranslatedParts([]);
    setProgress(0);
    setErrorMessage("");

    // Automatically set default book name from uploaded filename
    const cleanName = uploadedFile.name.replace(/\.[^/.]+$/, "");
    setCustomBookName(cleanName);

    try {
      const parts: ContentPart[] = [];
      if (uploadedFile.type === "application/pdf") {
        const arrayBuffer = await uploadedFile.arrayBuffer();
        
        let pdf;
        try {
          const loadingTask = pdfjs.getDocument({ 
            data: arrayBuffer,
            cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjs.version || '5.7.284'}/cmaps/`,
            cMapPacked: true,
          });

          loadingTask.onPassword = () => {
            throw new Error(uiLanguage === 'ar' ? "الملف محمي بكلمة سر." : "PDF is password protected.");
          };

          pdf = await loadingTask.promise;
        } catch (pdfLoadErr: any) {
          console.error("PDF.js primary load error:", pdfLoadErr);
          throw new Error(uiLanguage === 'ar' 
            ? "تعذر تحميل فك تشفير هذا الملف بمحرك المتصفح. يمكنك نسخ ولصق نصوص صفحاته يدوياً في تبويب 'لصق نصوص يدوية سريعة'." 
            : "Failed decode on browser level. Copy and paste text natively using the 'Manual Text Paste' box instead."
          );
        }
        
        const totalPages = pdf.numPages;
        
        for (let i = 1; i <= totalPages; i++) {
          const page = await pdf.getPage(i);
          
          let pageText = "";
          try {
            const content = await page.getTextContent();
            pageText = content.items.map((item: any) => item.str).join(" ");
          } catch (textExtractionErr) {
            console.warn(`Text extraction error on page ${i}, continuing...`);
          }

          // Try to capture original inline illustrations
          try {
            const ops = await page.getOperatorList();
            const imageIndices = ops.fnArray.reduce((acc: number[], fn: number, idx: number) => {
              if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject) {
                acc.push(idx);
              }
              return acc;
            }, []);

            if (imageIndices.length > 0) {
              const viewport = page.getViewport({ scale: 1.0 });
              const canvas = document.createElement('canvas');
              const context = canvas.getContext('2d');
              if (context) {
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                await page.render({ canvasContext: context, viewport }).promise;
                
                await new Promise<void>((resolve) => {
                  canvas.toBlob((blob) => {
                    if (blob) {
                      const url = URL.createObjectURL(blob);
                      parts.push({
                        type: 'image',
                        content: url,
                        id: `img_${i}_${Date.now()}`
                      });
                    }
                    resolve();
                  }, 'image/jpeg', 0.6);
                });
              }
            }
          } catch (imgRenderErr) {
            console.warn(`Sub-graphics load skipped on page ${i}`);
          }

          if (pageText.trim()) {
            parts.push({
              type: 'text',
              content: pageText.trim(),
              id: `txt_${i}_${Date.now()}`
            });
          }
          
          page.cleanup();
          setProgress(Math.round((i / totalPages) * 100));
        }
        await pdf.destroy();
      } else {
        // Plain text parsing
        const rawText = await uploadedFile.text();
        // Split by double carriage returns to produce clean logical segments
        const paragraphs = rawText.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
        paragraphs.forEach((p, idx) => {
          parts.push({
            type: 'text',
            content: p,
            id: `txt_raw_${idx}`
          });
        });
        setProgress(100);
      }
      
      if (parts.length === 0) {
        throw new Error(uiLanguage === 'ar' 
          ? "لم يعثر المحرك التلقائي على أي نصوص مقروءة في هذا الملف. نوصي باستعمال تبويب 'لصق نصوص يدوية سريعة'." 
          : "No structural text blocks could be extracted from this binary file. Try copy pasting into manual paste area."
        );
      }

      setExtractedParts(parts);
      setStatus('idle');
      setProgress(0);

      // Auto-trigger book metadata analysis on first pages/paragraphs
      const startText = parts
        .filter(p => p.type === 'text')
        .map(p => p.content)
        .join("\n");
      if (startText.trim()) {
        detectMetadata(startText);
      }
    } catch (error: any) {
      console.error("Extraction Error:", error);
      setErrorMessage(error?.message || (uiLanguage === 'ar' ? "فشل استخراج محتوى الملف الأصلي." : "Failed to extract book source content."));
      setStatus('error');
    }
  }, [uiLanguage]);

  // Execute Translation via Server Endpoint
  const translateBook = async () => {
    // If active tab is 'paste', populate source content first from textarea
    let partsToTranslate = [...extractedParts];
    if (activeTab === 'paste') {
      if (!pastedText.trim()) return;
      const paragraphs = pastedText.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
      partsToTranslate = paragraphs.map((p, idx) => ({
        type: 'text',
        content: p,
        id: `txt_pasted_${idx}_${Date.now()}`
      }));
    }

    if (partsToTranslate.length === 0) {
      setErrorMessage(uiLanguage === 'ar' ? "الرجاء توفير نص أو رفع ملف للبدء بالترجمة أولاً." : "Please enter text or upload a document to proceed.");
      setStatus('error');
      return;
    }

    setStatus('translating');
    setProgress(0);
    setTranslatedParts([]);
    setErrorMessage("");

    // Group paragraphs into coherent translation tasks
    const chunks: ContentPart[][] = [];
    let currentChunk: ContentPart[] = [];
    let currentWordCount = 0;

    for (const part of partsToTranslate) {
      if (part.type === 'text') {
        const wordCount = part.content.split(/\s+/).length;
        if (currentWordCount + wordCount > 800) {
          chunks.push(currentChunk);
          currentChunk = [part];
          currentWordCount = wordCount;
        } else {
          currentChunk.push(part);
          currentWordCount += wordCount;
        }
      } else {
        if (currentChunk.length > 0) chunks.push(currentChunk);
        chunks.push([part]);
        currentChunk = [];
        currentWordCount = 0;
      }
    }
    if (currentChunk.length > 0) chunks.push(currentChunk);

    try {
      const total = chunks.length;
      const finalTranslatedList: ContentPart[] = [];
      let activeGlossary = [...glossaryItems];

      for (let i = 0; i < total; i++) {
        const chunk = chunks[i];
        
        if (chunk[0].type === 'image') {
          // Simply bypass images and preserve them in translated logs
          finalTranslatedList.push(chunk[0]);
          setTranslatedParts([...finalTranslatedList]);
          continue;
        }

        const textToTranslate = chunk.map(p => p.content).join("\n\n");
        
        // Grab context from previous block for active context stitches
        const previousContextParagraph = i > 0 && chunks[i - 1][0]?.type === 'text' 
          ? chunks[i - 1][0].content 
          : undefined;

        // Perform server-side call
        const response = await fetch("/api/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            text: textToTranslate,
            glossary: activeGlossary,
            style: stylePreset,
            targetLang: targetLang.nameEn,
            bookName: customBookName.trim() || t.unknownBook,
            bookAuthor: customBookAuthor.trim(),
            bookGenre: customBookGenre.trim() || selectedGenre.nameEn,
            previousContextParagraph: stitchingEnabled ? previousContextParagraph : undefined
          })
        });

        if (!response.ok) {
          const errPayload = await response.json();
          throw new Error(errPayload.error || "Server translate request failed.");
        }

        const data = await response.json();
        const translatedContent = data.translatedText || "";
        const extracted = data.extractedTerms || [];

        // Dynamically append newly discovered words so they synchronize future chunks
        if (Array.isArray(extracted) && extracted.length > 0) {
          extracted.forEach((term: { source: string; target: string }) => {
            if (!term.source || !term.target) return;
            // Case-insensitive check to prevent duplicates
            const exists = activeGlossary.some(item => item.source.toLowerCase() === term.source.toLowerCase());
            if (!exists) {
              activeGlossary.push({
                id: `auto_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
                source: term.source.trim(),
                target: term.target.trim(),
                isAuto: true
              });
            }
          });
          setGlossaryItems([...activeGlossary]);
        }

        finalTranslatedList.push({
          type: 'text',
          content: translatedContent,
          id: `translated_${Date.now()}_${i}`
        });

        // Live progressive updates
        setTranslatedParts([...finalTranslatedList]);
        setProgress(Math.round(((i + 1) / total) * 100));
      }

      setStatus('completed');
      saveToHistory(finalTranslatedList);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || (uiLanguage === 'ar' ? "حدث خطأ غير متوقع أثناء المعالجة." : "A transmission error occurred. Please check network."));
      setStatus('error');
    }
  };

  const copyToClipboard = () => {
    const full = translatedParts
      .filter(p => p.type === 'text')
      .map(p => p.content)
      .join("\n\n");
    navigator.clipboard.writeText(full);
    alert(uiLanguage === 'ar' ? "تم النسخ بنجاح!" : "Copied to clipboard!");
  };

  const downloadAsPDF = () => {
    const doc = new jsPDF();
    const full = translatedParts
      .filter(p => p.type === 'text')
      .map(p => p.content)
      .join("\n\n");

    const splitText = doc.splitTextToSize(full, 180);
    doc.text(splitText, 10, 10);
    doc.save(`ترجمة_${customBookName || "تُرجمان"}.pdf`);
  };

  const downloadAsWord = async () => {
    const sections = translatedParts.map(part => {
      if (part.type === 'text') {
        return new Paragraph({
          children: [new TextRun(part.content)],
          alignment: targetLang.dir === 'rtl' ? AlignmentType.RIGHT : AlignmentType.LEFT,
          bidirectional: targetLang.dir === 'rtl'
        });
      }
      return null;
    }).filter(Boolean) as Paragraph[];

    const doc = new Document({
      sections: [{
        properties: {},
        children: sections,
      }],
    });

    const buffer = await Packer.toBlob(doc);
    saveAs(buffer, `ترجمة_${customBookName || "تُرجمان"}.docx`);
  };

  return (
    <div className="min-h-screen bg-warm-bg text-warm-ink font-serif selection:bg-warm-olive/20 selection:text-warm-olive pb-12" dir={uiLanguage === 'ar' ? 'rtl' : 'ltr'}>
      {/* Decorative Background effects */}
      <div className="fixed inset-0 pointer-events-none opacity-25 overflow-hidden">
        <div className="absolute -top-[15%] -left-[15%] w-[45%] h-[45%] bg-warm-olive/20 rounded-full blur-[130px]" />
        <div className="absolute -bottom-[15%] -right-[15%] w-[45%] h-[45%] bg-warm-olive/20 rounded-full blur-[130px]" />
      </div>

      <div className="relative z-10 p-4 md:p-8 max-w-7xl mx-auto flex flex-col">
        
        {/* Dynamic Global Header */}
        <header className="mb-8 flex flex-col md:flex-row items-center justify-between gap-4 border-b border-warm-olive/15 pb-6">
          <div className="flex items-center gap-4">
            <div className="bg-warm-olive p-3 rounded-2xl shadow-md rotate-2 shrink-0">
              <Book className="text-warm-cream w-8 h-8" />
            </div>
            <div className="text-right">
              <h1 className="text-3xl font-bold text-warm-olive tracking-tight leading-none mb-1">{t.appTitle}</h1>
              <p className="text-xs text-warm-ink/65 italic">{t.appSub}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Interface language switcher */}
            <div className="flex items-center gap-1.5 bg-white/70 px-3 py-1.5 rounded-xl border border-warm-olive/10 shadow-xs">
              <Globe className="w-4 h-4 text-warm-olive" />
              <button
                onClick={() => setUiLanguage('ar')}
                className={cn("px-2 py-0.5 text-xs font-bold rounded-md transition-all", uiLanguage === 'ar' ? 'bg-warm-olive text-white' : 'text-warm-ink/60 hover:text-warm-ink')}
              >
                عربي
              </button>
              <button
                onClick={() => setUiLanguage('en')}
                className={cn("px-2 py-0.5 text-xs font-bold rounded-md transition-all", uiLanguage === 'en' ? 'bg-warm-olive text-white' : 'text-warm-ink/60 hover:text-warm-ink')}
              >
                EN
              </button>
            </div>

            <button
              onClick={() => {
                setGlossarySearch('');
                setGlossaryFilterType('all');
                setShowGlossaryModal(true);
              }}
              className="flex items-center gap-2 bg-white/80 backdrop-blur-md px-4 py-2 rounded-xl shadow-xs border border-warm-olive/10 hover:bg-emerald-500/10 hover:text-emerald-700 hover:border-emerald-500/20 transition-all font-bold text-sm text-warm-olive"
            >
              <Sparkles className="w-4 h-4 text-emerald-600 animate-pulse" />
              <span>{uiLanguage === 'ar' ? 'مسرد المصطلحات 🎯' : 'Unified Glossary 🎯'}</span>
            </button>

            <button
              onClick={() => setShowHistory(!showHistory)}
              className="flex items-center gap-2 bg-white/80 backdrop-blur-md px-4 py-2 rounded-xl shadow-xs border border-warm-olive/10 hover:bg-warm-olive/10 transition-all font-bold text-sm text-warm-olive"
            >
              <History className="w-4 h-4" />
              <span>{t.historyBtn}</span>
            </button>
          </div>
        </header>

        {/* History Area */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-8 overflow-hidden"
            >
              <div className="bg-white/80 backdrop-blur-xl p-6 rounded-3xl shadow-lg border border-warm-olive/10">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <History className="w-5 h-5 text-warm-olive" />
                  {t.historyTitle}
                </h3>
                {history.length === 0 ? (
                  <p className="text-center py-6 opacity-50 text-sm">{t.noHistory}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {history.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => loadFromHistory(item)}
                        className="group relative bg-warm-bg/60 p-4 rounded-xl border border-transparent hover:border-warm-olive/30 cursor-pointer transition-all hover:bg-white"
                      >
                        <button
                          onClick={(e) => deleteHistoryItem(item.id, e)}
                          className="absolute top-2 left-2 p-1.5 text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <h4 className="font-bold text-sm mb-1 truncate pl-6">{item.name}</h4>
                        <div className="flex items-center justify-between text-[10px] opacity-60 font-sans">
                          <span>{item.lang}</span>
                          <span>{item.date}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Workspace Dual Grid */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* LEFT: Core setup & inputs */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Input Selection Module */}
            <section className="bg-white/90 backdrop-blur-md p-6 rounded-3xl shadow-sm border border-warm-olive/10" id="source-panel">
              <div className="flex items-center justify-between mb-4 border-b border-warm-bg pb-3">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <FileText className="w-5 h-5 text-warm-olive" />
                  {t.panelSourceTitle}
                </h3>
                
                {/* Mode Selector Tabs */}
                <div className="flex bg-warm-bg rounded-lg p-1 text-xs">
                  <button
                    onClick={() => setActiveTab('upload')}
                    className={cn("px-3 py-1 rounded-md transition-all font-bold", activeTab === 'upload' ? 'bg-white shadow-xs text-warm-olive' : 'text-warm-ink/50')}
                  >
                    {t.uploadTab}
                  </button>
                  <button
                    onClick={() => setActiveTab('paste')}
                    className={cn("px-3 py-1 rounded-md transition-all font-bold", activeTab === 'paste' ? 'bg-white shadow-xs text-warm-olive' : 'text-warm-ink/50')}
                  >
                    {t.pasteTab}
                  </button>
                </div>
              </div>

              {activeTab === 'upload' ? (
                <div className="space-y-4">
                  <label className="relative flex flex-col items-center justify-center w-full h-44 border-2 border-dashed border-warm-olive/20 hover:border-warm-olive rounded-2xl cursor-pointer bg-warm-bg/25 hover:bg-warm-olive/5 transition-all">
                    <div className="flex flex-col items-center justify-center text-center p-4">
                      {file ? (
                        <>
                          <FileType className="w-10 h-10 mb-2 text-warm-olive animate-pulse" />
                          <p className="text-sm font-bold text-warm-ink max-w-[240px] truncate">{file.name}</p>
                          <span className="text-[10px] opacity-50 font-sans">{(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-8 h-8 text-warm-olive/50 mb-2" />
                          <p className="text-sm font-bold text-warm-ink">{t.dragDropArea}</p>
                          <span className="text-xs text-warm-ink/40 mt-1">{t.fileSupportText}</span>
                        </>
                      )}
                    </div>
                    <input type="file" className="hidden" onChange={handleFileUpload} accept=".pdf,.txt" />
                  </label>

                  <p className="text-[11px] text-amber-800 leading-normal bg-amber-50 p-2.5 rounded-lg border border-amber-100 flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>{t.manualNote}</span>
                  </p>

                  {status === 'extracting' && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-bold text-warm-olive">
                        <span>{t.fileScanning}</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="w-full bg-warm-bg rounded-full h-2 overflow-hidden shadow-inner">
                        <div className="bg-warm-olive h-full" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  )}

                  {file && status !== 'extracting' && (
                    <button 
                      onClick={reset}
                      className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-bold transition-all mx-auto"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      {t.cancelFileBtn}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={t.pastePlaceholderText}
                    className="w-full h-44 bg-warm-bg/40 p-4 border border-warm-olive/10 rounded-2xl text-sm focus:outline-none focus:ring-1 focus:ring-warm-olive text-right leading-relaxed"
                  />
                  {pastedText && (
                    <button
                      onClick={reset}
                      className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-bold transition-all mx-auto"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      {t.cancelFileBtn}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Translation Directives Panel (Before translating) */}
            <section className="bg-white/90 backdrop-blur-md p-6 rounded-3xl shadow-sm border border-warm-olive/10 space-y-5" id="settings-panel">
              <h3 className="text-base font-bold flex items-center gap-2 border-b border-warm-bg pb-2">
                <Settings className="w-4 h-4 text-warm-olive" />
                {t.targetLangSettings}
              </h3>

              {/* Languages List */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-warm-olive uppercase tracking-widest">{t.targetLangLabel}</label>
                <div className="grid grid-cols-3 gap-2">
                  {TARGET_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => setTargetLang(lang)}
                      className={cn(
                        "px-3 py-2 rounded-xl text-xs font-bold transition-all border",
                        targetLang.code === lang.code 
                          ? "bg-warm-olive text-white border-warm-olive shadow-xs" 
                          : "bg-white border-warm-bg hover:border-warm-olive/20 text-warm-ink/60"
                      )}
                    >
                      {lang.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Book Metadata inputs (Request: وإن استطعت تحديد نوع الكتاب واسمه قبل الترجمة) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between pb-1 border-b border-warm-bg">
                  <span className="text-xs font-bold text-warm-olive uppercase tracking-widest">{uiLanguage === 'ar' ? 'تفاصيل الكتاب' : 'Book Details'}</span>
                  {isDetectingMetadata && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-500/10 px-2.5 py-1 rounded-xl animate-pulse">
                      {uiLanguage === 'ar' ? 'جاري التعرف تلقائياً... 🤖' : 'Auto-detecting... 🤖'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-warm-olive uppercase tracking-wider">{t.bookNameLabel}</label>
                    <input
                      type="text"
                      value={customBookName}
                      onChange={(e) => setCustomBookName(e.target.value)}
                      placeholder={t.customNamePlaceholder}
                      className="w-full bg-warm-bg/40 p-2.5 rounded-xl border border-warm-olive/10 text-xs focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-warm-olive uppercase tracking-wider">{uiLanguage === 'ar' ? 'اسم مؤلف الكتاب' : 'Book Author(s)'}</label>
                    <input
                      type="text"
                      value={customBookAuthor}
                      onChange={(e) => setCustomBookAuthor(e.target.value)}
                      placeholder={uiLanguage === 'ar' ? 'مثال: جورج أورويل' : 'e.g., George Orwell'}
                      className="w-full bg-warm-bg/40 p-2.5 rounded-xl border border-warm-olive/10 text-xs focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-warm-olive uppercase tracking-wider">{t.bookGenreLabel}</label>
                    <input
                      type="text"
                      value={customBookGenre}
                      onChange={(e) => setCustomBookGenre(e.target.value)}
                      placeholder={t.customGenrePlaceholder}
                      className="w-full bg-warm-bg/40 p-2.5 rounded-xl border border-warm-olive/10 text-xs focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Presets and Stylings */}
              <div className="space-y-2 pt-2">
                <label className="text-xs font-bold text-warm-olive">{t.stylePresetLabel}</label>
                <div className="flex flex-wrap gap-1.5">
                  {TONE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => setStylePreset(preset.id)}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-bold transition-all border",
                        stylePreset === preset.id 
                          ? "bg-warm-ink text-white border-warm-ink" 
                          : "bg-white border-warm-bg hover:border-warm-ink/35 text-warm-ink/60"
                      )}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Advanced Stitching Toggles */}
              <div className="pt-2 border-t border-warm-bg">
                <label className="flex items-start gap-2.5 cursor-pointer selection:bg-transparent">
                  <input
                    type="checkbox"
                    checked={stitchingEnabled}
                    onChange={(e) => setStitchingEnabled(e.target.checked)}
                    className="rounded text-warm-olive border-warm-olive focus:ring-warm-olive mt-0.5 accent-warm-olive"
                  />
                  <div className="text-right">
                    <span className="text-xs font-bold text-warm-ink block">{t.stitchingLabel}</span>
                    <span className="text-[10px] text-warm-ink/50 leading-relaxed block mt-0.5">{t.stitchingDesc}</span>
                  </div>
                </label>
              </div>

              {/* Glossary Rules Section */}
              <div className="pt-3 border-t border-warm-bg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-warm-olive block">{t.glossaryBtn}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setGlossarySearch('');
                      setGlossaryFilterType('all');
                      setShowGlossaryModal(true);
                    }}
                    className="text-[10px] text-warm-olive hover:underline font-bold transition-all"
                  >
                    {uiLanguage === 'ar' ? 'عرض بالكامل ↗' : 'View full ↗'}
                  </button>
                </div>
                
                {glossaryItems.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {glossaryItems.map((item) => (
                      <div key={item.id} className="bg-warm-olive/5 border border-warm-olive/20 px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5">
                        <span>{item.source} → {item.target}</span>
                        <button 
                          onClick={() => removeGlossaryRule(item.id)}
                          className="text-red-600 hover:text-red-800 font-bold"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-warm-ink/40 tracking-wider text-center">{t.emptyGlossary}</p>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input
                    placeholder={t.sourceWordLabel}
                    value={newGlossarySource}
                    onChange={(e) => setNewGlossarySource(e.target.value)}
                    className="bg-warm-bg/40 p-2 rounded-xl border border-warm-olive/10 text-[11px] focus:outline-none focus:border-warm-olive text-left font-sans"
                    dir="ltr"
                  />
                  <input
                    placeholder={t.targetWordLabel}
                    value={newGlossaryTarget}
                    onChange={(e) => setNewGlossaryTarget(e.target.value)}
                    className="bg-warm-bg/40 p-2 rounded-xl border border-warm-olive/10 text-[11px] focus:outline-none focus:border-warm-olive text-right font-serif"
                  />
                </div>
                <button
                  onClick={addGlossaryRule}
                  type="button"
                  className="w-full py-1.5 bg-warm-bg rounded-lg border border-warm-olive/20 text-[11px] font-bold text-warm-olive hover:bg-warm-olive/10 transition-colors flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addTermBtn}</span>
                </button>
              </div>

              {/* Standard Launch Trigger */}
              <button
                onClick={translateBook}
                disabled={status === 'translating' || status === 'extracting'}
                className={cn(
                  "w-full py-4 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all duration-300 shadow-sm shadow-warm-olive/20",
                  status === 'translating' || status === 'extracting'
                    ? "bg-warm-olive/35 cursor-not-allowed text-white/50"
                    : "bg-warm-olive text-white hover:bg-warm-olive/90 active:scale-95 cursor-pointer"
                )}
              >
                {status === 'translating' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{t.translatingNow}</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="w-4 h-4" />
                    <span>{t.translateNowBtn}</span>
                  </>
                )}
              </button>
            </section>
            
            {status === 'error' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-red-50 border border-red-100 text-red-800 p-4 rounded-xl flex items-start gap-3 shadow-xs"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
                <div>
                  <h4 className="font-bold text-xs">{t.errorHeader}</h4>
                  <p className="text-xs leading-relaxed mt-0.5">{errorMessage}</p>
                </div>
              </motion.div>
            )}
          </div>

          {/* RIGHT: Results Area */}
          <div className="lg:col-span-7">
            <section className="bg-white rounded-3xl shadow-sm border border-warm-olive/10 flex flex-col h-[750px] overflow-hidden relative" id="results-panel">
              
              {/* Output Header controls */}
              <div className="p-5 border-b border-warm-bg flex items-center justify-between bg-white/50 backdrop-blur-md sticky top-0 z-20">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-warm-bg rounded-xl">
                    <Book className="w-5 h-5 text-warm-olive" />
                  </div>
                  <h2 className="text-lg font-bold tracking-tight">{t.translationOutputTitle}</h2>
                </div>
                
                <div className="flex items-center gap-2">
                  {translatedParts.length > 0 && (
                    <>
                      <button 
                        onClick={copyToClipboard}
                        className="bg-warm-bg text-warm-ink/75 hover:bg-warm-olive/15 hover:text-warm-olive p-2.5 rounded-xl transition-all duration-300"
                        title={t.copyallTooltip}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      
                      <div className="flex bg-warm-bg rounded-xl p-0.5 text-xs font-bold border border-warm-olive/10">
                        <button 
                          onClick={downloadAsPDF}
                          className="hover:bg-white text-warm-ink/75 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button 
                          onClick={downloadAsWord}
                          className="hover:bg-white text-warm-ink/75 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Word</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Output Content container */}
              <div className="flex-grow overflow-y-auto p-8 md:p-10 bg-[#fafafa]" id="book-content">
                <AnimatePresence mode="wait">
                  {translatedParts.length > 0 ? (
                    <motion.div
                      key="translated-manuscript"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className={cn(
                        "markdown-body divide-y divide-warm-olive/10",
                        targetLang.dir === 'rtl' ? 'text-right' : 'text-left'
                      )}
                      dir={targetLang.dir}
                    >
                      {translatedParts.map((part) => (
                        <div key={part.id} className="py-6 first:pt-0 last:pb-0">
                          {part.type === 'text' ? (
                            <ReactMarkdown>{part.content}</ReactMarkdown>
                          ) : (
                            <div className="my-6 flex flex-col items-center">
                              <img 
                                src={part.content} 
                                alt={t.illustrationLabel}
                                className="rounded-2xl shadow-md border-4 border-white max-h-[350px] object-contain"
                                referrerPolicy="no-referrer"
                              />
                              <div className="mt-3 flex items-center gap-1.5 text-[10px] font-bold text-warm-olive/55 uppercase tracking-wider">
                                <ImageIcon className="w-3 h-3" />
                                <span>{t.illustrationLabel}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </motion.div>
                  ) : status === 'translating' ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                      <div className="relative mb-6">
                        <motion.div 
                          animate={{ rotate: 360 }}
                          transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
                          className="w-24 h-24 border-2 border-dashed border-warm-olive/20 rounded-full"
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                           <RefreshCw className="w-8 h-8 animate-spin text-warm-olive" />
                        </div>
                      </div>
                      
                      <h3 className="text-xl font-bold mb-2 text-warm-olive">{t.translatingPleaseWait}</h3>
                      <p className="text-warm-ink/55 text-xs max-w-sm leading-relaxed mb-6">
                        {t.translatingSubText}
                      </p>

                      <div className="w-full max-w-xs bg-warm-bg rounded-full h-2 overflow-hidden shadow-inner">
                        <div className="bg-warm-olive h-full shadow-[0_0_15px_rgba(90,90,64,0.4)]" style={{ width: `${progress}%` }} />
                      </div>
                      <span className="mt-2 text-xs font-bold text-warm-olive">{progress}%</span>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center opacity-35">
                       <BookOpen className="w-16 h-16 mb-4 text-warm-olive" />
                       <h3 className="text-lg font-bold italic mb-1">
                         {t.placeholderTitle}
                       </h3>
                       <p className="text-xs max-w-xs leading-normal">{t.placeholderSub}</p>
                    </div>
                  )}
                </AnimatePresence>
              </div>

              {/* Progress Overlay bar */}
              {status === 'translating' && (
                <div className="absolute top-0 left-0 w-full h-0.5 z-30">
                  <div className="h-full bg-warm-olive transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              )}
            </section>

            {status === 'completed' && (
              <motion.div 
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-6 bg-warm-olive text-white p-6 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm"
              >
                <div className="flex items-center gap-4 text-right">
                  <div className="bg-white/20 p-2.5 rounded-full shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold">{t.translationDone}</h3>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={reset}
                    className="bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all"
                  >
                    {t.translateAnother}
                  </button>
                  <button 
                    onClick={downloadAsPDF}
                    className="bg-white text-warm-olive hover:bg-warm-bg px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md"
                  >
                    {t.downloadPdf}
                  </button>
                  <button 
                    onClick={downloadAsWord}
                    className="bg-white text-warm-olive hover:bg-warm-bg px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md"
                  >
                    {t.downloadWord}
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </main>
      </div>

      {/* Floating circular progress indicator in the bottom-left corner */}
      <AnimatePresence>
        {(status === 'translating' || status === 'completed') && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            className="fixed bottom-6 left-6 z-40 bg-white/95 backdrop-blur-md rounded-full p-2 shadow-xl border border-warm-olive/15 flex items-center justify-center cursor-pointer group hover:border-warm-olive/30 transition-all select-none"
            dir={uiLanguage === 'ar' ? 'rtl' : 'ltr'}
            title={uiLanguage === 'ar' ? `نسبة المنجز من الكتاب: ${progress}%` : `Project completed: ${progress}%`}
          >
            <div className="relative w-14 h-14 flex items-center justify-center">
              {/* Circular progress SVG */}
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  className="stroke-warm-bg"
                  strokeWidth="3.5"
                  fill="transparent"
                />
                <motion.circle
                  cx="28"
                  cy="28"
                  r="24"
                  className="stroke-warm-olive"
                  strokeWidth="3.5"
                  fill="transparent"
                  strokeDasharray={`${2 * Math.PI * 24}`}
                  initial={{ strokeDashoffset: `${2 * Math.PI * 24}` }}
                  animate={{ strokeDashoffset: `${2 * Math.PI * 24 * (1 - progress / 100)}` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  strokeLinecap="round"
                />
              </svg>
              {/* Central Text */}
              <span className="text-xs font-serif font-extrabold text-warm-olive z-10 font-sans tracking-tighter">
                {progress}%
              </span>
            </div>

            {/* Hover tooltip explaining details */}
            <div className="absolute bottom-16 left-0 bg-warm-ink text-white text-[10px] font-bold py-1.5 px-3 rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none shadow-lg">
              {uiLanguage === 'ar' ? (
                <div className="flex flex-col text-right gap-0.5">
                  <span className="text-white/60">منجز من ترجمة الكتاب:</span>
                  <span className="text-emerald-300 font-serif font-semibold">{customBookName || t.unknownBook} ({progress}%)</span>
                </div>
              ) : (
                <div className="flex flex-col text-left gap-0.5">
                  <span className="text-white/60">Completed:</span>
                  <span className="text-emerald-300 font-sans font-semibold">{customBookName || t.unknownBook} ({progress}%)</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Book Unified Glossary Modal */}
      <AnimatePresence>
        {showGlossaryModal && (
          <div className="fixed inset-0 bg-warm-ink/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-warm-olive/15 overflow-hidden flex flex-col max-h-[90vh] text-right font-serif"
              dir={uiLanguage === 'ar' ? 'rtl' : 'ltr'}
            >
              {/* Header */}
              <div className="p-6 border-b border-warm-bg flex items-start justify-between bg-warm-bg/30">
                <div className="space-y-1">
                  <h3 className="text-xl font-bold text-warm-olive flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-600 animate-pulse" />
                    <span>{t.glossaryModalTitle}</span>
                  </h3>
                  <p className="text-xs text-warm-ink/60 leading-normal max-w-xl">
                    {t.glossaryModalSub}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGlossaryModal(false)}
                  className="p-1.5 hover:bg-warm-olive/10 rounded-full text-warm-ink/50 hover:text-warm-ink transition-colors mr-2 rtl:mr-0 rtl:ml-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form, Search & Filter Options Row */}
              <div className="p-6 border-b border-warm-bg bg-warm-bg/10 space-y-4">
                {/* Form to add new term on the fly */}
                <div className="bg-white p-4 rounded-2xl border border-warm-olive/10 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1 text-right">
                    <label className="text-[10px] font-bold text-warm-olive block">{t.sourceWordLabel}</label>
                    <input
                      placeholder={t.sourceWordLabel}
                      value={newGlossarySource}
                      onChange={(e) => setNewGlossarySource(e.target.value)}
                      className="w-full bg-warm-bg/30 p-2 rounded-xl border border-warm-olive/10 text-xs focus:outline-none focus:border-warm-olive font-sans text-left"
                      dir="ltr"
                    />
                  </div>
                  <div className="space-y-1 text-right">
                    <label className="text-[10px] font-bold text-warm-olive block">{t.targetWordLabel}</label>
                    <input
                      placeholder={t.targetWordLabel}
                      value={newGlossaryTarget}
                      onChange={(e) => setNewGlossaryTarget(e.target.value)}
                      className="w-full bg-warm-bg/30 p-2 rounded-xl border border-warm-olive/10 text-xs focus:outline-none focus:border-warm-olive font-serif text-right"
                    />
                  </div>
                  <button
                    onClick={addGlossaryRule}
                    type="button"
                    className="w-full py-2 bg-warm-olive text-white rounded-xl text-xs font-bold hover:bg-warm-olive/90 transition-all flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.addTermBtn}</span>
                  </button>
                </div>

                {/* Search & Tabs Filtering */}
                <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                  {/* Search bar */}
                  <div className="relative w-full sm:max-w-xs">
                    <input
                      type="text"
                      placeholder={t.glossarySearchPlaceholder}
                      value={glossarySearch}
                      onChange={(e) => setGlossarySearch(e.target.value)}
                      className="w-full bg-white p-2.5 pl-9 pr-4 rounded-xl border border-warm-olive/15 text-xs focus:outline-none focus:ring-1 focus:ring-warm-olive"
                    />
                    <Search className="w-4 h-4 text-warm-ink/40 absolute left-3 top-3" />
                    {glossarySearch && (
                      <button
                        onClick={() => setGlossarySearch('')}
                        className="absolute right-3 top-3 text-warm-ink/40 hover:text-warm-ink/80 text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Tabs Filtering */}
                  <div className="flex bg-white rounded-xl p-1 border border-warm-olive/10 text-xs shadow-2xs font-bold select-none">
                    <button
                      onClick={() => setGlossaryFilterType('all')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg transition-all",
                        glossaryFilterType === 'all' ? 'bg-warm-olive text-white' : 'text-warm-ink/50 hover:text-warm-ink'
                      )}
                    >
                      {t.typeAll}
                    </button>
                    <button
                      onClick={() => setGlossaryFilterType('manual')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg transition-all",
                        glossaryFilterType === 'manual' ? 'bg-warm-olive text-white' : 'text-warm-ink/50 hover:text-warm-ink'
                      )}
                    >
                      {t.typeManual}
                    </button>
                    <button
                      onClick={() => setGlossaryFilterType('auto')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg transition-all",
                        glossaryFilterType === 'auto' ? 'bg-warm-olive text-white' : 'text-warm-ink/50 hover:text-warm-ink'
                      )}
                    >
                      {t.typeAuto}
                    </button>
                  </div>
                </div>
              </div>

              {/* Terms Content Panel */}
              <div className="flex-grow overflow-y-auto p-6">
                {glossaryItems.filter(item => {
                  const matchesSearch = item.source.toLowerCase().includes(glossarySearch.toLowerCase()) || 
                                        item.target.toLowerCase().includes(glossarySearch.toLowerCase());
                  if (glossaryFilterType === 'manual') return matchesSearch && !item.isAuto;
                  if (glossaryFilterType === 'auto') return matchesSearch && item.isAuto;
                  return matchesSearch;
                }).length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-warm-ink/40">
                    <BookOpen className="w-12 h-12 mb-3 text-warm-olive/40" />
                    <p className="text-sm font-bold">{t.noTermsFound}</p>
                    <p className="text-xs max-w-xs mt-1 leading-normal">{t.unifyExplanation}</p>
                  </div>
                ) : (
                  <div className="border border-warm-olive/10 rounded-2xl overflow-hidden shadow-xs bg-white">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-warm-bg/40 text-[11px] font-bold text-warm-olive uppercase tracking-wider border-b border-warm-olive/10">
                        <tr>
                          <th className="p-3 text-left font-sans">{t.sourceLangCol}</th>
                          <th className="p-3 text-right">{t.targetLangCol}</th>
                          <th className="p-3 text-right">{uiLanguage === 'ar' ? 'نوع الإضافة' : 'Type'}</th>
                          <th className="p-3 text-center"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-bg">
                        {glossaryItems.filter(item => {
                          const matchesSearch = item.source.toLowerCase().includes(glossarySearch.toLowerCase()) || 
                                                item.target.toLowerCase().includes(glossarySearch.toLowerCase());
                          if (glossaryFilterType === 'manual') return matchesSearch && !item.isAuto;
                          if (glossaryFilterType === 'auto') return matchesSearch && item.isAuto;
                          return matchesSearch;
                        }).map((item) => (
                          <tr key={item.id} className="hover:bg-warm-bg/20 transition-colors">
                            <td className="p-3 text-left font-sans text-xs font-semibold text-warm-ink" dir="ltr">{item.source}</td>
                            <td className="p-3 text-right font-serif text-sm font-semibold text-warm-olive leading-relaxed">{item.target}</td>
                            <td className="p-3 text-right">
                              {item.isAuto ? (
                                <span 
                                  className="inline-flex items-center gap-1 bg-teal-50 text-teal-700 border border-teal-100 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-help"
                                  title={t.autoExtractedNotice}
                                >
                                  <span>🤖</span>
                                  <span>{t.typeAuto.replace(' 🤖', '')}</span>
                                </span>
                              ) : (
                                <span 
                                  className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-100 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-help"
                                  title={t.manualAddedNotice}
                                >
                                  <span>✍️</span>
                                  <span>{t.typeManual.replace(' ✍️', '')}</span>
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => removeGlossaryRule(item.id)}
                                className="p-1 px-2 hover:bg-red-50 text-red-400 hover:text-red-600 rounded-lg transition-colors font-bold text-xs"
                                title={uiLanguage === 'ar' ? 'حذف من المسرد' : 'Delete term'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-6 border-t border-warm-bg bg-warm-bg/20 flex flex-col sm:flex-row items-center justify-between gap-4">
                {/* Bulk tools */}
                <div className="flex flex-wrap gap-2">
                  {glossaryItems.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllGlossary}
                      className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold border border-red-200 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.clearAllTerms}</span>
                    </button>
                  )}
                  
                  {glossaryItems.length > 0 && (
                    <button
                      type="button"
                      onClick={exportGlossary}
                      className="px-3 py-1.5 bg-white hover:bg-warm-bg text-warm-olive rounded-xl text-xs font-bold border border-warm-olive/15 shadow-2xs transition-all flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.exportGlossary}</span>
                    </button>
                  )}

                  <label className="px-3 py-1.5 bg-white hover:bg-warm-bg text-warm-olive rounded-xl text-xs font-bold border border-warm-olive/15 shadow-2xs transition-all flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.importGlossary}</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={importGlossary}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGlossaryModal(false)}
                  className="w-full sm:w-auto px-6 py-2 bg-warm-ink hover:bg-warm-ink/90 text-white rounded-xl text-xs font-bold transition-all"
                >
                  {t.closeBtn}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
