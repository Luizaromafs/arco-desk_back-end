export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ArcoDesk API',
    version: '2.0.0',
    description: 'API REST e Socket.IO do Help Desk ArcoDesk (Node.js, Express, PostgreSQL).',
  },
  servers: [{ url: 'http://localhost:3000', description: 'Desenvolvimento local' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/api/health': { get: { tags: ['Sistema'], summary: 'Health check da API', responses: { 200: { description: 'OK' } } } },
    '/api/auth/register': { post: { tags: ['Auth'], summary: 'Cadastrar novo solicitante', responses: { 201: { description: 'Criado' } } } },
    '/api/auth/login': { post: { tags: ['Auth'], summary: 'Autenticar e obter JWT', responses: { 200: { description: 'OK' } } } },
    '/api/auth/me': { get: { tags: ['Auth'], summary: 'Perfil do usuário autenticado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/tickets': {
      get: { tags: ['Chamados'], summary: 'Listar chamados', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['Chamados'], summary: 'Abrir chamado', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Criado' } } },
    },
    '/api/tickets/{id}': { get: { tags: ['Chamados'], summary: 'Detalhar chamado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/tickets/{id}/status': { patch: { tags: ['Chamados'], summary: 'Alterar status do chamado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/tickets/{id}/volunteer': { post: { tags: ['Chamados'], summary: 'Voluntariar-se como técnico', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/tickets/{id}/attachments/{attachmentId}/download': { get: { tags: ['Chamados'], summary: 'Baixar anexo do chamado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' }, 404: { description: 'Anexo não encontrado' } } } },
    '/api/messages/{ticketId}': {
      get: { tags: ['Mensagens'], summary: 'Listar mensagens do chamado', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['Mensagens'], summary: 'Enviar mensagem', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Criado' } } },
    },
    '/api/faq/categories': { get: { tags: ['FAQ'], summary: 'Listar categorias', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/faq/articles': {
      get: { tags: ['FAQ'], summary: 'Listar artigos', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['FAQ'], summary: 'Criar artigo', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Criado' } } },
    },
    '/api/faq/articles/{id}/approve': { patch: { tags: ['FAQ'], summary: 'Aprovar/rejeitar artigo', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/faq/articles/{id}/rate': { post: { tags: ['FAQ'], summary: 'Avaliar artigo', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/admin/stats': { get: { tags: ['Admin'], summary: 'Estatísticas gerais', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/admin/users': { get: { tags: ['Admin'], summary: 'Listar usuários', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/admin/users/{id}/role': { patch: { tags: ['Admin'], summary: 'Alterar cargo', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } },
    '/api/admin/organizations': {
      get: { tags: ['Admin'], summary: 'Listar organizações', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['Admin'], summary: 'Criar organização', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Criado' } } },
    },
  },
};
