import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.110.8";
import { istOpenaiBildModell, openaiBild, openaiBildKostenUsd, OPENAI_BILD_PREISE } from "./openai-bild.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const ALLOWED_MODELS = new Set([
  "gemini-3-pro-image",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image-preview",
  ...Object.keys(OPENAI_BILD_PREISE),
]);
const ALLOWED_ASPECTS = new Set(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]);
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
  if (serviceMode && action !== "generate_image") return errorResponse("Aktion nicht erlaubt", 403);
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  async function logUsage(operation: string, model: string, parsed: Record<string, any>, ok: boolean, startedAt: number, imageCount = 0, errorCode?: string) {
    const usage = parsed?.usageMetadata || {};
    const cached = Number(usage.cachedContentTokenCount || 0);
    const { error } = await admin.schema("shared").from("ai_provider_usage").insert({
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
    if (!adminUser) query = query.eq("user_id", authenticatedUser.id);
    const { data, error } = await query;
    if (error) return errorResponse(error.message, 500);
    const rows = data || [];
    const userIds = [...new Set(rows.map((r: { user_id: string }) => r.user_id).filter(Boolean))];
    let avatars: Record<string, string | null> = {};
    if (userIds.length) {
      const { data: profiles } = await admin.schema("users").from("profiles").select("id,avatar_url").in("id", userIds);
      avatars = Object.fromEntries((profiles || []).map((p: { id: string; avatar_url: string | null }) => [p.id, p.avatar_url]));
    }
    return jsonResponse({ history: rows.map((r: { user_id: string }) => ({ ...r, user_avatar_url: avatars[r.user_id] ?? null })) });
  }

  if (action === "get_history_image") {
    const itemId = String(body.id ?? "");
    if (!itemId) return errorResponse("id required", 400);
    const adminUser = await isAdmin();
    let query = admin
      .from("image_gen_history")
      .select("image_data,mime_type")
      .eq("id", itemId);
    if (!adminUser) query = query.eq("user_id", authenticatedUser.id);
    const { data, error } = await query.maybeSingle();
    if (error) return errorResponse(error.message, 500);
    if (!data?.image_data) return errorResponse("Bild nicht gefunden.", 404);
    return jsonResponse({ image: data });
  }

  if (action === "delete_history_item") {
    const itemId = String(body.id ?? "");
    if (!itemId) return errorResponse("id required", 400);
    const adminUser = await isAdmin();
    let query = admin.from("image_gen_history").delete().eq("id", itemId);
    if (!adminUser) query = query.eq("user_id", authenticatedUser.id);
    const { error } = await query;
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ ok: true });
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

  if (action === "ki_kennzeichen_pruefen") {
    // EU AI Act Art. 50: Prueft, ob ein KI-Bild fuer ein echtes Foto gehalten
    // werden koennte. Erst Gemini Flash-Lite, dann GPT-5.4 ueber Perplexity.
    let bild;
    try { bild = readReference(body, "imageData", "mimeType"); } catch (error) {
      return errorResponse(error instanceof Error ? error.message : "Bild ist ungültig.", 400);
    }
    if (!bild) return errorResponse("Bild fehlt", 400);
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
    if (!urteil) return jsonResponse({ geprueft: false, fotorealistisch: false, grund: "Prüfung nicht erreichbar" });
    return jsonResponse({ geprueft: true, fotorealistisch: urteil.fotorealistisch === true, grund: String(urteil.grund ?? "").slice(0, 200), modell });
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
      const { error: historyError } = await admin.from("image_gen_history").insert({
        user_id: authenticatedUser.id,
        user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
        user_email: authenticatedUser.email || "",
        prompt: String(body.promptText ?? "").slice(0, 6000),
        model_id: String(body.modelId ?? "").slice(0, 100),
        model_label: String(body.modelLabel ?? "").slice(0, 100),
        aspect: ALLOWED_ASPECTS.has(String(body.aspect)) ? String(body.aspect) : "1:1",
        style_id: String(body.styleId ?? "").slice(0, 100) || null,
        image_data: finalImage.data,
        mime_type: finalImage.mimeType,
        cost_usd: Number(totalCost.toFixed(4)),
      });
      if (historyError) console.error("History save failed:", historyError.message);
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
      const { error: historyError } = await admin.from("image_gen_history").insert({
        user_id: authenticatedUser.id, user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
        user_email: authenticatedUser.email || "", prompt: promptText, model_id: modelId, model_label: modelLabel, aspect,
        style_id: styleId || null, image_data: ergebnis.data, mime_type: ergebnis.mime,
        cost_usd: Number((clientCost(body.priorCostUsd) + kosten).toFixed(4)),
      });
      if (historyError) console.error("History save failed:", historyError.message);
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
        const { error: historyError } = await admin.from("image_gen_history").insert({
          user_id: authenticatedUser.id,
          user_name: profile?.full_name || authenticatedUser.email?.split("@")[0] || "Unbekannt",
          user_email: authenticatedUser.email || "",
          prompt: promptText,
          model_id: modelId,
          model_label: modelLabel,
          aspect,
          style_id: styleId || null,
          image_data: imagePart.inlineData.data,
          mime_type: imagePart.inlineData.mimeType || "image/png",
          cost_usd: Number((clientCost(body.priorCostUsd) + costFromUsage(modelId, parsedResponse)).toFixed(4)),
        });
        if (historyError) console.error("History save failed:", historyError.message);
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
