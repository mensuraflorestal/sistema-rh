export interface VarianteCargoFilial {
  salario_base?: number;
  cbo?: string;
}

export interface Cargo {
  id: string | number;
  nome: string;
  cbo?: string;
  salario_base?: number;
  jornada?: string;
  descricao?: string;
  variantes_por_filial?: Record<string, VarianteCargoFilial>;
}