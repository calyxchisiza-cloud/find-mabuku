// Part of the tRPC app router; composed in server/routers.ts.
import { z } from "zod";
import { invokeLLM } from "../_core/llm.js";
import { publicProcedure, router } from "../_core/trpc.js";
import { recordAiRun } from "../db.js";
import { enforceAiLimits } from "./shared.js";

const studyPackSchema = {
  name: "study_pack",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      focusAreas: { type: "array", items: { type: "string" } },
      studyPlan: { type: "array", items: { type: "string" } },
      questions: { type: "array", items: { type: "object", additionalProperties: false, properties: { question: { type: "string" }, answer: { type: "string" }, explanation: { type: "string" }, difficulty: { type: "string" } }, required: ["question", "answer", "explanation", "difficulty"] } },
      disclaimer: { type: "string" },
    },
    required: ["focusAreas", "studyPlan", "questions", "disclaimer"],
  },
} as const;

const predictionSchema = {
  name: "question_prediction",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      topics: { type: "array", items: { type: "object", additionalProperties: false, properties: { topic: { type: "string" }, whyItMatters: { type: "string" }, practiceQuestion: { type: "string" } }, required: ["topic", "whyItMatters", "practiceQuestion"] } },
      disclaimer: { type: "string" },
    },
    required: ["topics", "disclaimer"],
  },
} as const;

const scanSchema = {
  name: "paper_scan",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      summary: { type: "string" },
      extractedText: { type: "string" },
      detectedTopics: { type: "array", items: { type: "string" } },
      suggestedQuestions: { type: "array", items: { type: "object", additionalProperties: false, properties: { question: { type: "string" }, answer: { type: "string" } }, required: ["question", "answer"] } },
      confidenceNote: { type: "string" },
    },
    required: ["summary", "extractedText", "detectedTopics", "suggestedQuestions", "confidenceNote"],
  },
} as const;

function getResultText(result: Awaited<ReturnType<typeof invokeLLM>>) {
  return result.choices[0]?.message.content ?? "";
}

function parseJsonResult<T>(result: Awaited<ReturnType<typeof invokeLLM>>): T {
  const raw = getResultText(result).trim();
  const text = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(text) as T; }
  catch { throw new Error("The AI returned an unreadable result. Please try again."); }
}

async function recordAiFailure(
  kind: "study_pack" | "predict_questions" | "scan_paper",
  input: { subject?: string; form?: string; inputSummary?: string | null },
  error: unknown,
  userId: number | null,
) {
  const message = error instanceof Error ? error.message : "AI request failed";
  await recordAiRun({ kind, subject: input.subject ?? null, form: input.form ?? null, inputSummary: input.inputSummary ?? null, resultJson: JSON.stringify({ error: message }), status: "failed", createdBy: userId });
}

export const aiRoutes = {
  ai: router({
    studyPack: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), topic: z.string().max(200).optional(), questionCount: z.number().int().min(3).max(10).default(5) })).mutation(async ({ input, ctx }) => {
      await enforceAiLimits(ctx);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 2400, messages: [{ role: "system", content: "You are a careful Malawi education study coach. Create original practice material aligned to the requested sector, curriculum and form. Never claim to know unreleased exam questions. Do not reproduce copyrighted paper text verbatim. Give concise answers and explanations, and state that the content is a study aid." }, { role: "user", content: `Create ${input.questionCount} original practice questions for ${input.qualification}, ${input.form}, ${input.subject}${input.topic ? `, focusing on ${input.topic}` : ""}. Include a short study plan and focus areas.` }], response_format: { type: "json_schema", json_schema: studyPackSchema } });
        const data = parseJsonResult<{ focusAreas: string[]; studyPlan: string[]; questions: Array<{ question: string; answer: string; explanation: string; difficulty: string }>; disclaimer: string }>(result);
        await recordAiRun({ kind: "study_pack", subject: input.subject, form: input.form, inputSummary: input.topic ?? null, resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("study_pack", { subject: input.subject, form: input.form, inputSummary: input.topic ?? null }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
    predictQuestions: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), evidence: z.string().min(30).max(12000) })).mutation(async ({ input, ctx }) => {
      await enforceAiLimits(ctx);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 1800, messages: [{ role: "system", content: "You are an exam-pattern study analyst. Based only on the user-provided topic evidence, identify likely areas to practise. Do not claim certainty, leak unreleased exams, or reproduce source papers. Return original practice prompts and a clear uncertainty disclaimer." }, { role: "user", content: `For ${input.qualification}, ${input.form}, ${input.subject}, analyze these learner-provided notes or past-paper topic observations:\n\n${input.evidence}` }], response_format: { type: "json_schema", json_schema: predictionSchema } });
        const data = parseJsonResult<{ topics: Array<{ topic: string; whyItMatters: string; practiceQuestion: string }>; disclaimer: string }>(result);
        await recordAiRun({ kind: "predict_questions", subject: input.subject, form: input.form, inputSummary: input.evidence.slice(0, 1000), resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("predict_questions", { subject: input.subject, form: input.form, inputSummary: input.evidence.slice(0, 1000) }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
    scanPaper: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), imageDataUrl: z.string().startsWith("data:image/").max(8_000_000) })).mutation(async ({ input, ctx }) => {
      await enforceAiLimits(ctx);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 2200, messages: [{ role: "system", content: "You analyze an uploaded study-paper image for a Malawi learner. Transcribe only what is legible, summarize the page, identify topics, and create original practice questions. Do not claim the output is an official answer key. Mark uncertainty where the scan is unclear." }, { role: "user", content: [{ type: "text", text: `Analyze this ${input.qualification} ${input.form} ${input.subject} study-paper image.` }, { type: "image_url", image_url: { url: input.imageDataUrl, detail: "auto" } }] }], response_format: { type: "json_schema", json_schema: scanSchema } });
        const data = parseJsonResult<{ summary: string; extractedText: string; detectedTopics: string[]; suggestedQuestions: Array<{ question: string; answer: string }>; confidenceNote: string }>(result);
        await recordAiRun({ kind: "scan_paper", subject: input.subject, form: input.form, inputSummary: data.summary, resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("scan_paper", { subject: input.subject, form: input.form, inputSummary: null }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
  }),
};
