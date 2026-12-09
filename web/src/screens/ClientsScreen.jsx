import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createClient, deleteClient, getClient, listClients, updateClient } from "../api.js";
import ScreenHeader from "../components/ScreenHeader.jsx";

export default function ClientsScreen() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [client, setClient] = useState(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setError("");
    setClient(null);
    setLoading(true);
    (clientId ? getClient(clientId) : listClients()).then((data) => {
      if (!live) return;
      if (clientId) { setClient(data.client); setName(data.client.name); }
      else setClients(data.clients ?? []);
    }).catch((err) => { if (live) setError(err.message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [clientId]);

  async function addClient(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError("");
    try {
      const { client: created } = await createClient(name);
      navigate(`/clients/${created.id}`);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function renameClient(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { const { client: updated } = await updateClient(clientId, name); setClient({ ...client, name: updated.name }); setEditing(false); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function removeClient() {
    if (!window.confirm(`Delete ${client.name} and all their stitching jobs? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try { await deleteClient(clientId); navigate("/clients"); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  const jobs = [...(client?.tailor_jobs ?? [])].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  const visibleClients = clients.filter((item) => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <div className="app-shell sub-screen screen-slide-in">
    <ScreenHeader title={clientId ? (client?.name || "Client") : "Clients"} subtitle="Measurements and stitching jobs" backTo={clientId ? "/clients" : "/chat"} />
    <main className="sub-scroll records-page">
      {error && <p className="settings-error" role="alert">{error}</p>}
      {loading && <p className="records-empty" role="status">Loading client records…</p>}
      {!clientId ? <>
        <form className="records-card records-add" onSubmit={addClient}>
          <label htmlFor="new-client">New client</label>
          <div className="records-inline"><input id="new-client" className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Client name" maxLength={100} required />
            <button className="records-primary" disabled={busy}>Add</button></div>
        </form>
        <input className="text-input" aria-label="Search clients" placeholder="Search clients" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="records-list">
          {!loading && !error && clients.length === 0 && <p className="records-empty">No clients yet. Add a name here, or tell the assistant about a client in chat.</p>}
          {!loading && clients.length > 0 && visibleClients.length === 0 && <p className="records-empty">No matching clients.</p>}
          {visibleClients.map((c) => <Link className="records-card records-link" to={`/clients/${c.id}`} key={c.id}>
            <strong>{c.name}</strong><span>{c.tailor_jobs?.length ?? 0} jobs · {c.id.slice(0, 6)}</span>
          </Link>)}
        </div>
      </> : client && <>
        {editing ? <form className="records-card" onSubmit={renameClient}><label htmlFor="rename-client">Client name</label><div className="records-inline"><input id="rename-client" className="text-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /><button className="records-primary" disabled={busy}>Save</button></div><button type="button" className="records-text-btn" onClick={() => { setEditing(false); setName(client.name); }}>Cancel</button></form>
          : <div className="records-card records-client-head"><div><strong>{client.name}</strong><small>ID {client.id.slice(0, 6)} · Use this when two clients have the same name</small></div><button type="button" className="records-text-btn" onClick={() => setEditing(true)}>Edit name</button></div>}
        <Link className="records-primary records-full" to={`/clients/${clientId}/jobs/new`}>+ Add stitching job</Link>
        <div className="records-list">{jobs.length === 0 && <p className="records-empty">No jobs yet. Add one to record measurements and requirements.</p>}
          {jobs.map((job) => <Link className="records-card records-link" key={job.id} to={`/clients/${clientId}/jobs/${job.id}`}>
            <strong>{job.garment_name}</strong><span>{job.status.replaceAll("_", " ")}{job.due_date ? ` · Due ${job.due_date}` : ""}</span>
          </Link>)}</div>
        <button type="button" className="records-danger" onClick={removeClient} disabled={busy}>Delete client and jobs</button>
      </>}
    </main>
  </div>;
}
