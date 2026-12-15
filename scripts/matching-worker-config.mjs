// Configuracao do job de matching. Unico ponto de configuracao operacional
// do limite de profissionais por pedido (padrao inicial: 5).
// Nunca imprime segredos: a chave service_role so e lida do ambiente e
// devolvida para o chamador usar na criacao do client.

function parseBoundedInteger(rawValue, { name, defaultValue, min, max }) {
  if (rawValue === undefined || rawValue === "") return defaultValue;
  if (!/^\d+$/.test(rawValue.trim())) {
    throw new Error(`${name} deve ser um inteiro entre ${min} e ${max}.`);
  }
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} deve ser um inteiro entre ${min} e ${max}.`);
  }
  return value;
}

/** @param {Record<string, string | undefined>} [env] */
export function loadMatchingWorkerConfig(env = process.env) {
  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl) {
    throw new Error("Defina SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_URL.");
  }
  if (!serviceRoleKey) {
    throw new Error("Defina SUPABASE_SERVICE_ROLE_KEY no ambiente do job.");
  }

  const maxProfessionalsPerRequest = parseBoundedInteger(
    env.MATCHING_MAX_PROFESSIONALS_PER_REQUEST,
    {
      name: "MATCHING_MAX_PROFESSIONALS_PER_REQUEST",
      defaultValue: 5,
      min: 1,
      max: 100
    }
  );
  const batchSize = parseBoundedInteger(env.MATCHING_BATCH_SIZE, {
    name: "MATCHING_BATCH_SIZE",
    defaultValue: 50,
    min: 1,
    max: 500
  });

  return { supabaseUrl, serviceRoleKey, maxProfessionalsPerRequest, batchSize };
}
