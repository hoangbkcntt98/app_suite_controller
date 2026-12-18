"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  DIFFICULTIES, MAX_ANSWERS, MAX_IMPORT_BYTES, MAX_QUESTIONS,
  type AnswerInput, type Difficulty, type QuestionPage, type QuestionSummary, type QuestionType, type Topic, type TopicLevel,
} from "@/lib/types";
import { api, basePath, Bookmark, Empty, errorMessage, Field, Icon, labels, letters, levelFilter, LevelSelect, Notice, SectionHeading } from "./ui";

function TopicLevels({ topic, refresh, onChoose }: {
  topic: Topic; refresh: () => void; onChoose: (id: number, levelId?: number) => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const level = await api<TopicLevel>({ action: "level", topicId: topic.id, name });
      setName("");
      setSuccess(`Đã thêm Level/Cert “${level.name}”.`);
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <div className="topic-levels">
    <span className="field-label">Level/Cert</span>
    {topic.levels.length > 0 ? <ul className="level-chips">{topic.levels.map((level) => <li key={level.id}>
      <button type="button" className="tag level-tag" onClick={() => onChoose(topic.id, level.id)}>{level.name} · {level.count} câu</button>
    </li>)}</ul> : <p className="muted">Chưa có Level/Cert.</p>}
    <details>
      <summary>Thêm Level/Cert</summary>
      <form className="form-stack tight" onSubmit={save}>
        <Field label="Tên Level/Cert"><input required value={name} maxLength={80}
          onChange={(event) => setName(event.target.value)} placeholder="Ví dụ: N1 hoặc Cloud Practitioner" /></Field>
        <button className="button secondary small fit" disabled={busy || !name.trim()}>
          <Icon name="plus" size={16} /> {busy ? "Đang lưu…" : "Lưu Level/Cert"}
        </button>
        {error && <Notice error>{error}</Notice>}
        {success && <Notice>{success}</Notice>}
      </form>
    </details>
  </div>;
}

export function TopicsPanel({ topics, refresh, onChoose }: {
  topics: Topic[]; refresh: () => void; onChoose: (id: number, levelId?: number) => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const topic = await api<{ name: string }>({ action: "topic", name });
      setName("");
      setSuccess(`Đã tạo chủ đề “${topic.name}”.`);
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <SectionHeading index="02 / TOPIC LIST" title="Chủ đề" subtitle="Tổ chức câu hỏi theo chủ đề và Level/Cert, ví dụ JLPT → N1, N2 hoặc AWS → Cloud Practitioner." />
    <div className="library-grid">
      <section className="panel form-stack">
        <h2>Tạo chủ đề</h2>
        <form className="form-stack" onSubmit={add}>
          <Field label="Tên chủ đề"><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} placeholder="Ví dụ: Databricks" /></Field>
          {error && <Notice error>{error}</Notice>}
          {success && <Notice>{success}</Notice>}
          <button className="button primary fit" disabled={busy || !name.trim()}><Icon name="plus" size={17} /> {busy ? "Đang tạo…" : "Thêm chủ đề"}</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-title"><h2>Danh sách</h2><span className="tag">{topics.length} chủ đề</span></div>
        {topics.length ? <ul className="topic-list">{topics.map((topic, index) => <li key={topic.id}>
          <button className="topic-row" onClick={() => onChoose(topic.id)}>
            <span className="topic-number">{String(index + 1).padStart(2, "0")}</span>
            <span className="topic-name">{topic.name}<small>{topic.count} câu hỏi · {topic.reviews} đã lưu</small></span>
            <Icon name="arrowRight" size={19} />
          </button>
          <TopicLevels topic={topic} refresh={refresh} onChoose={onChoose} />
        </li>)}</ul> : <Empty icon="topics" title="Chưa có chủ đề"><p>Tạo chủ đề đầu tiên, hoặc nhập tệp có tên chủ đề.</p></Empty>}
      </section>
    </div>
  </>;
}

const blanks = (length = 2): AnswerInput[] => Array.from({ length }, () => ({ text: "", correct: false, note: "" }));

function QuestionForm({ topics, initialTopic, initialLevel, refresh, onTopics }: {
  topics: Topic[]; initialTopic: string; initialLevel: string; refresh: () => void; onTopics: () => void;
}) {
  const [selectedTopic, setTopicId] = useState(initialTopic);
  const [levelId, setLevelId] = useState(initialLevel);
  const [type, setType] = useState<QuestionType>("single");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState(blanks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const topicId = selectedTopic || String(topics[0]?.id ?? "");
  const topic = topics.find((item) => item.id === Number(topicId));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!topicId || !levelId) { setError("Chọn chủ đề và Level/Cert trước khi lưu câu hỏi."); return; }
    setBusy(true);
    try {
      await api({ action: "create", topicId: Number(topicId), levelId: Number(levelId), question: { type, question, answers } });
      setQuestion("");
      setAnswers(blanks());
      setSuccess("Đã lưu câu hỏi vào ngân hàng.");
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!topics.length) return <Empty icon="topics" title="Tạo chủ đề trước">
    <p>Mỗi câu hỏi thuộc một chủ đề.</p>
    <button className="button secondary" onClick={onTopics}>Đến danh sách chủ đề <Icon name="arrowRight" size={17} /></button>
  </Empty>;

  return <form className="form-stack" onSubmit={save}>
    <div className="field-grid">
      <Field label="Chủ đề"><select value={topicId} onChange={(event) => { setTopicId(event.target.value); setLevelId(""); }} required>
        <option value="" disabled>Chọn chủ đề</option>
        {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
      </select></Field>
      <LevelSelect topic={topic} value={levelId} onChange={setLevelId} required
        disabled={!topic?.levels.length} placeholder={topic?.levels.length ? "Chọn Level/Cert" : "Chưa có Level/Cert"} />
    </div>
    {!topic?.levels.length && <p className="play-hint">Chủ đề này chưa có Level/Cert.{" "}
      <button className="inline-link" type="button" onClick={onTopics}>Thêm ở màn hình Chủ đề</button></p>}
    <Field label="Loại câu hỏi"><select value={type} onChange={(event) => {
        const next = event.target.value as QuestionType;
        setType(next);
        if (next === "single") setAnswers((previous) => previous.map((answer, index) => ({
          ...answer, correct: index === previous.findIndex((item) => item.correct),
        })));
      }}>
        <option value="single">Một đáp án đúng</option><option value="multiple">Nhiều đáp án đúng</option>
    </select></Field>
    <Field label="Nội dung câu hỏi"><textarea required maxLength={2000} rows={3} value={question}
      onChange={(event) => setQuestion(event.target.value)} placeholder="Nhập câu hỏi của bạn…" /></Field>
    <fieldset className="edit-answers">
      <legend>Đáp án đúng</legend>
      <p className="muted">{type === "single" ? "Đánh dấu đúng một phương án." : "Đánh dấu ít nhất hai phương án."} Ghi chú là tùy chọn.</p>
      {answers.map((answer, index) => <div className="edit-answer" key={index}>
        <label className="answer-check">
          <input type={type === "single" ? "radio" : "checkbox"} name="correct-answers" checked={answer.correct}
            aria-label={`Phương án ${letters[index]} đúng`}
            onChange={() => setAnswers((previous) => previous.map((item, i) => ({
              ...item, correct: type === "single" ? i === index : i === index ? !item.correct : item.correct,
            })))} />
          <span>{letters[index]}</span>
        </label>
        <div className="answer-fields">
          <input required maxLength={1000} aria-label={`Đáp án ${letters[index]}`} placeholder={`Đáp án ${letters[index]}`}
            value={answer.text} onChange={(event) => setAnswers((previous) => previous.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} />
          <textarea className="note-input" rows={1} maxLength={2000} aria-label={`Ghi chú đáp án ${letters[index]}`} placeholder="Ghi chú (không bắt buộc)"
            value={answer.note} onChange={(event) => setAnswers((previous) => previous.map((item, i) => i === index ? { ...item, note: event.target.value } : item))} />
        </div>
        <button className="icon-button compact" type="button" disabled={answers.length <= 2} aria-label={`Xóa đáp án ${letters[index]}`}
          onClick={() => setAnswers((previous) => previous.filter((_, i) => i !== index))}><Icon name="close" size={16} /></button>
      </div>)}
      <button type="button" className="button secondary small" disabled={answers.length >= MAX_ANSWERS}
        onClick={() => setAnswers((previous) => [...previous, ...blanks(1)])}><Icon name="plus" size={16} /> Thêm đáp án</button>
    </fieldset>
    {error && <Notice error>{error}</Notice>}
    {success && <Notice>{success}</Notice>}
    <button className="button primary fit" disabled={busy || !levelId}><Icon name="check" size={18} /> {busy ? "Đang lưu…" : "Lưu câu hỏi"}</button>
  </form>;
}

function ImportForm({ topics, initialTopic, initialLevel, refresh }: {
  topics: Topic[]; initialTopic: string; initialLevel: string; refresh: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [defaultTopic, setDefaultTopic] = useState(initialTopic);
  const [defaultLevel, setDefaultLevel] = useState(initialLevel);
  const [uploadCount, setUploadCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!file) { setError("Chọn một tệp JSON hoặc CSV."); return; }
    const format = file.name.toLowerCase().split(".").at(-1);
    if (format !== "json" && format !== "csv") { setError("Chỉ hỗ trợ tệp .json hoặc .csv."); return; }
    if (file.size > MAX_IMPORT_BYTES) { setError("Tệp tối đa 1 MB."); return; }
    setBusy(true);
    try {
      const result = await api<{ count: number; newTopics: number; newLevels: number }>({
        action: "import", format, source: await file.text(), defaultTopicId: defaultTopic ? Number(defaultTopic) : undefined,
        defaultLevelId: defaultLevel ? Number(defaultLevel) : undefined,
      });
      const created = [result.newTopics && `${result.newTopics} chủ đề`, result.newLevels && `${result.newLevels} Level/Cert`].filter(Boolean);
      setSuccess(`Đã nhập ${result.count} câu hỏi${created.length ? ` và tạo ${created.join(", ")}` : ""}.`);
      setFile(null);
      setUploadCount((count) => count + 1);
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <form className="form-stack" onSubmit={upload}>
    <div className="import-help">
      <p>Nhập tối đa <strong>500 câu hỏi</strong> mỗi lần (1 MB). App tự tạo chủ đề và Level/Cert ghi trong tệp.</p>
      <div className="template-links">
        <a download href={`${basePath}/quiz-template.json`}><Icon name="file" size={16} /> Mẫu JSON</a>
        <a download href={`${basePath}/quiz-template.csv`}><Icon name="file" size={16} /> Mẫu CSV</a>
      </div>
    </div>
    <Field label="Chủ đề mặc định" hint="Dùng khi một dòng trong tệp không có topic."><select value={defaultTopic}
      onChange={(event) => { setDefaultTopic(event.target.value); setDefaultLevel(""); }}>
      <option value="">Dùng chủ đề từ tệp</option>
      {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
    </select></Field>
    {defaultTopic && <LevelSelect topic={topics.find((item) => item.id === Number(defaultTopic))} value={defaultLevel}
      onChange={setDefaultLevel} label="Level/Cert mặc định" placeholder="Dùng level từ tệp" />}
    <label className="upload-zone">
      <Icon name="upload" size={25} />
      <span>{file?.name ?? "Chọn tệp CSV hoặc JSON"}</span>
      <input key={uploadCount} type="file" accept=".csv,.json,application/json,text/csv" aria-label="Tệp nhập câu hỏi" required
        onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
    </label>
    {error && <Notice error>{error}</Notice>}
    {success && <Notice>{success}</Notice>}
    <button className="button primary fit" disabled={busy || !file}><Icon name="upload" size={17} /> {busy ? "Đang nhập…" : "Nhập câu hỏi"}</button>
  </form>;
}

export function BankPanel({ topics, defaultTopic, defaultLevel, initialMode, version, refresh, open, onTopics }: {
  topics: Topic[]; defaultTopic: string; defaultLevel: string; initialMode: "create" | "import"; version: number; refresh: () => void;
  open: (id: number) => Promise<void>; onTopics: () => void;
}) {
  const [mode, setMode] = useState(initialMode);
  return <>
    <SectionHeading index="03 / QUESTION BANK" title="Ngân hàng câu hỏi" subtitle="Viết từng câu hoặc nhập nhiều câu cùng lúc từ tệp." />
    <div className="library-grid bank-grid">
      <section className="panel">
        <div className="segmented" aria-label="Cách thêm câu hỏi">
          <button type="button" aria-pressed={mode === "create"} onClick={() => setMode("create")}><Icon name="plus" size={16} /> Tạo câu hỏi</button>
          <button type="button" aria-pressed={mode === "import"} onClick={() => setMode("import")}><Icon name="upload" size={16} /> Nhập từ tệp</button>
        </div>
        {mode === "create" ? <QuestionForm topics={topics} initialTopic={defaultTopic} initialLevel={defaultLevel} refresh={refresh} onTopics={onTopics} />
          : <ImportForm topics={topics} initialTopic={defaultTopic} initialLevel={defaultLevel} refresh={refresh} />}
      </section>
      <section className="panel">
        <div className="panel-title"><h2>Câu đã tạo</h2><Icon name="bank" size={22} /></div>
        <QuestionList topics={topics} initialTopic={defaultTopic} initialLevel={defaultLevel} version={version} open={open} refresh={refresh} />
      </section>
    </div>
  </>;
}

function QuestionLevelEditor({ item, topic, onSave }: {
  item: QuestionSummary; topic?: Topic; onSave: (levelId: number) => void;
}) {
  const [level, setLevel] = useState(item.levelId?.toString() ?? "");
  if (!topic?.levels.length) return <p className="play-hint">Hãy thêm Level/Cert cho chủ đề này trước.</p>;
  return <form className="level-editor" onSubmit={(event) => { event.preventDefault(); if (level) onSave(Number(level)); }}>
    <LevelSelect topic={topic} value={level} onChange={setLevel} required placeholder="Chọn Level/Cert" />
    <button className="button secondary small" disabled={!level || Number(level) === item.levelId}>Lưu thay đổi</button>
  </form>;
}

type PlayReview = (count: number, topicId?: number, difficulty?: Difficulty, levelId?: number | null) => Promise<void>;

function QuestionList({ topics, initialTopic = "", initialLevel = "", reviewOnly = false, version, open, refresh, playReview }: {
  topics: Topic[]; initialTopic?: string; initialLevel?: string; reviewOnly?: boolean; version: number;
  open: (id: number) => Promise<void>; refresh: () => void; playReview?: PlayReview;
}) {
  const [topic, setTopic] = useState(initialTopic);
  const [level, setLevel] = useState(initialLevel);
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<QuestionPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | "play" | null>(null);
  const [editingLevel, setEditingLevel] = useState<number | null>(null);
  const [count, setCount] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      api<QuestionPage>({ action: "list", topicId: topic ? Number(topic) : undefined,
        levelId: levelFilter(level), difficulty: difficulty || undefined, reviewOnly, search, offset }, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) return;
          if (offset > 0 && next.items.length === 0 && next.total < offset + 1) {
            setOffset(Math.max(0, Math.floor((next.total - 1) / 20) * 20));
          } else setList(next);
        })
        .catch((error) => { if (!controller.signal.aborted) setError(errorMessage(error)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, search ? 200 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [topic, level, difficulty, reviewOnly, search, offset, version]);

  async function run(id: number | "play", action: () => Promise<void>) {
    setBusy(id);
    setError("");
    try { await action(); } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(null); }
  }

  const available = Math.min(list?.total ?? 0, MAX_QUESTIONS);
  const activeCount = Math.min(count, available);

  return <div className="form-stack">
    <div className={reviewOnly ? "field-grid review-filters" : "form-stack tight"}>
      <Field label="Lọc chủ đề"><select value={topic} onChange={(event) => {
        setLoading(true); setTopic(event.target.value); setLevel(""); setEditingLevel(null); setOffset(0); setCount(1);
      }}>
        <option value="">Tất cả chủ đề</option>
        {topics.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>
      <LevelSelect topic={topics.find((item) => item.id === Number(topic))} label="Lọc Level/Cert" value={level}
        includeUnassigned onChange={(value) => { setLoading(true); setLevel(value); setEditingLevel(null); setOffset(0); setCount(1); }} />
      {reviewOnly && <Field label="Mức độ"><select value={difficulty} onChange={(event) => { setLoading(true); setDifficulty(event.target.value as Difficulty | ""); setOffset(0); setCount(1); }}>
        <option value="">Tất cả mức độ</option>
        {DIFFICULTIES.map((level) => <option key={level} value={level}>{labels[level]}</option>)}
      </select></Field>}
      <label className="search-field"><Icon name="search" size={17} /><input aria-label="Tìm câu hỏi" placeholder="Tìm câu hỏi…" maxLength={200}
        value={search} onChange={(event) => { setLoading(true); setSearch(event.target.value); setOffset(0); }} /></label>
    </div>
    {error && <Notice error>{error}</Notice>}
    {playReview && available > 0 && !search.trim() && <div className="review-play">
      <Field label="Số câu ôn"><select value={activeCount} onChange={(event) => setCount(Number(event.target.value))}>
        {Array.from({ length: available }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
      </select></Field>
      <button className="button primary" disabled={busy !== null || loading} onClick={() => void run("play", () =>
        playReview(activeCount, topic ? Number(topic) : undefined, difficulty || undefined, levelFilter(level)))}>
        <Icon name="play" size={17} /> {busy === "play" ? "Đang mở…" : "Bắt đầu ôn"}
      </button>
    </div>}
    {!list && loading && <p className="muted" role="status">Đang tải câu hỏi…</p>}
    {list?.items.length === 0 && !loading && <Empty icon={reviewOnly ? "bookmark" : "bank"} title={reviewOnly ? "Không có câu ôn tập" : "Không có câu hỏi"}>
      <p>{reviewOnly ? "Lưu câu hỏi bằng biểu tượng đánh dấu hoặc thử đổi bộ lọc." : "Thêm câu hỏi hoặc thử đổi bộ lọc."}</p>
    </Empty>}
    {list && list.items.length > 0 && <ul className="question-list" aria-busy={loading}>
      {list.items.map((item) => <li key={item.id}>
        <div className="question-row">
          <button className="question-link" disabled={busy !== null} onClick={() => void run(item.id, () => open(item.id))}>
            <span className="question-meta"><span>{item.topic}</span><span className="tag level-tag">{item.level ?? "Chưa gán"}</span>
              <span>{item.type === "single" ? "Một đáp án" : "Nhiều đáp án"}</span>
              {item.difficulty && <span className={`difficulty ${item.difficulty}`}>{labels[item.difficulty]}</span>}</span>
            <span className="question-link-title">{item.question}</span>
          </button>
          <Bookmark active={item.reviewed} busy={busy !== null} onClick={() => void run(item.id, async () => {
            await api({ action: "review", id: item.id, reviewed: !item.reviewed });
            refresh();
          })} />
        </div>
        {!reviewOnly && <button className="inline-link level-edit-toggle" type="button" disabled={busy !== null}
          aria-expanded={editingLevel === item.id} onClick={() => setEditingLevel(editingLevel === item.id ? null : item.id)}>
          {editingLevel === item.id ? "Đóng chỉnh sửa" : item.levelId ? "Đổi Level/Cert" : "Gán Level/Cert"}
        </button>}
        {!reviewOnly && editingLevel === item.id && <QuestionLevelEditor item={item} topic={topics.find((entry) => entry.id === item.topicId)}
          onSave={(levelId) => { if (busy === null) void run(item.id, async () => {
            await api({ action: "assignLevel", id: item.id, levelId });
            setEditingLevel(null);
            refresh();
          }); }} />}
      </li>)}
    </ul>}
    {list && list.total > 20 && <div className="pagination">
      <button className="icon-button" disabled={offset === 0 || loading} aria-label="Trang trước" onClick={() => setOffset((value) => value - 20)}><Icon name="arrowLeft" size={17} /></button>
      <span>{offset + 1}–{Math.min(offset + 20, list.total)} / {list.total}</span>
      <button className="icon-button" disabled={offset + 20 >= list.total || loading} aria-label="Trang sau" onClick={() => setOffset((value) => value + 20)}><Icon name="arrowRight" size={17} /></button>
    </div>}
  </div>;
}

export function ReviewPanel({ topics, version, refresh, open, playReview }: {
  topics: Topic[]; version: number; refresh: () => void; open: (id: number) => Promise<void>;
  playReview: PlayReview;
}) {
  return <>
    <SectionHeading index="04 / REVIEW DECK" title="Bộ thẻ ôn tập" subtitle="Mở lại những câu đã đánh dấu và lọc theo chủ đề, Level/Cert hoặc độ khó." />
    <section className="panel review-panel">
      <QuestionList topics={topics} reviewOnly version={version} open={open} refresh={refresh} playReview={playReview} />
    </section>
  </>;
}
