import { useEffect, useState } from 'react';
import { Check, BookOpen, ClipboardCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { dateKey, inPeriod } from '../../shared/money';
import {
  Button,
  FormError,
  Loading,
  Notice,
  PageHeading,
  Progress,
  SectionHead,
  useSubmit,
} from '../components/ui';
export function Habits() {
  const { profile: p, perform, notify, busy } = useApp(),
    done = p.reviews.includes(dateKey()),
    count = p.reviews.filter((date) => inPeriod({ date })).length;
  const { submit, pending, error } = useSubmit(async () => {
    await perform({ type: 'review' });
    notify('Peninjauan hari ini tercatat. Terima kasih sudah meluangkan waktu.');
  });
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + index);
    return {
      key: dateKey(date),
      date: date.getDate(),
      label: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'][index],
    };
  });
  return (
    <>
      <PageHeading
        title="Kebiasaan kecil, pelan-pelan."
        subtitle="Luangkan sebentar untuk mengenali catatan dan keputusanmu."
      />
      <div className="habits-grid">
        <section className="panel habit-challenge">
          <ClipboardCheck size={30} aria-hidden="true" />
          <h2>
            Kenali uangmu,
            <br />3 hari minggu ini.
          </h2>
          <p>
            Tinjau catatanmu. Ada pengeluaran yang terlewat? Kamu bisa melengkapinya, lalu cocokkan
            dengan uang yang ada.
          </p>
          <div className="review-calendar">
            {dates.map((day) => (
              <div
                key={day.key}
                className={`${p.reviews.includes(day.key) ? 'done' : ''} ${day.key === dateKey() ? 'today' : ''}`}
                aria-label={
                  day.label +
                  ' ' +
                  day.date +
                  (p.reviews.includes(day.key) ? ', sudah ditinjau' : '')
                }
              >
                <span>{day.label}</span>
                <strong>
                  {p.reviews.includes(day.key) ? <Check size={19} aria-hidden="true" /> : day.date}
                </strong>
              </div>
            ))}
          </div>
          <Progress
            value={Math.min(100, (count / 3) * 100)}
            label="Progres meninjau catatan tiga hari"
          />
          <div className="row-between">
            <span className="helper-text">{count} dari 3 hari ditinjau</span>
            {count >= 3 && <span className="status-label discussed">Tantangan tercapai</span>}
          </div>
          <form onSubmit={submit} className="form-stack">
            <FormError error={error} />
            <Button type="submit" loading={pending} disabled={done || busy}>
              {done ? (
                <>
                  <Check size={18} aria-hidden="true" />
                  Sudah ditinjau hari ini
                </>
              ) : (
                'Aku sudah meninjau catatanku'
              )}
            </Button>
          </form>
          <p className="helper-text">Ditandai olehmu, sebagai pengingat untuk diri sendiri.</p>
        </section>
        <div className="habits-side">
          <section className="learning-preview">
            <BookOpen size={28} aria-hidden="true" />
            <h2>Belajar sebentar</h2>
            <p>
              Tiga pertanyaan tentang keputusan uang sehari-hari. Ada penjelasan setelah menjawab.
            </p>
            <Link to="/belajar" className="btn btn-secondary">
              Buka kuis singkat
            </Link>
          </section>
          <Notice>
            Pencapaian merayakan konsistensi, bukan banyaknya uang. Setiap anak punya jumlah uang
            saku dan kebutuhan yang berbeda.
          </Notice>
        </div>
      </div>
    </>
  );
}
export function Quiz() {
  const { profile: p, perform, busy } = useApp(),
    [questions, setQuestions] = useState(null),
    [loadError, setLoadError] = useState(''),
    [actionError, setActionError] = useState('');
  async function load() {
    setLoadError('');
    try {
      setQuestions((await api('/questions')).questions);
    } catch (e) {
      setLoadError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function act(action) {
    setActionError('');
    try {
      await perform(action);
    } catch (e) {
      setActionError(e.message);
    }
  }
  if (!questions)
    return (
      <>
        <PageHeading title="Belajar sebentar" subtitle="Bekal kecil untuk keputusan sehari-hari." />
        {loadError ? (
          <div className="panel">
            <FormError error={loadError} />
            <Button onClick={load}>Coba muat lagi</Button>
          </div>
        ) : (
          <Loading label="Memuat pertanyaan…" />
        )}
      </>
    );
  const quiz = p.quiz,
    question = questions[quiz.index],
    answered = quiz.answer !== null;
  return (
    <>
      <PageHeading
        title="Belajar sebentar"
        subtitle="Pahami alasannya, lalu coba pada keputusanmu sendiri."
      />
      <section className="panel quiz-panel">
        {quiz.finished ? (
          <div className="quiz-finished">
            <BookOpen size={42} aria-hidden="true" />
            <h2>Bekal baru untukmu.</h2>
            <strong>
              {quiz.score} / {questions.length * 20} poin
            </strong>
            <p>
              {quiz.score === questions.length * 20
                ? 'Semua jawabanmu tepat. Pilih satu hal yang bisa kamu terapkan hari ini.'
                : 'Setiap penjelasan bisa jadi bekal. Kamu boleh mencoba lagi kapan pun.'}
            </p>
            <FormError error={actionError} />
            <Button onClick={() => act({ type: 'quizReset' })} loading={busy}>
              Coba kuis lagi
            </Button>
            <Link to="/kebiasaan" className="text-link">
              Kembali ke kebiasaan
            </Link>
          </div>
        ) : (
          <>
            <div className="row-between">
              <span>
                Pertanyaan {quiz.index + 1} dari {questions.length}
              </span>
              <strong>{quiz.score} poin</strong>
            </div>
            <Progress
              value={((quiz.index + (answered ? 1 : 0)) / questions.length) * 100}
              label="Progres kuis"
            />
            <h2 className="quiz-question">{question.text}</h2>
            <div className="quiz-options">
              {question.options.map((option, index) => (
                <button
                  key={option}
                  type="button"
                  disabled={answered || busy}
                  className={`quiz-option ${answered && index === question.correct ? 'correct' : answered && index === quiz.answer ? 'incorrect' : ''}`}
                  onClick={() => act({ type: 'quizAnswer', answer: index })}
                >
                  <span>{['A', 'B', 'C'][index]}</span>
                  {option}
                  {answered && index === question.correct && (
                    <Check size={19} aria-label="Jawaban benar" />
                  )}
                </button>
              ))}
            </div>
            {answered && (
              <div className="quiz-explanation">
                <strong>
                  {quiz.answer === question.correct ? 'Tepat sekali.' : 'Yuk, pahami bersama.'}
                </strong>
                <p>{question.explanation}</p>
              </div>
            )}
            <FormError error={actionError} />
            {answered && (
              <Button onClick={() => act({ type: 'quizNext' })} loading={busy}>
                {quiz.index === questions.length - 1 ? 'Lihat hasil' : 'Pertanyaan berikutnya'}
              </Button>
            )}
          </>
        )}
      </section>
    </>
  );
}
