import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Printer, FileDown, Search, Plus, Trash2, Eraser, UserCheck } from 'lucide-react';
import type { Airman } from '../types';
import { getActiveOfficeIdentity } from '../firebase';
import { exportElementToPdf } from '../utils/pdfExport';

export type TdyFormKind = 'offr' | 'airmen' | 'prottayon';

const TITLES: Record<TdyFormKind, string> = {
  offr: 'Movement Form - Offr',
  airmen: 'Movement Form - Airmen/MODC',
  prottayon: 'প্রত্যয়ন পত্র',
};

const bn = (s: string | number) => String(s).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const inputStyle: React.CSSProperties = {
  border: 'none', borderBottom: '1px dotted #555', background: 'transparent',
  font: 'inherit', color: 'inherit', outline: 'none', padding: '0 4px', minWidth: 60,
};
const plainInput: React.CSSProperties = { ...inputStyle, borderBottom: '1px dotted transparent' };

function F({ v, on, w, style, placeholder }: { v: string; on: (s: string) => void; w?: number | string; style?: React.CSSProperties; placeholder?: string }) {
  return <input value={v} placeholder={placeholder} onChange={(e) => on(e.target.value)} style={{ ...inputStyle, width: w ?? 180, ...style }} />;
}

interface Row { svc: string; rank: string; name: string; trade: string; remarks: string }

export const TdyFormsView: React.FC<{ kind: TdyFormKind; airmen: Airman[] }> = ({ kind, airmen }) => {
  const identity = useMemo(() => { try { return getActiveOfficeIdentity(); } catch { return null; } }, []);
  const officeName = identity?.officeName || '';
  const officeBase = identity?.officeBase || '';
  const draftKey = `baf_tdy_form_${identity?.officeCode || 'office'}_${kind}_v1`;

  const defaults = useMemo<Record<string, string>>(() => ({
    person: '', moveVerb: 'Will back from', moveType: 'tdy', destination: '', reportTo: '',
    departure: '', auth: 'Awaiting', warrant: 'N/A', conveyance: 'As per PR(P)', reception: '', remarks: '',
    sigName: '', sigRank: '', sigAppt: '', unit: officeName, base: officeBase,
    distribution: 'Act:\nAir Secy’s Br\nFile Copy',
    purpose: 'অস্থায়ী কর্তব্য শেষ', authority: '', authType: 'AOC', authDate: '', formDate: '',
    departDate: '', arriveDate: '', destPlace: '', travelMode: 'By Road',
    distBn: '(১)  বিএএফ রেকর্ড অফিস\n(২)  প্রভোস্ট মার্শাল পরিদপ্তর\n(৩)  ফাইল কপি',
    bdNo: '', rank: '', name: '', trade: '', wingUnit: officeName, baseBn: '',
    fromDate: '', toDate: '', ivNo: '',
    s2Name: '', s2Rank: '', s3Name: '', s3Rank: '', s4Name: '', s4Rank: '',
  }), [officeName, officeBase]);

  const [f, setF] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) return { ...defaults, ...(JSON.parse(raw).f || {}) };
    } catch {}
    return defaults;
  });
  const [rows, setRows] = useState<Row[]>(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) { const r = JSON.parse(raw).rows; if (Array.isArray(r) && r.length) return r; }
    } catch {}
    return [{ svc: '', rank: '', name: '', trade: '', remarks: '' }];
  });
  const [query, setQuery] = useState('');
  const [showList, setShowList] = useState(false);
  const [busy, setBusy] = useState(false);
  const paperId = `tdy-paper-${kind}`;

  useEffect(() => {
    try { localStorage.setItem(draftKey, JSON.stringify({ f, rows })); } catch {}
  }, [f, rows, draftKey]);

  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return airmen.filter((a) => a.active !== false && (
      (a.bdNo || '').toLowerCase().includes(q) || (a.name || '').toLowerCase().includes(q) ||
      (a.fullName || '').toLowerCase().includes(q) || (a.rank || '').toLowerCase().includes(q)
    )).slice(0, 8);
  }, [query, airmen]);

  const pickPerson = (a: Airman) => {
    const full = a.fullName || a.name || '';
    const bd = (a.bdNo || '').replace(/^BD\/?/i, '');
    if (kind === 'offr') {
      setF((p) => ({ ...p, person: `${a.rank} ${full} (BD/${bd}), ${a.trade || ''}`.trim() }));
    } else if (kind === 'airmen') {
      setRows((p) => {
        const next = [...p];
        const idx = next.findIndex((r) => !r.name && !r.svc);
        const row = { svc: bd, rank: a.rank || '', name: full, trade: a.trade || '', remarks: '' };
        if (idx >= 0) next[idx] = row; else next.push(row);
        return next;
      });
    } else {
      setF((p) => ({ ...p, bdNo: bn(bd), rank: a.rank || '', name: full, trade: a.trade || '', wingUnit: p.wingUnit || officeName }));
    }
    setQuery(''); setShowList(false);
  };

  const days = useMemo(() => {
    const a = Date.parse(f.fromDate), b = Date.parse(f.toDate);
    if (isNaN(a) || isNaN(b) || b < a) return '';
    return bn(Math.round((b - a) / 86400000) + 1);
  }, [f.fromDate, f.toDate]);

  const fileBase = () => {
    const who = kind === 'airmen' ? (rows[0]?.name || '') : kind === 'prottayon' ? f.name : f.person;
    return `${TITLES[kind]}${who ? ' - ' + who.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60).trim() : ''}`;
  };

  const handlePdf = async () => {
    setBusy(true);
    try { await exportElementToPdf({ elementId: paperId, fileName: fileBase(), format: 'a4', orientation: 'portrait', marginMm: 0 }); }
    catch {} finally { setBusy(false); }
  };

  const handlePrint = () => {
    const el = document.getElementById(paperId);
    if (!el) return;
    const clone = el.cloneNode(true) as HTMLElement;
    const origInputs = el.querySelectorAll('input, textarea, select');
    const cloneInputs = clone.querySelectorAll('input, textarea, select');
    cloneInputs.forEach((ci, i) => {
      const oi = origInputs[i] as HTMLInputElement;
      const span = document.createElement('span');
      span.textContent = oi.value || '';
      span.style.cssText = (ci as HTMLElement).style.cssText + ';border-bottom:none;display:inline-block;white-space:pre-wrap;';
      ci.replaceWith(span);
    });
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(`<!doctype html><html><head><title>${fileBase()}</title><style>@page{size:A4;margin:0}body{margin:0}${kind === 'prottayon' ? '' : ''}</style></head><body>${clone.outerHTML}</body></html>`);
    doc.close();
    setTimeout(() => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => iframe.remove(), 1000); }, 300);
  };

  const clearDraft = () => { setF(defaults); setRows([{ svc: '', rank: '', name: '', trade: '', remarks: '' }]); };

  const paper: React.CSSProperties = {
    width: 794, minHeight: 1123, background: '#fff', color: '#111', margin: '0 auto',
    padding: '56px 64px', boxSizing: 'border-box', fontFamily: "'Times New Roman', Times, serif",
    fontSize: 17, lineHeight: 1.55, boxShadow: '0 4px 24px rgba(0,0,0,.25)', position: 'relative',
  };
  const bnFont: React.CSSProperties = { fontFamily: "'Noto Serif Bengali','Hind Siliguri',serif" };

  const sigBlock = (nameK: string, rankK: string, apptK?: string, labels = ['Signature', 'Name', 'Rank', 'Appointment']) => (
    <div style={{ marginLeft: 'auto', width: 300 }}>
      <div>{labels[0]}<F v={f[nameK + '__sig'] || ''} on={set(nameK + '__sig')} w={190} /></div>
      <div>{labels[1]}<F v={f[nameK]} on={set(nameK)} w={230} /></div>
      <div>{labels[2]}<F v={f[rankK]} on={set(rankK)} w={230} /></div>
      {apptK && <div>{labels[3]}<F v={f[apptK]} on={set(apptK)} w={190} /></div>}
    </div>
  );

  const strike = (options: string[], value: string, onPick: (v: string) => void, sep = '/') => (
    <span>{options.map((o, i) => (
      <React.Fragment key={o}>
        {i > 0 && sep}
        <span onClick={() => onPick(o)} title="Select"
          style={{ cursor: 'pointer', textDecoration: o === value ? 'none' : 'line-through', fontWeight: o === value ? 600 : 400 }}>{o}</span>
      </React.Fragment>
    ))}</span>
  );

  const renderOffr = () => {
    const rowsDef: [string, React.ReactNode][] = [
      ['Rank, Name, Svc No & Br', <F v={f.person} on={set('person')} w={330} placeholder="Flt Lt … (BD/…), Br" />],
      ['', null],
    ];
    const line = (no: number, label: React.ReactNode, val: React.ReactNode) => (
      <div key={no} style={{ display: 'flex', marginBottom: 22 }}>
        <div style={{ width: 34 }}>{no}.</div>
        <div style={{ width: 300 }}>{label}</div>
        <div style={{ width: 26 }}>:</div>
        <div style={{ flex: 1 }}>{val}</div>
      </div>
    );
    return (
      <div id={paperId} style={paper}>
        <div style={{ textAlign: 'center', letterSpacing: 1, marginBottom: 26 }}>CONFIDENTIAL</div>
        <div style={{ textAlign: 'right', marginBottom: 18 }}>BAF Form-20201<br />(Revised 1997)</div>
        <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 20, textDecoration: 'underline', marginBottom: 36 }}>MOVEMENT FORM : BAF OFFICERS</div>
        {line(1, 'Rank, Name, Svc No & Br', rowsDef[0][1])}
        {line(2, <span>
          <select value={f.moveVerb} onChange={(e) => set('moveVerb')(e.target.value)} style={{ ...plainInput, font: 'inherit', appearance: 'none', cursor: 'pointer' }}>
            <option>Will back from</option><option>Will proceed on</option><option>Will report on</option>
          </select>{' '}{strike(['Posting', 'att', 'tdy'], f.moveType, set('moveType'))} to
        </span>, <F v={f.destination} on={set('destination')} w={320} />)}
        {line(3, 'Will Report to', <F v={f.reportTo} on={set('reportTo')} w={320} />)}
        {line(4, 'Departure Date & Time', <F v={f.departure} on={set('departure')} w={320} placeholder="19 Dec 26" />)}
        {line(5, 'Auth for Movement', <F v={f.auth} on={set('auth')} w={320} />)}
        {line(6, 'Railway Warrant', <F v={f.warrant} on={set('warrant')} w={320} />)}
        {line(7, 'Mode of Conveyance', <F v={f.conveyance} on={set('conveyance')} w={320} />)}
        {line(8, 'Reception', <F v={f.reception} on={set('reception')} w={320} />)}
        {line(9, 'Remarks', <F v={f.remarks} on={set('remarks')} w={320} />)}
        <div style={{ marginTop: 56 }}>{sigBlock('sigName', 'sigRank', 'sigAppt')}</div>
        <div style={{ marginTop: 30 }}>
          <div>Unit: <F v={f.unit} on={set('unit')} w={300} style={plainInput} /></div>
          <div style={{ marginTop: 14 }}>Base: <F v={f.base} on={set('base')} w={300} style={plainInput} /></div>
          <textarea value={f.distribution} onChange={(e) => set('distribution')(e.target.value)} rows={4}
            style={{ ...plainInput, width: 340, marginTop: 14, lineHeight: 1.9, resize: 'none' }} />
        </div>
        <div style={{ textAlign: 'center', letterSpacing: 1, position: 'absolute', bottom: 44, left: 0, right: 0 }}>CONFIDENTIAL</div>
      </div>
    );
  };

  const renderAirmen = () => {
    const totalRows = Math.max(12, rows.length);
    const emptyCount = totalRows - rows.length;
    const cell: React.CSSProperties = { border: '1px solid #333', padding: '3px 8px', height: 27, verticalAlign: 'middle' };
    const cellInput: React.CSSProperties = { ...plainInput, width: '100%', minWidth: 0, textAlign: 'inherit' };
    return (
      <div id={paperId} style={{ ...paper, ...bnFont, fontSize: 16.5 }}>
        <div style={{ textAlign: 'right' }}>বিএএফ ফরম-১০১৪৪<br />(সংশোধিত)</div>
        <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 24, margin: '10px 0 22px' }}>বাংলাদেশ বিমান বাহিনী ভ্রমণ নির্দেশমালা</div>
        <div>যাহাকে প্রযোজ্য</div>
        <p style={{ textAlign: 'justify', margin: '8px 0' }}>
          বাংলাদেশ বিমান বাহিনী নিম্নলিখিত বিমানসেনাকে/সেনাদেরকে/এমওডিসি (এয়ার){' '}
          {strike(['অস্থায়ী কর্তব্য শেষ', 'ডিটাচমেন্ট', 'পোস্টিং'], f.purpose, set('purpose'), '/')}
          -এ প্রস্থান করিতে নির্দেশ দেওয়া হইল।
        </p>
        <p style={{ textAlign: 'justify', margin: '8px 0' }}>
          অধিকার পত্র<F v={f.authority} on={set('authority')} w={150} />
          <F v={f.authType} on={set('authType')} w={70} style={{ textAlign: 'center' }} />
          তারিখ<F v={f.authDate} on={set('authDate')} w={130} placeholder="07 Dec 26" />
          এই ভ্রমণ কম খরচে ত্বরান্বিত করার নিমিত্তে প্রয়োজনীয় তথ্যাবলি ও অন্যান্য সুযোগ-সুবিধা প্রদানের জন্য অনুরোধ করা যাইতেছে।
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', margin: '26px 0 14px' }}>
          <div>তারিখ<F v={f.formDate} on={set('formDate')} w={150} placeholder="07 Dec 26" /></div>
          <div style={{ width: 300 }}>
            <div>স্বাক্ষর<F v={f.sigName} on={set('sigName')} w={210} /></div>
            <div><F v={f.sigRank} on={set('sigRank')} w={280} placeholder="Sqn Ldr" style={plainInput} /></div>
            <div><F v={f.sigAppt} on={set('sigAppt')} w={280} placeholder="OIC MODC Flight" style={plainInput} /></div>
            <div><F v={f.unit} on={set('unit')} w={200} style={plainInput} /> ঘাঁটি/ইউনিট</div>
          </div>
        </div>
        <div style={{ position: 'relative' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
            <thead><tr>{['সার্ভিস নং', 'পদ মর্যাদা', 'নাম', 'পেশা', 'মন্তব্য'].map((h) => <th key={h} style={{ ...cell, fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {(['svc', 'rank', 'name', 'trade', 'remarks'] as const).map((k) => (
                    <td key={k} style={{ ...cell, textAlign: k === 'name' ? 'left' : 'center' }}>
                      <input value={r[k]} onChange={(e) => setRows((p) => p.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x))} style={cellInput} />
                    </td>
                  ))}
                </tr>
              ))}
              {Array.from({ length: emptyCount }).map((_, i) => (
                <tr key={'e' + i}>{[0, 1, 2, 3, 4].map((c) => <td key={c} style={cell}></td>)}</tr>
              ))}
            </tbody>
          </table>
          {emptyCount > 0 && (
            <svg style={{ position: 'absolute', left: 0, right: 0, width: '100%', pointerEvents: 'none',
              top: `${((rows.length + 1) / (totalRows + 1)) * 100}%`, height: `${(emptyCount / (totalRows + 1)) * 100}%` }}
              viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline points="32,2 68,2 40,98" fill="none" stroke="#111" strokeWidth="0.35" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </div>
        <div style={{ marginTop: 22, lineHeight: 2.1 }}>
          <div>রওয়ানা হইবার তারিখ<F v={f.departDate} on={set('departDate')} w={150} placeholder="07 Dec 26" />
            পৌঁছিবার তারিখ<F v={f.arriveDate} on={set('arriveDate')} w={150} placeholder="07 Dec 26" /></div>
          <div>গন্তব্যস্থান (ঘাঁটি/ইউনিট)<F v={f.destPlace} on={set('destPlace')} w={330} placeholder="Sudharam, Noakhali" /></div>
          <div>ভ্রমণ পদ্ধতি/মাধ্যম<F v={f.travelMode} on={set('travelMode')} w={250} /></div>
        </div>
        <div style={{ display: 'flex', gap: 30, marginTop: 18 }}>
          <div style={{ whiteSpace: 'nowrap' }}>প্রতিলিপি প্রাপক :</div>
          <textarea value={f.distBn} onChange={(e) => set('distBn')(e.target.value)} rows={3}
            style={{ ...plainInput, flex: 1, lineHeight: 1.9, resize: 'none' }} />
        </div>
        <div style={{ marginTop: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 19 }}>অন্যান্য নির্দেশ</div>
          <p style={{ margin: '6px 0 0 28px', textAlign: 'justify' }}>
            প্রতিলিপি রেকর্ড অফিস ও গ্রহীতা ঘাঁটি/ইউনিটে পাঠাইতে হইবে।<br />
            ভ্রমণ আরম্ভ করিবার পূর্বে বাহককে অবশ্যই ঘাঁটি/ইউনিট অ্যাডজুট্যান্ট অফিসার ফ্লাইট হইতে এলআরসি সংগ্রহ করিতে হইবে
            এবং গন্তব্যস্থানে পৌঁছিবার পর ফরমখানি অর্ডারলি রুমে হস্তান্তর করিতে হইবে।
          </p>
        </div>
      </div>
    );
  };

  const renderProttayon = () => {
    const sig = (nameK: string, rankK: string) => (
      <div style={{ marginLeft: 'auto', width: 320, lineHeight: 2 }}>
        <div>স্বাক্ষরঃ<F v={f[nameK + '__sig'] || ''} on={set(nameK + '__sig')} w={230} /></div>
        <div>নামঃ<F v={f[nameK]} on={set(nameK)} w={250} /></div>
        <div>পদবীঃ<F v={f[rankK]} on={set(rankK)} w={240} /></div>
      </div>
    );
    return (
      <div id={paperId} style={{ ...paper, ...bnFont, fontSize: 17, lineHeight: 1.72 }}>
        <div style={{ textAlign: 'center', fontSize: 22, fontWeight: 700 }}>প্রত্যয়ন পত্র</div>
        <div style={{ textAlign: 'center', marginBottom: 26 }}>(অস্থায়ী কর্তব্যের জন্য)</div>
        <p style={{ textAlign: 'justify', margin: 0 }}>
          ১।&emsp;আমি বিডি/<F v={f.bdNo} on={set('bdNo')} w={130} /> পদবীঃ<F v={f.rank} on={set('rank')} w={130} />
          নামঃ<F v={f.name} on={set('name')} w={200} /> ট্রেডঃ<F v={f.trade} on={set('trade')} w={170} />
          উইং/ইউনিট/স্কোঃ/ফ্লাইট<F v={f.wingUnit} on={set('wingUnit')} w={190} />
          বি বা ঘাঁটি<F v={f.baseBn} on={set('baseBn')} w={170} /> এই মর্মে প্রত্যয়ন করিতেছি যে, আমি গত
          <F v={f.fromDate} on={set('fromDate')} w={150} placeholder="2026-11-29" /> হইতে
          <F v={f.toDate} on={set('toDate')} w={150} placeholder="2027-01-02" /> পর্যন্ত
          <span style={{ borderBottom: '1px dotted #555', padding: '0 10px', fontWeight: 700 }}>{days || '……'} দিন</span>
          অস্থায়ী কর্তব্যে নিয়োজিত ছিলাম। অস্থায়ী কর্তব্যে নিয়োজিত থাকা কালীন সময়ে আমাকে সরকারী ভাবে কোন প্রকার
          আহার/ বাসস্থান/অভ্যন্তরীণ যাতায়াত সুবিধা প্রদান করা হয়নি এবং উক্ত সময়কালের সমস্ত খরচ নিজে বহন করেছি।
          আমি অস্থায়ী কর্তব্যে নিয়োজিত সময়কালের জন্য স্বল্পমূল্যে শুকনা রেশন উত্তোলন করেছি যাহার আইভি নং
          <F v={f.ivNo} on={set('ivNo')} w={180} />। উক্ত কর্তব্যকালীন সময়ে আমি কোন প্রকার ছুটি উপভোগ করি নাই এবং
          সরকারী ছুটির দিনেও কর্তব্য পালন করেছি। আমি ইতিপূর্বে এই কর্তব্যের ভ্রমন/দৈনিক ভাতার বিলটি পূর্বে দাবী করি নাই
          এবং কোন প্রকার সরকারী আর্থিক সুবিধাদিও গ্রহণ করি নাই।
        </p>
        <div style={{ marginTop: 34 }}>{sig('name', 'rank')}</div>
        <p style={{ textAlign: 'justify', marginTop: 26 }}>
          ২।&emsp;ক্যাম্প ইনচার্জ /Adjt (Unit/Wing)/ JCOIC SECTION এর মন্তব্যঃ&emsp;বিমানসেনা এ উল্লেখিত স্থানে
          অস্থায়ী কর্তব্যে পালন করেছেন এবং উক্ত সময়ে উক্ত বিমানসেনাকে কোন প্রকার ছুটি প্রদান করা হয়নি।
        </p>
        <div style={{ marginTop: 26 }}>{sig('s2Name', 's2Rank')}</div>
        <p style={{ textAlign: 'justify', marginTop: 26 }}>
          ৩।&emsp;অধিনায়ক/ভারপ্রাপ্ত কর্মকর্তা স্কোয়াড্রন/ফ্লাইট এর মন্তব্য ঃ&emsp;বিমানসেনার উপস্থাপিত তথ্যাদি সঠিক বলে প্রতীয়মান।
        </p>
        <div style={{ marginTop: 26 }}>{sig('s3Name', 's3Rank')}</div>
        <div style={{ borderTop: '2px dotted #333', marginTop: 30, paddingTop: 16 }}>
          হিসাব রক্ষণ বহর কর্তৃক পূরণীয় ঃ&emsp;&emsp;বিমানসেনার উল্লেখিত সময়কালের MLR কর্তন করা হয়েছে।
        </div>
        <div style={{ marginTop: 26 }}>{sig('s4Name', 's4Rank')}</div>
      </div>
    );
  };

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-2 mb-4 print:hidden">
        <h2 className="text-lg font-black text-slate-900 dark:text-white mr-2">{TITLES[kind]}</h2>
        <div className="relative">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-slate-500" />
            <input value={query} onChange={(e) => { setQuery(e.target.value); setShowList(true); }} onFocus={() => setShowList(true)}
              placeholder="Nominal Roll থেকে খুঁজুন (BD No / নাম)"
              className="bg-transparent outline-none text-sm w-56 text-slate-900 dark:text-white" />
          </div>
          {showList && matches.length > 0 && (
            <div className="absolute z-30 mt-1 w-80 max-h-72 overflow-auto bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-xl">
              {matches.map((a) => (
                <button key={a.id} type="button" onClick={() => pickPerson(a)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer">
                  <UserCheck className="w-3.5 h-3.5 inline mr-1.5 text-emerald-600" />
                  {a.rank} {a.fullName || a.name} <span className="text-slate-500">({a.bdNo} • {a.trade})</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {kind === 'airmen' && (
          <>
            <button type="button" onClick={() => setRows((p) => [...p, { svc: '', rank: '', name: '', trade: '', remarks: '' }])}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"><Plus className="w-4 h-4" /> Row যোগ</button>
            <button type="button" disabled={rows.length <= 1} onClick={() => setRows((p) => p.slice(0, -1))}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"><Trash2 className="w-4 h-4" /> Row বাদ</button>
          </>
        )}
        <div className="flex-1" />
        <button type="button" onClick={clearDraft}
          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"><Eraser className="w-4 h-4" /> Clear</button>
        <button type="button" onClick={handlePrint}
          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"><Printer className="w-4 h-4" /> Print</button>
        <button type="button" disabled={busy} onClick={handlePdf}
          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"><FileDown className="w-4 h-4" /> {busy ? 'PDF হচ্ছে…' : 'PDF Export'}</button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 print:hidden">
        কাগজের উপরেই সরাসরি লিখুন — draft auto-save হবে। {kind !== 'prottayon' && 'কাটা (strikethrough) option-এ click করলে সেটাই select হবে।'}
        {kind === 'prottayon' && 'তারিখ YYYY-MM-DD format-এ দিলে দিন সংখ্যা auto হিসাব হবে (বাংলা সংখ্যায়)।'}
      </p>
      <div className="overflow-x-auto pb-4" onClick={() => setShowList(false)}>
        {kind === 'offr' ? renderOffr() : kind === 'airmen' ? renderAirmen() : renderProttayon()}
      </div>
    </div>
  );
};
