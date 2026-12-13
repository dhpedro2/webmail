import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.end(JSON.stringify(body));
}

function providerFor(email) {
  const domain = String(email).toLowerCase().split("@").pop();
  if (["gmail.com", "googlemail.com"].includes(domain)) return { host: "imap.gmail.com", name: "Gmail" };
  if (["outlook.com", "hotmail.com", "live.com", "msn.com", "hotmail.com.br", "outlook.com.br"].includes(domain)) return { host: "outlook.office365.com", name: "Outlook" };
  return null;
}

function addressName(item) {
  if (item?.name) return String(item.name).replace(/\s*<[^>]*>/g, "").trim();
  const address = typeof item === "string" ? item : item?.address;
  if (address && String(address).includes("@")) {
    return String(address).split("@")[0].replace(/[._+-]+/g, " ").trim().replace(/\b\p{L}/gu, char => char.toLocaleUpperCase("pt-BR"));
  }
  return "";
}
function formatAddress(item) {
  if (!item) return "";
  if (typeof item === "string") return addressName(item);
  if (item.address || item.name) return addressName(item);
  if (Array.isArray(item.value)) return item.value.map(addressName).filter(Boolean).join(", ");
  if (item.text) return item.text.replace(/\s*<[^>]*>/g, "").trim();
  return "";
}
function safeAddress(value) {
  if (!value) return "";
  return Array.isArray(value) ? value.map(formatAddress).filter(Boolean).join(", ") : formatAddress(value);
}
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function validUids(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) fail("Selecione entre 1 e 100 mensagens.");
  const ids = [...new Set(raw.map(Number))];
  if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) fail("Uma ou mais mensagens são inválidas.");
  return ids;
}

async function findTrash(client) {
  const boxes = await client.list();
  const trash = boxes.find(box => box.specialUse === "\\Trash") || boxes.find(box => /^(trash|deleted items|deleted messages|lixeira|itens excluídos)$/i.test(box.name || box.path.split(/[\/]/).pop()));
  if (!trash) fail("Não foi possível localizar a pasta Lixeira desta conta.", 404);
  return trash.path;
}

async function withMailbox(credentials, initialPath, task) {
  const email = String(credentials?.email || "").trim();
  const password = String(credentials?.password || "");
  if (!email || !password || !email.includes("@")) fail("Informe o e-mail e a senha de aplicativo.");
  const provider = providerFor(email);
  if (!provider) fail("Esta versão detecta Gmail e Outlook/Hotmail.");
  const client = new ImapFlow({ host: provider.host, port: 993, secure: true, auth: { user: email, pass: password }, logger: false, disableAutoIdle: true, socketTimeout: 20000, greetingTimeout: 15000, tls: { minVersion: "TLSv1.2" } });
  try {
    await client.connect();
    await client.mailboxOpen(initialPath || "INBOX");
    return await task(client, provider, email);
  } finally { try { if (client.usable) await client.logout(); } catch {} }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido." });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const action = body.action;
    const view = body.view === "trash" ? "trash" : "inbox";
    const result = await withMailbox(body.credentials, "INBOX", async (client, provider, email) => {
      let mailboxPath = "INBOX";
      if (view === "trash") { mailboxPath = await findTrash(client); await client.mailboxOpen(mailboxPath); }
      if (action === "list") {
        const total = Number(client.mailbox.exists) || 0;
        const pageSize = Math.min(100, Math.max(10, Number(body.pageSize) || 30));
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const page = Math.min(pages, Math.max(1, Number(body.page) || 1));
        const seqEnd = total - (page - 1) * pageSize;
        const seqStart = Math.max(1, seqEnd - pageSize + 1);
        const batch = total && seqEnd >= 1 ? await client.fetchAll(`${seqStart}:${seqEnd}`, { uid: true, envelope: true, flags: true, internalDate: true, size: true }) : [];
        const messages = batch.sort((a, b) => b.uid - a.uid).map(msg => ({
          uid: msg.uid,
          from: safeAddress(msg.envelope?.from),
          to: safeAddress(msg.envelope?.to),
          subject: msg.envelope?.subject || "(sem assunto)",
          date: msg.internalDate || msg.envelope?.date || null,
          seen: msg.flags?.has("\\Seen") || false,
          flagged: msg.flags?.has("\\Flagged") || false,
          size: msg.size || 0
        }));
        return { provider: provider.name, email, view, total, page, pageSize, pages, messages };
      }
      if (action === "read") {
        const uid = Number(body.uid);
        if (!Number.isSafeInteger(uid) || uid < 1) fail("Mensagem inválida.");
        const msg = await client.fetchOne(uid, { uid: true, source: true, envelope: true, flags: true, internalDate: true }, { uid: true });
        if (!msg?.source) fail("Mensagem não encontrada.", 404);
        const parsed = await simpleParser(msg.source);
        return { uid, provider: provider.name, from: safeAddress(parsed.from) || safeAddress(msg.envelope?.from), to: safeAddress(parsed.to), cc: safeAddress(parsed.cc), subject: parsed.subject || msg.envelope?.subject || "(sem assunto)", date: parsed.date || msg.internalDate || null, text: parsed.text || "", html: typeof parsed.html === "string" ? parsed.html : "", attachments: (parsed.attachments || []).map(a => ({ filename: a.filename || "anexo", contentType: a.contentType, size: a.size })) };
      }
      if (action === "delete" || action === "bulkTrash") {
        const uids = action === "delete" ? validUids([body.uid]) : validUids(body.uids);
        if (view === "trash") {
          await client.messageDelete(uids, { uid: true });
          return { deleted: uids.length };
        }
        const trashPath = await findTrash(client);
        await client.messageMove(uids, trashPath, { uid: true });
        return { moved: uids.length };
      }
      if (action === "emptyTrash") {
        const uids = await client.search({ all: true }, { uid: true });
        if (Array.isArray(uids) && uids.length) await client.messageDelete(uids, { uid: true });
        return { deleted: Array.isArray(uids) ? uids.length : 0 };
      }
      fail("Ação inválida.");
    });
    return json(res, 200, result);
  } catch (error) {
    const message = String(error?.message || "");
    let friendly = "Não foi possível acessar a caixa de entrada.";
    if (/AUTHENTICATIONFAILED|Invalid credentials|authentication failed|LOGIN failed/i.test(message)) friendly = "Autenticação recusada. Confira o e-mail, a senha de aplicativo e se o IMAP está habilitado.";
    else if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(message)) friendly = "Não foi possível alcançar o servidor de e-mail. Tente novamente.";
    else if (error.status) friendly = message;
    return json(res, error.status || 401, { error: friendly });
  }
}
