export interface EnderecoViaCep {
  cep: string;
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export async function buscarEnderecoPorCep(cep: string): Promise<EnderecoViaCep | null> {
  const digitos = cep.replace(/\D/g, '');
  if (digitos.length !== 8) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const resp = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, {
      signal: controller.signal,
    });
    if (!resp.ok) return null;

    const dados = (await resp.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };

    if (dados.erro) return null;

    return {
      cep: digitos,
      endereco: dados.logradouro || '',
      bairro: dados.bairro || '',
      cidade: dados.localidade || '',
      uf: (dados.uf || '').toUpperCase(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
