'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { PerfilUsuario } from '@/types/usuario';
import { Navbar } from '@/components/layout/Navbar';
import { Card } from '@/components/ui/Card';

interface ProtectedRouteProps {
  children: ReactNode;
  perfisPermitidos?: PerfilUsuario[];
  mensagemRestricao?: string;
}

export function ProtectedRoute({
  children,
  perfisPermitidos,
  mensagemRestricao = 'Você não tem permissão para acessar esta página.',
}: ProtectedRouteProps) {
  const router = useRouter();
  const { user, perfil, carregando, temPermissao } = useAuth();

  useEffect(() => {
    if (!carregando && (!user || !perfil)) {
      router.replace('/login');
    }
  }, [carregando, user, perfil, router]);

  if (carregando || !user || !perfil) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (perfisPermitidos && !temPermissao(perfisPermitidos)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-16">
          <Card className="text-center space-y-4 py-10">
            <h1 className="text-xl font-bold text-slate-800">Acesso Restrito</h1>
            <p className="text-sm text-slate-500">{mensagemRestricao}</p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
              >
                Voltar ao Painel
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return <>{children}</>;
}
