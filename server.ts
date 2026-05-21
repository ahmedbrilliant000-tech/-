import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Initialize GoogleGenAI SDK safely
// We lazy-load or guard against missing keys to avoid crashing on startup
const getAiClient = (): GoogleGenAI => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing. Please set it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// Middleware
app.use(express.json({ limit: "15mb" }));

// Translation endpoint
app.post("/api/translate", async (req, res) => {
  try {
    const { 
      text, 
      glossary, 
      style, 
      targetLang = "Arabic",
      sourceLang = "English",
      bookName,
      bookAuthor,
      bookGenre,
      previousContextParagraph
    } = req.body;

    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "Text field must be a valid string." });
    }

    const ai = getAiClient();

    // Prepare style and tone guidelines
    let toneGuideline = "Maintain the natural flow, emotion, literary beauty, and vividness appropriate for books and stories. Do not perform a dry, line-by-line literal translation unless requested.";
    if (style === "literal") {
      toneGuideline = "Provide a highly precise, direct, and literal translation, matching the technical structure of the source sentences strictly.";
    } else if (style === "simplified") {
      toneGuideline = "Use simple, Modern Standard Arabic vocabulary, accessible flow, and clean, straightforward phrasing ideal for children's books or news.";
    } else if (style === "academic") {
      toneGuideline = "Use high-brow academic language, precise terminology, intellectual styling, and formal grammatical Arabic structures suitable for nonfiction and essays.";
    } else if (style === "poetic") {
      toneGuideline = "Translate with artistic flair, poetic resonance, heavy literary devices (rhyme, metaphors), and emotional depth.";
    }

    // Format glossary instructions
    let glossaryInstructions = "";
    if (glossary && Array.isArray(glossary) && glossary.length > 0) {
      glossaryInstructions = "You MUST strictly respect the following custom vocabulary terms (Glossary) during translation to preserve name/term consistency:\n" +
        glossary.map((item: any) => `- "${item.source}" must be translated as "${item.target}"`).join("\n") +
        "\nUse these exact target words whenever you encounter the source words.";
    }

    // Prepare book metadata instructions
    let metadataInstructions = "";
    if (bookName) {
      metadataInstructions += `This text is a paragraph/segment from the book: "${bookName}"`;
      if (bookAuthor) {
        metadataInstructions += ` written by: "${bookAuthor}"`;
      }
      if (bookGenre) {
        metadataInstructions += ` of the genre: "${bookGenre}"`;
      }
      metadataInstructions += ".\n";
    }

    // Prepare context stitching instructions
    let contextStitchingInstructions = "";
    if (previousContextParagraph && typeof previousContextParagraph === "string" && previousContextParagraph.trim()) {
      contextStitchingInstructions = `CONTEXT PRESERVATION (Stitching):
The previous page/paragraph ended with the following sentence(s) to maintain perfect story flow, verb tenses, pronouns, and literary coordination:
"""
${previousContextParagraph.substring(previousContextParagraph.length - 600)}
"""
Please ensure the translation of the current segment meshes seamlessly with this ongoing storyline/narrative flow.
`;
    }

    const prompt = `You are an expert translator specialized in translating books and literature.
Translate the following source text from ${sourceLang} into professional, polished, high-fidelity ${targetLang}.

Additionally, extract key proper nouns, character names, places, unique core concepts, jargon, or important book vocabulary translated in this block, pairing the source term with its target translation. This is done to synchronize future translation chunks.

${metadataInstructions}
Guidelines:
1. Tone/Style: ${toneGuideline}
2. Preserve original spacing and paragraphs exactly in the translation output.
3. In 'extractedTerms', list any important, recurring keyword translations found in this block (especially names, terms, or vocabulary) to keep translations unified.
4. IMPORTANT ARABIC DIACRITICS (TASHKEEL) DE-CLUTTERING RULES (Must be strictly followed if translating to Arabic):
   - You MUST prevent excessive / overly dense diacritics (التشكيل المفرط) in the translated text. 
   - For each paragraph output, limit diacritical marks (tashkeel/harakat like Fatha, Damma, Kasra, Shadda, Sukoon, Tanween) to AT MOST 50 characters/letters in total.
   - Only use diacritics to clarify critical grammatical positions or solve potential semantic ambiguity (إزالة التباس المعنى بالنحو والصياغة) or to establish the correct pronunciation of rare/novel proper nouns, names, or difficult vocabulary.
   - CRITICAL: Never place any diacritics (tashkeel/harakat) on highly frequent, common repetitive words (الكلمات المترددة كثيراً والروابط) such as: 'في', 'من', 'على', 'إلى', 'عن', 'مع', 'هو', 'هي', 'هم', 'هذا', 'هذه', 'الذي', 'التي', 'أن', 'إن', 'كان', 'يكون', 'كل', 'أو', 'لا', 'ما', 'ثم', 'الواو الاستئنافية', etc. Keep them entirely un-diacritized.
${glossaryInstructions ? "\n" + glossaryInstructions : ""}
${contextStitchingInstructions ? "\n" + contextStitchingInstructions : ""}

Source Text to Translate:
"""
${text}
"""`;

    const FALLBACK_MODELS = [
      "gemini-3.5-flash",
      "gemini-2.5-flash",
      "gemini-3.1-flash-lite"
    ];

    let response = null;
    let lastError = null;
    let modelUsed = "";

    for (const modelName of FALLBACK_MODELS) {
      let attempts = 0;
      const maxAttempts = 3;
      
      while (attempts < maxAttempts) {
        try {
          console.log(`Attempting translation using model: ${modelName} (Attempt ${attempts + 1}/${maxAttempts})`);
          response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedText: {
                    type: Type.STRING,
                    description: "The full translated text of the book segment, keeping all paragraphs and formatting."
                  },
                  extractedTerms: {
                    type: Type.ARRAY,
                    description: "Key terminology, characters, proper nouns, unique terms or jargon and their corresponding translated words.",
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        source: { type: Type.STRING, description: "Original word or phrase (usually English)" },
                        target: { type: Type.STRING, description: "Translated word or phrase in target language (usually Arabic)" }
                      },
                      required: ["source", "target"]
                    }
                  }
                },
                required: ["translatedText", "extractedTerms"]
              }
            }
          });
          modelUsed = modelName;
          break; // successfully generated, break out of attempt loop
        } catch (error: any) {
          attempts++;
          lastError = error;
          const status = error?.status || error?.code || "";
          const message = error?.message || "";
          const isRateLimit = status === 429 || 
                              message.includes("429") || 
                              message.includes("RESOURCE_EXHAUSTED") || 
                              message.includes("Quota exceeded") || 
                              message.includes("rate limit") ||
                              message.includes("quota");

          console.warn(`Model ${modelName} failed on attempt ${attempts}. Status: ${status}, Error: ${message}`);

          if (isRateLimit) {
            const isDailyLimit = message.includes("Day") || message.includes("GenerateRequestsPerDay") || message.includes("daily");
            if (isDailyLimit) {
              console.log(`Daily free-tier quota exhausted for model ${modelName}. Cascading to next fallback model immediately.`);
              break; 
            }

            const delayMs = Math.pow(2, attempts) * 1500;
            console.log(`Transient rate limit hit. Waiting ${delayMs}ms before retrying ${modelName}...`);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          } else {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      }

      if (response) {
        break; 
      }
    }

    if (!response) {
      throw lastError || new Error("All fallback models failed to translate.");
    }

    console.log(`Successfully completed translation using model: ${modelUsed}`);
    const rawResultStr = (response.text || "").trim();
    
    let parsedData = { translatedText: rawResultStr, extractedTerms: [] as any[] };
    
    try {
      parsedData = JSON.parse(rawResultStr);
    } catch (parseErr) {
      console.warn("Failed to parse directly as JSON. Clean markdown formatting...", parseErr);
      let rawJson = rawResultStr;
      if (rawJson.startsWith("```")) {
        rawJson = rawJson.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
      }
      try {
        parsedData = JSON.parse(rawJson);
      } catch (innerErr) {
        console.error("Critical: Could not parse response as JSON. Falling back to treating text as raw translated content.", innerErr);
        parsedData = { translatedText: rawResultStr, extractedTerms: [] };
      }
    }

    res.json({ 
      translatedText: parsedData.translatedText || rawResultStr,
      extractedTerms: Array.isArray(parsedData.extractedTerms) ? parsedData.extractedTerms : []
    });
  } catch (error: any) {
    console.error("Gemini Translation Error:", error);
    res.status(500).json({ error: error?.message || "Internal server error during translation." });
  }
});

// Auto-detect Book metadata from a sample/start of the document
app.post("/api/detect-metadata", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "Text is required to detect metadata." });
    }

    const ai = getAiClient();
    
    // We analyze the first ~6500 chars to extract metadata
    const sampleText = text.substring(0, 6500);

    const prompt = `You are an expert literary researcher and book analyst. 
Analyze the following book excerpt (which is usually the start/first page of the doc) to identify the Book Title, Author(s), and Genre/Classification.

Since the excerpt might not have a formal title page, inspect the themes, writing style, character names, and subject matter to make an extremely smart, polished educated guess for any missing fields (especially genre or book title).

Excerpt:
"""
${sampleText}
"""

Output format MUST be a single, strict JSON block with these keys. No other text around it:
{
  "bookName": "Polished/corrected Book/Manuscript Title (In Arabic if the story/theme feels Arab-heritage, or keep it in its original language, or translate appropriately)",
  "bookAuthor": "Author Name(s) in elegant format (or 'غير معروف')",
  "bookGenre": "Genre or Literary Classification (e.g. رواية فلسفية, رواية خيال علمي, دراسة تاريخية, مقال فلسفي, شعر كلاسيكي)"
}
`;

    // Use Fallback models for robust metadata detection
    const METADATA_MODELS = ["gemini-3.5-flash", "gemini-2.5-flash"];
    let response = null;
    let fallbackErr = null;

    for (const modelName of METADATA_MODELS) {
      try {
        response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          }
        });
        if (response) break;
      } catch (err) {
        fallbackErr = err;
        console.warn(`Metadata extraction failed on model: ${modelName}, trying fallback...`);
      }
    }

    if (!response) {
      throw fallbackErr || new Error("Metadata extraction failed.");
    }

    const rawResultStr = (response.text || "").trim();
    let parsedData = { bookName: "", bookAuthor: "", bookGenre: "" };
    try {
      parsedData = JSON.parse(rawResultStr);
    } catch (parseErr) {
      console.warn("Failed to parse metadata directly as JSON, cleaning markdown...", parseErr);
      let rawJson = rawResultStr;
      if (rawJson.startsWith("```")) {
        rawJson = rawJson.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
      }
      parsedData = JSON.parse(rawJson);
    }

    res.json({
      bookName: parsedData.bookName || "",
      bookAuthor: parsedData.bookAuthor || "",
      bookGenre: parsedData.bookGenre || ""
    });
  } catch (error: any) {
    console.error("Metadata Detection Error:", error);
    res.status(500).json({ error: error?.message || "Internal server error during metadata detection." });
  }
});

// Configure Vite or Static Assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

startServer();
