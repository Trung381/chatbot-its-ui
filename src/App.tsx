import {
  Activity,
  Bot,
  Boxes,
  Building2,
  Database,
  FileText,
  KeyRound,
  Layers3,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Upload
} from "lucide-react";
import ChatBot, { type Flow, type Params } from "react-chatbotify";
import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { compactPayload, errorMessage, formRequest, request, toList } from "./api";
import type { ApiRecord, Field, ResourceConfig, Session } from "./types";

const SESSION_KEY = "chatbot-admin-session";

const resources: ResourceConfig[] = [
  {
    key: "companies",
    title: "Companies",
    description: "Tenant, API key, trạng thái và thông tin nhận diện công ty.",
    listPath: "/companies/",
    createPath: "/companies/add",
    auth: "admin",
    columns: ["id", "name", "contact_email", "address", "api_key"],
    createFields: [
      { name: "name", label: "Company name", required: true },
      { name: "contact_email", label: "Contact email", required: true },
      { name: "password", label: "Password", type: "password", required: true },
      { name: "address", label: "Address" }
    ]
  },
  {
    key: "models",
    title: "AI Models",
    description: "Catalog model gốc theo provider, dùng cho LangChain routing và pricing.",
    listPath: "/ai-models/",
    createPath: "/ai-models/",
    updatePath: (record) => `/ai-models/${record.id}`,
    auth: "admin",
    columns: ["id", "provider", "model_name", "display_name", "status", "context_window"],
    createFields: [
      { name: "provider", label: "Provider", required: true, placeholder: "openai | google | deepseek" },
      { name: "model_name", label: "Model name", required: true, placeholder: "gpt-4o-mini" },
      { name: "display_name", label: "Display name" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "status", label: "Status", type: "number", placeholder: "1" },
      { name: "supports_stream", label: "Supports stream", type: "checkbox" },
      { name: "supports_cache_usage", label: "Supports cache usage", type: "checkbox" },
      { name: "context_window", label: "Context window", type: "number" }
    ]
  },
  {
    key: "keys",
    title: "LLM API Keys",
    description: "Key nhà cung cấp LLM, được gắn với company qua company model config.",
    listPath: "/llm-api-keys/",
    createPath: "/llm-api-keys/",
    updatePath: (record) => `/llm-api-keys/${record.id}`,
    auth: "admin",
    columns: ["id", "provider", "name", "base_url", "status", "deleted"],
    createFields: [
      { name: "provider", label: "Provider", required: true },
      { name: "name", label: "Key name", required: true },
      { name: "api_key", label: "API key", type: "password", required: true },
      { name: "base_url", label: "Base URL" },
      { name: "status", label: "Status", type: "number", placeholder: "1" }
    ],
    updateFields: [
      { name: "provider", label: "Provider" },
      { name: "name", label: "Key name" },
      { name: "api_key", label: "Replace API key", type: "password" },
      { name: "base_url", label: "Base URL" },
      { name: "status", label: "Status", type: "number" },
      { name: "deleted", label: "Deleted", type: "checkbox" }
    ]
  },
  {
    key: "configs",
    title: "Company Model Configs",
    description: "Nối company với model, provider key và bảng giá riêng.",
    listPath: "/company-ai-model-configs/",
    createPath: "/company-ai-model-configs/",
    updatePath: (record) => `/company-ai-model-configs/${record.id}`,
    auth: "admin",
    columns: ["id", "company_id", "ai_model_id", "llm_api_key_id", "input_price", "output_price", "cache_price", "status", "deleted"],
    createFields: [
      { name: "company_id", label: "Company ID", required: true },
      { name: "ai_model_id", label: "AI model ID", type: "number", required: true },
      { name: "llm_api_key_id", label: "LLM API key ID", type: "number", required: true },
      { name: "input_price", label: "Input price", type: "number", placeholder: "0.150000" },
      { name: "output_price", label: "Output price", type: "number", placeholder: "0.600000" },
      { name: "cache_price", label: "Cache price", type: "number", placeholder: "0.075000" },
      { name: "currency", label: "Currency", placeholder: "USD" },
      { name: "price_unit", label: "Price unit", type: "number", placeholder: "1000000" },
      { name: "status", label: "Status", type: "number", placeholder: "1" }
    ],
    updateFields: [
      { name: "llm_api_key_id", label: "LLM API key ID", type: "number" },
      { name: "input_price", label: "Input price", type: "number" },
      { name: "output_price", label: "Output price", type: "number" },
      { name: "cache_price", label: "Cache price", type: "number" },
      { name: "currency", label: "Currency" },
      { name: "price_unit", label: "Price unit", type: "number" },
      { name: "status", label: "Status", type: "number" },
      { name: "deleted", label: "Deleted", type: "checkbox" }
    ]
  },
  {
    key: "bots",
    title: "Bots",
    description: "Bot trỏ trực tiếp vào company model config, không cần chọn model gốc rời.",
    listPath: "/bots/admin/all",
    createPath: "/bots/add",
    updatePath: () => "/bots/update",
    deletePath: "/bots/delete-list",
    auth: "company",
    listAuth: "admin",
    writeAuth: "company",
    columns: ["id", "company_id", "name", "company_ai_model_config_id", "ai_model_id", "status", "is_active"],
    filterFields: [
      { name: "company_id", label: "Company ID" },
      { name: "status", label: "Status", type: "number" },
      { name: "is_active", label: "Active", type: "checkbox" },
      { name: "include_deleted", label: "Include deleted", type: "checkbox" }
    ],
    createFields: [
      { name: "name", label: "Bot name", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "instruction", label: "Instruction", type: "textarea", required: true },
      { name: "company_ai_model_config_id", label: "Company model config ID", type: "number", required: true },
      { name: "is_active", label: "Active", type: "checkbox" }
    ],
    updateFields: [
      { name: "id", label: "Bot ID", required: true },
      { name: "company_id", label: "Company ID", required: true },
      { name: "name", label: "Bot name", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "instruction", label: "Instruction", type: "textarea" },
      { name: "company_ai_model_config_id", label: "Company model config ID", type: "number" },
      { name: "is_active", label: "Active", type: "checkbox" }
    ]
  }
];

const navItems = [
  { key: "companies", label: "Company", icon: Building2 },
  { key: "models", label: "Models", icon: Boxes },
  { key: "keys", label: "Keys", icon: KeyRound },
  { key: "configs", label: "Configs", icon: Settings2 },
  { key: "bots", label: "Bots", icon: Bot },
  { key: "documents", label: "Markdown", icon: FileText },
  { key: "chunks", label: "Chunks", icon: Layers3 },
  { key: "chat", label: "RAG Chat", icon: MessageSquare },
  { key: "logs", label: "LLM Logs", icon: Activity }
];

const defaultSession: Session = {
  baseUrl: "http://localhost:8000/api/v1",
  adminToken: "",
  companyApiKey: ""
};

export function App() {
  const [session, setSession] = useState<Session>(() => {
    const saved = localStorage.getItem(SESSION_KEY);
    return saved ? { ...defaultSession, ...JSON.parse(saved) } : defaultSession;
  });
  const [loggedIn, setLoggedIn] = useState(() => Boolean(localStorage.getItem(SESSION_KEY)));
  const [active, setActive] = useState("companies");

  const saveSession = (next: Session) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setSession(next);
    setLoggedIn(true);
  };

  if (!loggedIn) return <LoginScreen initial={session} onLogin={saveSession} />;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <ShieldCheck size={22} />
          <div>
            <strong>RAG Admin</strong>
            <span>{session.baseUrl}</span>
          </div>
        </div>
        <nav>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.key} className={active === item.key ? "active" : ""} onClick={() => setActive(item.key)}>
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <button className="logout" onClick={() => { localStorage.removeItem(SESSION_KEY); setLoggedIn(false); }}>
          <LogOut size={18} />
          Logout
        </button>
      </aside>
      <main className="workspace">
        {resources.map((resource) => active === resource.key ? <ResourcePanel key={resource.key} session={session} resource={resource} /> : null)}
        {active === "documents" && <DocumentsPanel session={session} />}
        {active === "chunks" && <ChunksPanel session={session} />}
        {active === "chat" && <RagChatPanel session={session} />}
        {active === "logs" && <LogsPanel session={session} />}
      </main>
    </div>
  );
}

function LoginScreen({ initial, onLogin }: { initial: Session; onLogin: (session: Session) => void }) {
  const [values, setValues] = useState(initial);
  const [login, setLogin] = useState({ email: "", password: "" });
  const [notice, setNotice] = useState("");

  const adminLogin = async () => {
    setNotice("");
    try {
      const form = new URLSearchParams({ username: login.email, password: login.password });
      const response = await fetch(`${values.baseUrl.replace(/\/+$/, "")}/auth/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form
      });
      const data = await response.json();
      if (!response.ok) throw new Error(JSON.stringify(data));
      setValues({ ...values, adminToken: data.access_token ?? "" });
      setNotice("Admin token loaded");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <main className="login">
      <section className="loginPanel">
        <div className="loginHeader">
          <ShieldCheck size={34} />
          <div>
            <h1>RAG Admin</h1>
            <p>Quản lý tenant, model, key, bot, ingest và usage logs.</p>
          </div>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); onLogin(values); }}>
          <label>Base API URL<input value={values.baseUrl} onChange={(event) => setValues({ ...values, baseUrl: event.target.value })} /></label>
          <div className="grid2 compact">
            <label>Admin email<input value={login.email} onChange={(event) => setLogin({ ...login, email: event.target.value })} /></label>
            <label>Admin password<input type="password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value })} /></label>
          </div>
          <button className="secondary" type="button" onClick={adminLogin}><KeyRound size={18} />Login admin</button>
          <label>Admin bearer token<input type="password" value={values.adminToken} onChange={(event) => setValues({ ...values, adminToken: event.target.value })} /></label>
          <label>Company API key<input type="password" value={values.companyApiKey} onChange={(event) => setValues({ ...values, companyApiKey: event.target.value })} /></label>
          <button className="primary" type="submit"><Save size={18} />Enter console</button>
          {notice && <p className="notice">{notice}</p>}
        </form>
      </section>
    </main>
  );
}

function ResourcePanel({ session, resource }: { session: Session; resource: ResourceConfig }) {
  const [items, setItems] = useState<ApiRecord[]>([]);
  const [selected, setSelected] = useState<ApiRecord | null>(null);
  const [filters, setFilters] = useState<Record<string, unknown>>(() => seedValues(resource.filterFields ?? [], {}));
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    setNotice("");
    try {
      const data = await request<unknown>(session, resource.listPath, { auth: resource.listAuth ?? resource.auth, query: filterPayload(filters) });
      setItems(toList(data));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [resource.key]);

  const create = async (values: Record<string, unknown>) => {
    setNotice("");
    try {
      const data = await request<ApiRecord>(session, resource.createPath, { method: "POST", auth: resource.writeAuth ?? resource.auth, body: compactPayload(values) });
      setNotice(`Created ${recordLabel(data)}`);
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };

  const update = async (values: Record<string, unknown>) => {
    if (!selected && !values.id) return;
    setNotice("");
    try {
      const target = resource.updatePath?.(selected ?? values) ?? `${resource.listPath}${selected?.id}`;
      await request<ApiRecord>(session, target, { method: "PUT", auth: resource.writeAuth ?? resource.auth, body: compactPayload(values) });
      setNotice(`Updated ${recordLabel(selected ?? values)}`);
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };

  const remove = async (item: ApiRecord) => {
    if (!item.id || !window.confirm(`Delete ${recordLabel(item)}?`)) return;
    setNotice("");
    try {
      if (resource.deletePath === "/bots/delete-list") {
        await request(session, resource.deletePath, { method: "PUT", auth: resource.writeAuth ?? resource.auth, body: { bot_ids: [item.id] } });
      } else {
        setNotice("Delete endpoint chưa có cho resource này; hãy dùng update deleted/status nếu backend hỗ trợ.");
        return;
      }
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };

  return (
    <Panel title={resource.title} description={resource.description} action={<RefreshButton loading={loading} onClick={load} />}>
      {resource.filterFields?.length ? <FilterBar fields={resource.filterFields} values={filters} onChange={setFilters} onApply={load} /> : null}
      <div className="split">
        <section className="tableSection"><DataTable items={items} columns={resource.columns} selected={selected} onSelect={setSelected} onDelete={resource.deletePath ? remove : undefined} /></section>
        <section className="formSection">
          <h2>Create</h2>
          <DynamicForm fields={resource.createFields} submitLabel="Create" onSubmit={create} />
          <h2>Edit selected</h2>
          <DynamicForm key={selected?.id ?? resource.key} fields={resource.updateFields ?? resource.createFields} initial={selected ?? {}} submitLabel="Update" onSubmit={update} disabled={!selected && resource.key !== "bots"} />
          {notice && <p className="notice">{notice}</p>}
        </section>
      </div>
    </Panel>
  );
}

function DocumentsPanel({ session }: { session: Session }) {
  const [documents, setDocuments] = useState<ApiRecord[]>([]);
  const [bots, setBots] = useState<ApiRecord[]>([]);
  const [selected, setSelected] = useState<ApiRecord | null>(null);
  const [chunks, setChunks] = useState<ApiRecord[]>([]);
  const [selectedChunk, setSelectedChunk] = useState<ApiRecord | null>(null);
  const [values, setValues] = useState({ title: "", markdown: "", strategy: "1", botId: "" });
  const [filters, setFilters] = useState({ company_id: "", document_type: "", include_deleted: false });
  const [notice, setNotice] = useState("");

  const load = async () => {
    setNotice("");
    try { setDocuments(toList(await request<unknown>(session, "/documents/admin/all", { auth: "admin", query: filterPayload(filters) }))); }
    catch (error) { setNotice(errorMessage(error)); }
  };
  const loadChunks = async (documentId: string | number) => {
    try { setChunks(toList(await request<unknown>(session, "/chunks/admin/all", { auth: "admin", query: { document_id: documentId } }))); }
    catch (error) { setNotice(errorMessage(error)); }
  };
  useEffect(() => {
    void load();
    request<unknown>(session, "/bots/admin/all", { auth: "admin" }).then((data) => setBots(toList(data))).catch((error) => setNotice(errorMessage(error)));
  }, []);

  const selectDocument = (document: ApiRecord) => {
    setSelected(document);
    setSelectedChunk(null);
    setValues({ title: String(document.title ?? ""), markdown: String(document.markdown_content ?? ""), strategy: "1", botId: "" });
    void loadChunks(String(document.id));
  };

  const uploadMarkdown = async (event: FormEvent) => {
    event.preventDefault();
    const form = new FormData();
    form.set("title", values.title);
    form.set("markdown_text", values.markdown);
    setNotice("");
    try {
      const doc = await formRequest<ApiRecord>(session, "/documents/upload-markdown", form, "company");
      selectDocument(doc);
      setNotice(`Created document ${doc.id}`);
      await load();
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const saveMarkdown = async () => {
    if (!selected?.id) return;
    setNotice("");
    try {
      const document = await request<ApiRecord>(session, `/documents/${selected.id}/markdown`, { method: "PUT", auth: "company", body: { title: values.title, markdown_content: values.markdown } });
      setSelected(document);
      setDocuments((items) => items.map((item) => item.id === document.id ? document : item));
      setNotice("Markdown saved");
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const chunk = async () => {
    if (!selected?.id) return;
    const form = new FormData();
    form.set("strategy", values.strategy);
    setNotice("");
    try {
      const result = await formRequest<{ message: string }>(session, `/documents/${selected.id}/chunk`, form, "company");
      setNotice(result.message);
      await loadChunks(selected.id);
    }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const linkBot = async () => {
    if (!selected?.id || !values.botId) return;
    setNotice("");
    try {
      await request(session, "/document_bot/add", { method: "POST", auth: "company", body: { bot_id: values.botId, document_ids: [Number(selected.id)] } });
      setNotice("Document attached to bot");
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const ingest = async () => {
    if (!selected?.id || !values.botId) return;
    const form = new FormData();
    form.set("bot_id", values.botId);
    setNotice("");
    try { setNotice(String((await formRequest<{ message: string }>(session, `/documents/${selected.id}/ingest`, form, "company")).message)); }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const createChunk = async (chunkValues: Record<string, unknown>) => {
    if (!selected?.id) return;
    try {
      await request(session, "/chunks/", { method: "POST", auth: "company", body: compactPayload({ ...chunkValues, document_id: Number(selected.id), bot_id: values.botId || undefined }) });
      await loadChunks(selected.id);
      setNotice("Chunk created");
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const updateChunk = async (chunkValues: Record<string, unknown>) => {
    if (!selectedChunk?.id) return;
    try {
      await request(session, `/chunks/${selectedChunk.id}`, { method: "PUT", auth: "company", body: compactPayload({ ...chunkValues, bot_id: values.botId || undefined }) });
      await loadChunks(selected?.id ?? "");
      setNotice("Chunk saved");
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const deleteChunk = async (chunkItem: ApiRecord) => {
    if (!chunkItem.id || !window.confirm(`Delete chunk ${chunkItem.id}?`)) return;
    try {
      await request(session, `/chunks/${chunkItem.id}`, { method: "DELETE", auth: "company" });
      if (selectedChunk?.id === chunkItem.id) setSelectedChunk(null);
      await loadChunks(selected?.id ?? "");
      setNotice("Chunk deleted");
    } catch (error) { setNotice(errorMessage(error)); }
  };

  const availableBots = bots.filter((bot) => bot.company_id === selected?.company_id);
  const chunkFields: Field[] = [{ name: "title", label: "Title" }, { name: "content", label: "Content", type: "textarea", required: true }];

  return (
    <Panel title="Markdown" description="Manage document content, chunks and bot ingestion." action={<RefreshButton loading={false} onClick={load} />}>
      <FilterBar
        fields={[
          { name: "company_id", label: "Company ID" },
          { name: "document_type", label: "Type", type: "number" },
          { name: "include_deleted", label: "Include deleted", type: "checkbox" }
        ]}
        values={filters}
        onChange={setFilters}
        onApply={load}
      />
      <div className="split">
        <section className="tableSection"><DataTable items={documents} columns={["id", "company_id", "title", "type", "source", "created_at"]} selected={selected} onSelect={selectDocument} /></section>
        <section className="formSection">
          <form className="dynamicForm" onSubmit={uploadMarkdown}>
            <label>Title<input value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} required /></label>
            <label>Markdown<textarea className="markdownInput" value={values.markdown} onChange={(event) => setValues({ ...values, markdown: event.target.value })} required /></label>
            <div className="buttonRow"><button className="primary" type="submit"><Upload size={18} />New document</button><button className="secondary" type="button" onClick={saveMarkdown} disabled={!selected}><Save size={18} />Save changes</button></div>
          </form>
          <h2>Selected document</h2>
          <label>Chunking strategy<select value={values.strategy} onChange={(event) => setValues({ ...values, strategy: event.target.value })}><option value="1">Heading split</option><option value="2">LLM tree</option></select></label>
          <label>Bot<select value={values.botId} onChange={(event) => setValues({ ...values, botId: event.target.value })} disabled={!selected}><option value="">Select a bot</option>{availableBots.map((bot) => <option key={String(bot.id)} value={String(bot.id)}>{String(bot.name ?? bot.id)}</option>)}</select></label>
          <div className="buttonRow"><button className="secondary" onClick={chunk} disabled={!selected}><Layers3 size={18} />Chunk</button><button className="secondary" onClick={linkBot} disabled={!selected || !values.botId}><Database size={18} />Attach bot</button><button className="primary" onClick={ingest} disabled={!selected || !values.botId}><Play size={18} />Ingest</button></div>
          {notice && <p className="notice">{notice}</p>}
        </section>
      </div>
      {selected && <div className="split documentChunks"><section className="tableSection"><DataTable items={chunks} columns={["id", "title", "content", "qdrant_point_id", "updated_at"]} selected={selectedChunk} onSelect={setSelectedChunk} onDelete={deleteChunk} /></section><section className="formSection"><h2>Create chunk</h2><DynamicForm fields={chunkFields} submitLabel="Create" onSubmit={createChunk} /><h2>Edit selected chunk</h2><DynamicForm key={selectedChunk?.id ?? "chunk"} fields={chunkFields} initial={selectedChunk ?? {}} submitLabel="Save chunk" onSubmit={updateChunk} disabled={!selectedChunk} /></section></div>}
    </Panel>
  );
}

function ChunksPanel({ session }: { session: Session }) {
  const [filters, setFilters] = useState({ company_id: "", document_id: "", q: "", include_deleted_documents: false });
  const [selected, setSelected] = useState<ApiRecord | null>(null);
  const [items, setItems] = useState<ApiRecord[]>([]);
  const [notice, setNotice] = useState("");

  const load = async () => {
    setNotice("");
    try { setItems(toList(await request<unknown>(session, "/chunks/admin/all", { auth: "admin", query: filterPayload(filters) }))); }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const create = async (values: Record<string, unknown>) => {
    setNotice("");
    try { await request(session, "/chunks/", { method: "POST", auth: "company", body: compactPayload(values) }); await load(); }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const update = async (values: Record<string, unknown>) => {
    if (!selected?.id) return;
    setNotice("");
    try { await request(session, `/chunks/${selected.id}`, { method: "PUT", auth: "company", body: compactPayload(values) }); await load(); }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const remove = async (item: ApiRecord) => {
    if (!item.id || !window.confirm(`Delete chunk ${item.id}?`)) return;
    setNotice("");
    try { await request(session, `/chunks/${item.id}`, { method: "DELETE", auth: "company" }); await load(); }
    catch (error) { setNotice(errorMessage(error)); }
  };

  const fields: Field[] = [
    { name: "document_id", label: "Document ID", type: "number", required: true },
    { name: "title", label: "Title" },
    { name: "content", label: "Content", type: "textarea", required: true },
    { name: "bot_id", label: "Bot ID for immediate ingest" }
  ];

  return (
    <Panel title="Chunks" description="Xem, tạo, sửa, xóa chunk và đồng bộ Qdrant khi có bot id." action={<RefreshButton loading={false} onClick={load} />}>
      <FilterBar
        fields={[
          { name: "company_id", label: "Company ID" },
          { name: "document_id", label: "Document ID", type: "number" },
          { name: "q", label: "Search" },
          { name: "include_deleted_documents", label: "Include deleted docs", type: "checkbox" }
        ]}
        values={filters}
        onChange={setFilters}
        onApply={load}
      />
      <div className="split">
        <section className="tableSection"><DataTable items={items} columns={["id", "document_id", "title", "content", "qdrant_point_id"]} selected={selected} onSelect={setSelected} onDelete={remove} /></section>
        <section className="formSection"><h2>Create chunk</h2><DynamicForm fields={fields} submitLabel="Create" onSubmit={create} /><h2>Edit selected</h2><DynamicForm key={selected?.id ?? "chunk"} fields={fields} initial={selected ?? {}} submitLabel="Update" onSubmit={update} disabled={!selected} />{notice && <p className="notice">{notice}</p>}</section>
      </div>
    </Panel>
  );
}

function RagChatPanel({ session }: { session: Session }) {
  const [bots, setBots] = useState<ApiRecord[]>([]);
  const [botId, setBotId] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [chatKey, setChatKey] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    request<unknown>(session, "/bots/admin/all", { auth: "admin" })
      .then((data) => {
        const items = toList(data);
        setBots(items);
        if (!botId && items[0]?.id) setBotId(String(items[0].id));
      })
      .catch((error) => setNotice(errorMessage(error)));
  }, [session.adminToken, session.baseUrl]);

  const streamFromRag = useCallback(async (params: Params) => {
    if (!botId) {
      await params.injectMessage("Hãy chọn bot trước khi gửi tin nhắn.", "bot");
      return;
    }
    if (!session.companyApiKey) {
      await params.injectMessage("Company API key là bắt buộc để gọi bot này.", "bot");
      return;
    }

    let fullText = "";
    let streamStarted = false;
    try {
      const response = await fetch(`${session.baseUrl.replace(/\/+$/, "")}/bots/chat-stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": session.companyApiKey },
        body: JSON.stringify({ bot_id: botId, question: params.userInput, conversation_id: conversationId || undefined })
      });
      if (!response.ok) throw new Error(await response.text());
      if (!response.body) throw new Error("Không đọc được stream từ server.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      let finished = false;

      const consumeEvent = async (eventBlock: string) => {
        const lines = eventBlock.split(/\r?\n/);
        const event = lines.find((line) => line.startsWith("event:"))?.slice(6).trim() ?? "message";
        const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).replace(/^ /, "")).join("\n");
        if (event === "conversation") {
          setConversationId(data);
          return;
        }
        if (event === "error") throw new Error(data || "RAG stream failed");
        if (event === "done" || data === "[DONE]") {
          finished = true;
          return;
        }
        if (!data) return;
        fullText += data;
        streamStarted = true;
        await params.streamMessage(fullText, "bot");
      };

      while (!finished) {
        const { value, done } = await reader.read();
        pending += decoder.decode(value, { stream: !done });
        const events = pending.split(/\r?\n\r?\n/);
        pending = events.pop() ?? "";
        for (const event of events) await consumeEvent(event);
        if (done) break;
      }
      if (pending.trim()) await consumeEvent(pending);
      if (streamStarted) await params.endStreamMessage("bot");
      else await params.injectMessage("RAG không trả về nội dung.", "bot");
    } catch (error) {
      if (streamStarted) await params.endStreamMessage("bot");
      await params.injectMessage(errorMessage(error), "bot");
    }
  }, [botId, conversationId, session.baseUrl, session.companyApiKey]);

  const flow = useMemo<Flow>(() => ({
    start: { message: "Xin chào, tôi có thể hỗ trợ gì cho bạn?", path: "chat" },
    chat: { message: streamFromRag, path: "chat" }
  }), [streamFromRag]);

  const resetConversation = () => {
    setConversationId("");
    setChatKey((value) => value + 1);
  };

  return <Panel title="RAG Chat" description="Streaming test console" action={<button className="secondary" onClick={resetConversation}><RefreshCw size={18} />New conversation</button>}>
    <div className="chatControls">
      <label>Bot<select value={botId} onChange={(event) => { setBotId(event.target.value); resetConversation(); }}><option value="">Select a bot</option>{bots.map((bot) => <option key={String(bot.id)} value={String(bot.id)}>{String(bot.name ?? bot.id)} ({String(bot.company_id ?? "")})</option>)}</select></label>
      {notice && <p className="notice">{notice}</p>}
    </div>
    <div className="ragChatBox"><ChatBot key={`${botId}-${chatKey}`} settings={{ general: { embedded: true, primaryColor: "#177e6d", showFooter: false }, header: { title: "RAG streaming" }, chatHistory: { storageKey: `rag_chat_history_${botId}`, disabled: true }, chatInput: { enabledPlaceholderText: "Ask your RAG bot...", blockSpam: true }, chatWindow: { showTypingIndicator: true, autoJumpToBottom: true } }} flow={flow} /></div>
  </Panel>;
}

function LogsPanel({ session }: { session: Session }) {
  const [items, setItems] = useState<ApiRecord[]>([]);
  const [filters, setFilters] = useState({ company_id: "", bot_id: "", conversation_id: "", provider: "", model_name: "" });
  const [notice, setNotice] = useState("");
  const load = async () => {
    setNotice("");
    try { setItems(toList(await request<unknown>(session, "/llm-call-logs/", { auth: "admin", query: filterPayload(filters) }))); }
    catch (error) { setNotice(errorMessage(error)); }
  };
  useEffect(() => { void load(); }, []);
  return <Panel title="LLM Call Logs" description="Token, provider, model và cost từng lượt gọi LLM." action={<RefreshButton loading={false} onClick={load} />}>
    <FilterBar
      fields={[
        { name: "company_id", label: "Company ID" },
        { name: "bot_id", label: "Bot ID" },
        { name: "conversation_id", label: "Conversation ID" },
        { name: "provider", label: "Provider" },
        { name: "model_name", label: "Model" }
      ]}
      values={filters}
      onChange={setFilters}
      onApply={load}
    />
    <section className="tableSection"><DataTable items={items} columns={["id", "company_id", "bot_id", "conversation_id", "company_ai_model_config_id", "provider", "model_name", "input_tokens", "output_tokens", "cache_tokens", "total_cost", "created_at"]} /></section>{notice && <p className="notice">{notice}</p>}</Panel>;
}

function Panel({ title, description, action, children }: { title: string; description: string; action?: ReactNode; children: ReactNode }) {
  return <section><header className="pageHeader"><div><h1>{title}</h1><p>{description}</p></div>{action}</header>{children}</section>;
}

function DataTable({ items, columns, selected, onSelect, onDelete }: { items: ApiRecord[]; columns: string[]; selected?: ApiRecord | null; onSelect?: (item: ApiRecord) => void; onDelete?: (item: ApiRecord) => void; }) {
  return <div className="tableWrap"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}{(onSelect || onDelete) && <th />}</tr></thead><tbody>{items.length === 0 && <tr><td colSpan={columns.length + 1} className="empty">No records</td></tr>}{items.map((item, index) => <tr key={String(item.id ?? index)} className={selected?.id === item.id ? "selected" : ""}>{columns.map((column) => <td key={column}>{formatValue(item[column])}</td>)}{(onSelect || onDelete) && <td className="rowActions">{onSelect && <button className="iconButton" onClick={() => onSelect(item)} title="Select"><Search size={16} /></button>}{onDelete && <button className="iconButton danger" onClick={() => onDelete(item)} title="Delete"><Trash2 size={16} /></button>}</td>}</tr>)}</tbody></table></div>;
}

function DynamicForm({ fields, initial = {}, submitLabel, disabled, onSubmit }: { fields: Field[]; initial?: ApiRecord; submitLabel: string; disabled?: boolean; onSubmit: (values: Record<string, unknown>) => void | Promise<void>; }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => seedValues(fields, initial));
  useEffect(() => { setValues(seedValues(fields, initial)); }, [initial?.id]);
  return <form className="dynamicForm" onSubmit={(event) => { event.preventDefault(); void onSubmit(values); }}>{fields.map((field) => <label key={field.name}>{field.label}<FieldInput field={field} value={values[field.name]} disabled={disabled} onChange={(value) => setValues({ ...values, [field.name]: value })} /></label>)}<button className="primary" type="submit" disabled={disabled}><Plus size={18} />{submitLabel}</button></form>;
}

function FilterBar({ fields, values, onChange, onApply }: { fields: Field[]; values: Record<string, unknown>; onChange: (values: any) => void; onApply: () => void; }) {
  return <div className="filters">{fields.map((field) => <label key={field.name}>{field.label}<FieldInput field={field} value={values[field.name]} onChange={(value) => onChange({ ...values, [field.name]: value })} /></label>)}<button className="secondary" onClick={onApply}><Search size={18} />Filter</button></div>;
}

function FieldInput({ field, value, disabled, onChange }: { field: Field; value: unknown; disabled?: boolean; onChange: (value: unknown) => void; }) {
  if (field.type === "textarea") return <textarea disabled={disabled} value={String(value ?? "")} placeholder={field.placeholder} required={field.required} onChange={(event) => onChange(event.target.value)} />;
  if (field.type === "checkbox") return <input disabled={disabled} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />;
  return <input disabled={disabled} type={field.type ?? "text"} value={String(value ?? "")} placeholder={field.placeholder} required={field.required} onChange={(event) => onChange(field.type === "number" ? numberOrString(event.target.value) : event.target.value)} />;
}

function RefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return <button className="secondary" onClick={onClick}><RefreshCw size={18} className={loading ? "spin" : ""} />Refresh</button>;
}

function seedValues(fields: Field[], initial: ApiRecord) {
  return fields.reduce<Record<string, unknown>>((acc, field) => {
    acc[field.name] = initial[field.name] ?? (field.type === "checkbox" ? false : "");
    return acc;
  }, {});
}

function numberOrString(value: string) {
  if (value === "") return "";
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : parsed;
}

function filterPayload(values: Record<string, unknown>): Record<string, string | number | boolean | undefined> {
  const payload: Record<string, string | number | boolean | undefined> = {};
  Object.entries(values).forEach(([key, value]) => {
    if (value === "" || value === undefined || value === false) return;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") payload[key] = value;
  });
  return payload;
}

function formatValue(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return text.length > 180 ? `${text.slice(0, 180)}...` : text;
}

function recordLabel(record: ApiRecord | Record<string, unknown>) {
  return String(record.name ?? record.title ?? record.model_name ?? record.id ?? "record");
}
