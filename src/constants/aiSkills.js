// The "AI-native development" chapters (src/sections/AgenticSkills.jsx).
// Each chapter is one skill, told by a scene around the particle agent
// (components/ai/scenes/): the agent's state and the props around it carry
// the meaning, so the text is only a title and one short `line`.
// Bilingual like constants/index.js; read through useLanguage().aiSkills.
export const aiSkills = [
    {
        id: "agentic",
        state: "idle",
        es: {
            label: "Desarrollo agéntico",
            title: "Desarrollo agéntico",
            line: "Dejar de escribir cada línea y pasar a dirigir: el agente necesita una meta.",
        },
        en: {
            label: "Agentic development",
            title: "Agentic development",
            line: "Moving from writing every line to directing: an agent needs a goal.",
        },
    },
    {
        id: "literacy",
        state: "research",
        es: {
            label: "Criterio con la IA",
            title: "Criterio con la IA",
            line: "Saber qué hace bien cada modelo y elegir la herramienta correcta para cada trabajo.",
        },
        en: {
            label: "Choosing model and tool",
            title: "AI literacy & tool selection",
            line: "Knowing what each model is good at and picking the right tool for each job.",
        },
    },
    {
        id: "context",
        state: "reading",
        es: {
            label: "Ingeniería de contexto",
            title: "Ingeniería de contexto",
            line: "Darle a la IA objetivos claros, el contexto justo y criterios de éxito y de fallo.",
        },
        en: {
            label: "Context engineering",
            title: "Context engineering",
            line: "Giving the AI clear goals, just the right context, and success and failure criteria.",
        },
    },
    {
        id: "harness",
        state: "analyse",
        es: {
            label: "Harness engineering",
            title: "Harness engineering",
            line: "Rodear al modelo de herramientas, memoria, evaluaciones y un ciclo que mide cada paso.",
        },
        en: {
            label: "Harness engineering",
            title: "Harness engineering",
            line: "Wrapping the model in tools, memory, evals and a loop that measures every step.",
        },
    },
    {
        id: "delegation",
        state: "streaming",
        es: {
            label: "Delegar y orquestar",
            title: "Delegación y orquestación",
            line: "Repartir el trabajo entre agentes que avanzan en paralelo y juntar lo que devuelven.",
        },
        en: {
            label: "Delegate and orchestrate",
            title: "Agent delegation & orchestration",
            line: "Splitting work across agents that run in parallel, then merging what they return.",
        },
    },
    {
        id: "checkpoints",
        state: "asleep",
        es: {
            label: "Puntos de aprobación",
            title: "Aprobación humana",
            line: "Antes de un paso irreversible, el agente se detiene y espera a una persona.",
        },
        en: {
            label: "Approval checkpoints",
            title: "Human approval",
            line: "Before an irreversible step, the agent stops and waits for a person.",
        },
    },
    {
        id: "verification",
        state: "review",
        es: {
            label: "Verificar la salida",
            title: "Verificación y criterio",
            line: "Revisar lo que produce la IA: cazar alucinaciones, sesgos y errores antes de aceptarlo.",
        },
        en: {
            label: "Verifying output",
            title: "Output verification & judgment",
            line: "Auditing what the AI produces: catching hallucinations, bias and errors before accepting it.",
        },
    },
    {
        id: "guardrails",
        state: "error",
        es: {
            label: "Guardrails",
            title: "Guardrails",
            line: "Límites que el agente no puede cruzar: una acción peligrosa rebota antes de salir.",
        },
        en: {
            label: "Guardrails",
            title: "Guardrails",
            line: "Limits the agent cannot cross: a dangerous action bounces back before it ships.",
        },
    },
    {
        id: "automation",
        state: "thinking",
        es: {
            label: "Automatizar flujos",
            title: "Automatización de flujos",
            line: "Convertir un proceso repetido en un ciclo que el agente corre de principio a fin.",
        },
        en: {
            label: "Workflow automation",
            title: "Workflow automation",
            line: "Turning a repeated process into a loop the agent runs from start to finish.",
        },
    },
];
