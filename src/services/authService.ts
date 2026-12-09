import { auth, db } from './firebase';
import { 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { UsuarioSistema } from '@/types/usuario';

let usuarioCache: UsuarioSistema | null = null;

export class ErroAcessoNegado extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErroAcessoNegado';
  }
}

export async function loginComEmail(email: string, pass: string) {
  usuarioCache = null;
  const credencial = await signInWithEmailAndPassword(auth, email, pass);

  const perfil = await obterPerfilAtual(credencial.user);
  if (!perfil) {
    await signOut(auth);
    usuarioCache = null;
    throw new ErroAcessoNegado(
      'Sua conta está inativa ou sem permissão de acesso. Contate o administrador.'
    );
  }

  return credencial;
}

export async function logout() {
  usuarioCache = null;
  return await signOut(auth);
}

export async function obterPerfilAtual(user: User): Promise<UsuarioSistema | null> {
  if (usuarioCache && usuarioCache.uid === user.uid) {
    return usuarioCache;
  }

  try {
    const docRef = doc(db, 'usuarios', user.uid);
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      const dados = snap.data();
      const estaAtivo = dados.ativo ?? false;

      // Bloqueia se o usuário estiver inativo ou sem o campo 'ativo' definido
      if (!estaAtivo) {
        usuarioCache = null;
        return null;
      }

      usuarioCache = {
        uid: user.uid,
        email: user.email || '',
        nome: dados.nome || user.email || '',
        role: dados.role || 'leitor', // Fallback seguro: role mínima se o campo estiver vazio
        ativo: true,
        filiais_permitidas: Array.isArray(dados.filiais_permitidas) ? dados.filiais_permitidas : [],
      };
      return usuarioCache;
    }
  } catch (err) {
    console.error('Erro ao ler perfil do Firestore:', err);
    throw err;
  }

  // Documento inexistente na coleção: zera cache e retorna null
  usuarioCache = null;
  return null;
}

export function monitorarSessaoComPerfil(
  callback: (user: User | null, perfil: UsuarioSistema | null) => void
) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      usuarioCache = null;
      callback(null, null);
      return;
    }

    try {
      const perfil = await obterPerfilAtual(user);
      if (!perfil) {
        await signOut(auth);
        usuarioCache = null;
        callback(null, null);
        return;
      }
      callback(user, perfil);
    } catch {
      callback(user, null);
    }
  });
}

export function monitorarSessao(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}