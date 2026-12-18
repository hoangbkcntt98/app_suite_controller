"use client";

import { useEffect, useRef, useState } from "react";
import { DIFFICULTIES, type AiProvider, type Difficulty, type QuizQuestion, type Result, type StudyStatus } from "@/lib/types";
import { api, Bookmark, errorMessage, Icon, labels, letters, Notice } from "./ui";

type Progress = { selected: number[]; result?: Result };
const providerNames: Record<AiProvider, string> = { openai: "OpenAI", "9router": "9Router" };

export function QuizSession({ initial, aiProviders, aiDefaultProvider, close, reviewDeck, refresh }: {
  initial: QuizQuestion[]; aiProviders: AiProvider[]; aiDefaultProvider: AiProvider | null;
  close: () => void; reviewDeck: () => void; refresh: () => void;
}) {
  const [questions, setQuestions] = useState(initial);
  const [progress, setProgress] = useState<Record<number, Progress>>({});
  const [index, setIndex] = useState(0);
  const [front, setFront] = useState(false);
  const [finished, setFinished] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [grading, setGrading] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<AiProvider | null>(null);
  const [ai, setAi] = useState<Record<string, { loading?: boolean; text?: string; error?: string }>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const current = questions[index];
  const provider = choice && aiProviders.includes(choice) ? choice : aiDefaultProvider;
  const explanationKey = `${current.id}:${provider ?? ""}`;
  const currentProgress = progress[current.id];
  const selected = currentProgress?.selected ?? [];
  const result = currentProgress?.result;
  const back = Boolean(result && !front);
  const showScore = finished && !inspecting;
  const last = index === questions.length - 1;
  const correctCount = Object.values(progress).filter((item) => item.result?.correct).length;

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [current.id, back, showScore]);

  function choose(id: number) {
    if (result || grading) return;
    const next = current.type === "single" ? [id] : selected.includes(id) ? selected.filter((pick) => pick !== id) : [...selected, id];
    setProgress((previous) => ({ ...previous, [current.id]: { selected: next } }));
  }

  async function submit(finish: boolean) {
    const targets = (finish ? questions : [current]).filter(({ id }) => !progress[id]?.result);
    setError("");
    setGrading(true);
    try {
      if (targets.length) {
        const results = await api<Result[]>({ action: "grade",
          submissions: targets.map(({ id }) => ({ id, selected: progress[id]?.selected ?? [] })),
        });
        setProgress((previous) => {
          const next = { ...previous };
          results.forEach((item) => { next[item.id] = { selected: previous[item.id]?.selected ?? [], result: item }; });
          return next;
        });
      }
      setFront(false);
      if (finish) { setFinished(true); setInspecting(false); }
      window.scrollTo(0, 0);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setGrading(false);
    }
  }

  function move(to: number) {
    setError("");
    setFront(false);
    setIndex(to);
    window.scrollTo(0, 0);
  }

  async function update(patch: { action: "review"; reviewed: boolean } | { action: "rate"; difficulty: Difficulty }) {
    const id = current.id;
    setSaving(id);
    setError("");
    try {
      const next = await api<StudyStatus>({ ...patch, id });
      setQuestions((previous) => previous.map((question) => question.id === id ? { ...question, ...next } : question));
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(null);
    }
  }

  async function askAi() {
    if (!provider) return;
    const id = current.id;
    const key = explanationKey;
    setAi((previous) => ({ ...previous, [key]: { loading: true } }));
    try {
      const { explanation } = await api<{ explanation: string }>({ action: "explain", id, provider });
      setAi((previous) => ({ ...previous, [key]: { text: explanation } }));
    } catch (error) {
      setAi((previous) => ({ ...previous, [key]: { error: errorMessage(error) } }));
    }
  }

  if (showScore) return <section className="panel score-card">
    <span className="score-icon"><Icon name="trophy" size={33} /></span>
    <p className="eyebrow">PHIÊN HỌC HOÀN TẤT</p>
    <h1 ref={heading} tabIndex={-1}>Kết quả của bạn</h1>
    <div className="score-number">{correctCount}<span> / {questions.length}</span></div>
    <p className="muted">câu trả lời đúng</p>
    <ul className="score-list">{questions.map((question, i) => <li key={question.id}>
      <button onClick={() => { move(i); setInspecting(true); }}>
        <span className={`result-icon ${progress[question.id]?.result?.correct ? "right" : "wrong"}`}>
          <Icon name={progress[question.id]?.result?.correct ? "check" : "close"} size={16} />
        </span>
        <span><strong>Câu {i + 1}</strong><span className="score-question">{question.question}</span></span>
        <Icon name="arrowRight" size={17} />
      </button>
    </li>)}</ul>
    <div className="score-actions">
      <button className="button secondary" onClick={reviewDeck}><Icon name="bookmark" size={17} /> Bộ thẻ ôn tập</button>
      <button className="button primary" onClick={close}>Về trang trước <Icon name="arrowRight" size={17} /></button>
    </div>
  </section>;

  const explanation = ai[explanationKey];
  return <section className="session">
    <div className="session-top">
      <button className="text-button" onClick={() => inspecting ? setInspecting(false) : close()}>
        <Icon name="arrowLeft" size={17} /> {inspecting ? "Về kết quả" : "Thoát lượt chơi"}
      </button>
      <span className="eyebrow">THẺ {String(index + 1).padStart(2, "0")} / {String(questions.length).padStart(2, "0")}</span>
    </div>
    <div className="progress-track" role="progressbar" aria-label="Vị trí câu hỏi" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index + 1}>
      <span style={{ width: `${100 * (index + 1) / questions.length}%` }} />
    </div>
    <div className="flip-stage">
      <article key={`${current.id}-${back ? "back" : "front"}`} className={`panel study-card ${back ? "card-back" : "card-front"}`}>
        <div className="study-meta">
          <div><span className="tag">{current.topic}</span>{current.level && <span className="tag level-tag">{current.level}</span>}
            <span className="study-kind">{current.type === "single" ? "Một đáp án" : "Nhiều đáp án"}</span></div>
          <Bookmark active={current.reviewed} busy={saving !== null} onClick={() => void update({ action: "review", reviewed: !current.reviewed })} />
        </div>
        <p className="eyebrow">{back ? "MẶT SAU / ĐÁP ÁN" : "MẶT TRƯỚC / CÂU HỎI"}</p>
        <h1 className="study-question" ref={heading} tabIndex={-1}>{current.question}</h1>
        {back && result ? <>
          <p className={`result-banner ${result.correct ? "right" : "wrong"}`}>
            <Icon name={result.correct ? "check" : "close"} size={19} />
            {result.correct ? "Chính xác!" : selected.length ? "Chưa đúng. Xem đáp án bên dưới." : "Bạn chưa chọn đáp án."}
          </p>
          <ul className="possible-answers reveal-answers">
            {current.answers.map((answer, i) => {
              const key = result.answers.find((item) => item.id === answer.id);
              const picked = selected.includes(answer.id);
              return <li key={answer.id} className={`answer-option${key?.correct ? " correct-option" : picked ? " incorrect-option" : ""}`}>
                <span className="answer-letter">{letters[i]}</span>
                <div><span className="answer-text">{answer.text}</span>
                  {(key?.correct || picked) && <span className="answer-status">
                    {key?.correct ? "Đáp án đúng" : "Không đúng"}{picked ? " · Bạn đã chọn" : ""}
                  </span>}
                  {key?.note && <p className="answer-note"><strong>Ghi chú:</strong> {key.note}</p>}</div>
                {key?.correct ? <Icon name="check" size={18} /> : picked ? <Icon name="close" size={18} /> : null}
              </li>;
            })}
          </ul>
          <div className="study-tools">
            <div>
              <p className="field-label">Câu này khó đến đâu?</p>
              <div className="rating-group">
                {DIFFICULTIES.map((level) => <button className={`rating ${level}`} key={level}
                  aria-pressed={current.difficulty === level} disabled={saving !== null}
                  onClick={() => void update({ action: "rate", difficulty: level })}>{labels[level]}</button>)}
              </div>
            </div>
            <div className="ai-tools">
              {aiProviders.length > 1 && <label className="field ai-provider">
                <span className="field-label">Nhà cung cấp AI</span>
                <select value={provider ?? ""} onChange={(event) => setChoice(event.target.value as AiProvider)}>
                  {aiProviders.map((option) => <option value={option} key={option}>{providerNames[option]}</option>)}
                </select>
              </label>}
              <button className="button secondary small ask-ai" disabled={!provider || explanation?.loading || Boolean(explanation?.text)}
                title={provider ? providerNames[provider] : "AI chưa được cấu hình trên máy chủ."} onClick={() => void askAi()}>
                <Icon name="spark" size={16} /> {explanation?.loading ? "Đang hỏi AI…" : "Hỏi AI"}
              </button>
            </div>
          </div>
          {!provider && <p className="ai-hint">AI chưa được cấu hình.</p>}
          {explanation?.error && <Notice error>{explanation.error}</Notice>}
          {explanation?.text && provider && <div className="ai-explanation" role="status"><h2><Icon name="spark" size={16} /> Giải thích từ {providerNames[provider]}</h2><p>{explanation.text}</p></div>}
        </> : <fieldset className="possible-answers">
          <legend>{current.type === "single" ? "Chọn một đáp án." : "Chọn tất cả đáp án đúng."}</legend>
          {current.answers.map((answer, i) => {
            const picked = selected.includes(answer.id);
            return <label key={answer.id} className={`answer-option${picked ? " selected-option" : ""}${result ? " locked-option" : ""}`}>
              <input type={current.type === "single" ? "radio" : "checkbox"} name={`quiz-${current.id}`}
                checked={picked} disabled={Boolean(result) || grading} onChange={() => choose(answer.id)} />
              <span className="answer-letter">{letters[i]}</span>
              <span className="answer-text">{answer.text}</span>
              <span className={`pick-indicator ${current.type}`} aria-hidden="true">{picked && <Icon name="check" size={13} />}</span>
            </label>;
          })}
        </fieldset>}
        {error && <Notice error>{error}</Notice>}
        <div className="study-card-footer">
          <button className={`button ${back ? "secondary" : "primary"}`} disabled={grading || (!result && selected.length === 0)}
            onClick={() => {
              if (!result) { void submit(false); return; }
              setFront(back);
              window.scrollTo(0, 0);
            }}>
            <Icon name="flip" size={17} /> {grading ? "Đang chấm…" : back ? "Xem câu hỏi" : "Lật thẻ xem đáp án"}
          </button>
        </div>
      </article>
    </div>
    <div className="session-nav">
      <div>{index > 0 && <button className="icon-button nav-arrow" aria-label="Câu trước" title="Câu trước" disabled={grading} onClick={() => move(index - 1)}><Icon name="arrowLeft" /></button>}</div>
      <div className="session-dots" aria-hidden="true">{questions.map(({ id }, i) =>
        <span key={id} className={i === index ? "current" : progress[id]?.result ? "done" : ""} />)}</div>
      <div>{!last ? <button className="icon-button nav-arrow" aria-label="Câu tiếp theo" title="Câu tiếp theo" disabled={grading} onClick={() => move(index + 1)}><Icon name="arrowRight" /></button>
        : <button className="button primary" disabled={grading} onClick={() => inspecting ? setInspecting(false) : void submit(true)}>
          <Icon name="check" size={17} /> {inspecting ? "Kết quả" : "Kết thúc"}
        </button>}</div>
    </div>
  </section>;
}
