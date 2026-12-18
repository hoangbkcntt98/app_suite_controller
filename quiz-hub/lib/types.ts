export const MAX_QUESTIONS = 10;
export const MAX_ANSWERS = 10;
export const MAX_IMPORT_BYTES = 1024 * 1024;
export const MAX_IMPORT_ROWS = 500;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const AI_PROVIDERS = ["openai", "9router"] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type AiProvider = (typeof AI_PROVIDERS)[number];
export type QuestionType = "single" | "multiple";

export type AnswerInput = { text: string; correct: boolean; note?: string };
export type QuestionInput = { question: string; type: QuestionType; answers: AnswerInput[] };

export type TopicLevel = { id: number; name: string; count: number };
export type Topic = { id: number; name: string; count: number; reviews: number; levels: TopicLevel[] };
export type Dashboard = {
  topics: Topic[];
  totals: { questions: number; reviews: number; rated: number };
  aiEnabled: boolean;
  aiProviders: AiProvider[];
  aiDefaultProvider: AiProvider | null;
};

export type QuestionSummary = {
  id: number;
  topicId: number;
  topic: string;
  levelId: number | null;
  level: string | null;
  question: string;
  type: QuestionType;
  answerCount: number;
  reviewed: boolean;
  difficulty: Difficulty | null;
};

export type QuestionPage = { items: QuestionSummary[]; total: number };
export type QuizQuestion = QuestionSummary & { answers: { id: number; text: string }[] };
export type Submission = { id: number; selected: number[] };
export type Result = {
  id: number;
  correct: boolean;
  answers: { id: number; correct: boolean; note: string | null }[];
};

export type StudyStatus = { reviewed: boolean; difficulty: Difficulty | null };
