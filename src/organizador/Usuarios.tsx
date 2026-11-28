// Usuários e perfis de acesso.
import { useState, type FormEvent } from 'react';
import { Icone } from '../lib/icons';
import { FUNCOES, SENHA_DEMO, pode, useAuth } from '../lib/auth';
import { MODO, atualizar, inserir, listar, supabase, supabaseSemSessao } from '../lib/backend';
import { Avatar, Modal, Selo, avisar } from '../lib/ui';
import { registrar } from '../lib/dados';
import { dataHora } from '../lib/format';
import type { Funcao, Perfil } from '../lib/types';
import { TituloPagina, usePerfis } from './OrganizadorLayout';

const ORDEM: Funcao[] = ['marketing', 'producao', 'admin', 'visualizador'];

export default function Usuarios() {
  const { perfil } = useAuth();
  const { lista } = usePerfis();
  const [novo, setNovo] = useState(false);
  const [editando, setEditando] = useState<Perfil | null>(null);
  const admin = pode.gerenciarUsuarios(perfil);
  const meu = lista.find((p) => p.id === perfil?.id);

  async function mudar(p: Perfil, mudancas: Partial<Perfil>) {
    if (p.id === perfil!.id && (mudancas.funcao || mudancas.ativo === false)) return avisar('Você não pode alterar o seu próprio perfil de acesso.', 'erro');
    try {
      await atualizar<Perfil>('perfis', p.id, mudancas);
      await registrar(perfil!.id, 'alterou o acesso de um usuário', p.nome, null);
      avisar('Acesso atualizado.');
    } catch (e: any) {
      avisar(e.message, 'erro');
    }
  }

  return (
    <>
      <TituloPagina titulo="Usuários e perfis" texto="Gerencie acessos e permissões do organizador.">
        {meu && <button type="button" className="btn btn--contorno" onClick={() => setEditando(meu)}><Icone nome="pencil" /> Editar meu perfil</button>}
        {admin && <button type="button" className="btn btn--primario" onClick={() => setNovo(true)}>Adicionar usuário <Icone nome="plus" /></button>}
      </TituloPagina>

      <div className="indicadores">
        {ORDEM.map((f) => {
          const pessoas = lista.filter((p) => p.funcao === f && p.ativo);
          return (
            <div key={f} className="cartao-perfil">
              <Avatar nome={pessoas[0]?.nome || FUNCOES[f].rotulo} cor={FUNCOES[f].cor} tamanho={40} />
              <div>
                <Selo cor={FUNCOES[f].cor === 'coral' ? 'coral' : 'azul'}>{FUNCOES[f].rotulo}</Selo>
                <b>{pessoas.length ? pessoas.map((p) => p.nome.split(' ')[0]).join(', ') : 'Ninguém'}</b>
                <small>{FUNCOES[f].descricao}</small>
              </div>
            </div>
          );
        })}
      </div>

      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr><th>Nome</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th>Ações</th></tr>
          </thead>
          <tbody>
            {lista.sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => (
              <tr key={p.id}>
                <td><span className="celula-pessoa"><Avatar nome={p.nome} tamanho={32} /> <span><b>{p.nome}</b><small className="bloco">{p.email}</small></span></span></td>
                <td>
                  {admin && p.id !== perfil!.id ? (
                    <select className="entrada entrada--auto entrada--pequena" value={p.funcao} onChange={(e) => mudar(p, { funcao: e.target.value as Funcao })} aria-label={`Perfil de ${p.nome}`}>
                      {ORDEM.map((f) => <option key={f} value={f}>{FUNCOES[f].rotulo}</option>)}
                    </select>
                  ) : FUNCOES[p.funcao].rotulo}
                </td>
                <td><Selo cor={p.ativo ? 'verde' : 'cinza'}>{p.ativo ? 'Ativo' : 'Inativo'}</Selo></td>
                <td>{p.ultimo_acesso ? dataHora(p.ultimo_acesso) : 'Nunca acessou'}</td>
                <td>
                  <span className="acoes-linha">
                    {(admin || p.id === perfil!.id) && (
                      <button type="button" className="btn btn--contorno btn--pequeno" onClick={() => setEditando(p)}>
                        <Icone nome="pencil" tamanho={14} /> Editar<span className="visualmente-oculto"> {p.nome}</span>
                      </button>
                    )}
                    {admin && p.id !== perfil!.id && (
                      <button type="button" className="btn btn--contorno btn--pequeno" onClick={() => mudar(p, { ativo: !p.ativo })}>{p.ativo ? 'Desativar' : 'Reativar'}</button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!admin && <p className="faixa-info"><Icone nome="lock" tamanho={16} /> Somente o administrador pode criar contas e alterar perfis.</p>}

      <Modal titulo="Adicionar usuário" aberto={novo} aoFechar={() => setNovo(false)}>
        <FormUsuario aoFechar={() => setNovo(false)} />
      </Modal>

      <Modal titulo={editando?.id === perfil?.id ? 'Editar meu perfil' : 'Editar usuário'} aberto={!!editando} aoFechar={() => setEditando(null)}>
        {editando && <FormEditar usuario={editando} aoFechar={() => setEditando(null)} />}
      </Modal>
    </>
  );
}

function FormUsuario({ aoFechar }: { aoFechar: () => void }) {
  const { perfil } = useAuth();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [funcao, setFuncao] = useState<Funcao>('producao');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function criar(e: FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!nome.trim() || !em) return setErro('Informe nome e e-mail.');
    setEnviando(true);
    setErro('');
    try {
      if (MODO === 'demo') {
        const [existe] = await listar<Perfil>('perfis', { email: em });
        if (existe) throw new Error('Já existe um usuário com este e-mail.');
        await inserir<Perfil>('perfis', { nome: nome.trim(), email: em, funcao, ativo: true, ultimo_acesso: null });
      } else {
        if (senha.length < 6) throw new Error('A senha temporária precisa ter pelo menos 6 caracteres.');
        const sb = await supabaseSemSessao();
        const { data, error } = await sb.auth.signUp({ email: em, password: senha, options: { data: { nome: nome.trim() } } });
        if (error) throw new Error(/registered/i.test(error.message) ? 'Já existe um usuário com este e-mail.' : error.message);
        // O perfil é criado automaticamente (gatilho no banco); aqui definimos nome e função.
        await new Promise((r) => setTimeout(r, 600));
        await atualizar<Perfil>('perfis', data.user.id, { nome: nome.trim(), funcao, ativo: true });
      }
      await registrar(perfil!.id, 'criou o acesso de', `${nome.trim()} (${FUNCOES[funcao].rotulo})`, null);
      avisar('Usuário criado.');
      aoFechar();
    } catch (err: any) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-modal" onSubmit={criar}>
      <div className="grade-form">
        <label className="campo inteiro"><span>Nome</span><input className="entrada" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        <label className="campo inteiro"><span>E-mail</span><input className="entrada" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {MODO === 'supabase' ? (
          <label className="campo inteiro"><span>Senha temporária</span><input className="entrada" type="text" value={senha} onChange={(e) => setSenha(e.target.value)} minLength={6} required /><small>Entregue à pessoa com segurança e oriente a trocá-la.</small></label>
        ) : (
          <p className="faixa-info inteiro"><Icone nome="lock" tamanho={16} /> No modo demonstração, a senha de todas as contas é “{SENHA_DEMO}”.</p>
        )}
        <label className="campo inteiro"><span>Perfil de acesso</span>
          <select className="entrada" value={funcao} onChange={(e) => setFuncao(e.target.value as Funcao)}>
            {ORDEM.map((f) => <option key={f} value={f}>{FUNCOES[f].rotulo} — {FUNCOES[f].descricao}</option>)}
          </select>
        </label>
      </div>
      {erro && <p className="erro-form" role="alert">{erro}</p>}
      <div className="acoes-form">
        <button type="button" className="btn btn--contorno" onClick={aoFechar}>Cancelar</button>
        <button className="btn btn--primario" disabled={enviando}>{enviando ? 'Criando…' : 'Criar usuário'}</button>
      </div>
    </form>
  );
}

/** Edição de usuário: nome (próprio ou pelo administrador), perfil (só o administrador, em outra conta) e senha (só a própria). */
function FormEditar({ usuario, aoFechar }: { usuario: Perfil; aoFechar: () => void }) {
  const { perfil } = useAuth();
  const proprio = usuario.id === perfil!.id;
  const admin = pode.gerenciarUsuarios(perfil);
  const [nome, setNome] = useState(usuario.nome);
  const [funcao, setFuncao] = useState<Funcao>(usuario.funcao);
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Informe o nome.');
    if (senha && senha.length < 6) return setErro('A nova senha precisa ter pelo menos 6 caracteres.');
    if (senha !== senha2) return setErro('As senhas não conferem.');
    setSalvando(true);
    setErro('');
    try {
      const mudancas: Partial<Perfil> = {};
      if (nome.trim() !== usuario.nome) mudancas.nome = nome.trim();
      if (admin && !proprio && funcao !== usuario.funcao) mudancas.funcao = funcao;
      if (Object.keys(mudancas).length) {
        await atualizar<Perfil>('perfis', usuario.id, mudancas);
        await registrar(perfil!.id, proprio ? 'atualizou o próprio perfil' : 'atualizou os dados de um usuário', nome.trim(), null);
      }
      if (proprio && senha) {
        if (MODO === 'demo') throw new Error(`No modo demonstração a senha é sempre "${SENHA_DEMO}".`);
        const sb = await supabase();
        const { error } = await sb.auth.updateUser({ password: senha });
        if (error) throw new Error(error.message);
      }
      avisar('Dados atualizados.');
      aoFechar();
    } catch (err: any) {
      setErro(err.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="form-modal" onSubmit={salvar}>
      <div className="grade-form">
        <label className="campo inteiro"><span>Nome completo</span>
          <input className="entrada" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
        </label>
        <label className="campo inteiro"><span>E-mail de acesso</span>
          <input className="entrada" value={usuario.email} readOnly aria-readonly="true" />
          <small>O e-mail é o login da conta. Para trocá-lo, o administrador cria uma conta nova e desativa a antiga.</small>
        </label>
        <label className="campo inteiro"><span>Perfil de acesso</span>
          <select className="entrada" value={funcao} onChange={(e) => setFuncao(e.target.value as Funcao)} disabled={!admin || proprio}>
            {ORDEM.map((f) => <option key={f} value={f}>{FUNCOES[f].rotulo}</option>)}
          </select>
          {proprio && <small>Por segurança, ninguém altera o próprio perfil de acesso. Outro administrador pode fazer isso.</small>}
        </label>
        {proprio && MODO === 'supabase' && (
          <>
            <label className="campo"><span>Nova senha <small>(opcional)</small></span>
              <input className="entrada" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" minLength={6} />
            </label>
            <label className="campo"><span>Repita a nova senha</span>
              <input className="entrada" type="password" value={senha2} onChange={(e) => setSenha2(e.target.value)} autoComplete="new-password" />
            </label>
          </>
        )}
      </div>
      {erro && <p className="erro-form" role="alert">{erro}</p>}
      <div className="acoes-form">
        <button type="button" className="btn btn--contorno" onClick={aoFechar}>Cancelar</button>
        <button className="btn btn--primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}
