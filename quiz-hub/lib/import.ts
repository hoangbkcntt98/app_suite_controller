import { parse } from "csv-parse/sync";
import { MAX_ANSWERS, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "./types";
import { importRow, QuizError, validate } from "./validation";

function csvRows(source: string): unknown[] {
  let records: Record<string, string>[];
  try {
    records = parse(source, {
      bom: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 65_536,
      to: MAX_IMPORT_ROWS + 1,
      columns: (headers: string[]) => {
        const names = headers.map((header) => header.trim().toLowerCase());
        if (new Set(names).size !== names.length || !["question", "type", "answer_1", "answer_2", "correct"].every((key) => names.includes(key))) {
          throw new QuizError("CSV cần các cột question, type, answer_1, answer_2 và correct; không được trùng tiêu đề cột.");
        }
        if (names.some((key) => /^(answer|note)_/u.test(key) && !/^(answer|note)_([1-9]|10)$/u.test(key))) {
          throw new QuizError("CSV chỉ hỗ trợ các cột answer_1 đến answer_10 và note_1 đến note_10.");
        }
        return names;
      },
    });
  } catch (error) {
    if (error instanceof QuizError) throw error;
    throw new QuizError("Không đọc được CSV. Kiểm tra dấu phẩy, dấu ngoặc kép và số cột mỗi dòng.");
  }
  return records.map((record, index) => {
    const indexes = (record.correct ?? "").trim().split(/[;,|\s]+/u);
    const correct = indexes.map(Number);
    const answers = Array.from({ length: MAX_ANSWERS }, (_, i) => i + 1)
      .filter((position) => record[`answer_${position}`]?.trim() || record[`note_${position}`]?.trim())
      .map((position) => ({
        text: record[`answer_${position}`] ?? "",
        correct: correct.includes(position),
        note: record[`note_${position}`],
        position,
      }));
    if (indexes.some((index) => !/^([1-9]|10)$/u.test(index)) || new Set(correct).size !== correct.length
      || correct.some((position) => !answers.some((answer) => answer.position === position && answer.text.trim()))) {
      throw new QuizError(`Câu ${index + 1}: cột correct phải chứa số thứ tự của đáp án đúng, ví dụ 1 hoặc 1;3.`);
    }
    return { topic: record.topic?.trim() || undefined, level: record.level?.trim() || undefined,
      type: record.type, question: record.question, answers };
  });
}

export function parseImport(format: "json" | "csv", source: string) {
  if (Buffer.byteLength(source) > MAX_IMPORT_BYTES) throw new QuizError("Tệp tối đa 1 MB.", 413);
  let data: unknown;
  if (format === "csv") {
    data = csvRows(source);
  } else {
    try {
      data = JSON.parse(source.replace(/^\uFEFF/u, ""));
    } catch {
      throw new QuizError("Tệp JSON không hợp lệ.");
    }
    if (data && typeof data === "object" && "questions" in data) data = data.questions;
  }
  if (!Array.isArray(data) || data.length === 0) throw new QuizError("Không tìm thấy danh sách câu hỏi trong tệp.");
  if (data.length > MAX_IMPORT_ROWS) throw new QuizError(`Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} câu hỏi.`);
  return data.map((value, index) => {
    try {
      return validate(importRow, value);
    } catch (error) {
      if (error instanceof QuizError) throw new QuizError(`Câu ${index + 1}: ${error.message}`);
      throw error;
    }
  });
}
