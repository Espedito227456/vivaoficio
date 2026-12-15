// Job agendado de matching/distribuicao de oportunidades.
//
// Sem servico pago ou infraestrutura adicional: rode com o agendador que
// voce ja tem (cron do sistema, systemd timer ou equivalente), por exemplo
// a cada minuto:
//   * * * * * cd /caminho/do/repo && npm run matching:worker
//
// Variaveis de ambiente (nunca coloque segredos no codigo):
//   SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY           (somente no ambiente do job)
//   MATCHING_MAX_PROFESSIONALS_PER_REQUEST  (padrao 5, 1..100)
//   MATCHING_BATCH_SIZE                     (padrao 50, 1..500)
//
// Ordem de execucao: expira oportunidades vencidas, processa a outbox de
// pedidos publicados e faz o sweep de pedidos abertos sem matches (ex.:
// regra de preco criada depois da publicacao). Todas as funcoes SQL sao
// executaveis apenas por service_role e idempotentes.

import { createClient } from "@supabase/supabase-js";
import { loadMatchingWorkerConfig } from "./matching-worker-config.mjs";

async function main() {
  const config = loadMatchingWorkerConfig();
  const supabase = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const expired = await supabase.rpc("expire_opportunity_matches");
  if (expired.error) throw new Error(`expire_opportunity_matches: ${expired.error.message}`);

  const outbox = await supabase.rpc("process_matching_outbox", {
    p_batch_size: config.batchSize,
    p_max_professionals: config.maxProfessionalsPerRequest
  });
  if (outbox.error) throw new Error(`process_matching_outbox: ${outbox.error.message}`);

  const swept = await supabase.rpc("sweep_open_requests_for_matching", {
    p_batch_size: config.batchSize,
    p_max_professionals: config.maxProfessionalsPerRequest
  });
  if (swept.error) throw new Error(`sweep_open_requests_for_matching: ${swept.error.message}`);

  console.log(
    JSON.stringify({
      expired: expired.data ?? 0,
      outbox: outbox.data ?? null,
      sweep_matches_created: swept.data ?? 0,
      max_professionals_per_request: config.maxProfessionalsPerRequest
    })
  );
}

main().catch((error) => {
  console.error(`matching-worker falhou: ${error.message}`);
  process.exitCode = 1;
});
