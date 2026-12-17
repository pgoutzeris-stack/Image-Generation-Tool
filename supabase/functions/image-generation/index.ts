import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.110.8";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

// Vorgerenderte AI-Plakette (418x200, Navy 72 %, Stern #8FB6FD), wie im Browser.
const KI_PLAKETTE_PNG = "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";
import { istOpenaiBildModell, openaiBild, openaiBildKostenUsd, OPENAI_BILD_PREISE } from "./openai-bild.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const VERLAUF_BUCKET = "image-gen-originals";
const VORSCHAU_KANTE = 960;
const ALLOWED_MODELS = new Set([
  "gemini-3-pro-image",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image-preview",
  ...Object.keys(OPENAI_BILD_PREISE),
]);
// Google-Preise in USD je 1 Mio. Token (ai.google.dev/pricing), gleich wie im
// Signal Layer (MODEL_PRICES). OpenAI-Bildmodelle rechnet openai-bild.ts.
const PREIS_STAND = "2026-12-11";
const GOOGLE_PREISE: Record<string, { input: number; cachedInput: number; output: number }> = {
  "gemini-2.5-flash-lite": { input: 0.1, cachedInput: 0.025, output: 0.4 },
  "gemini-2.5-flash": { input: 0.3, cachedInput: 0.075, output: 2.5 },
  "gemini-2.5-flash-image": { input: 0.3, cachedInput: 0.075, output: 30 },
  "gemini-3.1-flash-image": { input: 0.25, cachedInput: 0.025, output: 60 },
  "gemini-3.1-flash-image-preview": { input: 0.25, cachedInput: 0.025, output: 60 },
};

function kostenUsd(model: string, parsed: Record<string, any>): number | null {
  if (istOpenaiBildModell(model)) return openaiBildKostenUsd(model, parsed?._openaiUsage);
  const preis = GOOGLE_PREISE[model];
  if (!preis) return null;
  const u = parsed?.usageMetadata || {};
  const cached = Number(u.cachedContentTokenCount || 0);
  const input = Math.max(0, Number(u.promptTokenCount || 0) - cached);
  const output = Number(u.candidatesTokenCount || 0) + Number(u.thoughtsTokenCount || 0);
  return (input * preis.input + cached * preis.cachedInput + output * preis.output) / 1_000_000;
}

// Tageskurs USD/EUR (EZB über Frankfurter), 1 h im Speicher.
let kursCache = { rate: 0, at: 0 };
async function usdEurKurs(): Promise<number | null> {
  if (kursCache.rate && Date.now() - kursCache.at < 3_600_000) return kursCache.rate;
  try {
    const res = await fetch("https://api.frankfurter.dev/v2/rate/USD/EUR", { signal: AbortSignal.timeout(4_000) });
    const rate = Number((await res.json())?.rate);
    if (res.ok && Number.isFinite(rate) && rate > 0) kursCache = { rate, at: Date.now() };
  } catch { /* Kurs fehlt: Kosten bleiben leer, Generierung laeuft weiter */ }
  return kursCache.rate || null;
}

const ALLOWED_ASPECTS =new Set(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]);
const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_REFERENCE_BASE64_LENGTH = 12_000_000;
const LOGO_PLACEMENTS: Record<string, string> = {
  "top-left": "oben links mit sicherem Abstand zu den Bildrändern",
  "top-right": "oben rechts mit sicherem Abstand zu den Bildrändern",
  "bottom-left": "unten links mit sicherem Abstand zu den Bildrändern",
  "bottom-right": "unten rechts mit sicherem Abstand zu den Bildrändern",
  "bottom-center": "unten mittig mit sicherem Abstand zum Bildrand",
  center: "klar sichtbar in der Bildmitte",
  integrated: "natürlich und glaubwürdig als Bestandteil des Motivs",
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Fehlendes Guthaben beim Anbieter konkret benennen statt "nicht erreichbar"
 * oder roher Anbietertexte. Leer, wenn es kein Guthabenfehler ist.
 */
function guthabenFehler(anbieter: "google" | "openai" | "perplexity", status: number, text: string): string {
  const t = String(text || "");
  const istGuthaben = status === 402
    || /insufficient[_ ]quota|insufficient (balance|credits?|funds)|billing|spending cap|spend cap|out of credits|credit balance|payment required|prepayment|exceeded your current quota/i.test(t);
  if (!istGuthaben) return "";
  const name = anbieter === "google" ? "Google (Gemini, Nano Banana)" : anbieter === "openai" ? "OpenAI (GPT Image)" : "Perplexity";
  const rat = anbieter === "google" ? " Bitte GPT Image 2.6 Sunburst wählen oder das Google-Guthaben aufladen."
    : anbieter === "openai" ? " Bitte Nano Banana wählen oder das OpenAI-Guthaben aufladen." : " Bitte das Perplexity-Guthaben aufladen.";
  return `${name} hat kein Guthaben mehr${status ? ` (HTTP ${status})` : ""}.${rat}`;
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ error: { message } }, status);
}

async function getUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

// Referenzbilder der Stile liegen auf GitHub Pages; die Funktion lädt sie selbst,
// damit die Anfrage klein bleibt (Anfragen über ca. 512 KB hängen am Gateway).
const PAGES_BASE = "https://pgoutzeris-stack.github.io/Image-Generation-Tool/";
const ASSET_PATH_RE = /^assets\/(master-styles\/[a-z0-9-]+|team-dunkel\/[a-z0-9-]+|portrait-master(-hell)?)\.jpg$/;
const assetCache = new Map<string, { data: string; mimeType: string }>();

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

async function loadAsset(path: unknown) {
  const clean = String(path ?? "").split("?")[0];
  if (!ASSET_PATH_RE.test(clean)) throw new Error("Referenzpfad nicht erlaubt.");
  const cached = assetCache.get(clean);
  if (cached) return cached;
  const res = await fetch(PAGES_BASE + clean);
  if (!res.ok) throw new Error(`Referenzbild nicht ladbar (${res.status}).`);
  const asset = { data: bytesToBase64(new Uint8Array(await res.arrayBuffer())), mimeType: "image/jpeg" };
  assetCache.set(clean, asset);
  return asset;
}

async function loadAssets(list: unknown, max: number) {
  const paths = Array.isArray(list) ? list.slice(0, max) : [];
  return await Promise.all(paths.map(loadAsset));
}

// Google-Listenpreise in USD je 1 Mio. Token (Stand 11/2026, ai.google.dev/gemini-api/docs/pricing).
// image = Bild-Ausgabetokens, text = Text- und Denk-Ausgabetokens.
const PRICES: Record<string, { input: number; image: number; text: number }> = {
  "gemini-3-pro-image": { input: 2.0, image: 120.0, text: 12.0 },
  "gemini-3.1-flash-image": { input: 0.25, image: 60.0, text: 1.5 },
  "gemini-2.5-flash-image": { input: 0.30, image: 30.0, text: 2.5 },
  "gemini-2.5-flash-lite": { input: 0.10, image: 0, text: 0.40 },
  "gemini-2.5-flash": { input: 0.30, image: 0, text: 2.50 },
};

function costFromUsage(model: string, parsed: Record<string, any> | null) {
  if (istOpenaiBildModell(model)) return openaiBildKostenUsd(model, parsed?._openaiUsage);
  const price = PRICES[model];
  const usage = parsed?.usageMetadata;
  if (!price || !usage) return 0;
  const input = Number(usage.promptTokenCount || 0);
  const candidates = Number(usage.candidatesTokenCount || 0);
  const details = Array.isArray(usage.candidatesTokensDetails) ? usage.candidatesTokensDetails : [];
  const imageTokens = details
    .filter((d: { modality?: string }) => d?.modality === "IMAGE")
    .reduce((sum: number, d: { tokenCount?: number }) => sum + Number(d.tokenCount || 0), 0);
  const textTokens = Math.max(0, candidates - imageTokens) + Number(usage.thoughtsTokenCount || 0);
  return (input * price.input + imageTokens * price.image + textTokens * price.text) / 1_000_000;
}

function clientCost(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 5) : 0;
}

function readReference(body: Record<string, unknown>, dataKey: string, mimeKey: string) {
  const data = typeof body[dataKey] === "string" ? body[dataKey] : "";
  const mimeType = typeof body[mimeKey] === "string" ? body[mimeKey] : "";
  if (!data && !mimeType) return null;
  if (!data || !mimeType) throw new Error("Referenzbild ist unvollständig.");
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) throw new Error("Nicht unterstütztes Referenzbild-Format.");
  if (data.length > MAX_REFERENCE_BASE64_LENGTH) throw new Error("Referenzbild ist zu groß.");
  return { data, mimeType };
}

const STYLE_PRIORITY_RULE = "RANGFOLGE: Der BILDAUFTRAG bestimmt Thema, Aussage, Motiv, Marken, Produkte und Fakten. Medium und Bildsprache, Farbwelt, Licht, Format und die Textregeln der Stilvorgabe sind verbindlich und haben Vorrang vor jeder Gestaltungsangabe im BILDAUFTRAG. Verlangt der BILDAUFTRAG etwas anderes, etwa Illustration statt Fotografie, eine Headline, ganze Sätze oder mehr Wörter als die Stilvorgabe erlaubt, ein anderes Format oder eine andere Farbwelt, setze die Stilvorgabe um und übernimm aus dem Auftrag nur Thema und Aussage. Headlines, Sätze und Slogans aus dem BILDAUFTRAG erscheinen nicht im Bild, auch nicht als Schild, Plakat, Anzeige, Bildschirm oder Aufdruck in der Szene. Zeige nur Marken, die der BILDAUFTRAG nennt.";

// Prueft vor dem Generieren, welche Gestaltungsangaben eines Auftrags dem Stil
// widersprechen. Thema, Motiv und Marken sind kein Widerspruch.
const CONFLICT_CHECK_INSTRUCTION = [
  "Du vergleichst einen BILDAUFTRAG mit einer verbindlichen STILVORGABE für KI-Bilder. Antworte nur mit JSON.",
  "Melde nur Gestaltungsangaben im Auftrag, die der Stilvorgabe klar widersprechen: Medium und Bildsprache (z. B. Illustration, Zeichnung, Vektor, 3D-Render statt Fotografie), Text im Bild (Headline, Satz, Slogan, mehr Wörter als erlaubt), Format oder Seitenverhältnis, Farbwelt, Logos oder Absender, ausdrücklich verbotene Elemente.",
  "Kein Widerspruch sind Thema, Aussage, Motividee, Personen, Orte, Marken, Produkte und Fakten. Fehlende Angaben sind kein Widerspruch. Im Zweifel nichts melden.",
  "Je Widerspruch: angabe = was der Auftrag verlangt, kurz und nah am Wortlaut (höchstens 8 Wörter); stil = was die Stilvorgabe stattdessen festlegt (höchstens 10 Wörter). Leere Liste, wenn es keinen gibt.",
].join("\n");

function readStyleConflicts(value: unknown) {
  return (Array.isArray(value) ? value : []).slice(0, 5)
    .map((item) => ({
      angabe: String((item as Record<string, unknown>)?.angabe ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
      stil: String((item as Record<string, unknown>)?.stil ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
    }))
    .filter((item) => item.angabe && item.stil);
}

function buildSystemInstruction(
  stylePrompt: string,
  hasStyleReference: boolean,
  hasLogoReference: boolean,
  logoPlacement: string,
  inputImageCount = 0,
  seriesReferenceCount = 0,
  strictStyle = false,
  styleConflicts: Array<{ angabe: string; stil: string }> = [],
) {
  const sections = [
    "Du bist ein professioneller Art Director und Bildgenerator. Erzeuge genau das vom Nutzer beschriebene Motiv.",
  ];
  if (inputImageCount > 0 && stylePrompt) {
    sections.push(
      `VERBINDLICHER ARBEITSAUFTRAG FÜR DIE EINGABEBILDER (Image 1 bis Image ${inputImageCount}, in dieser Reihenfolge übergeben):\n${stylePrompt}`,
    );
  } else if (stylePrompt && strictStyle) {
    // Feste Stile (Masterprompts, Kundenstile): der Auftrag liefert Thema und
    // Motiv, die Gestaltung gehoert dem Stil. Vorher gewann jede ausdrueckliche
    // Gestaltungsangabe im Auftrag, etwa "Illustration" oder eine Headline.
    sections.push(
      `VERBINDLICHE STILVORGABE:\n${stylePrompt}\n${STYLE_PRIORITY_RULE}`,
    );
    if (styleConflicts.length) {
      sections.push(
        `NICHT UMSETZEN: Diese Angaben im BILDAUFTRAG widersprechen der Stilvorgabe. Setze stattdessen die Stilvorgabe um:\n${styleConflicts.map((c) => `- ${c.angabe} (stattdessen: ${c.stil})`).join("\n")}`,
      );
    }
  } else if (stylePrompt) {
    sections.push(
      `VERBINDLICHE STILVORGABE:\n${stylePrompt}\nDie Stilvorgabe bestimmt ausschließlich die visuelle Ausführung. Sie darf Motiv, Fakten und ausdrückliche Anforderungen des Nutzers nicht ersetzen.`,
    );
  }
  if (seriesReferenceCount > 0) {
    sections.push(
      `SERIENREFERENZEN: Die ${seriesReferenceCount} als Serienreferenz markierten Bilder sind freigegebene Beispiele dieser Bildserie. Halte ihr Qualitätsniveau, ihre Bildsprache, Lichtführung, Farbwelt und ihren Bildaufbau ein, damit das neue Bild erkennbar zur selben Serie gehört. Was genau übernommen wird, regelt die verbindliche Stilvorgabe. Übernimm daraus weder Motive noch Marken, Logos, Wasserzeichen oder Schrift, sofern die Stilvorgabe das nicht ausdrücklich verlangt.`,
    );
  }
  if (hasStyleReference) {
    sections.push(
      "STILREFERENZ: Das erste als Stilreferenz markierte Bild dient ausschließlich als Vorlage für Farbwelt, Licht, Komposition, Materialität, Textur und Bildsprache. Kopiere weder Motiv noch Personen, Schrift oder Logos daraus.",
    );
  }
  if (hasLogoReference) {
    sections.push(
      `LOGOREFERENZ: Das als Logo markierte Bild muss in Form, Farben, Proportionen und Schreibweise möglichst originalgetreu erhalten bleiben. Nicht neu zeichnen, umdeuten oder durch Fantasieschrift ersetzen. Platziere es ${LOGO_PLACEMENTS[logoPlacement]}. Halte es gut lesbar und vermeide Überlagerungen mit Gesichtern oder wichtigen Inhalten.`,
    );
  }
  sections.push(
    "QUALITÄT: Liefere ein zusammenhängendes, professionelles Bild ohne Wasserzeichen, zufällige Zusatzlogos, ungewollte Schrift oder technische Artefakte.",
  );
  return sections.join("\n\n");
}

async function isServiceCall(req: Request) {
  const secret = req.headers.get("x-cron-secret") || "";
  if (!secret) return false;
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data } = await admin.schema("shared").rpc("get_api_key", { p_key_name: "signal_layer_cron_secret" });
  return Boolean(data) && String(data) === secret;
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("Method not allowed", 405);
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    return errorResponse("Supabase environment is not configured", 500);
  }

  const user = await getUser(req);
  // Betriebsmodus ohne Login: nur fuer Stilvorschauen, per Cron-Secret aus dem
  // Vault (wie im Signal Layer). Schreibt nie in den Verlauf.
  const serviceMode = !user && await isServiceCall(req);
  if (!user && !serviceMode) return errorResponse("Nicht angemeldet oder Session abgelaufen.", 401);
  const authenticatedUser = user ?? { id: null as unknown as string, email: "" };

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON", 400);
  }

  const action = String(body.action ?? "");
  if (serviceMode && action !== "generate_image" && action !== "ki_kennzeichen_nachziehen" && action !== "verlauf_komprimieren") return errorResponse("Aktion nicht erlaubt", 403);
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  async function logUsage(operation: string, model: string, parsed: Record<string, any>, ok: boolean, startedAt: number, imageCount = 0, errorCode?: string) {
    const usage = parsed?.usageMetadata || {};
    const cached = Number(usage.cachedContentTokenCount || 0);
    const usd = kostenUsd(model, parsed);
    const kurs = usd === null ? null : await usdEurKurs();
    const { error } = await admin.schema("shared").from("ai_provider_usage").insert({
      provider_cost: usd !== null && kurs !== null ? Math.round(usd * kurs * 1_000_000) / 1_000_000 : null,
      currency: usd !== null && kurs !== null ? "EUR" : null,
      metadata: usd === null ? {} : { cost_usd: Math.round(usd * 1_000_000) / 1_000_000, usd_eur_rate: kurs, pricing_version: PREIS_STAND },
      app: "image-generation", operation, provider: istOpenaiBildModell(model) ? "openai" : "google", model,
      status: ok ? "success" : "error", user_id: authenticatedUser.id,
      input_tokens: Math.max(0, Number(usage.promptTokenCount || 0) - cached),
      cached_input_tokens: cached,
      output_tokens: Number(usage.candidatesTokenCount || 0),
      thinking_tokens: Number(usage.thoughtsTokenCount || 0),
      image_count: imageCount, duration_ms: Date.now() - startedAt,
      error_code: errorCode || null,
    });
    // Verbrauchs-Logging darf eine Generierung nie abbrechen.
    if (error) console.error(`Usage tracking failed: ${error.message}`);
  }

  async function verlaufOriginalSpeichern(userId: string, bytes: Uint8Array, mime: string) {
    const endung = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const pfad = `${userId}/${crypto.randomUUID()}.${endung}`;
    const { error } = await admin.storage.from(VERLAUF_BUCKET).upload(pfad, bytes, { contentType: mime, upsert: false });
    if (error) throw new Error(`Storage: ${error.message}`);
    return pfad;
  }

  async function vorschauAusBytes(bytes: Uint8Array) {
    const bild = await Image.decode(bytes) as Image;
    const faktor = Math.min(1, VORSCHAU_KANTE / Math.max(bild.width, bild.height));
    if (faktor < 1) bild.resize(Math.round(bild.width * faktor), Math.round(bild.height * faktor));
    const jpeg = await bild.encodeJPEG(74);
    let bin = "";
    for (let i = 0; i < jpeg.length; i += 0x8000) bin += String.fromCharCode(...jpeg.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // Altbestand: Bild aus image_data ins Storage, kleine JPEG-Vorschau in die Tabelle, image_data leeren.
  async function altbestandKomprimieren(menge: number) {
    const { data: zeilen, error: lesefehler } = await admin.from("image_gen_history")
      .select("id,user_id,image_data,mime_type").is("thumb_data", null).not("image_data", "is", null)
      .order("created_at", { ascending: false }).limit(menge);
    if (lesefehler) return { bearbeitet: 0, offen: null, fehler: [lesefehler.message] };
    const fehler: string[] = [];
    for (const z of zeilen || []) {
      try {
        const bytes = Uint8Array.from(atob(String(z.image_data)), (c) => c.charCodeAt(0));
        const vorschau = await vorschauAusBytes(bytes);
        const pfad = await verlaufOriginalSpeichern(z.user_id || "unbekannt", bytes, String(z.mime_type || "image/png"));
        const { error: schreibfehler } = await admin.from("image_gen_history")
          .update({ storage_path: pfad, thumb_data: vorschau, thumb_mime: "image/jpeg", image_data: null }).eq("id", z.id);
        if (schreibfehler) fehler.push(`${z.id}: ${schreibfehler.message}`);
      } catch (e) {
        fehler.push(`${z.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const { count } = await admin.from("image_gen_history").select("id", { count: "exact", head: true })
      .is("thumb_data", null).not("image_data", "is", null);
    return { bearbeitet: (zeilen || []).length - fehler.length, offen: count ?? null, fehler };
  }

  // Verlaufseintrag: Original ins Storage, in der Tabelle nur die Vorschau. Faellt das Storage aus, bleibt das Bild in image_data.
  async function verlaufSpeichern(basis: Record<string, unknown>, original: { data: string; mimeType: string }, vorschau: { data: string; mimeType: string } | null) {
    let storagePath: string | null = null;
    let thumb = vorschau;
    const bytes = Uint8Array.from(atob(original.data), (c) => c.charCodeAt(0));
    try { storagePath = await verlaufOriginalSpeichern(authenticatedUser.id, bytes, original.mimeType); }
    catch (e) { console.error("Original nicht gespeichert:", e instanceof Error ? e.message : e); }
    if (!thumb) { try { thumb = { data: await vorschauAusBytes(bytes), mimeType: "image/jpeg" }; } catch { thumb = null; } }
    const { error } = await admin.from("image_gen_history").insert({
      ...basis,
      image_data: storagePath ? null : original.data,
      mime_type: original.mimeType,
      storage_path: storagePath,
      thumb_data: thumb?.data ?? null,
      thumb_mime: thumb?.mimeType ?? null,
    });
    if (error) console.error("History save failed:", error.message);
  }

  async function isAdmin() {
    const { data } = await admin
      .schema("users")
      .from("profiles")
      .select("app_role")
      .eq("id", authenticatedUser.id)
      .maybeSingle();
    return data?.app_role === "admin";
  }

  async function readGoogleApiKey() {
    const { data, error } = await admin.rpc("image_generation_read_google_api_key");
    if (error) throw new Error(error.message);
    return data ? String(data) : "";
  }

  if (action === "settings_status") {
    const { data, error } = await admin.rpc("image_generation_google_key_configured");
    if (error) return errorResponse(error.message, 500);
    const { data: openai } = await admin.rpc("image_generation_openai_key_configured");
    return jsonResponse({ configured: Boolean(data), openai_configured: Boolean(openai) });
  }

  if (action === "save_google_api_key") {
    if (!(await isAdmin())) return errorResponse("Forbidden", 403);
    const apiKey = String(body.apiKey ?? "").trim();
    if (!apiKey || apiKey.length < 20) return errorResponse("Ungültiger API-Key", 400);
    const { error } = await admin.rpc("image_generation_upsert_google_api_key", {
      p_api_key: apiKey,
    });
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ ok: true, configured: true });
  }

  if (action === "save_openai_api_key") {
    if (!(await isAdmin())) return errorResponse("Forbidden", 403);
    const apiKey = String(body.apiKey ?? "").trim();
    if (!apiKey || apiKey.length < 20) return errorResponse("Ungültiger API-Key", 400);
    const { error } = await admin.rpc("image_generation_upsert_openai_api_key", { p_api_key: apiKey });
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ ok: true, openai_configured: true });
  }

  if (action === "get_history") {
    const requestedLimit = Number(body.limit ?? 50);
    const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 50, 1), 100);
    const adminUser = await isAdmin();
    let query = admin
      .from("image_gen_history")
      .select("id,user_id,user_name,user_email,prompt,model_id,model_label,aspect,style_id,mime_type,created_at,cost_usd")
      .order("created_at", { ascending: false })
      .limit(limit);
    // Verlauf zeigt die Bilder aller Nutzer; loeschen darf nur, wer es erzeugt hat, oder ein Admin.
    const { data, error } = await query;
    if (error) return errorResponse(error.message, 500);
    const rows = data || [];
    const userIds = [...new Set(rows.map((r: { user_id: string }) => r.user_id).filter(Boolean))];
    let avatars: Record<string, string | null> = {};
    if (userIds.length) {
      const { data: profiles } = await admin.schema("users").from("profiles").select("id,avatar_url").in("id", userIds);
      avatars = Object.fromEntries((profiles || []).map((p: { id: string; avatar_url: string | null }) => [p.id, p.avatar_url]));
    }
    // Altbestand nebenbei in kleinen Paketen umziehen (Free-Plan, Festplattendurchsatz).
    try { (globalThis as any).EdgeRuntime?.waitUntil(altbestandKomprimieren(4).then((r) => { if (r.fehler.length) console.error("Komprimieren:", r.fehler.join("; ")); })); } catch { /* ohne Hintergrund */ }
    return jsonResponse({ history: rows.map((r: { user_id: string }) => ({ ...r, user_avatar_url: avatars[r.user_id] ?? null, darf_loeschen: adminUser || r.user_id === authenticatedUser.id })) });
  }

  if (action === "get_history_image") {
    const itemId = String(body.id ?? "");
    if (!itemId) return errorResponse("id required", 400);
    // variant "thumb": kleine Vorschau aus der Datenbank, "original": volle Qualitaet aus dem Storage.
    const variant = body.variant === "original" ? "original" : "thumb";
    const { data, error } = await admin
      .from("image_gen_history")
      .select(variant === "thumb" ? "thumb_data,thumb_mime,storage_path,mime_type" : "storage_path,mime_type,image_data")
      .eq("id", itemId)
      .maybeSingle();
    if (error) return errorResponse(error.message, 500);
    if (!data) return errorResponse("Bild nicht gefunden.", 404);
    const row = data as Record<string, string | null>;
    if (variant === "thumb" && row.thumb_data) return jsonResponse({ image: { image_data: row.thumb_data, mime_type: row.thumb_mime || "image/webp" } });
    if (row.storage_path) {
      const endung = row.storage_path.split(".").pop() || "png";
      const { data: signed, error: signError } = await admin.storage.from(VERLAUF_BUCKET)
        .createSignedUrl(row.storage_path, 600, variant === "original" ? { download: `bild-${itemId.slice(0, 8)}.${endung}` } : undefined);
      if (signError || !signed?.signedUrl) return errorResponse(signError?.message || "Bild nicht gefunden.", 404);
      return jsonResponse({ image: { url: signed.signedUrl, mime_type: row.mime_type || "image/png" } });
    }
    if (variant === "thumb") {
      const { data: alt } = await admin.from("image_gen_history").select("image_data,mime_type").eq("id", itemId).maybeSingle();
      if (alt?.image_data) return jsonResponse({ image: alt });
      return errorResponse("Bild nicht gefunden.", 404);
    }
    if (!row.image_data) return errorResponse("Bild nicht gefunden.", 404);
    return jsonResponse({ image: { image_data: row.image_data, mime_type: row.mime_type || "image/png" } });
  }

  if (action === "delete_history_item") {
    const itemId = String(body.id ?? "");
    if (!itemId) return errorResponse("id required", 400);
    const adminUser = await isAdmin();
    let query = admin.from("image_gen_history").delete().eq("id", itemId);
    if (!adminUser) query = query.eq("user_id", authenticatedUser.id);
    const { data: geloescht, error } = await query.select("storage_path");
    if (error) return errorResponse(error.message, 500);
    if (!geloescht?.length) return errorResponse("Nur eigene Bilder können gelöscht werden.", 403);
    const pfade = geloescht.map((z: { storage_path: string | null }) => z.storage_path).filter(Boolean) as string[];
    if (pfade.length) await admin.storage.from(VERLAUF_BUCKET).remove(pfade);
    return jsonResponse({ ok: true });
  }

  if (action === "verlauf_komprimieren") {
    if (!serviceMode && !(await isAdmin())) return errorResponse("Nur für Admins", 403);
    return jsonResponse(await altbestandKomprimieren(Math.min(Math.max(Number(body.limit) || 10, 1), 25)));
  }

  if (action === "improve_style_prompt") {
    const stylePrompt = String(body.stylePrompt ?? "").trim().slice(0, 6000);
    if (stylePrompt.length < 5) return errorResponse("Stilidee ist zu kurz.", 400);
    let apiKey = "";
    try {
      apiKey = await readGoogleApiKey();
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "API-Key konnte nicht gelesen werden.", 500);
    }
    if (!apiKey) return errorResponse("Google API-Key nicht hinterlegt.", 503);

    const improveStartedAt = Date.now();
    const improveResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Du optimierst deutsche Systemvorgaben für KI-Bildgenerierung. Bewahre die kreative Absicht. Korrigiere Rechtschreibung und strukturiere präzise nach Bildmedium, Farbwelt, Licht, Komposition, Material/Textur, Stimmung und Ausschlüssen. Erfinde keine Marken oder Motive. Antworte ausschließlich mit der fertigen Stilvorgabe, ohne Einleitung oder Markdown-Codeblock.",
            }],
          },
          contents: [{ role: "user", parts: [{ text: stylePrompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 1200 },
        }),
      },
    );
    const improveText = await improveResponse.text();
    let improveParsed: Record<string, any> = {};
    try { improveParsed = JSON.parse(improveText); } catch { /* provider returned non-JSON */ }
    await logUsage("improve_style_prompt", "gemini-2.5-flash", improveParsed, improveResponse.ok, improveStartedAt, 0, improveResponse.ok ? undefined : `http_${improveResponse.status}`);
    if (!improveResponse.ok) {
      try {
        return errorResponse(improveParsed?.error?.message || "Stilvorgabe konnte nicht verbessert werden.", improveResponse.status);
      } catch {
        return errorResponse("Stilvorgabe konnte nicht verbessert werden.", improveResponse.status);
      }
    }
    try {
      const parsed = JSON.parse(improveText);
      const improvedPrompt = parsed?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text || "")
        .join("\n")
        .trim()
        .replace(/^```(?:text)?\s*/i, "")
        .replace(/\s*```$/, "");
      if (!improvedPrompt) return errorResponse("Keine Verbesserung erhalten.", 502);
      return jsonResponse({ improvedPrompt });
    } catch {
      return errorResponse("Ungültige Antwort des KI-Modells.", 502);
    }
  }

  if (action === "check_style_conflicts") {
    const promptText = String(body.promptText ?? "").trim().slice(0, 6000);
    const stylePrompt = String(body.stylePrompt ?? "").trim().slice(0, 16000);
    if (!promptText || !stylePrompt) return jsonResponse({ conflicts: [] });
    let apiKey = "";
    try { apiKey = await readGoogleApiKey(); } catch { /* handled below */ }
    if (!apiKey) return errorResponse("Google API-Key nicht hinterlegt.", 503);
    const checkStartedAt = Date.now();
    const checkRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: CONFLICT_CHECK_INSTRUCTION }] },
          contents: [{ role: "user", parts: [{ text: `STILVORGABE:\n${stylePrompt}\n\nBILDAUFTRAG:\n${promptText}` }] }],
          generationConfig: {
            temperature: 0,
            thinkingConfig: { thinkingBudget: 0 },
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                conflicts: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: { angabe: { type: "STRING" }, stil: { type: "STRING" } },
                    required: ["angabe", "stil"],
                  },
                },
              },
              required: ["conflicts"],
            },
          },
        }),
      },
    );
    const checkText = await checkRes.text();
    let checkParsed: Record<string, any> = {};
    try { checkParsed = JSON.parse(checkText); } catch { /* ignore */ }
    await logUsage("style_conflict_check", "gemini-2.5-flash", checkParsed, checkRes.ok, checkStartedAt, 0, checkRes.ok ? undefined : `http_${checkRes.status}`);
    if (!checkRes.ok) return jsonResponse({ conflicts: [], checked: false });
    let result: Record<string, unknown> = {};
    try { result = JSON.parse(checkParsed?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}"); } catch { /* ignore */ }
    const conflicts = (Array.isArray(result.conflicts) ? result.conflicts : [])
      .map((item) => ({ angabe: String((item as Record<string, unknown>)?.angabe ?? "").slice(0, 120), stil: String((item as Record<string, unknown>)?.stil ?? "").slice(0, 160) }))
      .filter((item) => item.angabe && item.stil)
      .slice(0, 5);
    return jsonResponse({ conflicts, checked: true });
  }

  // EU AI Act Art. 50: koennte das Bild fuer ein echtes Foto gehalten werden?
  const fotorealPruefen = async (bild: { data: string; mimeType: string }) => {
      const frage = [
        "Du prüfst ein KI-generiertes Bild für die Kennzeichnungspflicht nach EU AI Act. Antworte nur mit JSON.",
        "fotorealistisch: true, wenn ein Betrachter das Bild für ein echtes Foto halten könnte (Fotografie, Produktfoto, Porträt, realistische Szene, auch mit Text oder Logo).",
        "false bei klar erkennbarer Illustration, Grafik, Icon, Comic, 3D-Render im Spielzeugstil, Diagramm oder Malerei.",
        "grund: ein kurzer deutscher Satz.",
      ].join("\n");
      let urteil: Record<string, unknown> | null = null;
      let modell = "gemini-2.5-flash-lite";
      let googleKey = "";
      try { googleKey = await readGoogleApiKey(); } catch { /* Ersatz unten */ }
      if (googleKey) {
        const start = Date.now();
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(googleKey)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: frage }, { inlineData: bild }] }],
            generationConfig: {
              temperature: 0, responseMimeType: "application/json",
              responseSchema: { type: "OBJECT", properties: { fotorealistisch: { type: "BOOLEAN" }, grund: { type: "STRING" } }, required: ["fotorealistisch", "grund"] },
            },
          }),
          signal: AbortSignal.timeout(30_000),
        }).catch(() => null);
        const roh = res ? await res.json().catch(() => ({})) as Record<string, any> : {};
        if (res) await logUsage("ki_kennzeichen", "gemini-2.5-flash-lite", roh, res.ok, start);
        try { if (res?.ok) urteil = JSON.parse(roh?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""); } catch { /* Ersatz */ }
      }
      if (!urteil || typeof urteil.fotorealistisch !== "boolean") {
        urteil = null;
        const { data: pplxKey } = await admin.schema("shared").rpc("get_api_key", { p_key_name: "perplexity_api_key" });
        if (pplxKey) {
          try {
            const antwort = await fetch("https://api.perplexity.ai/v1/responses", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${pplxKey}` },
              body: JSON.stringify({
                model: "openai/gpt-5.4", max_output_tokens: 300,
                input: [{ role: "user", content: [
                  { type: "input_text", text: `${frage}\n\nAntworte nur mit JSON: {"fotorealistisch": boolean, "grund": string}` },
                  { type: "input_image", image_url: `data:${bild.mimeType};base64,${bild.data}` },
                ] }],
              }),
              signal: AbortSignal.timeout(40_000),
            });
            const roh = await antwort.json().catch(() => null) as Record<string, any> | null;
            const text = (Array.isArray(roh?.output) ? roh!.output : []).flatMap((o: any) => Array.isArray(o?.content) ? o.content : []).map((t: any) => typeof t?.text === "string" ? t.text : "").join("");
            const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
            const gelesen = antwort.ok && json ? JSON.parse(json) : null;
            if (gelesen && typeof gelesen.fotorealistisch === "boolean") { urteil = gelesen; modell = "openai/gpt-5.4"; }
          } catch { /* ungeprueft */ }
        }
      }
      return urteil ? { ...urteil, modell } as Record<string, unknown> : null;
  };

  if (action === "ki_kennzeichen_pruefen") {
    let bild;
    try { bild = readReference(body, "imageData", "mimeType"); } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Bild ist ungültig.", 400);
    }
    if (!bild) return errorResponse("Bild fehlt", 400);
    const urteil = await fotorealPruefen(bild);
    if (!urteil) return jsonResponse({ geprueft: false, fotorealistisch: false, grund: "Prüfung nicht erreichbar" });
    return jsonResponse({ geprueft: true, fotorealistisch: urteil.fotorealistisch === true, grund: String(urteil.grund ?? "").slice(0, 200), modell: urteil.modell });
  }

  // Rueckwirkend: alte Verlaufsbilder pruefen und fotorealistische kennzeichnen.
  // Nur per Betriebs-Secret, in kleinen Paketen (Free-Plan, Festplattendurchsatz).
  if (action === "ki_kennzeichen_nachziehen") {
    const paket = Math.max(1, Math.min(8, Number(body.limit) || 4));
    const { data: zeilen, error: lesefehler } = await admin.from("image_gen_history")
      .select("id, style_id, image_data, mime_type").is("ki_kennzeichen", null).order("created_at", { ascending: true }).limit(paket);
    if (lesefehler) return errorResponse(lesefehler.message, 500);
    const ergebnisse: Record<string, unknown>[] = [];
    for (const z of zeilen || []) {
      const mime = String(z.mime_type || "image/png");
      const daten = String(z.image_data || "");
      let kenn: Record<string, unknown>;
      if (/photo|foto|dslr|realist|portr[aä]t|team/i.test(String(z.style_id || ""))) kenn = { an: true, quelle: "Bildstil", grund: `Stil ${z.style_id}` };
      else {
        const u = daten ? await fotorealPruefen({ data: daten, mimeType: mime }).catch(() => null) : null;
        kenn = u ? { an: u.fotorealistisch === true, quelle: "KI-Prüfung", grund: String(u.grund ?? "").slice(0, 200) } : { an: false, quelle: "ungeprüft", grund: "Prüfung nicht erreichbar" };
      }
      const update: Record<string, unknown> = { ki_kennzeichen: kenn };
      if (kenn.an && daten && body.ohne_bild !== true) {
        try {
          const img = await Image.decode(Uint8Array.from(atob(daten), (c) => c.charCodeAt(0)));
          const kurz = Math.min(img.width, img.height);
          const h = Math.max(20, Math.round(kurz * 0.042));
          const rand = Math.round(kurz * 0.03);
          const plakette = (await Image.decode(Uint8Array.from(atob(KI_PLAKETTE_PNG), (c) => c.charCodeAt(0)))).resize(Image.RESIZE_AUTO, h);
          img.composite(plakette, rand, img.height - rand - h);
          const roh = mime === "image/png" ? await img.encode(1) : await img.encodeJPEG(90);
          let bin = "";
          for (let i = 0; i < roh.length; i += 0x8000) bin += String.fromCharCode(...roh.subarray(i, i + 0x8000));
          update.image_data = btoa(bin);
          update.mime_type = mime === "image/png" ? "image/png" : "image/jpeg";
        } catch (e) {
          kenn.an = false; kenn.quelle = "fehler"; kenn.grund = e instanceof Error ? e.message.slice(0, 120) : "Bild unlesbar";
        }
      }
      const { error: schreibfehler } = await admin.from("image_gen_history").update(update).eq("id", z.id);
      ergebnisse.push({ id: z.id, ...kenn, gespeichert: !schreibfehler });
    }
    const { count } = await admin.from("image_gen_history").select("id", { count: "exact", head: true }).is("ki_kennzeichen", null);
    return jsonResponse({ bearbeitet: ergebnisse, offen: count ?? null });
  }

  if (action === "finalize_image") {
    // ROOTS-CI-Prüfung des Rohbilds (vor Logo-Einsatz) mit günstigem Flash-Lite-Modell, danach Verlaufseintrag.
    let rawImage;
    let finalImage;
    try {
      rawImage = readReference(body, "rawImageData", "rawMimeType");
      finalImage = readReference(body, "finalImageData", "finalMimeType");
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Bild ist ungültig.", 400);
    }
    if (!rawImage || !finalImage) return errorResponse("Bild fehlt", 400);
    const rootsLogoStyle = body.rootsLogo === true;
    const nurSpeichern = body.nurSpeichern === true;
    let apiKey = "";
    if (!nurSpeichern) try { apiKey = await readGoogleApiKey(); } catch { /* Ersatzmodelle unten */ }

    const checkPrompt = [
      "Du prüfst ein KI-generiertes Bild gegen die ROOTS-Corporate-Identity. Antworte nur mit JSON.",
      "roots_mark: true, wenn irgendwo im Bild das Wort ROOTS (auch RCOTS, R∞TS, ähnliche Schreibweisen), ein ROOTS-Logo, ein Unendlich-Zeichen als Logo oder eine Nachahmung davon zu sehen ist.",
      "corner_clear: immer true. foreign_logo: immer false. Logos und Namen anderer Marken sind erlaubt und kein Verstoß.",
      "reason: ein kurzer deutscher Satz.",
    ].join("\n");
    const checkStartedAt = Date.now();
    const checkRes = nurSpeichern ? new Response("{}", { status: 200 }) : !apiKey ? new Response("{}", { status: 503 }) : await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: checkPrompt }, { inlineData: rawImage }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                roots_mark: { type: "BOOLEAN" },
                corner_clear: { type: "BOOLEAN" },
                foreign_logo: { type: "BOOLEAN" },
                reason: { type: "STRING" },
              },
              required: ["roots_mark", "corner_clear", "foreign_logo", "reason"],
            },
          },
        }),
      },
    );
    const checkText = await checkRes.text();
    let checkParsed: Record<string, any> = {};
    try { checkParsed = JSON.parse(checkText); } catch { /* ignore */ }
    if (!nurSpeichern) await logUsage("ci_check", "gemini-2.5-flash-lite", checkParsed, checkRes.ok, checkStartedAt);
    let verdict: Record<string, unknown> | null = null;
    try { verdict = JSON.parse(checkParsed?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""); } catch { /* ignore */ }
    if (!checkRes.ok) verdict = null;
    // Gemini nicht verfuegbar (z. B. HTTP 402, Google-Konto ohne Guthaben):
    // dieselbe Pruefung mit GPT-5.4 und Claude Sonnet ueber Perplexity.
    let pruefModell = "gemini-2.5-flash-lite";
    const ausfaelle: string[] = [];
    if (nurSpeichern) { verdict = { roots_mark: false, reason: "ohne CI-Prüfung gespeichert" }; pruefModell = "keins"; }
    if (!verdict || typeof verdict.roots_mark !== "boolean") {
      verdict = null;
      ausfaelle.push(!apiKey ? "Gemini: kein Google-Schlüssel" : guthabenFehler("google", checkRes.status, checkText) ? `Gemini: kein Guthaben (HTTP ${checkRes.status})` : `Gemini: HTTP ${checkRes.status}`);
      const { data: pplxKey } = await admin.schema("shared").rpc("get_api_key", { p_key_name: "perplexity_api_key" });
      for (const ersatz of ["openai/gpt-5.4", "anthropic/claude-sonnet-5-5"]) {
        if (!pplxKey || verdict) break;
        try {
          const antwort = await fetch("https://api.perplexity.ai/v1/responses", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${pplxKey}` },
            body: JSON.stringify({
              model: ersatz, max_output_tokens: 600,
              input: [{ role: "user", content: [
                { type: "input_text", text: `${checkPrompt}\n\nAntworte nur mit JSON: {"roots_mark": boolean, "corner_clear": boolean, "foreign_logo": boolean, "reason": string}` },
                { type: "input_image", image_url: `data:${rawImage.mimeType};base64,${rawImage.data}` },
              ] }],
            }),
            signal: AbortSignal.timeout(40_000),
          });
          const roh = await antwort.json().catch(() => null) as Record<string, any> | null;
          if (!antwort.ok) {
            ausfaelle.push(`${ersatz.split("/").pop()}: ${guthabenFehler("perplexity", antwort.status, JSON.stringify(roh || {})) ? "kein Perplexity-Guthaben" : "HTTP " + antwort.status} (HTTP ${antwort.status})`);
          }
          const textTeile: string[] = [];
          for (const item of Array.isArray(roh?.output) ? roh!.output : []) {
            for (const teil of Array.isArray(item?.content) ? item.content : []) if (typeof teil?.text === "string") textTeile.push(teil.text);
          }
          const text = textTeile.join("");
          const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
          const gelesen = antwort.ok && json ? JSON.parse(json) : null;
          if (gelesen && typeof gelesen.roots_mark === "boolean") { verdict = gelesen; pruefModell = ersatz; }
        } catch { /* naechstes Modell */ }
      }
    }
    // Keine Pruefung erreichbar: Bild trotzdem ausliefern und als ungeprueft
    // kennzeichnen, statt es zu verwerfen.
    if (!verdict) verdict = { roots_mark: false, reason: `CI-Prüfung nicht möglich (${ausfaelle.join("; ") || "keine Antwort"}), Bild ungeprüft übernommen`, ungeprueft: true };
    verdict.pruefmodell = pruefModell;
    // Verstoß ist nur ein vom Modell gezeichnetes ROOTS-Zeichen; Fremdmarken sind erlaubt.
    const ok = verdict.roots_mark === false;
    const totalCost = clientCost(body.generationCostUsd) + costFromUsage("gemini-2.5-flash-lite", checkParsed);

    if (ok) {
      const { data: profile } = await admin.schema("users").from("profiles").select("full_name").eq("id", authenticatedUser.id).maybeSingle();
      let original = null as null | { data: string; mimeType: string };
      let vorschau = null as null | { data: string; mimeType: string };
      try { original = readReference(body, "originalImageData", "originalMimeType"); } catch { original = null; }
      try { vorschau = readReference(body, "thumbData", "thumbMimeType"); } catch { vorschau = null; }
      await verlaufSpeichern({
        user_id: authenticatedUser.id,
        user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
        user_email: authenticatedUser.email || "",
        prompt: String(body.promptText ?? "").slice(0, 6000),
        model_id: String(body.modelId ?? "").slice(0, 100),
        model_label: String(body.modelLabel ?? "").slice(0, 100),
        aspect: ALLOWED_ASPECTS.has(String(body.aspect)) ? String(body.aspect) : "1:1",
        style_id: String(body.styleId ?? "").slice(0, 100) || null,
        cost_usd: Number(totalCost.toFixed(4)),
        ...(typeof body.kiKennzeichen === "boolean" ? { ki_kennzeichen: { an: body.kiKennzeichen, quelle: "Bildstil-Einstellung", grund: "" } } : {}),
      }, original || finalImage, vorschau);
    }
    return jsonResponse({ ok, checked: true, ...verdict, costUsd: totalCost });
  }

  if (action !== "generate_image") return errorResponse("Unknown action", 400);

  const modelId = String(body.modelId ?? "");
  const modelLabel = String(body.modelLabel ?? modelId).slice(0, 100);
  const promptText = String(body.promptText ?? "").trim().slice(0, 6000);
  const stylePrompt = String(body.stylePrompt ?? "").trim().slice(0, 16000);
  const styleId = String(body.styleId ?? "").slice(0, 100);
  const requestedAspect = String(body.aspect ?? "1:1");
  const aspect = ALLOWED_ASPECTS.has(requestedAspect) ? requestedAspect : "1:1";
  const requestedLogoPlacement = String(body.logoPlacement ?? "bottom-right");
  const logoPlacement = LOGO_PLACEMENTS[requestedLogoPlacement] ? requestedLogoPlacement : "bottom-right";

  if (!ALLOWED_MODELS.has(modelId)) return errorResponse(`Modell '${modelId}' nicht erlaubt`, 400);
  if (!promptText) return errorResponse("Prompt fehlt", 400);

  let styleReference;
  let logoReference;
  const inputImages: Array<{ data: string; mimeType: string }> = [];
  const seriesReferences: Array<{ data: string; mimeType: string }> = [];
  try {
    styleReference = readReference(body, "styleReferenceData", "styleReferenceMimeType")
      || readReference(body, "refImageData", "refImageMimeType");
    logoReference = readReference(body, "logoReferenceData", "logoReferenceMimeType");
    const rawInputs = Array.isArray(body.inputImages) ? body.inputImages.slice(0, 2) : [];
    for (const item of rawInputs) {
      const ref = readReference((item ?? {}) as Record<string, unknown>, "data", "mimeType");
      if (ref) inputImages.push(ref);
    }
    const rawSeries = Array.isArray(body.seriesReferences) ? body.seriesReferences.slice(0, 3) : [];
    for (const item of rawSeries) {
      const ref = readReference((item ?? {}) as Record<string, unknown>, "data", "mimeType");
      if (ref) seriesReferences.push(ref);
    }
    for (const asset of await loadAssets(body.inputImagePaths, 2 - inputImages.length)) inputImages.push(asset);
    // Kleidungsreferenz kommt immer nach Person und Hintergrund, damit sie im Prompt stabil Image 3 heißt.
    const clothingRef = readReference((body.clothingImage ?? {}) as Record<string, unknown>, "data", "mimeType");
    if (clothingRef && inputImages.length < 3) inputImages.push(clothingRef);
    for (const asset of await loadAssets(body.seriesRefPaths, 3 - seriesReferences.length)) seriesReferences.push(asset);
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Referenzbild ist ungültig.", 400);
  }

  if (istOpenaiBildModell(modelId)) {
    // GPT Image: gleicher Auftrag und dieselben Referenzen, Antwort im Format von Google,
    // damit Oberflaeche, Verlauf und Kostenanzeige unveraendert bleiben.
    const openaiKey = (await admin.schema("shared").rpc("get_api_key", { p_key_name: "signal_layer_openai_api_key" })).data
      || (await admin.schema("shared").rpc("get_api_key", { p_key_name: "wissenshub_openai_api_key" })).data;
    if (!openaiKey) return errorResponse("OpenAI-Schlüssel fehlt im Vault.", 503);
    const bilder = [
      ...inputImages.map((b, i) => ({ ...b, label: `Eingabebild ${i + 1} (Image ${i + 1} im Auftrag)` })),
      ...seriesReferences.map((b, i) => ({ ...b, label: `Serienreferenz ${i + 1}: freigegebenes Beispiel dieser Bildserie, Qualität und Bildsprache übernehmen, keine Motive` })),
      ...(styleReference ? [{ ...styleReference, label: "Stilreferenz: nur die visuelle Bildsprache übernehmen" }] : []),
      ...(logoReference ? [{ ...logoReference, label: `Logo: originalgetreu ${LOGO_PLACEMENTS[logoPlacement]} einbetten` }] : []),
    ];
    const start = Date.now();
    const ergebnis = await openaiBild({
      apiKey: String(openaiKey), modell: modelId, aspect, auftrag: promptText, bilder,
      anweisung: buildSystemInstruction(stylePrompt, Boolean(styleReference), Boolean(logoReference), logoPlacement,
        inputImages.length, seriesReferences.length, body.styleStrict === true, readStyleConflicts(body.styleConflicts)),
    });
    const nutzung = ergebnis.nutzung || {};
    const parsedResponse: Record<string, any> = {
      candidates: ergebnis.ok ? [{ content: { parts: [{ inlineData: { data: ergebnis.data, mimeType: ergebnis.mime } }] } }] : undefined,
      usageMetadata: { promptTokenCount: Number(nutzung.input_tokens || 0), candidatesTokenCount: Number(nutzung.output_tokens || 0) },
      _openaiUsage: nutzung,
    };
    await logUsage("generate_image", modelId, parsedResponse, ergebnis.ok, start, ergebnis.ok ? 1 : 0, ergebnis.ok ? undefined : `http_${ergebnis.status}`);
    if (!ergebnis.ok) {
      const guthaben = guthabenFehler("openai", ergebnis.status, ergebnis.fehler);
      if (guthaben) return errorResponse(guthaben, 402);
      return errorResponse(`OpenAI: ${ergebnis.fehler}`, ergebnis.status === 429 ? 429 : 502);
    }
    const kosten = costFromUsage(modelId, parsedResponse);
    const previewPath = String(body.previewPath ?? "");
    if (serviceMode && /^previews\/[a-z0-9-]+\/[1-4]\.(png|jpg)$/.test(previewPath)) {
      const bytes = Uint8Array.from(atob(ergebnis.data), (c) => c.charCodeAt(0));
      const { error: uploadError } = await admin.storage.from("image-tool-previews").upload(previewPath, bytes, { contentType: ergebnis.mime, upsert: true });
      return jsonResponse({ ok: !uploadError, path: previewPath, error: uploadError?.message || null, costUsd: kosten });
    }
    if (body.deferHistory !== true && !serviceMode) {
      const { data: profile } = await admin.schema("users").from("profiles").select("full_name").eq("id", authenticatedUser.id).maybeSingle();
      await verlaufSpeichern({
        user_id: authenticatedUser.id, user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
        user_email: authenticatedUser.email || "", prompt: promptText, model_id: modelId, model_label: modelLabel, aspect,
        style_id: styleId || null,
        cost_usd: Number((clientCost(body.priorCostUsd) + kosten).toFixed(4)),
      }, { data: ergebnis.data, mimeType: ergebnis.mime }, null);
    }
    parsedResponse._costUsd = kosten;
    delete parsedResponse._openaiUsage;
    return jsonResponse(parsedResponse);
  }

  let apiKey = "";
  try {
    apiKey = await readGoogleApiKey();
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "API-Key konnte nicht gelesen werden.", 500);
  }
  if (!apiKey) return errorResponse("Google API-Key nicht hinterlegt — bitte in KI-Einstellungen speichern", 503);

  const parts: Array<Record<string, unknown>> = [{ text: `BILDAUFTRAG:\n${promptText}` }];
  inputImages.forEach((image, index) => {
    parts.push({ text: `Image ${index + 1}:` });
    parts.push({ inlineData: image });
  });
  seriesReferences.forEach((image, index) => {
    parts.push({ text: `SERIENREFERENZ ${index + 1}:` });
    parts.push({ inlineData: image });
  });
  if (styleReference) {
    parts.push({ text: "STILREFERENZ (nur visuelle Bildsprache übernehmen):" });
    parts.push({ inlineData: styleReference });
  }
  if (logoReference) {
    parts.push({ text: `LOGOREFERENZ (originalgetreu ${LOGO_PLACEMENTS[logoPlacement]} einbetten):` });
    parts.push({ inlineData: logoReference });
  }

  const generationStartedAt = Date.now();
  const googleRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: buildSystemInstruction(
              stylePrompt,
              Boolean(styleReference),
              Boolean(logoReference),
              logoPlacement,
              inputImages.length,
              seriesReferences.length,
              body.styleStrict === true,
              readStyleConflicts(body.styleConflicts),
            ),
          }],
        },
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: aspect },
        },
      }),
    },
  );

  const responseText = await googleRes.text();
  let parsedResponse: Record<string, any> = {};
  try { parsedResponse = JSON.parse(responseText); } catch { /* provider returned non-JSON */ }
  const generatedImageCount = parsedResponse?.candidates?.[0]?.content?.parts?.filter(
    (part: { inlineData?: { data?: string } }) => Boolean(part.inlineData?.data),
  ).length || 0;
  await logUsage("generate_image", modelId, parsedResponse, googleRes.ok, generationStartedAt, generatedImageCount, googleRes.ok ? undefined : `http_${googleRes.status}`);
  if (googleRes.ok) {
    try {
      const imagePart = parsedResponse?.candidates?.[0]?.content?.parts?.find(
        (part: { inlineData?: { data?: string } }) => part.inlineData?.data,
      ) as { inlineData: { data: string; mimeType?: string } } | undefined;

      // Stilvorschau: Bild in den Storage legen, Antwort klein halten.
      const previewPath = String(body.previewPath ?? "");
      if (serviceMode && imagePart?.inlineData?.data && /^previews\/[a-z0-9-]+\/[1-4]\.(png|jpg)$/.test(previewPath)) {
        const bytes = Uint8Array.from(atob(imagePart.inlineData.data), (c) => c.charCodeAt(0));
        const { error: uploadError } = await admin.storage.from("image-tool-previews")
          .upload(previewPath, bytes, { contentType: imagePart.inlineData.mimeType || "image/png", upsert: true });
        return jsonResponse({ ok: !uploadError, path: previewPath, error: uploadError?.message || null, costUsd: costFromUsage(modelId, parsedResponse) });
      }
      if (imagePart?.inlineData?.data && body.deferHistory !== true && !serviceMode) {
        const { data: profile } = await admin
          .schema("users")
          .from("profiles")
          .select("full_name")
          .eq("id", authenticatedUser.id)
          .maybeSingle();
        await verlaufSpeichern({
          user_id: authenticatedUser.id,
          user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
          user_email: authenticatedUser.email || "",
          prompt: promptText,
          model_id: modelId,
          model_label: modelLabel,
          aspect,
          style_id: styleId || null,
          cost_usd: Number((clientCost(body.priorCostUsd) + costFromUsage(modelId, parsedResponse)).toFixed(4)),
        }, { data: imagePart.inlineData.data, mimeType: imagePart.inlineData.mimeType || "image/png" }, null);
      }
    } catch (error) {
      console.error("History response parsing failed:", error);
    }
  }

  if (googleRes.ok && parsedResponse?.candidates) {
    parsedResponse._costUsd = costFromUsage(modelId, parsedResponse);
    return jsonResponse(parsedResponse);
  }
  const googleGuthaben = guthabenFehler("google", googleRes.status, responseText);
  if (googleGuthaben) return errorResponse(googleGuthaben, 402);
  return new Response(responseText, {
    status: googleRes.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  try {
    return await handleRequest(req);
  } catch (error) {
    console.error("Unhandled image-generation error:", error);
    return errorResponse(error instanceof Error ? error.message : "Interner Fehler", 500);
  }
});
