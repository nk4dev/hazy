import { HTTPException } from "hono/http-exception";
import OpenAI from "openai";
import { env } from "@/env";

const FALLBACK_MODELS = ["google/gemini-2.5-flash-lite", "openai/gpt-4o-mini"];
const REQUEST_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503]);
const RETRY_DELAY_MS = 1_200;

let cached: OpenAI | null = null;

function resolveOpenRouterBaseUrl(): string {
  if (env.CF_AI_GATEWAY_ACCOUNT_ID && env.CF_AI_GATEWAY_ID) {
    return `https://gateway.ai.cloudflare.com/v1/${env.CF_AI_GATEWAY_ACCOUNT_ID}/${env.CF_AI_GATEWAY_ID}/openrouter`;
  }
  return "https://openrouter.ai/api/v1";
}

function buildGatewayHeaders(): Record<string, string> {
  if (!env.CF_AI_GATEWAY_ACCOUNT_ID || !env.CF_AI_GATEWAY_ID) {
    return {};
  }
  return {
    "cf-aig-request-timeout": "15000",
    "cf-aig-max-attempts": "3",
    "cf-aig-retry-delay": "1000",
    "cf-aig-backoff": "exponential",
  };
}

function buildModelsList(): string[] {
  return [...new Set([env.OPENROUTER_MODEL_ID, ...FALLBACK_MODELS])];
}

/** Lazily built — never constructed at module load, so a missing
 * OPENROUTER_API_KEY never crashes the build or a keyless boot. */
function getClient(): OpenAI {
  if (!cached) {
    cached = new OpenAI({
      apiKey: env.OPENROUTER_API_KEY,
      baseURL: resolveOpenRouterBaseUrl(),
      defaultHeaders: {
        "HTTP-Referer": env.OPENROUTER_SITE_URL,
        "X-Title": env.OPENROUTER_APP_NAME,
        ...buildGatewayHeaders(),
      },
    });
  }
  return cached;
}

function isRetryable(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  return typeof status === "number" && RETRYABLE_STATUS.has(status);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractMessage(completion: OpenAI.Chat.ChatCompletion): OpenAI.Chat.ChatCompletionMessage {
  const bodyError = (completion as { error?: { message?: string } }).error;
  if (bodyError) {
    throw new HTTPException(502, {
      message: `OpenRouter returned an error: ${bodyError.message ?? JSON.stringify(bodyError)}`,
    });
  }
  if (!completion.choices || completion.choices.length === 0) {
    throw new HTTPException(502, {
      message: `OpenRouter returned no choices: ${JSON.stringify(completion)}`,
    });
  }
  const message = completion.choices[0]?.message;
  if (!message) {
    throw new HTTPException(502, { message: "OpenRouter returned no message." });
  }
  const hasToolCalls = Boolean(message.tool_calls && message.tool_calls.length > 0);
  if (!hasToolCalls && !message.content?.trim()) {
    throw new HTTPException(502, { message: "OpenRouter returned an empty completion." });
  }
  return message;
}

/** Single non-streaming call, optionally offering tools for the model to
 * invoke. Returns the raw response message (content and/or tool_calls) —
 * callers that need a tool-calling loop drive it themselves by feeding
 * tool results back in as `role: "tool"` messages and calling again. */
export async function createChatCompletion(
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  options: { tools?: OpenAI.Chat.ChatCompletionTool[] } = {}
): Promise<OpenAI.Chat.ChatCompletionMessage> {
  const client = getClient();
  const body = {
    model: env.OPENROUTER_MODEL_ID,
    models: buildModelsList(),
    messages,
    temperature: 0.3,
    ...(options.tools ? { tools: options.tools, tool_choice: "auto" as const } : {}),
  } as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming;

  for (let attempt = 0; ; attempt++) {
    try {
      const completion = await client.chat.completions.create(body, {
        timeout: REQUEST_TIMEOUT_MS,
      });
      return extractMessage(completion);
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      if (attempt === 0 && isRetryable(error)) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      const msg = error instanceof Error ? error.message : "OpenRouter request failed.";
      throw new HTTPException(502, { message: msg, cause: error });
    }
  }
}

export async function askOpenRouter(
  messages: OpenAI.Chat.ChatCompletionMessageParam[]
): Promise<string> {
  const message = await createChatCompletion(messages);
  const content = message.content?.trim();
  if (!content) {
    throw new HTTPException(502, { message: "OpenRouter returned an empty response." });
  }
  return content;
}
