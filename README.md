# Orvanni OS — API Backend

Business OS para criadores de conteúdo. Powered by AXIOM.

## Stack
- Node.js + Express
- PostgreSQL
- Anthropic Claude (AXIOM + análise de comida + copy + finanças)
- Stripe (checkout e pagamentos)
- Cloudflare R2 (armazenamento de mídia)
- HeyGen (avatar virtual)
- Runway ML (vídeo gerado por IA)

## Setup

```bash
# 1. instala dependências
npm install

# 2. configura variáveis de ambiente
cp .env.example .env
# preenche as chaves no .env

# 3. roda a migração do banco
npm run migrate

# 4. sobe o servidor
npm run dev
```

## Rotas da API

### Auth
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/auth/register` | Cadastro |
| POST | `/api/auth/login` | Login → retorna JWT |
| GET  | `/api/auth/me` | Dados do usuário logado |
| PATCH | `/api/auth/profile` | Atualiza perfil (nicho, tom) |

### AXIOM (IA)
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/axiom/chat` | Chat com AXIOM (histórico incluso) |
| GET  | `/api/axiom/suggestions` | Sugestões contextuais do dia |

### Conteúdo
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/content/ideas` | Gera ideias via IA |
| GET  | `/api/content/ideas` | Lista ideias salvas |
| PATCH | `/api/content/ideas/:id/bookmark` | Salva/dessalva ideia |
| POST | `/api/content/script` | Gera script completo |
| POST | `/api/content/video` | Cria job de geração de vídeo |
| GET  | `/api/content/videos` | Lista vídeos gerados |

### Negócio
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/business/products` | Cria produto + copy IA + Stripe |
| GET  | `/api/business/products` | Lista produtos |
| POST | `/api/business/checkout/:id` | Gera link de checkout Stripe |
| POST | `/api/business/webhook` | Webhook Stripe (registra venda) |
| GET  | `/api/business/sales` | Histórico de vendas |
| GET  | `/api/business/dashboard` | Resumo financeiro do negócio |

### Finanças
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/finance/transactions` | Registra lançamento |
| GET  | `/api/finance/transactions` | Lista lançamentos |
| DELETE | `/api/finance/transactions/:id` | Remove lançamento |
| GET  | `/api/finance/summary` | Resumo com análise da IA |
| GET  | `/api/finance/overview` | Números rápidos pra dashboard |

### Saúde
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/health/meals/photo` | Analisa foto de comida com IA |
| POST | `/api/health/meals` | Registra refeição manual |
| GET  | `/api/health/meals` | Lista refeições do dia |
| DELETE | `/api/health/meals/:id` | Remove refeição |
| GET  | `/api/health/summary` | Resumo semanal de macros |

### Check-in
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/checkin` | Registra/atualiza check-in do dia |
| GET  | `/api/checkin/today` | Check-in de hoje |
| GET  | `/api/checkin/history` | Histórico 30 dias + streak |
| GET  | `/api/checkin/leaderboard` | Top streaks |

## Planos
- `free` — acesso básico, IA limitada
- `pro` — acesso completo, geração de vídeo, AXIOM ilimitado

## Autenticação
Todas as rotas (exceto `/api/auth/*` e `/api/business/webhook`) exigem:
```
Authorization: Bearer <token>
```
