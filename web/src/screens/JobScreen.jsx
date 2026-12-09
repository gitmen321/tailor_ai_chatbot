import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { createJob, deleteJob, getClient, updateJob } from "../api.js";
import ScreenHeader from "../components/ScreenHeader.jsx";

const SUGGESTIONS = ["Chest", "Waist", "Hip", "Shoulder", "Sleeve length", "Garment length", "Neck", "Armhole"];
const EMPTY = { garmentName: "", measurements: [], fabricColor: "", styleNotes: "", requirements: "", priceInr: "", dueDate: "", status: "draft" };

export default function JobScreen() {
  const { clientId, jobId } = useParams();
  const navigate = useNavigate();
  const [clientName, setClientName] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isNew = jobId === "new";

  useEffect(() => {
    let live = true;
    setLoading(true);
    getClient(clientId).then(({ client }) => {
      if (!live) return;
      setClientName(client.name);
      if (!isNew) {
        const job = client.tailor_jobs?.find((item) => item.id === jobId);
        if (!job) { setError("Job not found."); return; }
        setForm({ garmentName: job.garment_name, measurements: job.measurements ?? [], fabricColor: job.fabric_color ?? "", styleNotes: job.style_notes ?? "", requirements: job.requirements ?? "", priceInr: job.price_inr ?? "", dueDate: job.due_date ?? "", status: job.status ?? "draft" });
      }
    }).catch((err) => { if (live) setError(err.message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [clientId, jobId, isNew]);

  function change(key) { return (event) => setForm((current) => ({ ...current, [key]: event.target.value })); }
  function changeMeasurement(index, key, value) {
    setForm((current) => ({ ...current, measurements: current.measurements.map((m, i) => i === index ? { ...m, [key]: value } : m) }));
  }
  function addMeasurement(label = "") {
    setForm((current) => ({ ...current, measurements: [...current.measurements, { label, value: "", unit: "in" }] }));
  }
  function removeMeasurement(index) {
    setForm((current) => ({ ...current, measurements: current.measurements.filter((_, i) => i !== index) }));
  }

  async function submit(event) {
    event.preventDefault();
    setError(""); setBusy(true);
    try {
      const body = { ...form, measurements: form.measurements.map((m) => ({ label: m.label.trim(), value: Number(m.value), unit: m.unit })), priceInr: form.priceInr === "" ? null : Number(form.priceInr), dueDate: form.dueDate || null };
      if (body.measurements.some((m) => !m.label || !Number.isFinite(m.value) || m.value <= 0)) throw new Error("Each measurement needs a name and positive value.");
      const { job } = isNew ? await createJob(clientId, body) : await updateJob(jobId, body);
      navigate(`/clients/${clientId}/jobs/${job.id}`, { replace: true });
      if (!isNew) setForm({ ...form });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(`Delete this stitching job for ${clientName}? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try { await deleteJob(jobId); navigate(`/clients/${clientId}`); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return <div className="app-shell sub-screen screen-slide-in">
    <ScreenHeader title={isNew ? "New stitching job" : form.garmentName || "Stitching job"} subtitle={clientName} backTo={`/clients/${clientId}`} />
    <main className="sub-scroll records-page">
      {error && <p className="settings-error" role="alert">{error}</p>}
      {loading && <p className="records-empty" role="status">Loading stitching job…</p>}
      {!loading && (!error || isNew) && <>
      <form onSubmit={submit} className="records-form">
        <section className="records-card"><label htmlFor="garment">Garment or job name</label><input id="garment" className="text-input" value={form.garmentName} onChange={change("garmentName")} placeholder="e.g. Blouse, dress, alteration" required maxLength={120} />
          <label htmlFor="status">Status</label><select id="status" className="text-input" value={form.status} onChange={change("status")}><option value="draft">Draft</option><option value="in_progress">In progress</option><option value="ready">Ready</option><option value="delivered">Delivered</option></select></section>
        <section className="records-card"><h2>Measurements</h2><p className="records-hint">Add only what this job needs. Choose cm or inches for each value.</p>
          <div className="records-suggestions">{SUGGESTIONS.filter((label) => !form.measurements.some((m) => m.label.toLowerCase() === label.toLowerCase())).map((label) => <button type="button" key={label} onClick={() => addMeasurement(label)}>+ {label}</button>)}</div>
          {form.measurements.map((m, index) => <div className="records-measure" key={index}>
            <input className="text-input" aria-label={`Measurement ${index + 1} name`} value={m.label} onChange={(e) => changeMeasurement(index, "label", e.target.value)} maxLength={60} placeholder="Name" required />
            <input className="text-input" aria-label={`${m.label || "Measurement"} value`} type="number" min="0.01" max="1000" step="any" value={m.value} onChange={(e) => changeMeasurement(index, "value", e.target.value)} required />
            <select className="text-input" aria-label={`${m.label || "Measurement"} unit`} value={m.unit} onChange={(e) => changeMeasurement(index, "unit", e.target.value)}><option value="in">in</option><option value="cm">cm</option></select>
            <button type="button" aria-label={`Remove ${m.label || "measurement"}`} onClick={() => removeMeasurement(index)}>×</button>
          </div>)}
          <button type="button" className="records-text-btn" onClick={() => addMeasurement()}>+ Custom measurement</button>
        </section>
        <section className="records-card"><h2>Stitching details</h2>
          <label htmlFor="fabric">Fabric and color</label><input id="fabric" className="text-input" value={form.fabricColor} onChange={change("fabricColor")} maxLength={300} placeholder="e.g. Blue cotton" />
          <label htmlFor="style">Style or fashion</label><textarea id="style" className="text-input" value={form.styleNotes} onChange={change("styleNotes")} maxLength={2000} rows={3} placeholder="Neckline, sleeves, fit…" />
          <label htmlFor="requirements">Other requirements</label><textarea id="requirements" className="text-input" value={form.requirements} onChange={change("requirements")} maxLength={4000} rows={4} placeholder="Anything needed before stitching" />
        </section>
        <section className="records-card"><h2>Price and timing</h2><label htmlFor="price">Quoted price (₹)</label><input id="price" className="text-input" type="number" min="0" max="99999999.99" step="0.01" value={form.priceInr} onChange={change("priceInr")} />
          <label htmlFor="due">Due date</label><input id="due" className="text-input" type="date" value={form.dueDate} onChange={change("dueDate")} /></section>
        <button className="records-primary records-full" disabled={busy}>{busy ? "Saving…" : "Save job"}</button>
      </form>
      {!isNew && <button type="button" className="records-danger" onClick={remove} disabled={busy}>Delete job</button>}
      </>}
    </main>
  </div>;
}
