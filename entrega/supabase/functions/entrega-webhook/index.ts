// Psicologia Visual: recebe o aviso do Asaas, confere o pagamento na API e entrega os PDFs por e-mail.
// Publicar com verify_jwt DESLIGADO (quem chama é o Asaas).
import { createClient } from "npm:@supabase/supabase-js@2";

const ASAAS_KEY = Deno.env.get("ASAAS_API_KEY") ?? "";
const WEBHOOK_TOKEN = Deno.env.get("ASAAS_WEBHOOK_TOKEN") ?? "";
const RESEND_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") ?? ""; // ex.: Psicologia Visual <contato@seudominio.com.br>
const EMAIL_REPLY_TO = Deno.env.get("EMAIL_REPLY_TO") ?? "";
// Opcional: ids dos 3 links de pagamento (separados por vírgula). Se definido, ignora cobranças de outros links.
const LINK_IDS = (Deno.env.get("PV_LINK_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const ASAAS_URL = ASAAS_KEY.startsWith("$aact_prod_")
  ? "https://api.asaas.com/v3"
  : "https://api-sandbox.asaas.com/v3";

const BUCKET = "produtos";
const VALIDADE_LINK = 60 * 60 * 24 * 7; // 7 dias

// Arquivos no bucket "produtos". Suba os PDFs com exatamente estes nomes.
const ARQ_BASICO = [
  { arq: "mapas-celular.pdf", nome: "220 mapas (versão para celular)" },
  { arq: "mapas-imprimir.pdf", nome: "220 mapas (versão para imprimir)" },
];
const ARQ_BONUS = [
  { arq: "bonus-1-diagnostico-diferencial.pdf", nome: "Bônus 1: Mapas de Diagnóstico Diferencial" },
  { arq: "bonus-2-exame-estado-mental.pdf", nome: "Bônus 2: Exame do Estado Mental e Anamnese" },
  { arq: "bonus-3-psicofarmacologia.pdf", nome: "Bônus 3: Mapas de Psicofarmacologia" },
  { arq: "bonus-4-casos-clinicos.pdf", nome: "Bônus 4: 60 Casos Clínicos Resolvidos" },
  { arq: "bonus-5-revisao-expressa.pdf", nome: "Bônus 5: Revisão Expressa" },
  { arq: "bonus-6-flashcards.pdf", nome: "Bônus 6: 220 Flashcards de Revisão" },
];

// Plano pelo valor pago (centavos): 14,90 = básico; 19,90 e 24,90 = completo.
function planoPorValor(v: number): "basico" | "completo" | null {
  const c = Math.round(v * 100);
  if (c === 1490) return "basico";
  if (c === 1990 || c === 2490) return "completo";
  return null;
}

const supa = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function iguais(a: string, b: string) { // comparação em tempo constante
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function asaas(path: string) {
  const r = await fetch(ASAAS_URL + path, {
    headers: { access_token: ASAAS_KEY, "User-Agent": "psicologia-visual-entrega" },
  });
  if (!r.ok) throw new Error(`asaas ${path} ${r.status}`);
  return await r.json();
}

function emailHtml(nome: string, itens: { nome: string; url: string }[], completo: boolean) {
  const primeiro = esc((nome || "").trim().split(" ")[0] || "");
  const lista = itens.map((i) =>
    `<li style="margin:0 0 10px"><a href="${i.url}" style="color:#0f766e;font-weight:700">${esc(i.nome)}</a></li>`
  ).join("");
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#16202e;line-height:1.55">
<h2 style="color:#0c1420">Seu acesso ao Psicologia Visual chegou${primeiro ? ", " + primeiro : ""}!</h2>
<p>Obrigado pela compra. Clique para baixar ${completo ? "os mapas e os 6 bônus" : "os seus mapas"}:</p>
<ul style="padding-left:18px">${lista}</ul>
<p style="background:#d7f0ec;border-radius:10px;padding:12px;font-size:14px">Estes links valem por 7 dias. Baixe os arquivos e guarde no seu celular ou computador. Se o link expirar, responda este e-mail que mandamos outro.</p>
<p style="font-size:13px;color:#566273">Material de estudo. Não substitui avaliação clínica nem o conteúdo da sua faculdade. Sem vínculo com a Associação Americana de Psiquiatria.</p>
</div>`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok", { status: 200 });
  if (!WEBHOOK_TOKEN || !ASAAS_KEY || !RESEND_KEY || !EMAIL_FROM) {
    return new Response("não configurado", { status: 503 });
  }
  if (!iguais(req.headers.get("asaas-access-token") ?? "", WEBHOOK_TOKEN)) {
    return new Response("não autorizado", { status: 401 });
  }

  let corpo: any;
  try { corpo = await req.json(); } catch { return new Response("json inválido", { status: 400 }); }

  // Só pagamento confirmado ou recebido (no cartão o Asaas manda CONFIRMED primeiro).
  if (!["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"].includes(corpo?.event)) {
    return new Response("ignorado", { status: 200 });
  }
  const id = String(corpo?.payment?.id ?? "");
  if (!/^pay_[A-Za-z0-9]+$/.test(id)) return new Response("ignorado", { status: 200 });

  try {
    // Não confia no corpo do aviso: confere na API do Asaas.
    const pg = await asaas(`/payments/${id}`);
    if (!["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(pg.status)) {
      return new Response("ainda não pago", { status: 200 });
    }
    if (LINK_IDS.length && !LINK_IDS.includes(String(pg.paymentLink ?? ""))) {
      return new Response("outro produto", { status: 200 });
    }
    const plano = planoPorValor(Number(pg.value));
    if (!plano) return new Response("valor desconhecido", { status: 200 });

    // Idempotência: um registro por cobrança.
    const ins = await supa.from("entregas").insert({ payment_id: id, plano, valor: pg.value });
    if (ins.error) {
      if (ins.error.code !== "23505") throw ins.error;
      const { data } = await supa.from("entregas").select("status").eq("payment_id", id).single();
      if (data?.status === "enviado") return new Response("já entregue", { status: 200 });
    }

    const cli = await asaas(`/customers/${pg.customer}`);
    const email = String(cli.email ?? "").trim();
    if (!email) throw new Error("cliente sem e-mail");

    const arquivos = plano === "completo" ? [...ARQ_BASICO, ...ARQ_BONUS] : ARQ_BASICO;
    const itens: { nome: string; url: string }[] = [];
    for (const a of arquivos) {
      const { data, error } = await supa.storage.from(BUCKET).createSignedUrl(a.arq, VALIDADE_LINK, {
        download: a.arq,
      });
      if (error || !data?.signedUrl) throw new Error(`arquivo ausente: ${a.arq}`);
      itens.push({ nome: a.nome, url: data.signedUrl });
    }

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `entrega-${id}`,
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [email],
        ...(EMAIL_REPLY_TO ? { reply_to: EMAIL_REPLY_TO } : {}),
        subject: "Seu acesso ao Psicologia Visual chegou",
        html: emailHtml(String(cli.name ?? ""), itens, plano === "completo"),
      }),
    });
    if (!r.ok) throw new Error(`resend ${r.status}`);

    await supa.from("entregas").update({
      status: "enviado", email, nome: cli.name ?? null, enviado_em: new Date().toISOString(), erro: null,
    }).eq("payment_id", id);
    return new Response("entregue", { status: 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String((e as any)?.message ?? e);
    const { data } = await supa.from("entregas").select("tentativas").eq("payment_id", id).maybeSingle();
    await supa.from("entregas").update({ status: "erro", erro: msg.slice(0, 300), tentativas: (data?.tentativas ?? 0) + 1 })
      .eq("payment_id", id);
    return new Response("erro", { status: 502 }); // o Asaas tenta de novo
  }
});
