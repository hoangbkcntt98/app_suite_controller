import { z } from "zod";
import { AI_PROVIDERS, DIFFICULTIES, MAX_ANSWERS, MAX_QUESTIONS } from "./types";

export class QuizError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
  }
}

export const topicName = z.string().trim().min(1, "Nhập tên chủ đề.").max(80, "Tên chủ đề tối đa 80 ký tự.");
const levelName = z.string().trim().min(1, "Nhập tên Level/Cert.").max(80, "Tên Level/Cert tối đa 80 ký tự.");
const id = z.number().int().positive().max(2_147_483_647);
const difficulty = z.enum(DIFFICULTIES);
const answerInput = z.object({
  text: z.string().trim().min(1, "Đáp án không được để trống.").max(1000, "Mỗi đáp án tối đa 1000 ký tự."),
  correct: z.boolean(),
  note: z.string().trim().max(2000, "Ghi chú tối đa 2000 ký tự.").optional(),
});

export const questionInput = z.object({
  question: z.string().trim().min(1, "Nhập nội dung câu hỏi.").max(2000, "Câu hỏi tối đa 2000 ký tự."),
  type: z.enum(["single", "multiple"]),
  answers: z.array(answerInput).min(2, "Cần ít nhất 2 đáp án.").max(MAX_ANSWERS, "Tối đa 10 đáp án."),
}).superRefine(({ type, answers }, ctx) => {
  const correct = answers.filter((answer) => answer.correct).length;
  if ((type === "single" && correct !== 1) || (type === "multiple" && correct < 2)) {
    ctx.addIssue({
      code: "custom", path: ["answers"],
      message: type === "single" ? "Đánh dấu đúng 1 đáp án." : "Đánh dấu ít nhất 2 đáp án đúng.",
    });
  }
  if (new Set(answers.map(({ text }) => text.normalize("NFC").toLocaleLowerCase("vi"))).size !== answers.length) {
    ctx.addIssue({ code: "custom", path: ["answers"], message: "Các đáp án không được trùng nhau." });
  }
});

export const importRow = questionInput.safeExtend({ topic: topicName.optional(), level: levelName.optional() });
const submission = z.object({ id, selected: z.array(id).max(MAX_ANSWERS) });

export const actionInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("topic"), name: topicName }),
  z.object({ action: z.literal("level"), topicId: id, name: levelName }),
  z.object({ action: z.literal("create"), topicId: id, levelId: id, question: questionInput }),
  z.object({ action: z.literal("assignLevel"), id, levelId: id }),
  z.object({
    action: z.literal("import"), format: z.enum(["json", "csv"]), source: z.string(),
    defaultTopicId: id.optional(), defaultLevelId: id.optional(),
  }),
  z.object({
    action: z.literal("list"), topicId: id.optional(), levelId: id.nullable().optional(), reviewOnly: z.boolean().optional(),
    difficulty: difficulty.optional(), search: z.string().trim().max(200).optional(),
    offset: z.number().int().nonnegative().max(1_000_000),
  }),
  z.object({
    action: z.literal("play"), topicId: id.optional(), levelId: id.nullable().optional(), count: z.number().int().min(1).max(MAX_QUESTIONS),
    reviewOnly: z.boolean().optional(), difficulty: difficulty.optional(),
  }),
  z.object({ action: z.literal("open"), id }),
  z.object({ action: z.literal("grade"), submissions: z.array(submission).min(1).max(MAX_QUESTIONS) }),
  z.object({ action: z.literal("review"), id, reviewed: z.boolean() }),
  z.object({ action: z.literal("rate"), id, difficulty }),
  z.object({ action: z.literal("explain"), id, provider: z.enum(AI_PROVIDERS).optional() }),
]);

export type Action = z.infer<typeof actionInput>;

export function validate<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new QuizError(`${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`);
  }
  return result.data;
}
