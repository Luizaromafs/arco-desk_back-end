# ArcoDesk Back-end

API REST e servidor em tempo real (Socket.IO) para o sistema de **Help Desk interno ArcoDesk**, desenvolvido em **Node.js 22 LTS**, **Express** e **PostgreSQL**.

## Funcionalidades

- **Autenticação e RBAC**: cadastro, login com JWT, perfil (`/api/auth/me`) e controle de acesso por cargos (`solicitante`, `tecnico`, `admin`).
- **Chamados (Tickets)**: abertura com anexos, listagem paginada com filtros, máquina de estados com histórico de transições, voluntariado e suporte a múltiplos técnicos por chamado.
- **Mensagens em Tempo Real**: chat vinculado ao chamado via **Socket.IO** com controle de acesso por sala e histórico persistido no PostgreSQL.
- **FAQ**: categorias, artigos com fluxo de aprovação (`pendente` -> `aprovado`/`rejeitado`) e avaliação de utilidade.
- **Administração**: dashboard de métricas, gestão de usuários, alteração de cargos e organizações.
- **Documentação Interativa**: Swagger/OpenAPI disponível em `/api/docs`.
- **Segurança**: Helmet, CORS configurável, Rate Limit, validação com **Zod**, hash de senhas com `bcryptjs` e proteção contra *path traversal* no download de anexos.

## Estrutura do Projeto

```text
arcodesk-backend/
├── src/
│   ├── config/         # env.js (Zod) e database.js (PostgreSQL + seed)
│   ├── docs/           # Especificação OpenAPI 3.0
│   ├── errors/         # AppError padronizado
│   ├── middlewares/    # auth, validate, rateLimiter, upload, errorHandler
│   ├── modules/        # auth, tickets, messages, faq, admin
│   ├── socket/         # Configuração Socket.IO autenticada
│   ├── utils/          # asyncHandler
│   ├── app.js          # Instância Express
│   └── server.js       # Bootstrap HTTP + Socket.IO + graceful shutdown
├── tests/              # Testes unitários e de integração (Node Test Runner)
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

## Requisitos

- Node.js 22 LTS (`>= 22.12.0`) e npm
- PostgreSQL 14+ (ou Docker Desktop para subir via `docker-compose.yml`)

## Como Executar Localmente

1. **Instalar dependências:**
   ```powershell
   npm install
   ```

2. **Configurar variáveis de ambiente:**
   Copie `.env.example` para `.env` e gere um `JWT_SECRET` forte:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. **Iniciar em modo desenvolvimento:**
   ```powershell
   npm run dev
   ```
   - API: `http://localhost:3000`
   - Health check: `http://localhost:3000/api/health`
   - Swagger UI: `http://localhost:3000/api/docs`

### Usuários de desenvolvimento (quando `SEED_DEV_USERS=true`)

| Cargo | E-mail | Senha |
| :--- | :--- | :--- |
| Admin | `admin@arcomix.local` | `Arco@123` |
| Técnico | `tecnico@arcomix.local` | `Arco@123` |
| Solicitante | `solicitante@arcomix.local` | `Arco@123` |

## Como Executar com Docker Compose

```powershell
docker compose up --build -d
```

## Testes

Os testes utilizam o **Node.js Test Runner** nativo e o banco configurado em `DB_NAME_TEST` (padrão `arcodesk_test`):

```powershell
$env:DB_NAME_TEST = "arcodesk_test"
npm test
```

## Principais Endpoints

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check da API |
| `GET` | `/api/docs` | Interface Swagger UI |
| `POST` | `/api/auth/register` | Cadastrar novo solicitante |
| `POST` | `/api/auth/login` | Autenticar e gerar JWT |
| `GET` | `/api/auth/me` | Dados do usuário autenticado |
| `GET` | `/api/tickets` | Listar chamados (filtros e paginação) |
| `POST` | `/api/tickets` | Abrir chamado (suporta anexos) |
| `GET` | `/api/tickets/:id` | Detalhes, anexos e histórico |
| `PATCH` | `/api/tickets/:id/status` | Alterar status (técnico/admin) |
| `POST` | `/api/tickets/:id/volunteer` | Vincular técnico ao chamado |
| `GET/POST` | `/api/messages/:ticketId` | Histórico e envio de mensagens |
| `GET/POST` | `/api/faq/articles` | Listar e criar artigos de FAQ |
| `PATCH` | `/api/faq/articles/:id/approve` | Aprovar ou rejeitar artigo (admin) |
| `POST` | `/api/faq/articles/:id/rate` | Avaliar artigo |
| `GET` | `/api/admin/stats` | Métricas do dashboard (admin) |
| `GET` | `/api/admin/users` | Listar usuários (admin) |
| `PATCH` | `/api/admin/users/:id/role` | Alterar cargo (admin) |
| `GET/POST` | `/api/admin/organizations` | Gestão de organizações (admin) |
