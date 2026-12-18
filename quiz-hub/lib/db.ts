import { withDb, type Db } from "./storage";
import type {
  Dashboard, Difficulty, QuestionInput, QuestionPage, QuestionSummary, QuestionType,
  QuizQuestion, Result, StudyStatus, Submission, TopicLevel,
} from "./types";
import { QuizError } from "./validation";

type AiSettings = Pick<Dashboard, "aiEnabled" | "aiProviders" | "aiDefaultProvider">;
type TopicId = { id: number };
type Filter = { topicId?: number; levelId?: number | null; reviewOnly?: boolean; difficulty?: Difficulty; search?: string };
type SummaryRow = Omit<QuestionSummary, "reviewed"> & { reviewed: number };
type AnswerRow = { id: number; text: string; correct: number; note: string | null };

export async function checkDb() {
  await withDb((db) => db.rows(`SELECT 1 FROM ${db.tables.topics} LIMIT 1`));
}

export function dashboard(ai: AiSettings): Promise<Dashboard> {
  return withDb(async ({ tables, rows }) => {
    const topics = await rows<Omit<Dashboard["topics"][number], "levels">>(`
      SELECT t.id, t.name, CAST(COUNT(q.id) AS INTEGER) AS count,
        CAST(COALESCE(SUM(q.reviewed), 0) AS INTEGER) AS reviews
      FROM ${tables.topics} t LEFT JOIN ${tables.questions} q ON q.topic_id = t.id
      GROUP BY t.id, t.name ORDER BY LOWER(t.name), t.id
    `);
    const levels = await rows<TopicLevel & { topicId: number }>(`
      SELECT l.id, l.topic_id AS "topicId", l.name, CAST(COUNT(ql.question_id) AS INTEGER) AS count
      FROM ${tables.levels} l LEFT JOIN ${tables.questionLevels} ql ON ql.level_id = l.id
      GROUP BY l.id, l.topic_id, l.name ORDER BY LOWER(l.name), l.id
    `);
    const byTopic = new Map<number, TopicLevel[]>();
    for (const { topicId, ...level } of levels) {
      const current = byTopic.get(topicId);
      if (current) current.push(level);
      else byTopic.set(topicId, [level]);
    }
    const [totals] = await rows<Dashboard["totals"]>(`
      SELECT CAST(COUNT(*) AS INTEGER) AS questions, CAST(COALESCE(SUM(reviewed), 0) AS INTEGER) AS reviews,
        CAST(COUNT(difficulty) AS INTEGER) AS rated FROM ${tables.questions}
    `);
    return { topics: topics.map((topic) => ({ ...topic, levels: byTopic.get(topic.id) ?? [] })), totals, ...ai };
  });
}

function topicKey(name: string) {
  return name.normalize("NFKC").trim().toLocaleLowerCase("vi");
}

function insertTopic(db: Db, name: string, key: string) {
  return db.rows<TopicId>(`INSERT INTO ${db.tables.topics}(name, name_key) VALUES (?, ?)
    ON CONFLICT(name_key) DO NOTHING RETURNING id`, [name, key]);
}

export function createTopic(name: string) {
  return withDb(async (db) => {
    const [topic] = await insertTopic(db, name, topicKey(name));
    if (!topic) throw new QuizError("Chủ đề này đã tồn tại.", 409);
    return { id: topic.id, name };
  });
}

async function assertTopic(db: Db, id: number) {
  if (!(await db.rows(`SELECT 1 FROM ${db.tables.topics} WHERE id = ?`, [id])).length) {
    throw new QuizError("Không tìm thấy chủ đề.", 404);
  }
}

function insertLevel(db: Db, topicId: number, name: string, key: string) {
  return db.rows<TopicId>(`INSERT INTO ${db.tables.levels}(topic_id, name, name_key) VALUES (?, ?, ?)
    ON CONFLICT(topic_id, name_key) DO NOTHING RETURNING id`, [topicId, name, key]);
}

export function createLevel(topicId: number, name: string): Promise<TopicLevel> {
  return withDb(async (db) => {
    await assertTopic(db, topicId);
    const [level] = await insertLevel(db, topicId, name, topicKey(name));
    if (!level) throw new QuizError("Level/Cert này đã tồn tại trong chủ đề.", 409);
    return { id: level.id, name, count: 0 };
  });
}

async function assertLevel(db: Db, topicId: number, levelId: number) {
  if (!(await db.rows(`SELECT 1 FROM ${db.tables.levels} WHERE topic_id = ? AND id = ?`, [topicId, levelId])).length) {
    throw new QuizError("Level/Cert không thuộc chủ đề đã chọn.");
  }
}

async function linkLevel(db: Db, id: number, topicId: number, levelId: number) {
  await db.rows(`INSERT INTO ${db.tables.questionLevels}(question_id, topic_id, level_id)
    VALUES (?, ?, ?) ON CONFLICT(question_id) DO UPDATE SET level_id = excluded.level_id`, [id, topicId, levelId]);
}

export function assignLevel(id: number, levelId: number) {
  return withDb(async (db) => {
    const [question] = await db.rows<{ topicId: number }>(`SELECT topic_id AS "topicId" FROM ${db.tables.questions} WHERE id = ?`, [id]);
    if (!question) throw new QuizError("Không tìm thấy câu hỏi.", 404);
    await assertLevel(db, question.topicId, levelId);
    await linkLevel(db, id, question.topicId, levelId);
    return { id, levelId };
  }, true);
}

async function insertQuestion({ tables, rows }: Db, topicId: number, input: QuestionInput) {
  const [{ id }] = await rows<TopicId>(`INSERT INTO ${tables.questions}(topic_id, question, type)
    VALUES (?, ?, ?) RETURNING id`, [topicId, input.question, input.type]);
  await rows(`INSERT INTO ${tables.answers}(question_id, position, text, correct, note) VALUES
    ${input.answers.map(() => "(?, ?, ?, ?, ?)").join(", ")}`,
  input.answers.flatMap((answer, index) => [id, index + 1, answer.text, Number(answer.correct), answer.note || null]));
  return id;
}

export function createQuestion(topicId: number, levelId: number, input: QuestionInput) {
  return withDb(async (db) => {
    await assertTopic(db, topicId);
    await assertLevel(db, topicId, levelId);
    const id = await insertQuestion(db, topicId, input);
    await linkLevel(db, id, topicId, levelId);
    return { id };
  }, true);
}

export function importQuestions(questions: (QuestionInput & { topic?: string; level?: string })[],
  defaultTopicId?: number, defaultLevelId?: number) {
  return withDb(async (db) => {
    if (defaultTopicId !== undefined) await assertTopic(db, defaultTopicId);
    if (defaultLevelId !== undefined) {
      if (defaultTopicId === undefined) throw new QuizError("Hãy chọn chủ đề mặc định cùng với Level/Cert mặc định.");
      await assertLevel(db, defaultTopicId, defaultLevelId);
    }
    const topicIds = new Map<string, number>();
    const levelIds = new Map<string, number>();
    let newTopics = 0;
    let newLevels = 0;
    for (const [index, row] of questions.entries()) {
      let topicId = defaultTopicId;
      if (row.topic) {
        const key = topicKey(row.topic);
        topicId = topicIds.get(key);
        if (topicId === undefined) {
          const [created] = await insertTopic(db, row.topic, key);
          if (created) newTopics += 1;
          const topic = created ?? (await db.rows<TopicId>(`SELECT id FROM ${db.tables.topics} WHERE name_key = ?`, [key]))[0];
          topicId = topic.id;
          topicIds.set(key, topicId);
        }
      }
      if (topicId === undefined) throw new QuizError(`Câu ${index + 1}: hãy nhập topic hoặc chọn chủ đề mặc định.`);
      let levelId = topicId === defaultTopicId ? defaultLevelId : undefined;
      if (row.level) {
        const key = topicKey(row.level);
        const cacheKey = `${topicId}:${key}`;
        levelId = levelIds.get(cacheKey);
        if (levelId === undefined) {
          const [created] = await insertLevel(db, topicId, row.level, key);
          if (created) newLevels += 1;
          const level = created ?? (await db.rows<TopicId>(`SELECT id FROM ${db.tables.levels} WHERE topic_id = ? AND name_key = ?`, [topicId, key]))[0];
          levelId = level.id;
          levelIds.set(cacheKey, levelId);
        }
      }
      if (levelId === undefined) {
        throw new QuizError(`Câu ${index + 1}: hãy nhập level hoặc chọn Level/Cert mặc định của chủ đề này.`);
      }
      await linkLevel(db, await insertQuestion(db, topicId, row), topicId, levelId);
    }
    return { count: questions.length, newTopics, newLevels };
  }, true);
}

function summaryQuery({ tables }: Db) {
  return `
    SELECT q.id, q.topic_id AS "topicId", t.name AS topic, q.question, q.type, q.reviewed, q.difficulty,
      ql.level_id AS "levelId", l.name AS level,
      (SELECT CAST(COUNT(*) AS INTEGER) FROM ${tables.answers} a WHERE a.question_id = q.id) AS "answerCount"
    FROM ${tables.questions} q JOIN ${tables.topics} t ON t.id = q.topic_id
    LEFT JOIN ${tables.questionLevels} ql ON ql.question_id = q.id
    LEFT JOIN ${tables.levels} l ON l.id = ql.level_id`;
}

function filters(filter: Filter) {
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (filter.topicId !== undefined) {
    conditions.push("q.topic_id = ?");
    params.push(filter.topicId);
  }
  if (filter.levelId === null) conditions.push("ql.level_id IS NULL");
  else if (filter.levelId !== undefined) {
    conditions.push("ql.level_id = ?");
    params.push(filter.levelId);
  }
  if (filter.reviewOnly) conditions.push("q.reviewed = 1");
  if (filter.difficulty) {
    conditions.push("q.difficulty = ?");
    params.push(filter.difficulty);
  }
  if (filter.search) {
    conditions.push("LOWER(q.question) LIKE LOWER(?) ESCAPE '!'");
    params.push(`%${filter.search.replace(/[!%_]/gu, "!$&")}%`);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "", params };
}

function summary(row: SummaryRow): QuestionSummary {
  return { ...row, reviewed: Boolean(row.reviewed) };
}

export function questionList(filter: Filter & { offset: number }): Promise<QuestionPage> {
  return withDb(async (db) => {
    const { where, params } = filters(filter);
    const [{ total }] = await db.rows<{ total: number }>(`
      SELECT CAST(COUNT(*) AS INTEGER) AS total FROM ${db.tables.questions} q
      LEFT JOIN ${db.tables.questionLevels} ql ON ql.question_id = q.id ${where}`, params);
    const items = await db.rows<SummaryRow>(`${summaryQuery(db)} ${where} ORDER BY q.id DESC LIMIT 20 OFFSET ?`, [...params, filter.offset]);
    return { items: items.map(summary), total };
  });
}

async function withAnswers(db: Db, items: SummaryRow[]): Promise<QuizQuestion[]> {
  // Quiz payloads intentionally omit both correctness and notes until grading.
  const answers = await db.rows<QuizQuestion["answers"][number] & { questionId: number }>(`
    SELECT question_id AS "questionId", id, text FROM ${db.tables.answers}
    WHERE question_id IN (${items.map(() => "?").join(", ")}) ORDER BY position`, items.map(({ id }) => id));
  return items.map((row) => ({
    ...summary(row), answers: answers.filter(({ questionId }) => questionId === row.id).map(({ id, text }) => ({ id, text })),
  }));
}

export function play(filter: Filter & { count: number }) {
  return withDb(async (db) => {
    const { where, params } = filters(filter);
    const items = await db.rows<SummaryRow>(`${summaryQuery(db)} ${where} ORDER BY RANDOM() LIMIT ?`, [...params, filter.count]);
    if (!items.length) throw new QuizError("Không có câu hỏi phù hợp.", 404);
    if (items.length < filter.count) throw new QuizError(`Bộ lọc hiện chỉ có ${items.length} câu. Hãy chọn ít câu hơn.`);
    return withAnswers(db, items);
  });
}

export function openQuestion(id: number) {
  return withDb(async (db) => {
    const items = await db.rows<SummaryRow>(`${summaryQuery(db)} WHERE q.id = ?`, [id]);
    if (!items.length) throw new QuizError("Không tìm thấy câu hỏi.", 404);
    const [item] = await withAnswers(db, items);
    return item;
  });
}

function answerKey(db: Db, id: number) {
  return db.rows<AnswerRow>(`SELECT id, text, correct, note FROM ${db.tables.answers} WHERE question_id = ? ORDER BY position`, [id]);
}

export function grade(submissions: Submission[]): Promise<Result[]> {
  return withDb(async (db) => {
    if (new Set(submissions.map(({ id }) => id)).size !== submissions.length) {
      throw new QuizError("Danh sách chấm điểm có câu hỏi trùng.");
    }
    const results: Result[] = [];
    for (const { id, selected } of submissions) {
      const [row] = await db.rows<{ type: QuestionType }>(`SELECT type FROM ${db.tables.questions} WHERE id = ?`, [id]);
      if (!row) throw new QuizError("Không tìm thấy câu hỏi.", 404);
      const key = await answerKey(db, id);
      const picks = new Set(selected);
      if (picks.size !== selected.length || (row.type === "single" && picks.size > 1)
        || selected.some((pick) => !key.some((answer) => answer.id === pick))) {
        throw new QuizError("Lựa chọn đáp án không hợp lệ.");
      }
      results.push({
        id, correct: key.every((answer) => Boolean(answer.correct) === picks.has(answer.id)),
        answers: key.map(({ id, correct, note }) => ({ id, correct: Boolean(correct), note })),
      });
    }
    return results;
  });
}

function updateStudy(id: number, patch: { reviewed: boolean } | { difficulty: Difficulty }): Promise<StudyStatus> {
  return withDb(async ({ rows, tables }) => {
    const [row] = await rows<{ reviewed: number; difficulty: Difficulty | null }>(
      `UPDATE ${tables.questions} SET ${"reviewed" in patch ? "reviewed" : "difficulty"} = ? WHERE id = ? RETURNING reviewed, difficulty`,
      ["reviewed" in patch ? Number(patch.reviewed) : patch.difficulty, id],
    );
    if (!row) throw new QuizError("Không tìm thấy câu hỏi.", 404);
    return { reviewed: Boolean(row.reviewed), difficulty: row.difficulty };
  });
}

export function review(id: number, reviewed: boolean) {
  return updateStudy(id, { reviewed });
}

export function rate(id: number, difficulty: Difficulty) {
  return updateStudy(id, { difficulty });
}

export function explanationContext(id: number) {
  return withDb(async (db) => {
    const [row] = await db.rows<{ question: string; type: QuestionType; topic: string }>(`
      SELECT q.question, q.type, t.name AS topic FROM ${db.tables.questions} q
      JOIN ${db.tables.topics} t ON t.id = q.topic_id WHERE q.id = ?`, [id]);
    if (!row) throw new QuizError("Không tìm thấy câu hỏi.", 404);
    const answers = (await answerKey(db, id)).map((answer, index) => ({
      label: String.fromCharCode(65 + index), text: answer.text, correct: Boolean(answer.correct),
    }));
    return { ...row, answers };
  });
}

export function getExplanation(id: number, model: string) {
  return withDb(async ({ rows, tables }) => {
    const [row] = await rows<{ text: string }>(`SELECT text FROM ${tables.explanations} WHERE question_id = ? AND model = ?`, [id, model]);
    return row?.text;
  });
}

export function saveExplanation(id: number, model: string, text: string) {
  return withDb(async ({ rows, tables }) => {
    await rows(`INSERT INTO ${tables.explanations}(question_id, model, text) VALUES (?, ?, ?)
      ON CONFLICT(question_id, model) DO NOTHING`, [id, model, text]);
  });
}
