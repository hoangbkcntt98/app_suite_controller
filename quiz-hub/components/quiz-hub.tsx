"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_QUESTIONS, type Dashboard, type Difficulty, type QuizQuestion } from "@/lib/types";
import { BankPanel, ReviewPanel, TopicsPanel } from "./library";
import { QuizSession } from "./session";
import { api, errorMessage, Field, Icon, levelFilter, LevelSelect, Notice, type IconName } from "./ui";

const tabs = [
  { id: "play", label: "Chơi quiz", icon: "play" },
  { id: "topics", label: "Chủ đề", icon: "topics" },
  { id: "bank", label: "Ngân hàng", icon: "bank" },
  { id: "review", label: "Ôn tập", icon: "bookmark" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const empty: Dashboard = {
  topics: [], totals: { questions: 0, reviews: 0, rated: 0 }, aiEnabled: false, aiProviders: [], aiDefaultProvider: null,
};

function Hero() {
  return <section className="hero">
    <div className="hero-content">
      <p className="eyebrow hero-kicker"><span /> GÓC HỌC TẬP CỦA BẠN</p>
      <h1>Học từng câu.<br /><em>Nhớ lâu hơn.</em></h1>
      <p>Tự tạo quiz theo chủ đề, lật thẻ để xem đáp án và lưu những câu cần ôn lại.</p>
    </div>
    <div className="hero-art" aria-hidden="true">
      <span className="art-orbit orbit-one" /><span className="art-orbit orbit-two" />
      <span className="art-spark art-spark-one">✦</span><span className="art-spark art-spark-two">✧</span>
      <div className="art-card art-back"><span>QH / 03</span></div>
      <div className="art-card art-middle"><span>QH / 02</span></div>
      <div className="art-card art-front">
        <span className="art-label">QH / FLASHCARD</span>
        <span className="art-question">?</span>
        <span className="art-card-bottom"><span>01 / 10</span><Icon name="flip" size={18} /></span>
      </div>
    </div>
    <span className="hero-index" aria-hidden="true">STUDY DECK <span>01</span></span>
  </section>;
}

function QuickLink({ icon, title, detail, onClick }: { icon: IconName; title: string; detail: string; onClick: () => void }) {
  return <button className="quick-link" onClick={onClick}>
    <span className="quick-icon"><Icon name={icon} size={20} /></span>
    <span><strong>{title}</strong><small>{detail}</small></span>
    <Icon name="arrowRight" size={18} />
  </button>;
}

function PlayPanel({ dashboard, loading, start, navigate, openBank }: {
  dashboard: Dashboard; loading: boolean; start: (count: number, topicId?: number, levelId?: number | null) => Promise<void>;
  navigate: (tab: Tab) => void; openBank: (mode: "create" | "import") => void;
}) {
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedTopic = dashboard.topics.find((item) => item.id === Number(topic));
  const unassigned = selectedTopic ? selectedTopic.count - selectedTopic.levels.reduce((sum, item) => sum + item.count, 0) : 0;
  const total = !selectedTopic ? dashboard.totals.questions : level === "unassigned" ? unassigned
    : level ? selectedTopic.levels.find((item) => item.id === Number(level))?.count ?? 0 : selectedTopic.count;
  const max = Math.min(total, MAX_QUESTIONS);
  const activeCount = max ? Math.min(count, max) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCount || busy) return;
    setError("");
    setBusy(true);
    try {
      await start(activeCount, topic ? Number(topic) : undefined, levelFilter(level));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Hero />
    <div className="dashboard-grid">
      <section className="panel play-panel">
        <div className="panel-title">
          <div><p className="eyebrow">01 / QUICK PLAY</p><h2>Bắt đầu lượt chơi</h2></div>
          <span className="feature-icon"><Icon name="shuffle" size={22} /></span>
        </div>
        <form className="form-stack" onSubmit={submit}>
          <Field label="Chủ đề"><select value={topic} onChange={(event) => { setTopic(event.target.value); setLevel(""); setCount(5); setError(""); }}>
            <option value="">Tất cả chủ đề</option>
            {dashboard.topics.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.count} câu)</option>)}
          </select></Field>
          {selectedTopic && <LevelSelect topic={selectedTopic} value={level} includeUnassigned={unassigned > 0} counts
            onChange={(value) => { setLevel(value); setCount(5); setError(""); }} />}
          <div className="play-settings">
            <div>
              <span className="field-label" id="count-label">Số câu mỗi lượt</span>
              <div className="stepper" role="group" aria-labelledby="count-label">
                <button type="button" aria-label="Giảm số câu" disabled={activeCount <= 1 || busy}
                  onClick={() => setCount(activeCount - 1)}><Icon name="minus" size={17} /></button>
                <output aria-live="polite">{activeCount}</output>
                <button type="button" aria-label="Tăng số câu" disabled={!max || activeCount >= max || busy}
                  onClick={() => setCount(activeCount + 1)}><Icon name="plus" size={17} /></button>
              </div>
            </div>
            <button className="button primary play-start" disabled={busy || !max}><Icon name="play" size={17} /> {busy ? "Đang mở…" : "Bắt đầu quiz"}<Icon name="arrowRight" size={17} /></button>
          </div>
          {error && <Notice error>{error}</Notice>}
          {!loading && !total && <p className="play-hint">Chưa có câu hỏi. <button type="button" className="inline-link" onClick={() => openBank(dashboard.topics.length ? "create" : "import")}>
            {dashboard.topics.length ? "Thêm câu hỏi" : "Nhập tệp mẫu"}
          </button> để bắt đầu.</p>}
          {total > 0 && <p className="play-hint">Bốc câu hỏi ngẫu nhiên · Tối đa {max} câu mỗi lượt.</p>}
        </form>
      </section>
      <aside className="panel shelf">
        <div className="panel-title">
          <div><p className="eyebrow">THƯ VIỆN</p><h2>Sổ tay quiz</h2></div>
          <span className="shelf-mark" aria-hidden="true"><Icon name="bank" size={23} /></span>
        </div>
        <dl className="stat-row">
          <div><dt>Chủ đề</dt><dd>{dashboard.topics.length}</dd></div>
          <div><dt>Câu hỏi</dt><dd>{dashboard.totals.questions}</dd></div>
          <div><dt>Đã lưu</dt><dd>{dashboard.totals.reviews}</dd></div>
        </dl>
        <QuickLink icon="topics" title="Tạo chủ đề" detail="Sắp xếp theo nội dung học" onClick={() => navigate("topics")} />
        <QuickLink icon="upload" title="Nhập câu hỏi" detail="Từ tệp JSON hoặc CSV" onClick={() => openBank("import")} />
        <QuickLink icon="bookmark" title="Bộ thẻ ôn tập" detail="Xem lại những câu đã lưu" onClick={() => navigate("review")} />
      </aside>
    </div>
  </>;
}

export function QuizHub() {
  const [tab, setTab] = useState<Tab>("play");
  const [dashboard, setDashboard] = useState(empty);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [bank, setBank] = useState({ initialMode: "create" as "create" | "import", defaultTopic: "", defaultLevel: "", key: 0 });
  const [session, setSession] = useState<QuizQuestion[] | null>(null);
  const sequence = useRef(0);
  const location = useRef(0);

  const refresh = useCallback((signal?: AbortSignal) => {
    const id = ++sequence.current;
    void api<Dashboard>(undefined, signal)
      .then((data) => {
        if (id !== sequence.current || signal?.aborted) return;
        setDashboard(data);
        setLoadError("");
        setVersion((n) => n + 1);
      })
      .catch((error) => { if (id === sequence.current && !signal?.aborted) setLoadError(errorMessage(error)); })
      .finally(() => { if (id === sequence.current && !signal?.aborted) setLoaded(true); });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  function navigate(to: Tab) {
    location.current += 1;
    setSession(null);
    setTab(to);
    window.scrollTo(0, 0);
  }

  function openBank(initialMode: "create" | "import", id?: number, levelId?: number) {
    setBank((current) => ({ initialMode, defaultTopic: id ? String(id) : "", defaultLevel: levelId ? String(levelId) : "", key: current.key + 1 }));
    navigate("bank");
  }

  function showSession(questions: QuizQuestion[], from: number) {
    if (location.current !== from) return;
    setSession(questions);
    window.scrollTo(0, 0);
  }

  async function start(count: number, topicId?: number, levelId?: number | null, reviewOnly?: boolean, difficulty?: Difficulty) {
    const from = location.current;
    showSession(await api<QuizQuestion[]>({ action: "play", count, topicId, levelId, reviewOnly, difficulty }), from);
  }

  async function open(id: number) {
    const from = location.current;
    showSession([await api<QuizQuestion>({ action: "open", id })], from);
  }

  return <div className="site">
    <header className="site-header">
      <div className="shell header-inner">
        <button className="brand" onClick={() => navigate("play")} aria-label="Quiz Hub – trang chính">
          <span className="brand-symbol"><Icon name="logo" size={23} /></span><span>Quiz<span className="brand-separator"> Hub</span></span>
        </button>
        <nav className="main-nav" aria-label="Điều hướng chính">
          {tabs.map((item) => <button key={item.id} aria-current={tab === item.id ? "page" : undefined}
            onClick={() => item.id === "bank" && tab !== "bank" ? openBank("create") : navigate(item.id)}>
            <Icon name={item.icon} size={17} /><span>{item.label}</span>
          </button>)}
        </nav>
        <span className="header-index"><span /> PHÒNG HỌC</span>
      </div>
    </header>
    <main className="shell site-main" id="main">
      {loadError && <div className="load-error"><Notice error>{loadError}</Notice><button className="button secondary small" onClick={() => refresh()}>Thử lại</button></div>}
      {session ? <QuizSession initial={session} aiProviders={dashboard.aiProviders} aiDefaultProvider={dashboard.aiDefaultProvider}
        close={() => navigate(tab)} reviewDeck={() => navigate("review")} refresh={refresh} />
        : tab === "play" ? <PlayPanel dashboard={dashboard} loading={!loaded} start={start} navigate={navigate} openBank={openBank} />
          : tab === "topics" ? <TopicsPanel topics={dashboard.topics} refresh={refresh} onChoose={(id, levelId) => openBank("create", id, levelId)} />
            : tab === "bank" ? <BankPanel {...bank} key={bank.key} topics={dashboard.topics} version={version} refresh={refresh} open={open} onTopics={() => navigate("topics")} />
              : <ReviewPanel topics={dashboard.topics} version={version} refresh={refresh} open={open}
                playReview={(count, topicId, difficulty, levelId) => start(count, topicId, levelId, true, difficulty)} />}
    </main>
    <footer className="site-footer shell"><strong>QUIZ HUB</strong><span>Hiểu câu trả lời, không chỉ nhớ đáp án.</span><span>✦</span></footer>
  </div>;
}
