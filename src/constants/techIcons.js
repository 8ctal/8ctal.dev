// Fake-3D technology tiles shown floating around the front project in the
// hero orbit (components/orbit/TechFloaters.tsx). The pictures in
// public/images/tech3d/ are rendered offline with three.js from the brand
// paths in the `simple-icons` package (CC0 data), all with the same camera,
// lighting and tile, so they read as one set. AWS has no simple-icons entry,
// so its tile carries the name set in Mona Sans instead of an invented logo.
//
// Keys are the exact `technologies` strings used in constants/index.js; one
// picture per real technology, so the spelling variants share a slug.
// "Redis - Upstash" shows Upstash (the hosted service the project used),
// "NeonDB - PostgreSQL" shows Neon, "Auth - Clerk" shows Clerk.

const tile = (slug, label) => ({ slug, label, src: `/images/tech3d/${slug}.webp` });

const NEXT = tile("nextjs", "Next.js");
const SPRING = tile("spring", "Spring Boot");
const TS = tile("typescript", "TypeScript");
const GEMINI = tile("googlegemini", "Gemini");
const MCP = tile("modelcontextprotocol", "MCP");

export const techIcons = {
    NextJS: NEXT,
    "Next.js": NEXT,
    PostgreSQL: tile("postgresql", "PostgreSQL"),
    FastAPI: tile("fastapi", "FastAPI"),
    IonosCloud: tile("ionos", "IONOS Cloud"),
    ShadCN: tile("shadcn", "shadcn/ui"),
    ThreeJS: tile("threejs", "Three.js"),
    GSap: tile("gsap", "GSAP"),
    Flutter: tile("flutter", "Flutter"),
    Firebase: tile("firebase", "Firebase"),
    "MapBox SDK": tile("mapbox", "Mapbox"),
    StreamLit: tile("streamlit", "Streamlit"),
    Python: tile("python", "Python"),
    Cloudflare: tile("cloudflare", "Cloudflare"),
    Supabase: tile("supabase", "Supabase"),
    Angular: tile("angular", "Angular"),
    "Spring Boot": SPRING,
    "Java Spring Boot": SPRING,
    Docker: tile("docker", "Docker"),
    AWS: tile("aws", "AWS"),
    "Redis - Upstash": tile("upstash", "Upstash"),
    "NeonDB - PostgreSQL": tile("neon", "Neon"),
    Expo: tile("expo", "Expo"),
    "Auth - Clerk": tile("clerk", "Clerk"),
    "React JS": tile("react", "React"),
    // Same React logo; the tile's label (on hover/focus on desktop and below
    // the tile on phones) tells them apart.
    "React Native": tile("react", "React Native"),
    MongoDB: tile("mongodb", "MongoDB"),
    "Tailwind CSS": tile("tailwindcss", "Tailwind CSS"),
    Typescript: TS,
    TypeScript: TS,
    "Node.js": tile("nodejs", "Node.js"),
    Tailscale: tile("tailscale", "Tailscale"),
    MySQL: tile("mysql", "MySQL"),
    // AI tooling (the AI-native development section). OpenAI has no tile:
    // simple-icons no longer carries its logo, and we don't invent logos.
    Anthropic: tile("anthropic", "Anthropic"),
    Claude: tile("claude", "Claude"),
    "Google Gemini": GEMINI,
    Gemini: GEMINI,
    Ollama: tile("ollama", "Ollama"),
    "Hugging Face": tile("huggingface", "Hugging Face"),
    "Model Context Protocol": MCP,
    MCP: MCP,
    LangChain: tile("langchain", "LangChain"),
    GitHub: tile("github", "GitHub"),
    Telegram: tile("telegram", "Telegram"),
    Odoo: tile("odoo", "Odoo"),
};

/**
 * Brand-free concept tiles in the same clay style, drawn from lucide-react's
 * line icons (ISC) in signal white on the graphite tile. Keyed by the lucide
 * icon name; `concept-<name>.webp` in public/images/tech3d/.
 */
export const conceptIcons = Object.fromEntries(
    [
        "target",
        "file-text",
        "list-checks",
        "shield",
        "lock",
        "check",
        "x",
        "settings",
        "repeat",
        "database",
        "search",
        "rocket",
        "git-merge",
        "users",
        "terminal",
    ].map((name) => [name, `/images/tech3d/concept-${name}.webp`]),
);

/**
 * The tile for a technology string. Unknown strings get `src: null`, which
 * TechFloaters draws as a plain CSS text tile in the same spirit, so a new
 * technology added to constants never breaks the orbit.
 */
export const getTechIcon = (name) =>
    techIcons[name] ?? { slug: `text-${name}`, label: name, src: null };
