import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const ALLOWED_ORIGINS = null; // Same-origin only. Configure an allowlist here if needed.

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.end(JSON.stringify(body));
}

function providerFor(email) {
  const domain = String(email).toLowerCase().split("@").pop();
  if (["gmail.com","googlemail.com"].includes(domain)) {
    return { host:"imap.gmail.com", port:993, secure:true, name:"Gmail" };
  }
  if (["outlook.com","hotmail.com","live.com","msn.com","hotmail.com.br","outlook.com.br"].includes(domain)) {
    return { host:"outlook.office365.com", port:993, secure:true, name:"Outlook" };
  }
  return null;
}

function safeAddress(address) {
  if (!address) return "";
  return address.text || address.value?.map(v => v.address || v.name).filter(Boolean).join(", ") || "";
}

async function withMailbox(credentials, task) {
  const email = String(credentials?.email || "").trim();
  const password = String(credentials?.password || "");
  if (!email || !password || !email.includes("@")) {
    const err = new Error("Informe o e-mail e a senha de aplicativo.");
    err.status = 400; throw err;
  }
  const provider = providerFor(email);
  if (!provider) {
    const err = new Error("Provedor não reconhecido. Esta versão detecta Gmail e Outlook/Hotmail automaticamente.");
    err.status = 400; throw err;
  }

  const client = new ImapFlow({
    host: provider.host, port: provider.port, secure: provider.secure,
    auth: { user: email, pass: password },
    logger: false,
    disableAutoIdle: true,
    socketTimeout: 20000,
    greetingTimeout: 15000,
    tls: { minVersion: "TLSv1.2" }
  });
  try {
    await client.connect();
    await client.mailboxOpen("INBOX");
    return await task(client, provider, email);
  } finally {
    try { if (client.usable) await client.logout(); } catch {}
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error:"Método não permitido." });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const action = body.action;
    const result = await withMailbox(body.credentials, async (client, provider, email) => {
      if (action === "list") {
        const all = await client.search({ all:true }, { uid:true });
        const ids = all.slice(-60).reverse();
        const messages = [];
        for (const uid of ids) {
          const msg = await client.fetchOne(uid, { uid:true, envelope:true, flags:true, internalDate:true, size:true }, { uid:true });
          if (!msg) continue;
          messages.push({
            uid: msg.uid,
            from: safeAddress(msg.envelope?.from?.[0]),
            to: safeAddress(msg.envelope?.to?.[0]),
            subject: msg.envelope?.subject || "(sem assunto)",
            date: msg.internalDate || msg.envelope?.date || null,
            seen: msg.flags?.has("\\Seen") || false,
            flagged: msg.flags?.has("\\Flagged") || false,
            size: msg.size || 0
          });
        }
        return { provider:provider.name, email, total:all.length, messages };
      }
      if (action === "read") {
        const uid = Number(body.uid);
        if (!Number.isSafeInteger(uid) || uid < 1) throw Object.assign(new Error("Mensagem inválida."), {status:400});
        const msg = await client.fetchOne(uid, { uid:true, source:true, envelope:true, flags:true, internalDate:true }, { uid:true });
        if (!msg?.source) throw Object.assign(new Error("Mensagem não encontrada."), {status:404});
        const parsed = await simpleParser(msg.source);
        return {
          uid, provider:provider.name,
          from:safeAddress(parsed.from), to:safeAddress(parsed.to),
          cc:safeAddress(parsed.cc), subject:parsed.subject || "(sem assunto)",
          date:parsed.date || msg.internalDate || null,
          text:parsed.text || "",
          html:typeof parsed.html === "string" ? parsed.html : "",
          attachments:(parsed.attachments || []).map(a => ({ filename:a.filename || "anexo", contentType:a.contentType, size:a.size }))
        };
      }
      if (action === "delete") {
        const uid = Number(body.uid);
        if (!Number.isSafeInteger(uid) || uid < 1) throw Object.assign(new Error("Mensagem inválida."), {status:400});
        await client.messageDelete(uid, { uid:true });
        return { deleted:true, uid };
      }
      throw Object.assign(new Error("Ação inválida."), {status:400});
    });
    return json(res, 200, result);
  } catch (error) {
    // Never log credentials, request bodies, or raw server responses.
    const message = String(error?.message || "");
    let friendly = "Não foi possível acessar a caixa de entrada.";
    if (/AUTHENTICATIONFAILED|Invalid credentials|authentication failed|LOGIN failed/i.test(message)) {
      friendly = "Autenticação recusada. Confira o e-mail, a senha de aplicativo e se o IMAP está habilitado.";
    } else if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(message)) {
      friendly = "Não foi possível alcançar o servidor de e-mail. Tente novamente.";
    } else if (error.status) {
      friendly = message;
    }
    return json(res, error.status || 401, { error:friendly });
  }
}
