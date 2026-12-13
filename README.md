# Ministério da Gameplay — Sorteador Oficial

Site para o sorteio mensal de jogos do grupo **Ministério da Gameplay**, com sistema de pesos progressivos, recesso pós-vitória, vagas por participante e histórico oficial.

## Regras implementadas

- **1 vaga fixa por participante** (sem limite de participantes — sempre é possível adicionar mais).
- **Após o sorteio**, o jogo vencedor sai da lista e deixa um **espaço em branco** na vaga daquela pessoa para ela cadastrar seu próximo jogo.
- **Histórico oficial (Diário Oficial)** registrando jogo sorteado, quem indicou, número do decreto e data do sorteio.
- **Sistema de pesos**:
  - Cada vaga inicia com **peso 1**.
  - A cada sorteio em que o jogo não vence, o peso aumenta em **`+0,5` ou `+1`** (configurável em **Regimento**).
  - Quem vence fica com **peso 0** no sorteio seguinte (não pode vencer 2 vezes seguidas).
  - No sorteio seguinte ao recesso, o peso **pula de 0 para 1** e volta a crescer normalmente.
- **Visualização aberta + Senha do grupo**: qualquer pessoa com o link visualiza a pauta, os pesos e o histórico; para editar e sortear basta desbloquear com a senha (padrão inicial: `gameplay`, alterável em **Regimento**).

## Rodar localmente

```bash
npm install
npm run dev
```

Sem configurar o Firebase, o site funciona automaticamente em **Modo Local** (salvando no navegador) para testes.

## Colocar online de graça (Firebase + Vercel)

### 1. Configurar o Firebase Firestore (Grátis)
1. Acesse [console.firebase.google.com](https://console.firebase.google.com) e crie um projeto.
2. No menu lateral, clique em **Criação → Firestore Database → Criar banco de dados** (pode começar em modo de teste e depois ajustar as regras para o documento `ministry/state`).
3. Em **Configurações do projeto (engrenagem) → Seus aplicativos → Web (`</>`)**, registre o app e copie os valores de configuração (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. Para testar localmente conectado ao Firebase, copie `.env.example` para `.env.local` e preencha as variáveis.

### 2. Publicar na Vercel (Grátis)
1. Suba esta pasta para um repositório no GitHub.
2. Acesse [vercel.com](https://vercel.com), clique em **Add New Project** e importe o repositório.
3. Em **Environment Variables**, adicione as mesmas variáveis `VITE_FIREBASE_*` (e opcionalmente `VITE_MINISTRY_PASSWORD`).
4. Clique em **Deploy** — pronto! Todo o grupo poderá acessar pelo link `.vercel.app`.
