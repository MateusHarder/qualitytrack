# QualityTrack (Quality Dashboard)

## 📌 Visão Geral
**QualityTrack** é um dashboard de métricas de Quality Assurance construído como uma aplicação React + Vite. O objetivo é oferecer uma visão clara das Histórias de Usuário (HUs), controle de testes, criticidade de reports, bugs em deploy e débitos técnicos.

## 🚀 Tecnologias Utilizadas
- **React 18** — interface declarativa e reativa.
- **Vite** — bundler e servidor de desenvolvimento rápido.
- **Supabase** — backend gerenciado para persistência de dados.
- **@supabase/supabase-js** — SDK oficial de conexão com Supabase.

## 📁 Estrutura do Projeto
- `index.html` — ponto de entrada da aplicação.
- `package.json` — dependências e scripts do projeto.
- `vite.config.js` — configuração do Vite.
- `src/main.jsx` — bootstrap do React.
- `src/App.jsx` — componente principal da aplicação.
- `src/supabase.js` — configuração e instância do cliente Supabase.

## 📦 Dependências
### Dependências de produção
- `react` ^18.2.0
- `react-dom` ^18.2.0
- `@supabase/supabase-js` ^2.39.0

### Dependências de desenvolvimento
- `vite` ^5.0.0
- `@vitejs/plugin-react` ^4.2.0

## ⚙️ Scripts Disponíveis
- `npm run dev` — inicializa o servidor de desenvolvimento.
- `npm run build` — gera a build de produção.
- `npm run preview` — executa um servidor local para visualizar a build.

## 🔧 Pré-requisitos
- Node.js instalado
- NPM disponível

## 🧩 Como Executar Localmente
1. Abra o terminal na raiz do projeto.
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Inicie o projeto em modo desenvolvimento:
   ```bash
   npm run dev
   ```
4. Abra a URL exibida no terminal, normalmente `http://localhost:5173`.

## 🔌 Configuração do Supabase
O projeto usa `src/supabase.js` para instanciar a conexão com Supabase.

Se desejar usar seu próprio projeto Supabase, substitua os valores de URL e chave no arquivo `src/supabase.js`.

### Exemplo de tabela esperada no Supabase
A aplicação assume uma tabela `stories` com pelo menos as seguintes colunas:
- `id` (text)
- `name` (text)
- `planned` (integer)
- `executed` (integer)
- `high` (integer)
- `med` (integer)
- `low` (integer)
- `reports_closed` (integer)
- `bugs_deploy` (integer)
- `improvements` (integer)
- `debts` (integer)

## 📌 Observações
- O projeto é uma SPA React voltada para visualização de dados de QA.
- O backend é tratado pelo Supabase, e a aplicação consome os dados via client JS.
- Caso queira fazer deploy, use `npm run build` e sirva os arquivos gerados em `dist/`.

## 📚 Extras
- Se quiser apenas testar rapidamente, rode `npm install` e `npm run dev` sem alterar nada.
- Para manter o projeto atualizado, atente-se às versões de `react`, `vite` e `@supabase/supabase-js` no `package.json`.

