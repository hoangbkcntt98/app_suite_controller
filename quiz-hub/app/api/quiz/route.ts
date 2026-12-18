import { aiSettings, explain } from "@/lib/ai";
import { assignLevel, createLevel, createQuestion, createTopic, dashboard, grade, importQuestions, openQuestion, play, questionList, rate, review } from "@/lib/db";
import { parseImport } from "@/lib/import";
import { actionInput, QuizError, validate } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const MAX_REQUEST_BYTES = 2 * 1024 * 1024;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof QuizError) return json({ error: error.message }, error.status);
  console.error("Quiz Hub:", error);
  return json({ error: "Có lỗi trên máy chủ. Hãy thử lại." }, 500);
}

async function jsonInput(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;|$)/iu.test(request.headers.get("content-type") ?? "")) {
    throw new QuizError("Yêu cầu phải có định dạng JSON.", 415);
  }
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    throw new QuizError("Dữ liệu gửi lên quá lớn.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new QuizError("Thiếu dữ liệu.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new QuizError("Dữ liệu gửi lên quá lớn.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
  } catch {
    throw new QuizError("JSON không hợp lệ.");
  }
}

export async function GET() {
  try {
    return json(await dashboard(aiSettings()));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = validate(actionInput, await jsonInput(request));
    switch (input.action) {
      case "topic": return json(await createTopic(input.name), 201);
      case "level": return json(await createLevel(input.topicId, input.name), 201);
      case "create": return json(await createQuestion(input.topicId, input.levelId, input.question), 201);
      case "assignLevel": return json(await assignLevel(input.id, input.levelId));
      case "import": return json(await importQuestions(parseImport(input.format, input.source), input.defaultTopicId, input.defaultLevelId), 201);
      case "list": return json(await questionList(input));
      case "play": return json(await play(input));
      case "open": return json(await openQuestion(input.id));
      case "grade": return json(await grade(input.submissions));
      case "review": return json(await review(input.id, input.reviewed));
      case "rate": return json(await rate(input.id, input.difficulty));
      case "explain": return json(await explain(input.id, input.provider));
    }
  } catch (error) {
    return failure(error);
  }
}
