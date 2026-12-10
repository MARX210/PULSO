# ⚡ PULSO — Sistema Integrado de Saúde, Treinos e Nutrição

O **PULSO** é uma aplicação web Full-Stack moderna de alta performance projetada para o acompanhamento completo da rotina fitness, saúde corporal, alimentação e hábitos diários. O sistema oferece uma experiência fluida, responsiva e focada em resultados, com isolamento total de dados por usuário, autenticação segura e sincronização em tempo real com banco de dados.

---

## 🎯 Para que Serve?

O PULSO foi desenvolvido para centralizar tudo o que um praticante de atividades físicas ou pessoa em busca de qualidade de vida precisa:

1. **Monitoramento do Peso e Composição Corporal**: Registre pesagens diárias/periódicas, acompanhe o progresso gráfico em relação à sua meta e veja tendências de evolução.
2. **Planejamento e Execução de Treinos**: Monte fichas de treino personalizadas por grupo muscular, registre carga, repetições e séries, e utilize o cronômetro de descanso integrado durante as sessões.
3. **Controle Nutricional e Macros**: Cadastre refeições (Café da Manhã, Almoço, Jantar, Lanches), monitore o consumo diário de calorias, proteínas, carboidratos e gorduras.
4. **Ofensiva e Constância (Streak)**: Faça o check-in diário para manter sua sequência de treinos ativa e visualize sua constância semanal em gráficos intuitivos.
5. **Calendário e Lembretes**: Organize compromissos de saúde, suplementação e hidratação com lembretes interativos vinculados ao calendário.
6. **Gerenciamento de Perfil e Segurança**: Conta de usuário com autenticação criptografada (hash), validação rigorosa de força de senha no cadastro e alteração de dados, com suporte a meta de peso e cálculo de métricas corporais.

---

## ⚙️ Como Funciona?

### 🔄 Arquitetura do Sistema

O PULSO utiliza uma arquitetura **Full-Stack acoplada** (Servidor Express + Vite SPA):

- **Cliente (Frontend)**: Construído em React 19 com TypeScript e Tailwind CSS. Comunica-se com o backend através de chamadas à API REST (`/api/*`).
- **Servidor (Backend)**: API RESTful rodando em Node.js com Express. Gerencia a autenticação, segurança de senhas, validações e manipulação de dados no banco.
- **Persistência de Dados Híbrida**:
  - **PostgreSQL**: Utiliza o driver `pg` para conectar ao banco relacional PostgreSQL (com tabelas de `users`, `reminders`, `workouts`, `workout_exercises`, `meals` e `weight_logs`).
  - **JSON Fallback**: Caso uma instância de banco relacional não esteja configurada no ambiente local, o sistema ativa automaticamente um mecanismo de fallback para banco de dados JSON local (`db.json`), garantindo que o sistema funcione perfeitamente em qualquer ambiente.
- **Isolamento por Usuário**: Todos os registros de treinos, refeições, pesos e lembretes são vinculados ao e-mail do usuário autenticado (`user_email`), garantindo privacidade total.

---

## 🛠️ Tecnologias e Linguagens Utilizadas

### **Frontend**
- **TypeScript (~5.8)**: Tipagem estática para maior confiabilidade e prevenção de erros em tempo de desenvolvimento.
- **React 19**: Biblioteca UI reativa com React Hooks e componentização modular.
- **Tailwind CSS v4**: Framework CSS utilitário para estilização responsiva, limpa e de alto padrão visual.
- **Lucide React**: Biblioteca de ícones vetoriais modernos.
- **Motion**: Biblioteca para animações fluidas de transição de telas e elementos interativos.

### **Backend & Servidor**
- **Node.js**: Ambiente de execução JavaScript no servidor.
- **Express 4**: Framework web leve para criação das rotas da API REST (`/api/users`, `/api/workouts`, `/api/meals`, `/api/weight`, `/api/reminders`).
- **PostgreSQL (`pg`)**: Cliente de banco de dados SQL relacional.
- **Crypto (Node.js)**: Hash de senhas com `scrypt` + salt único por usuário e tokens de sessão assinados (HMAC-SHA256).
- **Nodemailer (Gmail SMTP)**: Envio grátis do código de recuperação de senha.

### **Ferramentas de Build & Desenvolvimento**
- **Vite 6**: Bundler e servidor de desenvolvimento ultrarrápido.
- **Esbuild**: Compilador de alto desempenho utilizado para empacotar o servidor backend em um único arquivo CommonJS (`dist/server.cjs`) para produção.
- **TSX**: Executor TypeScript para ambiente de desenvolvimento backend.

---

## 📂 Estrutura do Projeto

```
/
├── server.ts                   # Ponto de entrada do servidor Express e rotas da API REST
├── server/
│   └── db.ts                   # Camada de banco de dados (PostgreSQL + Fallback JSON DB)
├── src/
│   ├── main.tsx                # Ponto de entrada do React
│   ├── App.tsx                 # Componente raiz, gerenciador de rotas e estado global
│   ├── index.css               # Estilos globais e importação do Tailwind CSS
│   ├── types.ts                # Definições de interfaces e tipos TypeScript
│   └── components/             # Módulos e visões da aplicação
│       ├── DashboardView.tsx   # Painel principal com resumo de métricas e gráficos
│       ├── WorkoutView.tsx     # Gestão de treinos, séries e cronômetro de descanso
│       ├── NutritionView.tsx   # Controle de refeições e macronutrientes
│       ├── ProgressView.tsx    # Evolução de peso corporal e metas
│       ├── CalendarSection.tsx # Calendário e gerenciamento de lembretes
│       ├── ProfileView.tsx     # Perfil do usuário, troca de senha e configurações
│       └── PasswordStrengthIndicator.tsx # Indicador visual de força e regras de senha
├── package.json                # Dependências, scripts de build e execução
├── tsconfig.json               # Configurações do compilador TypeScript
└── vite.config.ts              # Configuração do Vite e suporte a React
```

---

## 🚀 Como Executar o Projeto

### Pré-requisitos
- Node.js (versão 18 ou superior)
- npm ou yarn

### 1. Instalação das Dependências
```bash
npm install
```

### 2. Executando em Modo de Desenvolvimento
```bash
npm run dev
```
O servidor será iniciado na porta `3000` (http://localhost:3000) integrando o backend Express e o frontend Vite em modo HMR.

### 3. Compilação para Produção
```bash
npm run build
```
Este comando compila os ativos estáticos do React via Vite em `dist/` e empacota o backend `server.ts` via Esbuild em `dist/server.cjs`.

### 4. Executando em Produção (Docker / Cloud Run / Railway / Render)
```bash
npm start
```

---

## 🌐 Implantação no Vercel (Como resolver o Erro no Servidor)

Se você enviou o projeto para o **Vercel** e encontrou um erro de servidor (HTTP 500 / Server Error), isso ocorre pelos seguintes motivos:

1. **Tentativa de escrita no disco local em ambiente Serverless**:
   No Vercel, o sistema de arquivos é **somente leitura** (*read-only*). O fallback de banco JSON local (`data-store.json`) tenta escrever no disco e o Vercel bloqueia.
   - **Solução**: Você deve configurar um banco de dados PostgreSQL gratuito em nuvem (como **[Neon.tech](https://neon.tech)**, **Supabase** ou **Render Postgres**) e adicionar a variável de ambiente `DATABASE_URL` no painel do Vercel (**Project Settings -> Environment Variables**).

2. **Roteamento das Serverless Functions (`vercel.json`)**:
   O Vercel executa rotas de backend como Serverless Functions em vez de um processo Node.js contínuo com `app.listen()`.
   - Já criamos o arquivo `vercel.json` e a entrada `api/index.ts` no projeto para que o Vercel reconheça automaticamente as rotas `/api/*` como Serverless Functions.

### Passo a Passo para Implantação no Vercel:
1. Crie uma conta ou banco gratuito no **[Neon.tech](https://neon.tech)** ou **Supabase**.
2. Copie a Connection String (URI do PostgreSQL), exemplo:
   `postgres://usuario:senha@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require`
3. No Vercel, vá em **Settings > Environment Variables**.
4. Adicione a chave:
   - **Key**: `DATABASE_URL`
   - **Value**: *(sua Connection String do PostgreSQL)*
5. Adicione também as variáveis de segurança e e-mail (veja `.env.example`):
   - `AUTH_SECRET`: uma frase longa e aleatória (assina as sessões).
   - `GMAIL_USER`: o Gmail que vai enviar os códigos (ex: `pulso.app@gmail.com`).
   - `GMAIL_APP_PASSWORD`: a **senha de app** desse Gmail (não é a senha normal).
6. Faça um **Redeploy** do projeto no Vercel (**Deployments > ... > Redeploy**).

### Como gerar a senha de app do Gmail (grátis)
1. Na conta Google que vai enviar os e-mails, ative a **Verificação em duas etapas**.
2. Acesse **https://myaccount.google.com/apppasswords**.
3. Crie uma senha de app com o nome `PULSO` e copie os 16 caracteres.
4. Cole em `GMAIL_APP_PASSWORD` na Vercel. Limite do Gmail: cerca de 500 e-mails por dia.

---

## 🔒 Segurança e Validação de Senha

Regras de senha (conferidas no app **e** no servidor):
- Comprimento mínimo de 6 caracteres.
- Pelo menos 2 números.
- Pelo menos 1 caractere especial (ex: `@, #, $, %, !`).
- Bloqueio de senhas que contenham a data de nascimento do usuário.

Proteções:
- Senhas salvas com **scrypt + salt único** — nunca em texto puro. Senhas antigas são convertidas automaticamente.
- Toda rota de dados exige **token de sessão assinado**; o servidor usa o e-mail do token, nunca o que vem da requisição.
- A API nunca devolve a senha. Trocar a senha no perfil exige a **senha atual**.
- Trocar ou redefinir a senha **derruba as sessões** dos outros aparelhos.

### Esqueci minha senha
1. O usuário informa o e-mail e recebe um **código de 6 dígitos** (vale 15 minutos).
2. O código fica salvo só como hash; após **5 tentativas erradas** ele trava.
3. Novo código só depois de **60 segundos**, e um código novo invalida o anterior.
4. A resposta é a mesma exista ou não a conta (não revela quem é cadastrado).
5. Em ambiente local sem Gmail configurado, o código aparece no terminal.

---

## 📄 Licença

Este projeto é de código aberto e foi desenvolvido para fins educacionais e de gerenciamento pessoal de saúde e fitness.
