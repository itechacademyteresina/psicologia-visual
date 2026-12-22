# Entrega por e-mail do Psicologia Visual

Fluxo: cliente paga no link do Asaas, o Asaas avisa `entrega-webhook`, a função confere o pagamento na API,
cria links assinados dos PDFs (7 dias) e manda o e-mail pelo Resend. Cada cobrança é entregue uma única vez.

## Passos
1. Projeto Supabase novo (separado do itechOS). Rode `supabase/entrega.sql` (cria a tabela `entregas` e a pasta privada `produtos`).
2. Suba os PDFs na pasta `produtos` com estes nomes: `mapas-celular.pdf`, `mapas-imprimir.pdf`,
   `bonus-1-diagnostico-diferencial.pdf`, `bonus-2-exame-estado-mental.pdf`, `bonus-3-psicofarmacologia.pdf`,
   `bonus-4-casos-clinicos.pdf`, `bonus-5-revisao-expressa.pdf`, `bonus-6-flashcards.pdf`.
3. Resend: crie conta, verifique o seu domínio (SPF, DKIM e DMARC) e gere uma chave.
4. Segredos (Edge Functions › Secrets), colados por você, nunca no chat:
   `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` (inventado por você), `RESEND_API_KEY`, `EMAIL_FROM`,
   e opcionais `EMAIL_REPLY_TO` e `PV_LINK_IDS` (ids dos 3 links de pagamento, separados por vírgula).
5. Publique `entrega-webhook` com verificação de JWT DESLIGADA.
6. No Asaas › Integrações › Webhooks: URL `https://<projeto>.supabase.co/functions/v1/entrega-webhook`,
   o mesmo token, v3, fila ativa, eventos PAYMENT_CONFIRMED e PAYMENT_RECEIVED.
7. Teste no sandbox: pague um link de R$ 14,90 e outro de R$ 24,90 e confira os e-mails e a tabela `entregas`.

## Observações
- Plano pelo valor: R$ 14,90 = Básico; R$ 19,90 e R$ 24,90 = Completo. Mudou preço, mude `planoPorValor`.
- Se o mesmo Asaas também cobra o itechOS, defina `PV_LINK_IDS` para ignorar essas cobranças.
- Estorno não revoga links já enviados (valem 7 dias). Reenvio: apague a linha em `entregas` e reenvie o aviso pelo painel do Asaas.
- O arquivo ausente no bucket faz a função responder 502 e o Asaas tenta de novo, então suba os PDFs antes de vender.
