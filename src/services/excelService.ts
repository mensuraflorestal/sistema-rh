import type ExcelJS from 'exceljs';
import { Colaborador } from '@/types/colaborador';
import { formatarDataBR } from '@/lib/colaborador';
import { DadosFinanceiros } from './financeiroService';

/**
 * @param financeiro Dados financeiros por id de colaborador. Informe somente para
 * quem pode vê-los (admin/rh_gestor); sem ele, as colunas de salário e dados
 * bancários nem entram na planilha.
 */
export async function exportarColaboradoresXLSX(
  colaboradores: Colaborador[],
  nomeArquivo = 'relatorio_colaboradores',
  financeiro: Map<string, DadosFinanceiros> | null = null
): Promise<void> {
  if (!colaboradores || colaboradores.length === 0) return;

  const { default: ExcelJSModule } = await import('exceljs');
  const incluirFinanceiro = Boolean(financeiro);
  const workbook = new ExcelJSModule.Workbook();
  const worksheet = workbook.addWorksheet('Colaboradores');

  const colunas: Partial<ExcelJS.Column>[] = [
    { header: 'Registro', key: 'registro', width: 12 },
    { header: 'Nome Completo', key: 'nome', width: 34 },
    { header: 'CPF', key: 'cpf', width: 16 },
    { header: 'Data de Nascimento', key: 'data_nascimento', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Função', key: 'funcao', width: 26 },
    { header: 'CBO', key: 'cbo', width: 12 },
    { header: 'Unidade / Filial', key: 'matriz_filial', width: 28 },
    { header: 'Grupo Operacional', key: 'grupo', width: 24 },
    { header: 'Data de Admissão', key: 'data_admissao', width: 16 },
    { header: 'Data de Demissão', key: 'data_demissao', width: 16 },
    ...(incluirFinanceiro
      ? [{ header: 'Salário Base', key: 'salario', width: 15, style: { numFmt: 'R$ #,##0.00' } }]
      : []),
    { header: 'Telefone / Celular', key: 'contato', width: 18 },
    { header: 'E-mail', key: 'email', width: 28 },
    { header: 'Cidade', key: 'cidade', width: 20 },
    { header: 'UF', key: 'uf', width: 6 },
    ...(incluirFinanceiro
      ? [
          { header: 'Banco', key: 'banco', width: 18 },
          { header: 'Agência', key: 'agencia', width: 12 },
          { header: 'Conta', key: 'numero_conta', width: 16 },
          { header: 'Chave PIX', key: 'chave_pix', width: 28 },
        ]
      : []),
    { header: 'Camiseta', key: 'camiseta', width: 10 },
    { header: 'Calça', key: 'calca', width: 10 },
    { header: 'Sapato', key: 'sapato', width: 10 },
    { header: 'Jaqueta', key: 'jaqueta', width: 10 },
  ];

  worksheet.columns = colunas;

  const cabecalho = worksheet.getRow(1);
  cabecalho.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cabecalho.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F766E' },
  };
  cabecalho.alignment = { vertical: 'middle' };
  cabecalho.height = 22;

  for (const c of colaboradores) {
    const fin = financeiro?.get(String(c.id));

    worksheet.addRow({
      registro: c.registro || '',
      nome: c.nome || '',
      cpf: c.cpf || '',
      data_nascimento: formatarDataBR(c.data_nascimento, ''),
      status: c.status || '',
      funcao: c.funcao || '',
      cbo: c.cbo || '',
      matriz_filial: c.matriz_filial || '',
      grupo: c.grupo || '',
      data_admissao: formatarDataBR(c.data_admissao, ''),
      data_demissao: formatarDataBR(c.data_demissao, ''),
      ...(incluirFinanceiro ? { salario: fin?.salario ?? '' } : {}),
      contato: c.celular || c.telefone || '',
      email: c.email || '',
      cidade: c.cidade || '',
      uf: c.uf_endereco || '',
      ...(incluirFinanceiro
        ? {
            banco: fin?.banco || '',
            agencia: fin?.agencia || '',
            numero_conta: fin?.numero_conta || '',
            chave_pix: fin?.chave_pix || '',
          }
        : {}),
      camiseta: c.camiseta || '',
      calca: c.calca || '',
      sapato: c.sapato || '',
      jaqueta: c.jaqueta || '',
    });
  }

  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: colunas.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dataAtual = new Date().toISOString().split('T')[0];
  link.href = url;
  link.download = `${nomeArquivo}_${dataAtual}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
