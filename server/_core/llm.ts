// Gemini-backed LLM client using Google's OpenAI-compatible endpoint.
// Keeps the small OpenAI-shaped interface the routers were written against.
import { ENV } from "./env.js";

export type Role = "system" | "user" | "assistant";

export type TextContent = { type: "text"; text: string };
export type ImageContent = {
  type: "image_url";
  image_url: { url: string; detail?: "auto" | "low" | "high" };
};
export type MessageContent = string | TextContent | ImageContent;
export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type JsonSchema = {
  type: string;
  properties?: Record<string, unknown>;
  required?: readonly string[];
  additionalProperties?: boolean;
  [key: string]: unknown;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: { name: string; strict?: boolean; schema: OutputSchema } };

export type InvokeParams = {
  messages: Message[];
  model?: string;
  maxTokens?: number;
  response_format?: ResponseFormat;
};

export type InvokeResult = {
  choices: Array<{ index: number; message: { role: "assistant"; content: string } }>;
};

const GEMINI_OPENAI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";

// Newer flash models regularly return 503 during demand spikes; 2.5-flash is
// the stable GA fallback.
const FALLBACK_MODEL = "gemini-2.5-flash";

function baseUrl(): string {
  return (process.env.GEMINI_API_BASE || GEMINI_OPENAI_BASE).replace(/\/+$/, "");
}

type ChatCompletionBody = {
  model: string;
  messages: Message[];
  max_tokens?: number;
  response_format?: ResponseFormat;
};

async function postCompletion(body: ChatCompletionBody, apiKey: string): Promise<Response> {
  return fetch(`${baseUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
}

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const apiKey = ENV.geminiApiKey;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const body: ChatCompletionBody = {
    model: ENV.geminiModel,
    messages: params.messages,
    max_tokens: params.maxTokens,
  };
  if (params.response_format) body.response_format = params.response_format;

  let response = await postCompletion(body, apiKey);
  let failureDetail = "";

  if (!response.ok && (response.status === 429 || response.status === 503) && body.model !== FALLBACK_MODEL) {
    body.model = FALLBACK_MODEL;
    response = await postCompletion(body, apiKey);
  }

  // Gemini's OpenAI-compatible layer is strict about JSON Schema dialects; if
  // it rejects the schema, retry as plain text with the schema in the prompt.
  if (!response.ok && params.response_format) {
    failureDetail = await response.text().catch(() => "");
    const schema =
      params.response_format.type === "json_schema"
        ? params.response_format.json_schema.schema
        : {};
    response = await postCompletion(
      {
        ...body,
        response_format: undefined,
        messages: [
          ...params.messages,
          {
            role: "user",
            content: `Return only the JSON object described by this schema, with no markdown fences and no extra text:\n${JSON.stringify(schema)}`,
          },
        ],
      },
      apiKey
    );
  }

  if (!response.ok) {
    const detail = failureDetail || (await response.text().catch(() => ""));
    throw new Error(
      `AI request failed (${response.status})${detail ? `: ${detail.slice(0, 300)}` : ""}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  const content = data.choices?.[0]?.message?.content;

  return {
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: typeof content === "string" ? content : "",
        },
      },
    ],
  };
}
