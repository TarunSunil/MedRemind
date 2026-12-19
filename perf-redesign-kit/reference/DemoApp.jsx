import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import GlassSurface from './GlassSurface';
import ICONS from './icons.json';

const CHROMIUM = (() => { const ua = navigator.userAgent; if ((/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) || /Firefox\//.test(ua)) return false; const p = document.createElement('div'); p.style.backdropFilter = 'url(#g)'; return p.style.backdropFilter !== ''; })();
const Icon = ({ n, className = 'i' }) => <svg className={className} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[n] }} />;

const TODAY = [['8:00 AM', 'Levothyroxine', 'Empty stomach', 'done'], ['9:00 AM', 'Cetirizine', 'One tablet', 'done'], ['11:00 AM', 'Amoxicillin', 'With food', 'miss'], ['1:30 PM', 'Metformin 500 mg', 'With Atorvastatin', 'next'], ['7:30 PM', 'Metformin 500 mg', 'After dinner', 'later']];
const MEDS = [['Levothyroxine', '8:00 AM', 'Day 3 of 30'], ['Cetirizine', '9:00 AM · 9:00 PM', 'Day 1 of 5'], ['Amoxicillin', '11:00 AM · 7:00 PM', 'Day 4 of 10'], ['Metformin 500 mg', '1:30 PM · 7:30 PM', 'Day 12 of 90']];
const TIMES = { 1: ['9:00 AM'], 2: ['9:00 AM', '9:00 PM'], 3: ['8:00 AM', '1:30 PM', '7:30 PM'], 4: ['8:00 AM', '12:45 PM', '5:15 PM', '10:00 PM'] };
const STATE = { done: ['check', 'Taken'], miss: ['x', 'Missed'], next: ['clock', 'Up next'], later: [null, 'Later'] };

function Switch({ label, on, set }) {
  return <div className="sw"><span>{label}</span><button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} /></div>;
}
function Seg({ value, set, items }) {
  return <div className="seg">{items.map(([v, l]) => <button key={v} type="button" className="opt" aria-pressed={value === v} onClick={() => set(v)}>{value === v && <Icon n="check" />}{l}</button>)}</div>;
}

export default function App() {
  const [view, setView] = useState('meds');
  const [sheet, setSheet] = useState(null);
  const [per, setPer] = useState(3);
  const [days, setDays] = useState(5);
  const [confirm, setConfirm] = useState(false);
  const [call, setCall] = useState(false);
  const [text, setText] = useState('lg');
  const [theme, setTheme] = useState('system');
  const [calm, setCalm] = useState(false);
  const [simple, setSimple] = useState(false);
  const [quality, setQuality] = useState('light');
  const tabs = useRef(null);
  const [ind, setInd] = useState({ left: 0, width: 0 });
  const set = (k, v) => { const r = document.documentElement; v ? (r.dataset[k] = v) : delete r.dataset[k]; };
  useEffect(() => set('text', text === 'lg' ? '' : text), [text]);
  useEffect(() => set('theme', theme === 'system' ? '' : theme), [theme]);
  useEffect(() => set('motion', calm ? 'reduced' : ''), [calm]);
  useEffect(() => set('glass', simple ? 'simple' : ''), [simple]);
  useLayoutEffect(() => { const m = () => { const b = tabs.current?.querySelector('[aria-current=page]'); if (b) setInd({ left: b.offsetLeft, width: b.offsetWidth }); }; m(); addEventListener('resize', m); const t = setTimeout(m, 500); return () => { removeEventListener('resize', m); clearTimeout(t); }; }, [view, text]);
  const open = (s) => { setConfirm(false); setSheet(s); };

  return (
    <>
      <main className="wrap">
        <header className="top"><span className="mark">MedReminder</span><span className="date num">Sat 12 Dec</span></header>

        {view === 'meds' && (<>
          <section className="hero-shell rise"><div className="hero-core">
            <p className="muted">Next reminder</p>
            <p className="display num">1:30<small>PM</small></p>
            <p className="hero-meds">Metformin 500 mg and Atorvastatin</p>
            <p className="muted">in 2 hr 14 min</p>
            <button className="btn" onClick={() => open('add')}>Add a medicine<span className="ico"><Icon n="plus" /></span></button>
          </div></section>

          <section className="sec"><h2>Today</h2>
            <ul className="rows">{TODAY.map(([t, n, s, st]) => (
              <li key={t + n}><div className="row"><time className="num">{t}</time><div><b>{n}</b><span className="sub">{s}</span>
                <span className={'state ' + st}>{STATE[st][0] && <Icon n={STATE[st][0]} />}{STATE[st][1]}</span></div></div></li>))}</ul>
          </section>

          <section className="sec"><h2>Your medicines</h2>
            <ul className="rows">{MEDS.map(([n, t, d]) => (
              <li key={n}><button className="row med" onClick={() => open('med')}><div><b>{n}</b><span className="sub num">{t}</span><span className="sub">{d}</span></div><Icon n="caret-right" /></button></li>))}</ul>
          </section>
        </>)}

        {view === 'history' && (
          <section><h2 style={{ fontSize: '1.9rem', letterSpacing: '-.03em', marginBottom: '.6rem' }}>History</h2>
            <ul className="rows">{[['Today', '8:00 AM', 'Levothyroxine', 'done'], ['Today', '9:00 AM', 'Cetirizine', 'done'], ['Today', '11:00 AM', 'Amoxicillin', 'miss'], ['Yesterday', '7:30 PM', 'Metformin 500 mg', 'done'], ['Yesterday', '1:30 PM', 'Metformin 500 mg', 'done']].map(([d, t, n, st]) => (
              <li key={d + t + n}><div className="row"><time className="num">{t}<span className="sub">{d}</span></time><div><b>{n}</b><span className={'state ' + st}><Icon n={STATE[st][0]} />{STATE[st][1]}</span></div></div></li>))}</ul></section>
        )}

        {view === 'settings' && (
          <section><h2 style={{ fontSize: '1.9rem', letterSpacing: '-.03em', marginBottom: '1.2rem' }}>Settings</h2>
            <div className="field"><span className="l">Text size</span><Seg value={text} set={setText} items={[['lg', 'Large'], ['xl', 'Larger'], ['xxl', 'Largest']]} /></div>
            <div className="field"><span className="l">Theme</span><Seg value={theme} set={setTheme} items={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} /></div>
            <div className="field"><span className="l">Glass quality</span><Seg value={quality} set={setQuality} items={[['light', 'Light (smoothest)'], ['full', 'Full (refraction)']]} /></div>
            <Switch label="Calm motion" on={calm} set={setCalm} />
            <Switch label="Simple look (no glass)" on={simple} set={setSimple} />
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '1.2rem', marginTop: '.4rem' }} className="actions"><button className="ghost" onClick={() => setCall(true)}>Preview the reminder screen</button></div>
          </section>
        )}
      </main>

      <div className="edge-fade" aria-hidden="true" />
      <div className="tabs-wrap">
        {quality === 'full' && !simple && CHROMIUM ? (
          <GlassSurface width="100%" height="5rem" borderRadius={999} borderWidth={0.1} distortionScale={-70} blur={10} opacity={0.95} displace={0.8} saturation={1.25} brightness={56} backgroundOpacity={0.72} greenOffset={2} blueOffset={4} refraction>
          <nav className="tabs" ref={tabs} aria-label="Sections">
            <span className="tab-ind" style={{ width: ind.width, transform: `translateX(${ind.left}px)` }} />
            {[['meds', 'Meds', 'pill'], ['history', 'History', 'clock-counter-clockwise'], ['settings', 'Settings', 'gear-six']].map(([id, l, ic]) => (
              <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon n={ic} />{l}</button>))}
          </nav>
          </GlassSurface>
        ) : (
          <div className="bar-light">
          <nav className="tabs" ref={tabs} aria-label="Sections">
            <span className="tab-ind" style={{ width: ind.width, transform: `translateX(${ind.left}px)` }} />
            {[['meds', 'Meds', 'pill'], ['history', 'History', 'clock-counter-clockwise'], ['settings', 'Settings', 'gear-six']].map(([id, l, ic]) => (
              <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon n={ic} />{l}</button>))}
          </nav>
          </div>
        )}
      </div>

      <div className={'scrim' + (sheet ? ' on' : '')} onClick={() => setSheet(null)} />
      <div className={'sheet' + (sheet ? ' on' : '')} role="dialog" aria-modal="true" aria-label={sheet === 'add' ? 'Add a medicine' : 'Medicine details'} inert={!sheet || undefined}>
        <div className="grab" />
        {sheet === 'add' && (<>
          <h2>Add a medicine</h2>
          <div className="field"><label htmlFor="n">Name</label><input id="n" className="input" defaultValue="Metformin 500 mg" /></div>
          <div className="field"><span className="l">Times per day</span><div className="seg">{[1, 2, 3, 4].map(n => <button key={n} className="opt num" aria-pressed={per === n} onClick={() => setPer(n)}>{per === n && <Icon n="check" />}{n}</button>)}</div></div>
          <div className="field"><span className="l">Reminder times</span><div className="seg">{TIMES[per].map(t => <button key={t} className="opt num">{t}</button>)}</div></div>
          <div className="field"><span className="l">For how many days</span><div className="stepper"><button className="opt" aria-label="Fewer days" onClick={() => setDays(d => Math.max(1, d - 1))}><Icon n="minus" /></button><b className="num">{days} days</b><button className="opt" aria-label="More days" onClick={() => setDays(d => d + 1)}><Icon n="plus" /></button></div></div>
          <button className="btn accent block" onClick={() => setSheet(null)}>Save medicine</button>
        </>)}
        {sheet === 'med' && (<>
          <h2>Metformin 500 mg</h2>
          <p className="muted num" style={{ marginBottom: '1.4rem' }}>1:30 PM · 7:30 PM · Day 12 of 90</p>
          <div className="actions" style={{ marginBottom: '1rem' }}><button className="ghost"><Icon n="speaker-high" /> Hear it</button><button className="ghost"><Icon n="pencil-simple" /> Edit pronunciation</button></div>
          {confirm ? <div className="actions"><button className="ghost danger" onClick={() => setSheet(null)}>Yes, delete it</button><button className="ghost" onClick={() => setConfirm(false)}>Keep it</button></div>
            : <button className="ghost danger" onClick={() => setConfirm(true)}><Icon n="trash" /> Delete</button>}
        </>)}
      </div>

      <div className={'call' + (call ? ' on' : '')} role="alertdialog" aria-modal="true" aria-labelledby="cn" inert={!call || undefined}>
        <div><p className="when num">1:30 PM · Time for your medicine</p><p className="big num" aria-hidden="true">1:30</p><h2 id="cn" className="names">Metformin 500 mg and Atorvastatin</h2></div>
        <div className="acts"><button className="cbtn taken" onClick={() => setCall(false)}>Taken</button><button className="cbtn snooze" onClick={() => setCall(false)}>Snooze 10 min</button><button className="cbtn skip" onClick={() => setCall(false)}>Skip this dose</button></div>
      </div>
    </>
  );
}
