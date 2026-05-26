import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase.js";

// ── Helpers ───────────────────────────────────────────────────────────────────
function pct(a, b) { return b > 0 ? Math.round((a / b) * 100) : null }
function fmt(v) { return v !== null && v !== undefined ? v + "%" : "—" }
function rateColor(r) {
  if (r === null || r === undefined) return C.muted;
  if (r >= 80) return C.green;
  if (r >= 50) return C.orange;
  return C.red;
}
function newId() { return "id_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) }

function aggregate(list) {
  if (!list.length) return null;
  return list.reduce((a, s) => ({
    planned:       a.planned       + (s.planned       || 0),
    executed:      a.executed      + (s.executed      || 0),
    high:          a.high          + (s.high          || 0),
    med:           a.med           + (s.med           || 0),
    low:           a.low           + (s.low           || 0),
    reportsClosed: a.reportsClosed + (s.reportsClosed || 0),
    bugsDeploy:    a.bugsDeploy    + (s.bugsDeploy    || 0),
    improvements:  a.improvements  + (s.improvements  || 0),
    debts:         a.debts         + (s.debts         || 0),
  }), { planned:0,executed:0,high:0,med:0,low:0,reportsClosed:0,bugsDeploy:0,improvements:0,debts:0 });
}

function toApp(row) {
  return {
    id:            row.id,
    name:          row.name,
    squadId:       row.squad_id,
    planned:       row.planned       || 0,
    executed:      row.executed      || 0,
    high:          row.high          || 0,
    med:           row.med           || 0,
    low:           row.low           || 0,
    reportsClosed: row.reports_closed || 0,
    bugsDeploy:    row.bugs_deploy   || 0,
    improvements:  row.improvements  || 0,
    debts:         row.debts         || 0,
  };
}
function toRow(s) {
  return {
    id:             s.id,
    name:           s.name,
    squad_id:       s.squadId || null,
    planned:        s.planned,
    executed:       s.executed,
    high:           s.high,
    med:            s.med,
    low:            s.low,
    reports_closed: s.reportsClosed,
    bugs_deploy:    s.bugsDeploy,
    improvements:   s.improvements,
    debts:          s.debts,
  };
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function useToast() {
  const [t, setT] = useState(null);
  const timer = useRef(null);
  const show = useCallback((msg, type = "ok") => {
    setT({ msg, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setT(null), 3200);
  }, []);
  return [t, show];
}

// ── Design tokens ─────────────────────────────────────────────────────────────
const C = {
  bg:      "#0f1117",
  deep:    "#13151e",
  surface: "#1a1d27",
  border:  "#2a2d3a",
  text:    "#e2e8f0",
  sub:     "#c8ccd8",
  muted:   "#4a5068",
  mid:     "#6b7080",
  red:     "#ef4444",
  orange:  "#f97316",
  amber:   "#f59e0b",
  green:   "#22c55e",
  cyan:    "#06b6d4",
  purple:  "#a855f7",
  purpleL: "#c084fc",
};

const SQUAD_COLORS = [
  ["rgba(6,182,212,",  C.cyan],
  ["rgba(168,85,247,", C.purple],
  ["rgba(249,115,22,", C.orange],
  ["rgba(34,197,94,",  C.green],
  ["rgba(239,68,68,",  C.red],
  ["rgba(245,158,11,", C.amber],
  ["rgba(96,165,250,", "#60a5fa"],
  ["rgba(244,114,182,","#f472b6"],
];

// ── Chart: canvas-based via Chart.js CDN ──────────────────────────────────────
const gridCfg = {
  x: { grid: { color: "rgba(255,255,255,.04)" }, ticks: { color: C.muted, font: { size: 10 } } },
  y: { grid: { color: "rgba(255,255,255,.04)" }, ticks: { color: C.muted, font: { size: 10 } }, beginAtZero: true },
};

function BarChart({ labels, datasets, height = 170 }) {
  const ref = useRef();
  const key = JSON.stringify({ labels, datasets });
  useEffect(() => {
    if (!ref.current || !window.Chart) return;
    const ex = window.Chart.getChart(ref.current); if (ex) ex.destroy();
    new window.Chart(ref.current, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: datasets.length > 1, labels: { color: C.mid, font: { size: 10 }, boxWidth: 10, padding: 8 } },
          datalabels: { display: false },
        },
        scales: gridCfg,
      }
    });
  }, [key]);
  return <canvas ref={ref} style={{ height }} />;
}

function DoughnutChart({ labels, data, colors, height = 150 }) {
  const ref = useRef();
  useEffect(() => {
    if (!ref.current || !window.Chart) return;
    const ex = window.Chart.getChart(ref.current); if (ex) ex.destroy();
    new window.Chart(ref.current, {
      type: "doughnut",
      data: { labels, datasets: [{ data, backgroundColor: colors, borderColor: C.deep, borderWidth: 2, hoverOffset: 4 }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "66%",
        plugins: {
          legend: { display: true, position: "right", labels: { color: C.mid, font: { size: 10 }, boxWidth: 10, padding: 8 } },
          datalabels: { display: false },
        }
      }
    });
  }, [JSON.stringify(data)]);
  return <canvas ref={ref} style={{ height }} />;
}

function RadarChart({ stories, height = 260 }) {
  const ref = useRef();
  useEffect(() => {
    if (!ref.current || !window.Chart) return;
    const ex = window.Chart.getChart(ref.current); if (ex) ex.destroy();
    new window.Chart(ref.current, {
      type: "radar",
      data: {
        labels: ["Cobertura", "R.Alta", "R.Média", "R.Baixa", "Bugs", "Melh.", "Déb."],
        datasets: stories.map((s, i) => {
          const [rgba, solid] = SQUAD_COLORS[i % SQUAD_COLORS.length];
          const cv = s.planned > 0 ? Math.round(s.executed / s.planned * 100) : 0;
          return {
            label: s.name,
            data: [cv, s.high, s.med, s.low, s.bugsDeploy, s.improvements, s.debts],
            backgroundColor: rgba + "0.1)", borderColor: rgba + "0.85)",
            borderWidth: 1.5, pointBackgroundColor: solid, pointRadius: 3,
          };
        })
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { r: { grid: { color: "rgba(255,255,255,.06)" }, ticks: { color: C.muted, font: { size: 9 }, backdropColor: "transparent" }, pointLabels: { color: C.mid, font: { size: 9 } } } },
        plugins: { legend: { display: true, labels: { color: C.mid, font: { size: 10 }, boxWidth: 10, padding: 7 } }, datalabels: { display: false } }
      }
    });
  }, [stories.map(s => s.id).join(",")]);
  return <canvas ref={ref} style={{ height }} />;
}

// ── Shared UI ─────────────────────────────────────────────────────────────────
const card  = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 };
const lbl   = { fontSize: 10, fontFamily: "monospace", color: C.muted, textTransform: "uppercase", letterSpacing: ".5px", display: "block", marginBottom: 4 };
const sec   = { fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "1px", gridColumn: "1/-1", paddingTop: 8, borderTop: `1px solid ${C.border}`, marginTop: 2 };
const inp   = { width: "100%", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "9px 12px", color: C.text, fontFamily: "monospace", fontSize: 13, outline: "none", boxSizing: "border-box" };
const selSt = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 32px 8px 12px", color: C.sub, fontFamily: "monospace", fontSize: 12, outline: "none", cursor: "pointer", appearance: "none", backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235a5f72' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E")`, backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center", minWidth: 175 };
const btnOutline = { fontFamily: "sans-serif", fontWeight: 700, fontSize: 12, padding: "7px 14px", borderRadius: 7, cursor: "pointer", background: "transparent", border: `1px solid ${C.border}`, color: C.mid };

function BItem({ value, label, numColor, borderColor, pctVal, pctBg, pctColor }) {
  return (
    <div style={{ background: C.deep, border: `1px solid ${borderColor || C.border}`, borderRadius: 8, padding: 11, textAlign: "center" }}>
      <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, color: numColor || C.text }}>{value}</div>
      <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>{label}</div>
      {pctVal !== undefined && (
        <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, marginTop: 4, padding: "2px 6px", borderRadius: 4, display: "inline-block", background: pctBg, color: pctColor }}>{pctVal}</div>
      )}
    </div>
  );
}

function KpiCard({ label, value, sub, accentColor, borderColor }) {
  return (
    <div style={{ background: C.surface, border: `1px solid ${borderColor || C.border}`, borderRadius: 10, padding: 15 }}>
      <div style={{ fontFamily: "monospace", fontSize: 10, textTransform: "uppercase", letterSpacing: ".7px", color: C.muted, marginBottom: 7 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1, color: accentColor || C.text }}>{value}</div>
      {sub && <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

// ── Modals ────────────────────────────────────────────────────────────────────
function LoginModal({ onClose }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!email || !pw) { setError("Preencha e-mail e senha."); return; }
    setLoading(true); setError("");
    const { error: e } = await supabase.auth.signInWithPassword({ email, password: pw });
    setLoading(false);
    if (e) { setError("E-mail ou senha incorretos."); return; }
    onClose();
  }

  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.82)", backdropFilter: "blur(4px)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.deep, border: `1px solid ${C.border}`, borderRadius: 14, padding: 26, width: 380, maxWidth: "92vw" }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: C.sub, marginBottom: 18 }}>🔐 Acesso Admin</h2>
        {error && <div style={{ background: "rgba(239,68,68,.1)", border: "1px solid rgba(239,68,68,.3)", color: C.red, borderRadius: 8, padding: "8px 12px", fontSize: 12, marginBottom: 14, fontFamily: "monospace" }}>{error}</div>}
        <label style={lbl}>E-mail</label>
        <input autoFocus type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} style={{ ...inp, marginBottom: 12 }} />
        <label style={lbl}>Senha</label>
        <input type="password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} style={{ ...inp, marginBottom: 20 }} />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={btnOutline}>Cancelar</button>
          <button onClick={submit} disabled={loading} style={{ ...btnOutline, background: C.cyan, borderColor: C.cyan, color: "#000", fontWeight: 700, opacity: loading ? 0.7 : 1 }}>{loading ? "Entrando..." : "Entrar"}</button>
        </div>
      </div>
    </div>
  );
}

function SquadModal({ open, onClose, onSave, saving }) {
  const [name, setName] = useState("");
  useEffect(() => { if (open) setName(""); }, [open]);
  if (!open) return null;
  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.82)", backdropFilter: "blur(4px)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.deep, border: `1px solid ${C.border}`, borderRadius: 14, padding: 26, width: 380, maxWidth: "92vw" }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: C.sub, marginBottom: 18 }}>Nova Squad</h2>
        <label style={lbl}>Nome da Squad</label>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && name.trim()) onSave(name.trim()); }} placeholder="Ex: Squad Phoenix" style={{ ...inp, marginBottom: 20 }} />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={btnOutline}>Cancelar</button>
          <button onClick={() => name.trim() && onSave(name.trim())} disabled={saving || !name.trim()} style={{ ...btnOutline, background: C.text, borderColor: C.text, color: C.bg, fontWeight: 700, opacity: (saving || !name.trim()) ? 0.6 : 1 }}>{saving ? "Criando..." : "Criar Squad"}</button>
        </div>
      </div>
    </div>
  );
}

const EMPTY_F = { name: "", squadId: "", planned: "", executed: "", high: "", med: "", low: "", reportsClosed: "", bugsDeploy: "", improvements: "", debts: "" };

function FormModal({ open, editStory, squads, onClose, onSave, onNewSquad, saving }) {
  const [f, setF] = useState(EMPTY_F);
  useEffect(() => {
    if (!open) return;
    setF(editStory ? { name: editStory.name, squadId: editStory.squadId || "", planned: editStory.planned, executed: editStory.executed, high: editStory.high, med: editStory.med, low: editStory.low, reportsClosed: editStory.reportsClosed, bugsDeploy: editStory.bugsDeploy, improvements: editStory.improvements, debts: editStory.debts } : EMPTY_F);
  }, [open, editStory]);
  if (!open) return null;
  const upd = k => e => setF(p => ({ ...p, [k]: e.target.value }));
  const n = k => parseInt(f[k]) || 0;
  const submit = () => { if (!f.name.trim()) return; onSave({ name: f.name.trim(), squadId: f.squadId || null, planned: n("planned"), executed: n("executed"), high: n("high"), med: n("med"), low: n("low"), reportsClosed: n("reportsClosed"), bugsDeploy: n("bugsDeploy"), improvements: n("improvements"), debts: n("debts") }); };
  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.78)", backdropFilter: "blur(4px)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.deep, border: `1px solid ${C.border}`, borderRadius: 16, padding: 26, width: 520, maxWidth: "95vw", maxHeight: "90vh", overflowY: "auto" }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: C.sub, marginBottom: 18 }}>{editStory ? "Editar HU" : "Nova HU"}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 18 }}>
          <div style={{ gridColumn: "1/-1" }}><label style={lbl}>Nome / ID da HU</label><input style={inp} value={f.name} onChange={upd("name")} placeholder="Ex: HU-001 - Login" autoFocus /></div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={lbl}>Squad</label>
            <div style={{ display: "flex", gap: 8 }}>
              <select value={f.squadId} onChange={upd("squadId")} style={{ ...selSt, flex: 1 }}>
                <option value="">— Sem squad —</option>
                {squads.map(sq => <option key={sq.id} value={sq.id}>{sq.name}</option>)}
              </select>
              <button onClick={onNewSquad} style={{ padding: "8px 13px", background: "transparent", border: `1px solid ${C.border}`, color: C.mid, borderRadius: 8, cursor: "pointer", fontSize: 18, lineHeight: 1 }}>+</button>
            </div>
          </div>
          <div style={sec}>Execução de Testes</div>
          <div><label style={lbl}>Planejados</label><input style={inp} type="number" min="0" value={f.planned} onChange={upd("planned")} placeholder="0" /></div>
          <div><label style={lbl}>Realizados</label><input style={inp} type="number" min="0" value={f.executed} onChange={upd("executed")} placeholder="0" /></div>
          <div style={sec}>Reports por Criticidade</div>
          <div><label style={lbl}>Alta</label><input style={inp} type="number" min="0" value={f.high} onChange={upd("high")} placeholder="0" /></div>
          <div><label style={lbl}>Média</label><input style={inp} type="number" min="0" value={f.med} onChange={upd("med")} placeholder="0" /></div>
          <div><label style={lbl}>Baixa</label><input style={inp} type="number" min="0" value={f.low} onChange={upd("low")} placeholder="0" /></div>
          <div><label style={lbl}>Concluídos</label><input style={inp} type="number" min="0" value={f.reportsClosed} onChange={upd("reportsClosed")} placeholder="0" /></div>
          <div style={sec}>Sprint Metrics</div>
          <div><label style={lbl}>Bugs Deploy</label><input style={inp} type="number" min="0" value={f.bugsDeploy} onChange={upd("bugsDeploy")} placeholder="0" /></div>
          <div><label style={lbl}>Melhorias</label><input style={inp} type="number" min="0" value={f.improvements} onChange={upd("improvements")} placeholder="0" /></div>
          <div style={{ gridColumn: "1/-1" }}><label style={lbl}>Débitos Técnicos</label><input style={inp} type="number" min="0" value={f.debts} onChange={upd("debts")} placeholder="0" /></div>
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} disabled={saving} style={btnOutline}>Cancelar</button>
          <button onClick={submit} disabled={saving} style={{ ...btnOutline, background: C.text, borderColor: C.text, color: C.bg, fontWeight: 700, opacity: saving ? 0.7 : 1 }}>{saving ? "Salvando..." : editStory ? "Salvar Alterações" : "Salvar HU"}</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ open, name, onClose, onConfirm, deleting }) {
  if (!open) return null;
  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.82)", backdropFilter: "blur(6px)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.deep, border: "1px solid #7f2a2a", borderRadius: 14, padding: 26, width: 360, maxWidth: "92vw", textAlign: "center" }}>
        <div style={{ fontFamily: "monospace", fontSize: 11, color: C.muted, marginBottom: 20, lineHeight: 1.7 }}>
          Excluir <strong style={{ color: C.text }}>{name}</strong>?<br />Esta ação não pode ser desfeita.
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={onClose} disabled={deleting} style={btnOutline}>Cancelar</button>
          <button onClick={onConfirm} disabled={deleting} style={{ ...btnOutline, background: C.red, borderColor: C.red, color: "#fff", opacity: deleting ? 0.7 : 1 }}>{deleting ? "Excluindo..." : "Sim, excluir"}</button>
        </div>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [stories, setStories]                   = useState([]);
  const [squads, setSquads]                     = useState([]);
  const [selectedSquadId, setSelectedSquadId]   = useState("all");
  const [selectedHuId, setSelectedHuId]         = useState("all");
  const [loading, setLoading]                   = useState(true);
  const [saving, setSaving]                     = useState(false);
  const [deleting, setDeleting]                 = useState(false);
  const [showForm, setShowForm]                 = useState(false);
  const [editStory, setEditStory]               = useState(null);
  const [confirmDel, setConfirmDel]             = useState(null);
  const [showSquadForm, setShowSquadForm]       = useState(false);
  const [savingSquad, setSavingSquad]           = useState(false);
  const [dbStatus, setDbStatus]                 = useState("connecting");
  const [session, setSession]                   = useState(null);
  const [showLogin, setShowLogin]               = useState(false);
  const [toast, showToast]                      = useToast();
  const fileRef = useRef();

  // Auth listener
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  // Load data
  useEffect(() => {
    async function load() {
      try {
        const [{ data: sData, error: sErr }, { data: sqData, error: sqErr }] = await Promise.all([
          supabase.from("stories").select("*").order("created_at", { ascending: true }),
          supabase.from("squads").select("*").order("name", { ascending: true }),
        ]);
        if (sErr) throw sErr;
        if (sqErr) throw sqErr;
        setStories(sData.map(toApp));
        setSquads(sqData);
        setDbStatus("ok");
      } catch (e) {
        console.error(e);
        setDbStatus("error");
        showToast("Erro ao conectar com o banco de dados.", "err");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Derived state
  const filteredStories = selectedSquadId === "all" ? stories : stories.filter(s => s.squadId === selectedSquadId);
  const visibleStory    = selectedHuId === "all" ? null : filteredStories.find(s => s.id === selectedHuId) || null;
  const data            = visibleStory ? visibleStory : aggregate(filteredStories);
  const isAll           = selectedHuId === "all";
  const activeSquad     = squads.find(sq => sq.id === selectedSquadId);
  const isAdmin         = !!session;

  function changeSquad(id) { setSelectedSquadId(id); setSelectedHuId("all"); }

  async function handleCreateSquad(name) {
    setSavingSquad(true);
    try {
      const nq = { id: newId(), name };
      const { error } = await supabase.from("squads").insert(nq);
      if (error) throw error;
      setSquads(prev => [...prev, nq].sort((a, b) => a.name.localeCompare(b.name)));
      setShowSquadForm(false);
      showToast(`Squad "${name}" criada!`, "ok");
    } catch (e) { console.error(e); showToast("Erro ao criar squad.", "err"); }
    finally { setSavingSquad(false); }
  }

  async function handleSave(vals) {
    setSaving(true);
    try {
      if (editStory) {
        const updated = { ...editStory, ...vals };
        const { error } = await supabase.from("stories").update(toRow(updated)).eq("id", editStory.id);
        if (error) throw error;
        setStories(prev => prev.map(s => s.id === editStory.id ? updated : s));
        setSelectedHuId(editStory.id);
        if (vals.squadId) setSelectedSquadId(vals.squadId);
        showToast("HU atualizada!", "ok");
      } else {
        const ns = { id: newId(), ...vals };
        const { error } = await supabase.from("stories").insert(toRow(ns));
        if (error) throw error;
        setStories(prev => [...prev, ns]);
        if (vals.squadId) setSelectedSquadId(vals.squadId);
        setSelectedHuId(ns.id);
        showToast("HU salva!", "ok");
      }
      setShowForm(false); setEditStory(null);
    } catch (e) { console.error(e); showToast("Erro ao salvar.", "err"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from("stories").delete().eq("id", confirmDel.id);
      if (error) throw error;
      setStories(prev => prev.filter(s => s.id !== confirmDel.id));
      if (selectedHuId === confirmDel.id) setSelectedHuId("all");
      showToast("HU excluída.", "inf"); setConfirmDel(null);
    } catch (e) { console.error(e); showToast("Erro ao excluir.", "err"); }
    finally { setDeleting(false); }
  }

  function handleExport() {
    if (!stories.length) { showToast("Nenhuma HU para exportar.", "inf"); return; }
    const blob = new Blob([JSON.stringify({ version: "2.0", exportedAt: new Date().toISOString(), squads, stories }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "qualitytrack_" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    URL.revokeObjectURL(url); showToast(stories.length + " HU(s) exportadas!", "ok");
  }

  async function handleFileChange(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        const impStories = Array.isArray(parsed) ? parsed : (parsed.stories || []);
        const impSquads  = parsed.squads || [];
        if (!impStories.length) { showToast("Arquivo inválido.", "err"); return; }
        setSaving(true);
        await supabase.from("stories").delete().neq("id", "none");
        await supabase.from("squads").delete().neq("id", "none");
        if (impSquads.length) await supabase.from("squads").insert(impSquads);
        const { error } = await supabase.from("stories").insert(impStories.map(s => toRow({ ...s, reportsClosed: s.reportsClosed ?? 0 })));
        if (error) throw error;
        setSquads(impSquads);
        setStories(impStories.map(s => ({ ...s, reportsClosed: s.reportsClosed ?? 0 })));
        setSelectedSquadId("all"); setSelectedHuId("all");
        showToast(impStories.length + " HU(s) importadas!", "ok");
      } catch (err) { console.error(err); showToast("Erro ao importar.", "err"); }
      finally { setSaving(false); }
    };
    reader.readAsText(file);
  }

  // Metrics from aggregated/single data
  const tot = data ? data.high + data.med + data.low : 0;
  const cov = data && data.planned > 0 ? Math.round(data.executed / data.planned * 100) : 0;
  const crv = pct(data?.reportsClosed, tot);
  const pH  = pct(data?.high,          data?.executed);
  const pM  = pct(data?.med,           data?.executed);
  const pL  = pct(data?.low,           data?.executed);
  const pB  = pct(data?.bugsDeploy,    data?.executed);
  const pI  = pct(data?.improvements,  data?.executed);
  const pD  = pct(data?.debts,         data?.executed);
  const rR  = pct(data?.reportsClosed, tot);

  // Chart data: consolidated (2-3 bars) vs per-HU (n bars)
  // Execução chart
  const execChart = isAll
    ? { labels: ["Planejados", "Realizados"], datasets: [{ data: [data?.planned || 0, data?.executed || 0], backgroundColor: ["rgba(6,182,212,.25)", "rgba(6,182,212,.75)"], borderColor: ["rgba(6,182,212,.6)", C.cyan], borderWidth: 1, borderRadius: 5 }] }
    : { labels: ["Planejados", "Realizados"], datasets: [{ data: [data?.planned || 0, data?.executed || 0], backgroundColor: ["rgba(6,182,212,.25)", "rgba(6,182,212,.75)"], borderColor: ["rgba(6,182,212,.6)", C.cyan], borderWidth: 1, borderRadius: 5 }] };

  // Reports Abertos x Concluídos chart
  const repChart = { labels: ["Abertos", "Concluídos"], datasets: [{ data: [tot, data?.reportsClosed || 0], backgroundColor: ["rgba(239,68,68,.6)", "rgba(34,197,94,.55)"], borderRadius: 5 }] };

  // Qualidade Sprint chart
  const qualChart = { labels: ["Bugs Deploy", "Melhorias", "Débitos"], datasets: [{ data: [data?.bugsDeploy || 0, data?.improvements || 0, data?.debts || 0], backgroundColor: ["rgba(249,115,22,.7)", "rgba(168,85,247,.6)", "rgba(100,110,140,.4)"], borderRadius: 5 }] };

  if (loading) return (
    <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 14 }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 32, height: 32, border: `3px solid ${C.border}`, borderTopColor: C.cyan, borderRadius: "50%", animation: "spin .8s linear infinite" }} />
      <div style={{ fontFamily: "monospace", fontSize: 12, color: C.muted }}>Conectando ao banco de dados...</div>
    </div>
  );

  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "'Inter', system-ui, sans-serif", color: C.text }}>

      {/* HEADER */}
      <div style={{ borderBottom: `1px solid ${C.border}`, padding: "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, background: C.deep, position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 30, height: 30, background: C.border, borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: C.mid }}>QA</div>
          <span style={{ fontSize: 17, fontWeight: 800, color: C.text }}>Quality<span style={{ color: C.sub }}>Track</span></span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontFamily: "monospace", fontSize: 10, padding: "3px 9px", borderRadius: 4, background: C.surface, color: dbStatus === "ok" ? C.green : dbStatus === "error" ? C.red : C.amber, border: `1px solid ${C.border}` }}>
            ● {dbStatus === "ok" ? "Banco conectado" : dbStatus === "error" ? "Erro no banco" : "Conectando..."}
          </span>
          {isAdmin && <>
            <button style={btnOutline} onClick={() => { fileRef.current.value = ""; fileRef.current.click(); }}>↑ Importar JSON</button>
            <button style={btnOutline} onClick={handleExport}>↓ Exportar JSON</button>
            <input ref={fileRef} type="file" accept=".json" style={{ display: "none" }} onChange={handleFileChange} />
            <span style={{ fontFamily: "monospace", fontSize: 10, padding: "3px 9px", borderRadius: 4, background: "rgba(6,182,212,.1)", color: C.cyan, border: `1px solid rgba(6,182,212,.25)` }}>⚡ Admin</span>
            <button onClick={() => supabase.auth.signOut()} style={{ ...btnOutline, color: C.red, borderColor: "rgba(239,68,68,.3)" }}>Sair</button>
          </>}
          {!isAdmin && (
            <button style={btnOutline} onClick={() => setShowLogin(true)}>🔐 Admin</button>
          )}
        </div>
      </div>

      <div style={{ padding: "20px 24px 0", maxWidth: 1400, margin: "0 auto" }}>

        {/* FILTROS */}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 18, padding: "13px 16px", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <div>
            <label style={lbl}>Squad</label>
            <select value={selectedSquadId} onChange={e => changeSquad(e.target.value)} style={selSt}>
              <option value="all">Todas as Squads</option>
              {squads.map(sq => <option key={sq.id} value={sq.id}>{sq.name}</option>)}
            </select>
          </div>
          <div>
            <label style={lbl}>História de Usuário</label>
            <select value={selectedHuId} onChange={e => setSelectedHuId(e.target.value)} style={selSt}>
              <option value="all">{selectedSquadId === "all" ? "Todas as HUs" : `Todas (${filteredStories.length} HUs)`}</option>
              {filteredStories.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          {(selectedSquadId !== "all" || selectedHuId !== "all") && (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 6, flexWrap: "wrap" }}>
              {selectedSquadId !== "all" && activeSquad && <span style={{ fontFamily: "monospace", fontSize: 11, padding: "4px 10px", borderRadius: 6, background: C.deep, color: C.sub, border: `1px solid ${C.border}` }}>{activeSquad.name}</span>}
              {selectedHuId !== "all" && visibleStory && <span style={{ fontFamily: "monospace", fontSize: 11, padding: "4px 10px", borderRadius: 6, background: C.deep, color: C.sub, border: `1px solid ${C.border}` }}>{visibleStory.name}</span>}
              <button onClick={() => { setSelectedSquadId("all"); setSelectedHuId("all"); }} style={{ ...btnOutline, fontSize: 11, padding: "4px 10px" }}>✕ Limpar</button>
            </div>
          )}
          {isAdmin && (
            <div style={{ marginLeft: "auto" }}>
              <button onClick={() => { setEditStory(null); setShowForm(true); }} style={{ ...btnOutline, color: C.sub, borderColor: C.mid }}>+ Nova HU</button>
            </div>
          )}
        </div>

        {/* TOOLBAR HU específica */}
        {isAdmin && !isAll && visibleStory && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, padding: "10px 14px", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 9 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {visibleStory.squadId && squads.find(q => q.id === visibleStory.squadId) && (
                <span style={{ fontFamily: "monospace", fontSize: 10, padding: "2px 8px", borderRadius: 5, background: C.deep, color: C.mid, border: `1px solid ${C.border}` }}>{squads.find(q => q.id === visibleStory.squadId).name}</span>
              )}
              <span style={{ fontWeight: 700, fontSize: 14, color: C.sub }}>{visibleStory.name}</span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => { setEditStory(visibleStory); setShowForm(true); }} style={btnOutline}>✏ Editar</button>
              <button onClick={() => setConfirmDel(visibleStory)} style={{ ...btnOutline, borderColor: "#7f2a2a", color: C.red }}>✕ Excluir</button>
            </div>
          </div>
        )}

        {/* EMPTY */}
        {!stories.length && <div style={{ textAlign: "center", padding: 60, color: C.muted }}><p style={{ fontFamily: "monospace", fontSize: 13 }}>{isAdmin ? 'Nenhuma HU cadastrada. Clique em "+ Nova HU" para começar.' : "Nenhuma HU cadastrada ainda."}</p></div>}
        {filteredStories.length === 0 && stories.length > 0 && <div style={{ textAlign: "center", padding: 50, color: C.muted }}><p style={{ fontFamily: "monospace", fontSize: 13 }}>Nenhuma HU encontrada para esta squad.</p></div>}

        {filteredStories.length > 0 && data && (<>

          {/* KPIs */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10, marginBottom: 18 }}>
            <KpiCard label="Testes no Plano"    value={data.planned} />
            <KpiCard label="Testes Realizados"  value={data.executed} sub={`Cobertura: ${cov}%`} />
            <KpiCard label="Reports Abertos"    value={tot} accentColor={C.red} borderColor="rgba(239,68,68,.2)" />
            <KpiCard label="Reports Concluídos" value={data.reportsClosed} sub={`Taxa: ${fmt(crv)}`} />
            <KpiCard label="Bugs no Deploy"     value={data.bugsDeploy} accentColor={C.orange} borderColor="rgba(249,115,22,.18)" />
            <KpiCard label="Melhorias"          value={data.improvements} />
            <KpiCard label="Débitos Técnicos"   value={data.debts} />
          </div>

          {/* LINHA 1: Execução | Criticidade */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>

            {/* Execução */}
            <div style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                <div><div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Execução de Testes</div><div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>Planejados vs Realizados</div></div>
                <span style={{ fontFamily: "monospace", fontSize: 10, padding: "3px 7px", borderRadius: 4, background: C.deep, color: C.muted, border: `1px solid ${C.border}` }}>{cov}% cobertura</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "monospace", fontSize: 11, color: C.muted, marginBottom: 5 }}>
                <span>{data.executed} / {data.planned} testes</span>
              </div>
              <div style={{ height: 5, background: "#1e2130", borderRadius: 3, overflow: "hidden", marginBottom: 16 }}>
                <div style={{ height: "100%", borderRadius: 3, width: Math.min(cov, 100) + "%", background: "rgba(6,182,212,.55)" }} />
              </div>
              <div style={{ position: "relative", height: 190 }}>
                <BarChart labels={execChart.labels} datasets={execChart.datasets} height={190} />
              </div>
            </div>

            {/* Criticidade */}
            <div style={card}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Reports por Criticidade</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>% sobre Testes Realizados</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
                <BItem value={data.high} label="Alta"  numColor={C.red}    borderColor="rgba(239,68,68,.25)"  pctVal={fmt(pH)} pctBg="rgba(239,68,68,.1)"  pctColor={C.red} />
                <BItem value={data.med}  label="Média" numColor={C.orange} borderColor="rgba(249,115,22,.22)" pctVal={fmt(pM)} pctBg="rgba(249,115,22,.1)" pctColor={C.orange} />
                <BItem value={data.low}  label="Baixa" numColor={C.amber}  borderColor="rgba(245,158,11,.2)"  pctVal={fmt(pL)} pctBg="rgba(245,158,11,.1)" pctColor={C.amber} />
              </div>
              <div style={{ background: C.deep, border: `1px solid ${C.border}`, borderRadius: 7, padding: "7px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, textTransform: "uppercase" }}>Total de Reports</span>
                <span style={{ fontFamily: "monospace", fontSize: 18, fontWeight: 800, color: C.text }}>{tot}</span>
              </div>
              <div style={{ position: "relative", height: 140 }}>
                <DoughnutChart labels={["Alta", "Média", "Baixa"]} data={[data.high, data.med, data.low]} colors={["rgba(239,68,68,.8)", "rgba(249,115,22,.8)", "rgba(245,158,11,.8)"]} height={140} />
              </div>
            </div>
          </div>

          {/* LINHA 2: Reports Abertos×Concluídos | Qualidade Sprint */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>

            {/* Reports Abertos × Concluídos */}
            <div style={card}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Reports Abertos × Concluídos</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>Concluídos / Abertos × 100</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                <BItem value={tot}                 label="Abertos"    numColor={C.red}   borderColor="rgba(239,68,68,.25)" />
                <BItem value={data.reportsClosed}  label="Concluídos" numColor={C.green} borderColor="rgba(34,197,94,.2)" />
              </div>
              <div style={{ textAlign: "center", marginBottom: 12 }}>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginBottom: 4 }}>Taxa de Resolução</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: rateColor(rR) }}>{fmt(rR)}</div>
              </div>
              <div style={{ position: "relative", height: 140 }}>
                <BarChart labels={repChart.labels} datasets={repChart.datasets} height={140} />
              </div>
            </div>

            {/* Qualidade da Sprint */}
            <div style={card}>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Qualidade da Sprint</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>% sobre Testes Realizados</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
                <BItem value={data.bugsDeploy}   label="Bugs Deploy" numColor={C.orange}  borderColor="rgba(249,115,22,.22)" pctVal={fmt(pB)} pctBg="rgba(249,115,22,.1)"  pctColor={C.orange} />
                <BItem value={data.improvements} label="Melhorias"   numColor={C.purpleL} borderColor="rgba(168,85,247,.22)" pctVal={fmt(pI)} pctBg="rgba(168,85,247,.1)"  pctColor={C.purpleL} />
                <BItem value={data.debts}        label="Débitos"     numColor={C.sub}                                        pctVal={fmt(pD)} pctBg="#1e2130"              pctColor={C.mid} />
              </div>
              <div style={{ position: "relative", height: 160 }}>
                <BarChart labels={qualChart.labels} datasets={qualChart.datasets} height={160} />
              </div>
            </div>
          </div>

          {/* LINHA 3: Radar */}
          <div style={{ marginBottom: 14 }}>
            {isAll && filteredStories.length > 1 ? (
              <div style={card}>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Comparativo por HU</div>
                  <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>Visão consolidada</div>
                </div>
                <div style={{ position: "relative", height: 260 }}><RadarChart stories={filteredStories} height={260} /></div>
              </div>
            ) : (
              <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "center", padding: 32 }}>
                <div style={{ textAlign: "center", color: C.muted }}>
                  <div style={{ fontSize: 26, marginBottom: 8, opacity: .2 }}>◈</div>
                  <div style={{ fontFamily: "monospace", fontSize: 11 }}>Comparativo disponível no consolidado com 2+ HUs.</div>
                </div>
              </div>
            )}
          </div>

          {/* TABELA — só no modo consolidado */}
          {isAll && (
            <div style={{ ...card, marginBottom: 20, overflowX: "auto" }}>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.sub }}>Resumo — {selectedSquadId === "all" ? "Todas as HUs" : `Squad: ${activeSquad?.name}`}</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, marginTop: 3 }}>{filteredStories.length} história(s) de usuário</div>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "monospace", fontSize: 11 }}>
                <thead>
                  <tr>{["Squad","HU","Plano","Exec.","Cob.","Alta","Média","Baixa","Total","Concl.","Taxa Res.","Deploy","Melh.","Déb.", isAdmin ? "" : null].filter(Boolean).map((h, i) => (
                    <th key={i} style={{ textAlign: "left", color: C.muted, padding: "7px 9px", borderBottom: `1px solid ${C.border}`, fontSize: 10, textTransform: "uppercase", whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {filteredStories.map(s => {
                    const cv = s.planned > 0 ? Math.round(s.executed / s.planned * 100) : 0;
                    const t  = s.high + s.med + s.low;
                    const rs = pct(s.reportsClosed, t);
                    const sq = squads.find(q => q.id === s.squadId);
                    return (
                      <tr key={s.id} style={{ borderBottom: `1px solid #1e2130` }}>
                        <td style={{ padding: "8px 9px" }}><span style={{ fontFamily: "monospace", fontSize: 10, padding: "2px 8px", borderRadius: 5, background: C.deep, color: C.mid, border: `1px solid ${C.border}` }}>{sq ? sq.name : "—"}</span></td>
                        <td style={{ padding: "8px 9px", fontWeight: 700, color: C.sub, whiteSpace: "nowrap" }}>{s.name}</td>
                        <td style={{ padding: "8px 9px", color: C.mid }}>{s.planned}</td>
                        <td style={{ padding: "8px 9px", color: C.mid }}>{s.executed}</td>
                        <td style={{ padding: "8px 9px", color: C.mid }}>{cv}%</td>
                        <td style={{ padding: "8px 9px" }}><span style={{ background: "rgba(239,68,68,.1)", color: C.red, padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700 }}>{s.high}</span></td>
                        <td style={{ padding: "8px 9px" }}><span style={{ background: "rgba(249,115,22,.1)", color: C.orange, padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700 }}>{s.med}</span></td>
                        <td style={{ padding: "8px 9px" }}><span style={{ background: "rgba(245,158,11,.1)", color: C.amber, padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700 }}>{s.low}</span></td>
                        <td style={{ padding: "8px 9px", color: C.sub, fontWeight: 700 }}>{t}</td>
                        <td style={{ padding: "8px 9px", color: C.green, fontWeight: 700 }}>{s.reportsClosed}</td>
                        <td style={{ padding: "8px 9px", color: rateColor(rs), fontWeight: 700 }}>{fmt(rs)}</td>
                        <td style={{ padding: "8px 9px" }}><span style={{ background: "rgba(249,115,22,.1)", color: C.orange, padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700 }}>{s.bugsDeploy}</span></td>
                        <td style={{ padding: "8px 9px", color: C.mid }}>{s.improvements}</td>
                        <td style={{ padding: "8px 9px", color: C.mid }}>{s.debts}</td>
                        {isAdmin && (
                          <td style={{ padding: "8px 9px" }}>
                            <div style={{ display: "flex", gap: 4 }}>
                              <button onClick={() => { setEditStory(s); setShowForm(true); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, padding: "3px 6px", color: C.muted }}>✏</button>
                              <button onClick={() => setConfirmDel(s)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, padding: "3px 6px", color: C.muted }}>✕</button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>)}
      </div>

      <FormModal open={showForm} editStory={editStory} squads={squads} onClose={() => { setShowForm(false); setEditStory(null); }} onSave={handleSave} onNewSquad={() => setShowSquadForm(true)} saving={saving} />
      <SquadModal open={showSquadForm} onClose={() => setShowSquadForm(false)} onSave={handleCreateSquad} saving={savingSquad} />
      <ConfirmModal open={!!confirmDel} name={confirmDel?.name || ""} onClose={() => setConfirmDel(null)} onConfirm={handleDelete} deleting={deleting} />
      {showLogin && <LoginModal onClose={() => setShowLogin(false)} />}

      {toast && (
        <div style={{ position: "fixed", bottom: 22, right: 22, zIndex: 999, fontFamily: "monospace", fontSize: 12, padding: "10px 16px", borderRadius: 8, background: C.surface, border: `1px solid ${toast.type === "ok" ? C.green : toast.type === "err" ? C.red : C.border}`, color: C.text, boxShadow: "0 4px 18px rgba(0,0,0,.4)", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: toast.type === "ok" ? C.green : toast.type === "err" ? C.red : C.mid, display: "inline-block", flexShrink: 0 }} />
          {toast.msg}
        </div>
      )}
    </div>
  );
}
